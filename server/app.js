"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const {createAccounts, MAX_ARCHIVE, SESSION_SECONDS} = require("./accounts");
const {createWriter, validateInput} = require("./writer");
const {createLinkReader} = require("./links");
const {createCrosbi} = require("./crosbi");

const root = path.resolve(__dirname, "..");
const mime = {
  ".js":"text/javascript; charset=utf-8", ".css":"text/css; charset=utf-8",
  ".html":"text/html; charset=utf-8", ".webmanifest":"application/manifest+json",
  ".woff2":"font/woff2", ".png":"image/png", ".txt":"text/plain; charset=utf-8"
};

// No user-supplied path is ever passed to the filesystem.
function assets() {
  const files = new Map();
  for (const dir of ["sustav", "sustav/ocr", "sustav/pisma", "sustav/ikone", "pravila", "kriteriji"]) {
    for (const file of fs.readdirSync(path.join(root,dir), {withFileTypes:true})) {
      if (file.isFile() && !file.name.startsWith(".") && Object.hasOwn(mime,path.extname(file.name))) {
        files.set("/"+dir+"/"+file.name, path.join(root,dir,file.name));
      }
    }
  }
  for (const file of ["predmet/primjer.js","manifest.webmanifest"]) files.set("/"+file,path.join(root,file));
  return files;
}

function fail(status) { throw Object.assign(new Error(),{status}); }
function json(res,value,status=200) {
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8"});
  res.end(JSON.stringify(value));
}
function body(req,type,max) {
  if ((req.headers["content-type"]||"").split(";")[0].trim().toLowerCase() !== type) fail(415);
  if (Number(req.headers["content-length"]) > max) fail(413);
  return new Promise((resolve,reject) => {
    const chunks=[];
    let size=0;
    req.on("data",part=>{
      size+=part.length;
      if (size>max) { chunks.length=0; reject({status:413}); }
      else chunks.push(part);
    });
    req.on("error",()=>reject({status:400}));
    req.on("end",()=>{ if (size<=max) resolve(Buffer.concat(chunks,size)); });
  });
}
async function readJSON(req,max) {
  const data=await body(req,"application/json",max);
  try { return JSON.parse(data); } catch { fail(400); }
}

// Single-process quotas. Keep the public proxy's connection and body limits in place too.
function quota() {
  const windows=new Map();
  return (key,limit,duration)=>{
    const now=Date.now();
    if (windows.size>2048) {
      for (const [k,v] of windows) if (now>=v.until) windows.delete(k);
      if (windows.size>2048 && !windows.has(key)) fail(429);
    }
    let entry=windows.get(key);
    if (!entry || entry.until<=now) {
      entry={until:now+duration,count:0};
      windows.set(key,entry);
    }
    if (++entry.count>limit) fail(429);
  };
}

function checkOrigin(origin) {
  const url = new URL(origin);
  if (url.origin !== origin || (url.protocol!=="https:" &&
      !(url.protocol==="http:" && ["localhost","127.0.0.1","[::1]"].includes(url.hostname)))) {
    throw Error("Set ZVANJE_ORIGIN to an HTTPS origin without a path. HTTP is for loopback only.");
  }
  return url;
}

const pagesOrigin="https://lusiki.github.io";
const desktopOrigin="http://127.0.0.1:41763";
function buildServer({origin,accounts=null,writer=null,links=null,daily=60,desktop=false,crosbi=createCrosbi()}) {
  const site=checkOrigin(origin), secure=site.protocol==="https:";
  if (!Number.isSafeInteger(daily) || daily<1) throw Error("Invalid ZVANJE_DAILY_DRAFTS");
  if (writer && !accounts) throw Error("AI requires accounts");
  if (desktop && (origin!==desktopOrigin || accounts || writer || !links)) throw Error("Invalid desktop reader configuration");
  if (links && !accounts && !desktop) throw Error("Public link import requires accounts");
  const files=assets(), index=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const cookie=secure?"__Host-zvanje":"zvanje-local";
  const setCookie=(token,age)=>cookie+"="+token+"; Path=/; Max-Age="+age+"; HttpOnly; SameSite=Strict"+(secure?"; Secure":"");
  const limit=quota(), drafting=new Set(), reading=new Set();
  let transfers=0, logins=0;
  async function sendLink(req,res,user,valid,bibliography) {
    const input=await readJSON(req,8192);
    if (!bibliography && (typeof input?.url!=="string" || Object.keys(input).length!==1)) fail(400);
    if (!valid()) fail(401);
    if (reading.has(user) || reading.size>=4) fail(429);
    if (!bibliography) {
      limit("links:"+user,12,60000);
      limit("links-day:"+user,150,86400000);
    }
    const controller=new AbortController();
    reading.add(user);
    res.once("close",()=>{ controller.abort(); reading.delete(user); });
    if (bibliography) {
      const record=await crosbi(input,controller.signal);
      if (!valid()) fail(401);
      return json(res,record);
    }
    const result=await links(input.url,controller.signal);
    if (!valid()) fail(401);
    // Never serve upstream markup as an executable page on this origin.
    res.writeHead(200,{"Content-Type":"application/octet-stream","Content-Length":result.data.length,
      "X-Zvanje-URL":result.url,"X-Zvanje-Type":result.type,"Content-Disposition":"attachment"});
    return res.end(result.data);
  }
  async function serve(req,res) {
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("Cache-Control","private, no-store");
    res.setHeader("Content-Security-Policy",[
      "default-src 'self'", "script-src 'self' blob: 'wasm-unsafe-eval'", "worker-src 'self' blob:",
      "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "connect-src 'self' blob: https://api.crossref.org",
      "base-uri 'none'", "form-action 'self'", "object-src 'none'", "frame-ancestors 'none'"
    ].join("; "));
    if (req.headers.host!==site.host) fail(403);
    if (desktop && (req.socket.remoteAddress!=="127.0.0.1" || req.socket.localAddress!=="127.0.0.1")) fail(403);
    const route=req.url.split("?")[0], method=req.method;
    const token=(req.headers.cookie||"").split(/;\s*/).find(x=>x.startsWith(cookie+"="))?.slice(cookie.length+1);
    const user=(route==="/" || route==="/index.html" || route.startsWith("/api/")) && accounts?.session(token) || "";
    if (!route.startsWith("/api/")) {
      if (!["GET","HEAD"].includes(method)) fail(405);
      if (route==="/healthz") return json(res,{ok:true});
      if (route==="/" || route==="/index.html") {
        const flags=(accounts?' data-racun="'+user+'" data-pisanje="'+Boolean(writer)+'"':"")+
          ' data-veze="'+Boolean(links)+'"'+(desktop?' data-lokalno="true"':"");
        res.setHeader("Content-Type",mime[".html"]);
        return res.end(index.replace('<html lang="hr">','<html lang="hr"'+flags+'>'));
      }
      const file=files.get(route==="/kriteriji/"?"/kriteriji/index.html":route);
      if (!file) fail(404);
      res.setHeader("Cache-Control","public, no-cache");
      res.setHeader("Content-Type",mime[path.extname(file)]);
      const stream=fs.createReadStream(file);
      stream.on("error",()=>res.destroy());
      res.on("close",()=>stream.destroy());
      return stream.pipe(res);
    }
    // The opt-in desktop process has no account, file, backup or AI endpoints.
    // Only public readers may answer a request from the published Pages origin.
    const reader=route==="/api/link" || route==="/api/crosbi";
    if (desktop && reader) {
      if (req.headers.origin===pagesOrigin) {
        res.setHeader("Access-Control-Allow-Origin",pagesOrigin);
        res.setHeader("Vary","Origin");
        res.setHeader("Access-Control-Expose-Headers","X-Zvanje-URL, X-Zvanje-Type");
        if (method==="OPTIONS" && req.headers["access-control-request-method"]==="POST") {
          res.setHeader("Access-Control-Allow-Methods","POST");
          res.setHeader("Access-Control-Allow-Headers","Content-Type, X-Zvanje-User");
          if (req.headers["access-control-request-private-network"]==="true")
            res.setHeader("Access-Control-Allow-Private-Network","true");
          res.writeHead(204);
          return res.end();
        }
      } else if (req.headers.origin!==origin) fail(403);
      if (method!=="POST" || req.headers["x-zvanje-user"]!=="desktop") fail(403);
      return sendLink(req,res,"desktop",()=>true,route==="/api/crosbi");
    }
    if (!accounts) fail(404);
    // Custom header, exact browser origin, no CORS, and a cookie scoped to this host.
    if (typeof req.headers["x-zvanje-user"]!=="string" ||
        ((method!=="GET" || req.headers.origin) && req.headers.origin!==origin)) fail(403);
    if (route==="/api/login" && method==="POST") {
      const input=await readJSON(req,2048);
      if (typeof input?.username!=="string" || typeof input.password!=="string") fail(400);
      limit("login",60,60000);
      limit("name:"+input.username.toLowerCase(),8,60000);
      if (logins>=4) fail(429);
      logins++;
      try {
        const auth=await accounts.login(input.username,input.password);
        if (!auth) fail(401);
        if (user) accounts.logout(token);
        res.setHeader("Set-Cookie",setCookie(auth.token,SESSION_SECONDS));
        return json(res,{username:auth.username});
      } finally { logins--; }
    }
    // An old browser tab must never send a case to another user's account.
    if (!user || req.headers["x-zvanje-user"]!==user) fail(401);
    if (route==="/api/logout" && method==="POST") {
      accounts.logout(token);
      res.setHeader("Set-Cookie",setCookie("",0));
      return json(res,{ok:true});
    }
    if (route==="/api/backup/info" && method==="GET") return json(res,await accounts.info(user));
    if (route==="/api/backup") {
      if (transfers>=2) fail(429);
      transfers++;
      res.once("close",()=>{ transfers--; });
      if (method==="GET") {
        const result=await accounts.read(user);
        if (!result) fail(404);
        if (req.headers["x-zvanje-version"]!==result.version) fail(409);
        res.writeHead(200,{"Content-Type":"application/zip","Content-Disposition":'attachment; filename="zvanje.zip"'});
        return res.end(result.bytes);
      }
      const version=req.headers["x-zvanje-version"];
      if (typeof version!=="string") fail(409);
      if (method==="DELETE") {
        if (!version) fail(409);
        await accounts.remove(user,version);
        return json(res,{ok:true});
      }
      if (method==="PUT") {
        const bytes=await body(req,"application/zip",MAX_ARCHIVE);
        if (accounts.session(token)!==user) fail(401);
        return json(res,await accounts.save(user,bytes,version));
      }
      fail(405);
    }
    if (reader && method==="POST" && links) {
      return sendLink(req,res,user,()=>accounts.session(token)===user,route==="/api/crosbi");
    }
    if (route==="/api/draft" && method==="POST" && writer) {
      const input=validateInput(await readJSON(req,80000));
      if (accounts.session(token)!==user) fail(401);
      if (drafting.has(user) || drafting.size>=6) fail(429);
      limit("minute:"+user,10,60000);
      limit("day:"+user,daily,86400000);
      const controller=new AbortController();
      res.once("close",()=>controller.abort());
      drafting.add(user);
      try {
        const draft=await writer(input,controller.signal);
        if (accounts.session(token)!==user) fail(401);
        return json(res,draft);
      } finally { drafting.delete(user); }
    }
    fail(404);
  }

  return http.createServer({requestTimeout:180000,headersTimeout:15000},(req,res)=>{
    serve(req,res).catch(err=>{
      if (res.destroyed || res.headersSent) return;
      const status=[400,401,403,404,405,409,413,415,422,429,502,503,504].includes(err?.status)?err.status:500;
      if (!req.complete) res.setHeader("Connection","close");
      if (status===429) res.setHeader("Retry-After","60");
      // Never echo provider messages, request bodies, filesystem paths or cookies.
      json(res,{error:status},status);
    });
  });
}

if (require.main===module) {
  const env=process.env, port=Number(env.PORT||3000), host=env.HOST||"127.0.0.1";
  const origin=env.ZVANJE_ORIGIN||"http://127.0.0.1:"+port;
  if (!Number.isInteger(port) || port<1 || port>65535) throw Error("Invalid PORT");
  if (!["localhost","127.0.0.1","::1"].includes(host) && !origin.startsWith("https://")) {
    throw Error("A public listener requires an HTTPS ZVANJE_ORIGIN behind a TLS proxy.");
  }
  const accounts=env.ZVANJE_DATA_DIR?createAccounts({dataDir:env.ZVANJE_DATA_DIR}):null;
  const writer=env.ZVANJE_AI==="on"?createWriter({apiKey:env.OPENAI_API_KEY,model:env.OPENAI_MODEL}):null;
  const links=env.ZVANJE_LINKS==="on"?createLinkReader():null;
  const app=buildServer({origin,accounts,writer,links,daily:Number(env.ZVANJE_DAILY_DRAFTS||60)});
  app.listen(port,host,()=>console.log("Zvanje "+origin+" | accounts "+!!accounts+" | AI "+!!writer));
  // Node also receives SIGTERM when running as PID 1 in the container.
  for (const signal of ["SIGTERM","SIGINT"]) process.once(signal,()=>app.close());
}
module.exports={buildServer,desktopOrigin};
