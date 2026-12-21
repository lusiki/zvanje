"use strict";

// One process per private directory. Only the server resolves a session to a username.
const fs = require("node:fs");
const files = require("node:fs/promises");
const path = require("node:path");
const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const derive = require("node:util").promisify(scrypt);

const SESSION_SECONDS = 8 * 60 * 60;
const MAX_ARCHIVE = 100 * 1024 * 1024;
const VERSION_BYTES = 16;
const HASH_OPTIONS = { N: 2 ** 15, r: 8, p: 3, maxmem: 48 * 1024 * 1024 };
const validName = s => typeof s === "string" && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(s);
const failure = (status, message) => Object.assign(new Error(message), { status });
const absent = error => { if (error.code !== "ENOENT") throw error; return null; };

function privateDirectory(dir) {
  if (!dir || !path.isAbsolute(dir)) throw new Error("Set ZVANJE_DATA_DIR to an absolute private directory.");
  const project = fs.realpathSync(path.join(__dirname, ".."));
  function check(location) {
    const relative = path.relative(project, location);
    if (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(".." + path.sep))
      throw new Error("ZVANJE_DATA_DIR must be outside the application repository.");
  }
  check(dir);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const actual = fs.realpathSync(dir);
  check(actual);
  if (process.platform !== "win32" && (fs.statSync(actual).mode & 0o077))
    throw new Error("Restrict ZVANJE_DATA_DIR to the service user (0700).");
  return actual;
}

// Replace a previous credential or backup only after the new file is complete.
async function publish(target, parts) {
  const temp = target + "." + randomBytes(16).toString("hex") + ".tmp";
  const handle = await files.open(temp, "wx", 0o600);
  try {
    try {
      await handle.writeFile(parts);
      await handle.sync();
    } finally { await handle.close(); }
    await files.rename(temp, target);
  } finally { await files.rm(temp, { force: true }); }
}

function createAccounts({ dataDir }) {
  const dir = privateDirectory(dataDir);
  const sessions = new Map(), writing = new Set();
  function location(name, kind) {
    if (!validName(name)) throw failure(400, "Invalid username.");
    return path.join(dir, kind === "user" ? "user-" + name + ".json" : "case-" + name + ".zvb");
  }

  async function provision(name, password, { reset = false } = {}) {
    const filename = location(name, "user");
    if (typeof password !== "string" || !/^[^\0\r\n]{15,256}$/u.test(password))
      throw failure(400, "Use a single-line password of 15 to 256 characters.");
    if (reset) await files.access(filename);
    const salt = randomBytes(16);
    const hash = await derive(password, salt, 32, HASH_OPTIONS);
    const record = JSON.stringify({ salt: salt.toString("hex"), hash: hash.toString("hex") });
    if (reset) await publish(filename, record);
    else await files.writeFile(filename, record, { flag: "wx", mode: 0o600, flush: true });
  }

  async function login(username, password) {
    if (!validName(username) || typeof password !== "string" || password.length > 512) return null;
    const raw = await files.readFile(location(username, "user"), "utf8").catch(absent);
    const user = raw?.endsWith("}") && JSON.parse(raw);
    // Unknown users incur the same password derivation as existing accounts.
    const salt = user ? Buffer.from(user.salt, "hex") : Buffer.alloc(16);
    const expected = user ? Buffer.from(user.hash, "hex") : Buffer.alloc(32);
    const actual = await derive(password, salt, 32, HASH_OPTIONS);
    if (!timingSafeEqual(actual, expected) || !user) return null;
    const now = Date.now(), token = randomBytes(32).toString("base64url");
    for (const [key, s] of sessions) if (s.expires <= now) sessions.delete(key);
    sessions.set(token, { username, salt: user.salt, expires: now + SESSION_SECONDS * 1000 });
    return { token, username };
  }

  function session(token) {
    const s = sessions.get(token);
    if (!s) return null;
    // A CLI password reset replaces the salt and revokes sessions immediately.
    if (s.expires > Date.now()) {
      try {
        const record = JSON.parse(fs.readFileSync(location(s.username, "user"), "utf8"));
        if (record.salt === s.salt) return s.username;
      } catch (error) { absent(error); }
    }
    sessions.delete(token);
    return null;
  }

  // Keep the random version and exact ZIP together so a rename replaces both atomically.
  async function load(name, withBytes) {
    const handle = await files.open(location(name, "case"), "r").catch(absent);
    if (!handle) return null;
    try {
      const tag = Buffer.alloc(VERSION_BYTES);
      const { bytesRead } = await handle.read(tag);
      if (bytesRead !== tag.length) throw new Error("Incomplete backup.");
      const version = tag.toString("hex");
      if (withBytes) return { version, bytes: await handle.readFile() };
      const { size, mtime } = await handle.stat();
      return { version, size: size - tag.length, savedAt: mtime.toISOString() };
    } finally { await handle.close(); }
  }

  async function change(name, expectedVersion, bytes) {
    const filename = location(name, "case");
    const conflict = () => failure(409, "Backup changed. Refresh before updating.");
    if (writing.has(name)) throw conflict();
    writing.add(name);
    try {
      const previous = await load(name, false);
      if ((previous?.version ?? "") !== expectedVersion) throw conflict();
      if (!bytes) {
        if (previous) await files.unlink(filename);
        return;
      }
      await publish(filename, [randomBytes(VERSION_BYTES), bytes]);
      return await load(name, false);
    } finally { writing.delete(name); }
  }

  async function save(name, bytes, expectedVersion) {
    if (!Buffer.isBuffer(bytes)) throw failure(400, "Expected ZIP bytes.");
    if (bytes.length > MAX_ARCHIVE) throw failure(413, "Backup exceeds 100 MiB.");
    // Check the envelope emitted by datoteke.sloziZip. Never unpack documents on the server.
    if (bytes.length < 64 || bytes.readUInt32LE(0) !== 0x04034b50 ||
        bytes.readUInt16LE(26) !== 12 || bytes.toString("utf8", 30, 42) !== "predmet.json" ||
        bytes.readUInt32LE(bytes.length - 22) !== 0x06054b50)
      throw failure(400, "Expected a Zvanje ZIP archive.");
    return change(name, expectedVersion, bytes);
  }

  return {
    provision, login, session, logout: token => sessions.delete(token),
    info: name => load(name, false), read: name => load(name, true),
    save, remove: (name, version) => change(name, version, null)
  };
}

module.exports = { createAccounts, SESSION_SECONDS, MAX_ARCHIVE };
