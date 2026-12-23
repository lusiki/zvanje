"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const http=require("node:http");
const {Readable}=require("node:stream");
const {buildServer}=require("../app");
const {createLinkReader}=require("../links");
const {MAX_BYTES}=require("../../sustav/veze");

const start="https://faculty.example.org/people/ana?lang=hr";
const ips=["93.184.216.34","2606:4700:4700::1111"];
function response(content, headers={}, statusCode=200) {
  return Object.assign(Readable.from([Buffer.from(content)]),{
    statusCode,headers:{"content-type":"text/html; charset=UTF-8", ...headers}
  });
}
const signal=new AbortController().signal;

test("Each hop checks every DNS answer, then uses a pinned IP with TLS and explicit Host",async()=>{
  const names=[], calls=[];
  const read=createLinkReader({
    resolve:async name=>{names.push(name); return names.length===1 ? ips : [ips[1]];},
    request:async opts=>{
      calls.push(opts);
      return calls.length===1?
        response("",{location:"https://dept.example.org/science#team","set-cookie":"track=1"},302):
        response("Sveučilište");
    }
  });
  const result=await read(start+"#bio",signal);
  assert.deepEqual(names,["faculty.example.org","dept.example.org"]);
  assert.equal(result.url,"https://dept.example.org/science");
  assert.equal(result.type,"text/html; charset=utf-8");
  assert.equal(result.data.toString(),"Sveučilište");
  for (const [i,call] of calls.entries()) {
    assert.equal(call.hostname,ips[i]);
    assert.equal(call.servername,names[i]);
    assert.equal(call.headers.Host,names[i]);
    assert.deepEqual(Object.keys(call.headers).sort(),["Accept","Accept-Encoding","Host","User-Agent"]);
    assert.equal(call.agent,false);
    assert.equal(call.rejectUnauthorized,true);
  }
  assert.equal(calls[0].path,"/people/ana?lang=hr");
  assert.equal(calls[1].path,"/science");
});

test("Public HTTPS only, fail closed for special-purpose, mixed or rebinding addresses",async()=>{
  let calls=0;
  const request=async()=>{calls++;return response("",{location:"/page"},303);};
  const read=createLinkReader({resolve:async()=>ips,request});
  for (const input of ["file:///tmp/x","http://faculty.example.org","https://user:pw@example.org",
    "https://127.0.0.1","https://[::1]","https://localhost","https://abc.internal",start+"a".repeat(4096),
    "https://example.org:8443/path","",null]) {
    await assert.rejects(read(input,signal),{status:400});
  }
  for (const denied of ["127.0.0.1","10.0.0.1","100.65.0.1","172.16.0.2","169.254.169.254",
    "192.168.3.2","203.0.113.1","224.0.0.1","::1","fc00::1","fe80::a","::ffff:127.0.0.1",
    "64:ff9b::a00:1","2001:db8::1","2002::1","3fff::1","not-an-ip"]) {
    const mixed=createLinkReader({resolve:async()=>[...ips,denied],request});
    await assert.rejects(mixed(start,signal),{status:400});
  }
  assert.equal(calls,0);
  let queries=0;
  const redirected=createLinkReader({resolve:async()=>++queries===1?ips:["10.2.3.4"],request});
  await assert.rejects(redirected(start,signal),{status:400});
  assert.equal(queries,2);
  assert.equal(calls,1);
});

test("Content types, length, redirects and cancellation are bounded before returning a response",async()=>{
  const readOne=request=>createLinkReader({resolve:async()=>ips,request});
  for (const [body,headers,status] of [
    ["ok",{"content-type":"application/zip"},415],
    ["ok",{"content-encoding":"gzip"},415],
    ["ok",{"content-length":String(MAX_BYTES+1)},413],
    [Buffer.alloc(MAX_BYTES+1),{},413]
  ]) await assert.rejects(readOne(async()=>response(body,headers))(start,signal),{status});
  for (const type of ["application/pdf","text/plain","application/xhtml+xml"]) {
    assert.equal((await readOne(async()=>response("ok",{"content-type":type}))(start,signal)).type,type);
  }
  let calls=0;
  const loop=readOne(async()=>{calls++; return response("",{location:"/other"},301);});
  await assert.rejects(loop(start,signal),{status:502});
  assert.equal(calls,4);
  const controller=new AbortController();
  controller.abort();
  await assert.rejects(loop(start,controller.signal),{status:502});
  assert.equal(calls,4);
});

test("HTTP route requires opt-in, a current session and exact origin, never serves active HTML",async t=>{
  const origin="https://zvanje.example";
  const accounts={session:token=>token==="session"?"ana":""};
  const calls=[];
  const links=async (url,abort)=>{
    calls.push(url);
    assert.ok(abort instanceof AbortSignal);
    return {url,type:"text/html",data:Buffer.from("<p>Ana</p>")};
  };
  assert.throws(()=>buildServer({origin,links}));
  async function fixture(opts={}) {
    const app=buildServer({origin,accounts,...opts});
    await new Promise(resolve=>app.listen(0,"127.0.0.1",resolve));
    t.after(()=>app.close());
    return (args={},input={url:start},path="/api/link")=>new Promise((resolve,reject)=>{
      const req=http.request({hostname:"127.0.0.1",port:app.address().port,path,
        method:path==="/"?"GET":"POST",headers:{Host:"zvanje.example",Origin:origin,
          "Content-Type":"application/json","X-Zvanje-User":"ana",Cookie:"__Host-zvanje=session",...args}
      },res=>{
        const parts=[];
        res.on("data",p=>parts.push(p));
        res.on("end",()=>resolve({status:res.statusCode,headers:res.headers,text:Buffer.concat(parts).toString()}));
      });
      req.on("error",reject);
      req.end(path==="/"?undefined:JSON.stringify(input));
    });
  }
  const disabled=await fixture();
  assert.equal((await disabled()).status,404);
  assert.equal((await disabled({},{osoba:11},"/api/crosbi")).status,404);
  const lookup=await fixture({links,crosbi:async input=>({id:input.osoba,radovi:[]})});
  assert.equal((await lookup({Cookie:""},{osoba:11},"/api/crosbi")).status,401);
  assert.equal((await lookup({Origin:"https://other.example"},{osoba:11},"/api/crosbi")).status,403);
  assert.equal((await lookup({},{osoba:11},"/api/crosbi")).status,200);
  const send=await fixture({links});
  assert.match((await send({},null,"/")).text,/data-veze="true"/);
  assert.equal((await send({Cookie:""})).status,401);
  assert.equal((await send({"X-Zvanje-User":"ivan"})).status,401);
  assert.equal((await send({Origin:"https://other.example"})).status,403);
  assert.equal((await send({},{url:start,evidence:"excluded"})).status,400);
  assert.equal((await send({},{url:"x".repeat(8192)})).status,413);
  assert.equal(calls.length,0);
  const out=await send();
  assert.equal(out.status,200);
  assert.equal(out.headers["content-type"],"application/octet-stream");
  assert.equal(out.headers["x-content-type-options"],"nosniff");
  assert.equal(out.headers["x-zvanje-url"],start);
  assert.equal(out.headers["x-zvanje-type"],"text/html");
  assert.match(out.headers["cache-control"],/no-store/);
  assert.equal(out.text,"<p>Ana</p>");
  assert.deepEqual(calls,[start]);
  for (let i=1;i<12;i++) assert.equal((await send()).status,200);
  assert.equal((await send()).status,429);
});
