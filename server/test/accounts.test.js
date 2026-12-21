"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { createAccounts, SESSION_SECONDS, MAX_ARCHIVE } = require("../accounts");
const zip = require("../../sustav/datoteke");

async function setup(t) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "zvanje-accounts-"));
  t.after(() => fs.rm(dataDir, { recursive: true, force: true }));
  return { dataDir, accounts: createAccounts({ dataDir }) };
}
function archive(person) {
  return Buffer.from(zip.sloziZip([
    { ime: "predmet.json", podaci: zip.utf8(JSON.stringify({ person })) },
    { ime: "prilozi/p1__test.txt", podaci: zip.utf8("test") }
  ]));
}

test("private directory, username and password constraints", async t => {
  assert.throws(() => createAccounts({ dataDir: "." }), /absolute/);
  assert.throws(() => createAccounts({ dataDir: __dirname }), /outside/);
  const { accounts } = await setup(t);
  for (const bad of ["../alex", "ALEX", ".git", "a\\b", "alex\0", "", null, ["alex"]]) {
    assert.equal(await accounts.login(bad, "irrelevant"), null);
    await assert.rejects(accounts.read(bad), { status: 400 });
  }
  await assert.rejects(accounts.provision("alex", "short"), { status: 400 });
});

test("CLI provisioning, opaque sessions, logout, reset, restart and expiry", async t => {
  const { dataDir, accounts } = await setup(t);
  const secret = randomBytes(24).toString("base64url");
  function cli(action, input) {
    const run = spawnSync(process.execPath, [path.join(__dirname, "../user.js"), action, "alex"], {
      input: input + "\r\n", encoding: "utf8", env: { ...process.env, ZVANJE_DATA_DIR: dataDir }
    });
    assert.ok(!(run.stdout + run.stderr).includes(input));
    return run;
  }
  const made = cli("add", secret);
  assert.equal(made.status, 0, made.stderr);
  assert.equal(cli("add", secret + "2").status, 1);
  const raw = await fs.readFile(path.join(dataDir, "user-alex.json"), "utf8");
  assert.ok(!raw.includes(secret));
  assert.equal(await accounts.login("absent", secret), null);
  assert.equal(await accounts.login("alex", secret + "2"), null);
  const first = await accounts.login("alex", secret);
  const second = await accounts.login("alex", secret);
  assert.notEqual(first.token, second.token);
  assert.equal(accounts.session(first.token), "alex");
  assert.equal(createAccounts({ dataDir }).session(first.token), null);
  accounts.logout(first.token);
  assert.equal(accounts.session(first.token), null);
  assert.equal(accounts.session(second.token), "alex");
  assert.equal(cli("reset", secret + "2").status, 0);
  assert.equal(accounts.session(second.token), null);
  assert.equal(await accounts.login("alex", secret), null);
  const third = await accounts.login("alex", secret + "2");
  assert.equal(accounts.session(third.token), "alex");
  const later = Date.now() + SESSION_SECONDS * 1000;
  t.mock.method(Date, "now", () => later);
  assert.equal(accounts.session(third.token), null);
});

test("concurrent saves and stale deletes leave the winning ZIP intact across restarts", async t => {
  const { dataDir, accounts } = await setup(t);
  assert.equal(await accounts.read("alex"), null);
  const original = archive("original"), newer = archive("newer");
  const saved = await accounts.save("alex", original, "");
  assert.equal(saved.size, original.length);
  assert.deepEqual(await accounts.info("alex"), saved);
  assert.equal(await accounts.info("bea"), null);
  await accounts.save("bea", newer, "");
  await assert.rejects(accounts.save("bea", original, saved.version), { status: 409 });
  const result = await Promise.allSettled([
    accounts.save("alex", newer, saved.version),
    accounts.save("alex", original, saved.version)
  ]);
  assert.equal(result[0].status, "fulfilled");
  assert.equal(result[1].reason.status, 409);
  const current = result[0].value;
  assert.notEqual(current.version, saved.version);
  await assert.rejects(accounts.remove("alex", saved.version), { status: 409 });
  const restarted = createAccounts({ dataDir });
  assert.deepEqual(await restarted.read("alex"), { version: current.version, bytes: newer });
  await restarted.remove("alex", current.version);
  assert.equal(await restarted.info("alex"), null);
  assert.deepEqual((await restarted.read("bea")).bytes, newer);
  assert.deepEqual(await fs.readdir(dataDir), ["case-bea.zvb"]);
});

test("malformed and oversized archives are rejected before writes", async t => {
  const { accounts } = await setup(t);
  for (const bytes of [Buffer.alloc(64), archive("test").subarray(0, -1), null]) {
    await assert.rejects(accounts.save("alex", bytes, ""), { status: 400 });
  }
  await assert.rejects(accounts.save("alex", Buffer.allocUnsafeSlow(MAX_ARCHIVE + 1), ""), { status: 413 });
  assert.equal(await accounts.info("alex"), null);
});
