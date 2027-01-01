/* Izmišljeni profili i tokovi HTMLRewritera. Nema pristupa mreži ni stvarnim stranicama. */
import assert from "node:assert/strict";
import worker from "../server/profil-worker.mjs";
import {bundle} from "../alati/profil-worker.mjs";
import Z from "../sustav/profil.js";

const origin="https://lusiki.github.io", service="https://reader.example.org", source="https://faculty.example.org/iva";
const headers={Origin:origin,"Content-Type":"application/json"};
const call=(options,path="/profil")=>worker.fetch(new Request(service+path,options));
const post=(input,overrides={})=>call({method:"POST",headers,body:JSON.stringify(input),...overrides});
const html=(data="Izmišljeni profil")=>new Response(data,{headers:{"Content-Type":"text/html; charset=UTF-8"}});
const redirect=location=>new Response("Ne prenositi",{status:302,headers:{Location:location}});
const original={fetch:globalThis.fetch,ZVANJE:globalThis.ZVANJE,HTMLRewriter:globalThis.HTMLRewriter};
let upstream, events;
const requests=[];
globalThis.fetch=async (url,options)=>{
  requests.push({url,options});
  return upstream(url,options);
};
globalThis.ZVANJE=Z;

// Simuliraju se samo događaji koje proizvodi parser. Tekst može stići u više dijelova.
globalThis.HTMLRewriter=class {
  on(selector,handler) { assert.equal(selector,"*"); this.element=handler.element; return this; }
  onDocument(handler) { this.text=handler.text; return this; }
  transform(response) {
    const element=(tagName,attrs={},children=()=>{})=>{
      let end;
      this.element({tagName,getAttribute:k=>attrs[k]??null,hasAttribute:k=>Object.hasOwn(attrs,k),
        onEndTag:handler=>{end=handler;}});
      children();
      end?.();
    };
    events(element,(...parts)=>parts.forEach(text=>this.text({text})));
    return response;
  }
};

try {
  assert.match(await (await call({method:"GET"},"/")).text(),/Zvanje/);
  const preflight=await call({method:"OPTIONS",headers:{Origin:origin,"Access-Control-Request-Method":"POST"}});
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"),origin);
  assert.equal(preflight.headers.get("Access-Control-Allow-Headers"),"Content-Type");
  assert.equal(preflight.headers.get("Access-Control-Allow-Methods"),"POST");
  for (const bad of ["","null",origin+".example.org","https://example.org"]) {
    const denied=await post({url:source},{headers:{...headers,Origin:bad}});
    assert.equal(denied.status,403);
    assert.ok(!denied.headers.has("Access-Control-Allow-Origin"));
  }
  assert.equal((await call({method:"GET",headers})).status,405);
  assert.equal((await call({headers},"/profil?url=ne")).status,404);
  assert.equal((await post({url:source},{headers:{Origin:origin,"Content-Type":"text/plain"}})).status,415);
  assert.equal((await post({url:source},{body:"{"})).status,400);
  assert.equal((await post({url:source+"/"+"a".repeat(4096)})).status,413);
  for (const body of [null,{},[],{url:source,ime:"Nije dopušteno"},{url:3},{url:[source]}])
    assert.equal((await post(body)).status,400);
  for (const url of ["https://127.0.0.1/","https://0x7f000001/","https://[::1]/","https://192.168.1.1/",
    "https://169.254.169.254/","https://localhost/","https://a.internal/","https://a.lan/","https://ime.local/",
    "file:///test","http://faculty.example.org/","https://ime:lozinka@faculty.example.org/",
    "https://faculty.example.org:8443/","https://faculty.example.org\\@test","https://faculty.example.org./"])
    assert.equal((await post({url})).status,400,url);
  assert.equal(requests.length,0);

  for (const location of ["https://127.0.0.1/","//router.local/","http://example.org","https://ime@faculty.example.org"]) {
    const count=requests.length;
    upstream=()=>redirect(location);
    assert.equal((await post({url:source})).status,400);
    assert.equal(requests.length,count+1);
  }
  requests.length=0;
  upstream=()=>redirect("/petlja");
  assert.equal((await post({url:source})).status,502);
  assert.equal(requests.length,4);
  upstream=()=>new Response("Datoteka",{headers:{"Content-Type":"application/pdf"}});
  assert.equal((await post({url:source})).status,415);
  upstream=()=>new Response("Pogreška sa stranice",{status:404});
  const missing=await post({url:source});
  assert.equal(missing.status,502);
  assert.doesNotMatch(await missing.text(),/Pogreška sa stranice/);
  upstream=()=>new Response("kratko",{headers:{"Content-Type":"text/html","Content-Length":"7000000"}});
  assert.equal((await post({url:source})).status,413);
  upstream=()=>html(new Uint8Array(6*1024*1024+1));
  assert.equal((await post({url:source})).status,413);

  requests.length=0;
  upstream=url=>url===source ? redirect("/odjel/iva#1") : html();
  events=(el,text)=>{
    el("title",{},()=>text("Laboratorij"));
    el("meta",{name:"department",content:"Odjel broj tri"});
    el("h1",{},()=>text("Stranica odjela"));
    el("nav",{},()=>el("h1",{},()=>text("Druga Osoba")));
    el("script",{},()=>text("MBZ: 000000"));
    el("div",{hidden:""},()=>text("MBZ: 111111"));
    el("div",{"aria-hidden":"true"},()=>text("MBZ: 222222"));
    el("div",{style:"display: none"},()=>text("MBZ: 333333"));
    el("main",{},()=>{
      el("h1",{},()=>{text("dr. sc. Iva ");el("b",{},()=>text("Primjeri&#","263;"));});
      el("h2",{},()=>text("Laboratorij"));
      el("p",{},()=>text("MBZ: 123456"));
      el("p",{},()=>text("Ustanova: Sveučilište Primjer"));
      el("a",{href:"https://croris.hr/osobe/profil/12345"},()=>text("CroRIS"));
      el("script",{type:"application/ld+json"},()=>text('{"@graph":[{"@type":"Person",','"jobTitle":"Docent"}]}'));
    });
  };
  const shared=Z.profil.izvor;
  globalThis.ZVANJE={profil:{izvor:info=>({...shared(info),html:"Tajno",text:info.text,cookie:"Nije dopušteno"})}};
  const result=await post({url:source+"#fragment"},{headers:{...headers,Cookie:"primjer=1",Authorization:"primjer"}});
  assert.equal(result.status,200);
  assert.deepEqual(await result.json(),{url:"https://faculty.example.org/odjel/iva",profil:{
    ime:"Iva Primjerić",titula:"dr. sc.",ustanova:"Sveučilište Primjer",jedinica:"Odjel broj tri",
    sadasnje:"docent",croris:"https://croris.hr/osobe/profil/12345",mbz:"123456"
  }});
  assert.equal(result.headers.get("Cache-Control"),"no-store");
  assert.equal(requests.length,2);
  for (const {options} of requests) {
    assert.equal(options.redirect,"manual");
    assert.equal(options.method,"GET");
    assert.deepEqual(Object.keys(options.headers).sort(),["Accept","User-Agent"]);
    assert.equal(options.body,undefined);
    assert.ok(options.signal);
  }

  globalThis.ZVANJE=Z;
  const legacy="https://www.croris.hr/osobe/profil/resolve/irb/crosbi/123";
  events=el=>el("a",{href:"https://bib.irb.hr:8443/pregled/profil/123"});
  for (const [location,expected] of [
    ["/osobe/profil/456","https://www.croris.hr/osobe/profil/456"],
    ["https://other.example.org/osobe/profil/456",legacy],
    ["https://127.0.0.1/",legacy]
  ]) {
    requests.length=0;
    upstream=url=>url===source?html():redirect(location);
    const response=await post({url:source});
    assert.equal((await response.json()).profil.croris,expected);
    assert.deepEqual(requests.map(x=>x.url),[source,legacy]);
  }

  const ctrl=new AbortController();
  upstream=async (url,opts)=>{
    ctrl.abort();
    opts.signal.throwIfAborted();
  };
  assert.equal((await post({url:source},{signal:ctrl.signal})).status,504);

  // Provjeri i stvarni izlaz za objavu bez Nodeovih modula, sučelja ili spisa.
  const code=bundle();
  assert.doesNotMatch(code,/\brequire\(|\bmodule\.exports|\bBuffer\.|document\.createElement/);
  const {default:built}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
  const lookup=(input,overrides={})=>built.fetch(new Request(service+"/crosbi",{
    method:"POST",headers,body:JSON.stringify(input),...overrides
  }));
  const pre=await built.fetch(new Request(service+"/crosbi",{method:"OPTIONS",headers:{
    Origin:origin,"Access-Control-Request-Method":"POST"
  }}));
  assert.equal(pre.status,204);
  assert.equal(pre.headers.get("Access-Control-Allow-Origin"),origin);
  requests.length=0;
  assert.equal((await call({headers},"/crosbi?osoba=11")).status,404);
  assert.equal((await call({method:"GET",headers},"/crosbi")).status,405);
  const forbidden=await lookup({osoba:11},{headers:{...headers,Origin:"https://other.example.org"}});
  assert.equal(forbidden.status,403);
  assert.ok(!forbidden.headers.has("Access-Control-Allow-Origin"));
  assert.equal((await lookup({osoba:11},{headers:{...headers,"Content-Type":"text/plain"}})).status,415);
  assert.equal((await lookup({osoba:11},{signal:AbortSignal.abort()})).status,504);
  for(const body of [null,{},[],{url:source},{osoba:11,url:source},{osoba:"11"},{osoba:0},{projekt:"11"},{projekt:123,osoba:11},
    {hrcak:"123"},{hrcak:123,osoba:11},{hrcak:123,projekt:123},
    {osoba:2147483648},{osoba:11,publikacija:1.5},{osoba:11,publikacija:"23"},{osoba:11,ime:"Iva"}])
    assert.equal((await lookup(body)).status,400);
  assert.equal(requests.length,0);

  upstream=()=>Response.json({crorisId:11,ime:"Iva",prezime:"Primjerić",email:"Tajno",publikacijaList:[
    {id:23,naslov:"Pokus",godina:2026,extra:"Tajno"},{id:23,naslov:"Pokus",godina:2026}
  ]});
  const list=await lookup({osoba:11},{headers:{...headers,Cookie:"primjer=1",Authorization:"primjer"}});
  assert.equal(list.status,200);
  assert.equal(list.headers.get("Cache-Control"),"no-store");
  assert.equal(list.headers.get("Access-Control-Allow-Origin"),origin);
  assert.deepEqual(await list.json(),{id:11,ime:"Iva Primjerić",radovi:[{id:23,naslov:"Pokus",godina:"2026"}]});
  upstream=()=>Response.json({crosbiId:23,naslov:"Pokus",privatno:"Tajno",poveznice:[
    {url:"https://journal.example.org/pokus"},{url:"https://127.0.0.1/"}
  ],osobeResources:{_embedded:{osobe:[
    {crorisId:11,funkcija:{naziv:"autor"},email:"Tajno"},{crorisId:42,funkcija:{naziv:"urednik"}}
  ]}}},{headers:{"Content-Type":"application/hal+json"}});
  const record=await (await lookup({osoba:11,publikacija:23})).json();
  assert.equal(record.naslov,"Pokus");
  assert.deepEqual(record.poveznice,["https://journal.example.org/pokus"]);
  assert.deepEqual(record.uloge,["autor"]);
  assert.doesNotMatch(JSON.stringify(record),/Tajno/);
  upstream=()=>Response.json({id:123,title:[{naziv:"Pokus",cfLangCode:"hr"}],pocetak:"01.03.2024",
    osobeResources:{ime:"Tajno"}});
  assert.deepEqual(await (await lookup({projekt:123})).json(),{id:123,naslov:"Pokus",akronim:"",pocetak:"01.03.2024",kraj:""});
  const xml="<OAI-PMH/>";
  upstream=()=>new Response(xml,{headers:{"Content-Type":"text/xml; charset=utf-8"}});
  assert.deepEqual(await (await lookup({hrcak:123})).json(),{id:123,xml});
  assert.deepEqual(requests.map(r=>r.url),["https://www.croris.hr/crosbi-api/osoba/11","https://www.croris.hr/crosbi-api/publikacija/23",
    "https://www.croris.hr/projekti-api/projekt/123","https://hrcak.srce.hr/oai/?verb=GetRecord&metadataPrefix=oai_dc&identifier=oai:hrcak.srce.hr:123"]);
  for (const {options} of requests) {
    assert.equal(options.method,"GET");
    assert.equal(options.redirect,"manual");
    assert.equal(options.credentials,"omit");
    assert.deepEqual(Object.keys(options.headers).sort(),["Accept","User-Agent"]);
    assert.equal(options.body,undefined);
  }
  upstream=()=>redirect("https://other.example.org/");
  assert.equal((await lookup({osoba:11})).status,502);
  assert.equal(requests.length,5);
  upstream=()=>new Response("Tajno",{status:429});
  const limited=await lookup({osoba:11});
  assert.equal(limited.status,429);
  assert.equal(limited.headers.get("Retry-After"),"60");
  assert.doesNotMatch(await limited.text(),/Tajno/);
  assert.equal((await lookup({osoba:11})).status,429);
  assert.equal(requests.length,6);
  console.log("Mrežni čitač · prošli su provjera adresa, ograničenja, izdvajanje polja profila te dohvat radova i projekata iz CroRIS-a.");
} finally {
  Object.assign(globalThis,original);
}
