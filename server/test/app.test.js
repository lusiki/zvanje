"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const {randomBytes} = require("node:crypto");
const {buildServer} = require("../app");
const {createAccounts} = require("../accounts");
const zip = require("../../sustav/datoteke");

const origin="https://zvanje.example";
async function fixture(t,options={}) {
  const app=buildServer({origin,...options});
  await new Promise(resolve=>app.listen(0,"127.0.0.1",resolve));
  t.after(()=>app.close());
  function send(route,method="GET",body=null,headers={}) {
    const data=body && !Buffer.isBuffer(body)?Buffer.from(JSON.stringify(body)):body;
    const type=Buffer.isBuffer(body)?"application/zip":"application/json";
    return new Promise((resolve,reject)=>{
      const req=http.request({hostname:"127.0.0.1",port:app.address().port,path:route,method,
        headers:{Host:"zvanje.example",Origin:origin,"Content-Type":type,...headers}},res=>{
        const parts=[];
        res.on("data",p=>parts.push(p));
        res.on("end",()=>resolve({status:res.statusCode,headers:res.headers,bytes:Buffer.concat(parts),
          text:Buffer.concat(parts).toString()}));
      });
      req.on("error",reject);
      req.end(data);
    });
  }
  return send;
}

test("static by default, serves application resources only, refuses ambiguous public origins",async t=>{
  assert.throws(()=>buildServer({origin:"http://example.org"}));
  assert.throws(()=>buildServer({origin,writer:()=>{}}));
  const send=await fixture(t);
  const index=await send("/");
  assert.equal(index.status,200);
  assert.doesNotMatch(index.text,/data-racun=|data-pisanje=/);
  for (const match of index.text.matchAll(/(?:src|href)="([^"]+)"/g)) {
    assert.equal((await send("/"+match[1])).status,200,match[1]);
  }
  for(const name of ["/.env","/.git/config","/server/app.js","/sustav/../server/app.js","/testovi/pokreni.js","/api/backup","/api/draft"]) {
    assert.equal((await send(name)).status,404,name);
  }
  assert.equal((await send("/healthz")).status,200);
  assert.equal((await send("/","GET",null,{Host:"other.example"})).status,403);
  assert.match(index.headers["content-security-policy"],/frame-ancestors 'none'/);
});

test("sign-in, isolated complete archives, conflicts, draft limits, cross-tab account change and logout",async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),"zvanje-http-"));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const accounts=createAccounts({dataDir:dir});
  const password=randomBytes(24).toString("base64url");
  for (const u of ["first","second"]) await accounts.provision(u,password);
  let calls=0;
  const writer=async input=>{
    calls++;
    assert.deepEqual(Object.keys(input).sort(),["evidence","field","section","title"]);
    return {text:"Tekst nacrta",sources:[input.evidence]};
  };
  const send=await fixture(t,{accounts,writer,daily:1});
  const guest={"X-Zvanje-User":"guest"};
  const input={field:"Ekonomija",section:"opis",title:"",evidence:"Kratak izvadak."};
  const creds={username:"first",password};
  assert.equal((await send("/api/draft","POST",input,guest)).status,401);
  assert.equal((await send("/api/login","POST",creds)).status,403);
  assert.equal((await send("/api/login","POST",creds,{...guest,Origin:"https://other.example"})).status,403);
  async function login(username) {
    const response=await send("/api/login","POST",{username,password},guest);
    assert.equal(response.status,200);
    const set=response.headers["set-cookie"][0];
    assert.match(set,/^__Host-zvanje=.*; HttpOnly; SameSite=Strict; Secure$/);
    return {Cookie:set.split(";")[0],"X-Zvanje-User":username};
  }
  const first=await login("first"), other=await login("second");
  const home=await send("/","GET",null,first);
  assert.match(home.text,/data-racun="first" data-pisanje="true"/);
  assert.match(home.headers["cache-control"],/no-store/);
  const archive=Buffer.from(zip.sloziZip([{ime:"predmet.json",podaci:zip.utf8('{"id":"test"}')}]));
  const save=await send("/api/backup","PUT",archive,{...first,"X-Zvanje-Version":""});
  assert.equal(save.status,200);
  const tag=JSON.parse(save.text).version;
  const tagged={...first,"X-Zvanje-Version":tag};
  assert.deepEqual((await send("/api/backup","GET",null,tagged)).bytes,archive);
  assert.equal((await send("/api/backup","GET",null,other)).status,404);
  assert.equal((await send("/api/backup/info","GET",null,other)).text,"null");
  assert.equal((await send("/api/backup","PUT",archive,{...first,"X-Zvanje-Version":""})).status,409);
  assert.equal((await send("/api/backup","DELETE",null,{...tagged,Origin:"null"})).status,403);
  assert.equal((await send("/api/backup","DELETE",null,tagged)).status,200);
  assert.equal((await send("/api/backup/info","GET",null,first)).text,"null");
  assert.equal((await send("/api/draft","POST",input,{...first,Cookie:other.Cookie})).status,401);
  assert.equal((await send("/api/draft","POST",{...input,candidate:{}},first)).status,400);
  assert.equal((await send("/api/draft","POST",{...input,evidence:"x".repeat(90000)},first)).status,413);
  assert.equal((await send("/api/draft","POST",input,first)).status,200);
  assert.equal((await send("/api/draft","POST",input,first)).status,429);
  assert.equal(calls,1);
  assert.equal((await send("/api/logout","POST",null,first)).status,200);
  assert.equal((await send("/api/backup/info","GET",null,first)).status,401);
  assert.equal((await send("/api/backup/info","GET",null,other)).status,200);
  const noAI=await fixture(t,{accounts});
  assert.equal((await noAI("/api/draft","POST",input,other)).status,404);
  assert.equal(calls,1);
});
