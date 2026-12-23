"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const http=require("node:http");
const {buildServer,desktopOrigin}=require("../app");

test("Loopback reader is separate from hosting, has no accounts and accepts only explicit link requests",async t=>{
  const pages="https://lusiki.github.io", url="https://staff.example.org/profile";
  const calls=[];
  const links=async input=>{
    calls.push(input);
    return {url:input,type:"text/html",data:Buffer.from("<h1>Ana Proba</h1>")};
  };
  assert.throws(()=>buildServer({desktop:true,origin:"https://zvanje.example",links}));
  assert.throws(()=>buildServer({desktop:true,origin:desktopOrigin,accounts:{},links}));
  assert.throws(()=>buildServer({origin:desktopOrigin,links}));
  const crosbi=async input=>({id:input.osoba,ime:"Ana Proba",radovi:[]});
  const app=buildServer({origin:desktopOrigin,desktop:true,links,crosbi});
  await new Promise(resolve=>app.listen(0,"127.0.0.1",resolve));
  t.after(()=>app.close());
  function send({method="POST",path="/api/link",origin=pages,headers={},data={url}}={}) {
    return new Promise((ok,no)=>{
      const req=http.request({hostname:"127.0.0.1",port:app.address().port,path,method,
        headers:{Host:new URL(desktopOrigin).host,Origin:origin,"X-Zvanje-User":"desktop","Content-Type":"application/json",...headers}
      },res=>{
        let text="";
        res.on("data",chunk=>text+=chunk);
        res.on("end",()=>ok({status:res.statusCode,headers:res.headers,text}));
      });
      req.on("error",no);
      req.end(method==="POST"?JSON.stringify(data):undefined);
    });
  }
  const main=await send({method:"GET",path:"/"});
  assert.match(main.text,/data-lokalno="true"/);
  assert.doesNotMatch(main.text,/data-racun=/);
  for(const origin of ["null","http://localhost","https://other.example.org",pages+".other.example.org"]) {
    const blocked=await send({origin});
    assert.equal(blocked.status,403);
    assert.equal(blocked.headers["access-control-allow-origin"],undefined);
  }
  assert.equal((await send({headers:{Host:"other.example.org"}})).status,403);
  assert.equal((await send({headers:{"X-Zvanje-User":"ana"}})).status,403);
  assert.equal((await send({data:{url,ime:"Ana"}})).status,400);
  for(const path of ["/api/login","/api/backup","/api/draft"]) assert.equal((await send({path})).status,404);
  const pre=await send({method:"OPTIONS",headers:{"Access-Control-Request-Method":"POST"}});
  assert.equal(pre.status,204);
  assert.equal(pre.headers["access-control-allow-origin"],pages);
  assert.equal(calls.length,0);
  const published=await send();
  assert.equal(published.status,200);
  assert.equal(published.headers["access-control-allow-origin"],pages);
  assert.equal(published.headers["access-control-allow-credentials"],undefined);
  assert.equal(published.headers["content-type"],"application/octet-stream");
  assert.equal(published.headers["x-zvanje-url"],url);
  const local=await send({origin:desktopOrigin});
  assert.equal(local.status,200);
  assert.equal(local.headers["access-control-allow-origin"],undefined);
  assert.deepEqual(calls,[url,url]);
  const bibliography={path:"/api/crosbi",data:{osoba:47}};
  assert.equal((await send({...bibliography,origin:"https://other.example.org"})).status,403);
  assert.equal((await send({...bibliography,headers:{"X-Zvanje-User":"ana"}})).status,403);
  const result=await send(bibliography);
  assert.equal(result.status,200);
  assert.equal(result.headers["access-control-allow-origin"],pages);
  assert.deepEqual(JSON.parse(result.text),{id:47,ime:"Ana Proba",radovi:[]});
  assert.deepEqual(calls,[url,url]);
});
