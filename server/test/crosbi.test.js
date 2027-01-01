"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {createCrosbi}=require("../crosbi");
const response=body=>new Response(JSON.stringify(body),{headers:{"Content-Type":"application/hal+json"}});
const person={crorisId:11,ime:"Ana",prezime:"Proba",email:"private",publikacijaList:[
  {id:23,naslov:"Pokus",godina:2026,extra:"private"},{id:23,naslov:"Pokus",godina:2026}]};
const publication={crosbiId:23,autori:"Proba, Ana",naslovi:[{naziv:"Pokus"}],
  sazeci:[{naziv:"Summary"},{naziv:"<p>Sažetak &amp; primjer</p>",cfTrans:"o"}],
  poveznice:[{url:"https://journal.example.org/article"},{url:"javascript:void(0)"},{url:"https://name:pass@example.org/"}],
  osobeResources:{_embedded:{osobe:[{crorisId:11,funkcija:{naziv:"autor"},email:"private"},
    {crorisId:42,funkcija:{naziv:"urednik"}}]}},indeksiranost:["Scopus"]};
const signal=new AbortController().signal;
test("CroRIS project ID has its own fixed route and returns only project fields",async()=>{
  const project={id:123,title:[{cfLangCode:"en",naziv:"Sample",original:true},{cfLangCode:"hr",naziv:"<b>Primjer</b>"}],
    acro:"IZM",pocetak:"01.03.2024",kraj:"31.12.2025",osobeResources:{ime:"Tajno"},summary:"Tajno"};
  const paths=[];
  let upstream=project;
  const read=createCrosbi({interval:0,request:async(url,options)=>{
    paths.push(url);
    assert.equal(options.redirect,"error");
    assert.equal(options.credentials,"omit");
    return response(upstream);
  }});
  for(const body of [{projekt:0},{projekt:1.5},{projekt:"123"},{projekt:2147483648},{projekt:123,osoba:11},
      {projekt:123,publikacija:23},{projekt:123,url:"https://example.org"},{projekt:null,osoba:11}])
    await assert.rejects(read(body,signal),{status:400});
  assert.deepEqual(await read({projekt:123},signal),{id:123,naslov:"Primjer",akronim:"IZM",pocetak:"01.03.2024",kraj:"31.12.2025"});
  assert.deepEqual(paths,["https://www.croris.hr/projekti-api/projekt/123"]);
  upstream={...project,title:[{naziv:"Sample",original:true}]};
  assert.equal((await read({projekt:123},signal)).naslov,"Sample");
  await assert.rejects(read({projekt:456},signal),{status:502});
  upstream={...project,title:[]};
  await assert.rejects(read({projekt:123},signal),{status:502});
  upstream={...project,deleted:"true"};
  await assert.rejects(read({projekt:123},signal),{status:404});
});
test("CROSBI returns only bibliographic fields and matches applicant roles",async()=>{
  const paths=[];
  const read=createCrosbi({interval:0,request:async(url,options)=>{
    paths.push(url);
    assert.equal(options.redirect,"error");
    assert.equal(options.credentials,"omit");
    return response(paths.length===1?person:publication);
  }});
  assert.deepEqual(await read({osoba:11},signal),{id:11,ime:"Ana Proba",radovi:[{id:23,naslov:"Pokus",godina:"2026"}]});
  const item=await read({osoba:11,publikacija:23},signal);
  assert.equal(item.sazetak,"Sažetak & primjer");
  assert.deepEqual(item.uloge,["autor"]);
  assert.deepEqual(item.indeksi,["Scopus"]);
  assert.deepEqual(item.poveznice,["https://journal.example.org/article"]);
  assert.doesNotMatch(JSON.stringify(item),/private/);
  assert.deepEqual(paths,["https://www.croris.hr/crosbi-api/osoba/11","https://www.croris.hr/crosbi-api/publikacija/23"]);
});
test("CROSBI rejects arbitrary request bodies, cancellation, mismatched and oversized results",async()=>{
  let calls=0;
  const read=createCrosbi({interval:0,request:async()=>{calls++;return response(person);}});
  for(const input of [null,{}, {osoba:"11"},{osoba:0},{osoba:11,url:"https://example.org"},
    {osoba:11,publikacija:-1},{osoba:11,publikacija:1.5}]) {
    await assert.rejects(read(input,signal),{status:400});
  }
  await assert.rejects(read({osoba:11},AbortSignal.abort()));
  assert.equal(calls,0);
  await assert.rejects(read({osoba:22},signal),{status:502});
  await assert.rejects(read({osoba:11,publikacija:23},signal),{status:502});
  for(const [result,status] of [[response("x".repeat(6*1024*1024)),413],[new Response("<html>sign in</html>"),502],
    [new Response("",{status:429}),429],[new Response("",{status:404}),404]]) {
    const lookup=createCrosbi({interval:0,request:async()=>result});
    await assert.rejects(lookup({osoba:11},signal),{status});
  }
});
