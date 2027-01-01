// Učitava isti samostalni paket kao preglednik. Nema podataka iz predmeta ni mreže.
"use strict";
const assert=require("node:assert/strict"),vm=require("node:vm");
const X=require("../sustav/uvoz-izvora.js"),C=require("../sustav/crosbi.js").crosbi;
const {createCrosbi}=require("../server/crosbi.js"), {citatiRadnik}=require("../sustav/citati.min.js");
function citati(format,tekst){
  let parsed;
  const self={postMessage:s=>{parsed=structuredClone(s);}};
  vm.runInNewContext(citatiRadnik,{self});
  self.onmessage({data:{format,tekst}});
  return X.nacrti(parsed,format);
}
const [a]=citati("BibTeX","@article{primjer,author={Proba, Mia and Drugić, Ivan},title={Test s č i ž},year={2021},journal={Publikacija},volume={8},number={2},doi={10.0000/proba},pages={101--108}}");
assert.deepEqual(a.autori,["Mia Proba","Ivan Drugić"]);
assert.equal(a.naslov,"Test s č i ž");
assert.equal(a.godina,2021);
assert.match(a.izdanje,/Publikacija.+101-108/);
const [b]=citati("RIS","TY  - JOUR\nTI  - Pokus\nAU  - Proba, Mia\nDO  - 10.0000/PROBA\nPY  - 2025\nER  - ");
assert.equal(b.godina,2025);
assert.equal(C.postojeci(b,[a]),a);
const csl={type:"book",title:"Pokus",author:[{literal:"Pokusna grupa"},{given:"Matija",family:"Probić"}],
  issued:{"date-parts":[[2025,2,28]]},URL:"javascript:alert(1)",skupina:"a1",ubrojen:true,recenziran:true,DOI:"krivo"};
const [c]=citati("CSL-JSON",JSON.stringify([csl]));
assert.deepEqual(c.autori,["Pokusna grupa","Matija Probić"]);
assert.equal(c.datum_objave,"2025-02-28");
assert.equal(c.url,null);
assert.equal(c.doi,null);
assert.equal(c.skupina,undefined);
assert.equal(c.ubrojen,undefined);
for(const r of [a,b,c]) {
  assert.equal(r.crosbi.ceka,true);
  assert.equal(r.crosbi.autor,false);
  assert.equal(r.recenziran,null);
  assert.equal(r.status_objave,null);
}
for(const xml of ['{"predmet":{}}','[{"type":"book","author":[]}]','null','"https://example.org/"','[]'])
  assert.throws(()=>citati("CSL-JSON",xml));
assert.throws(()=>citati("BibTeX","https://example.org/"));
assert.throws(()=>citati("RIS","https://example.org/"));
assert.throws(()=>X.nacrti({rows:Array(1001).fill(csl)},"CSL-JSON"));
assert.equal(X.hrcakId("https://hrcak.srce.hr/en/123?foo=a#b"),123);
for(const url of ["https://hrcak.srce.hr/file/123","http://hrcak.srce.hr/123","https://hrcak.srce.hr.example.com/123","https://hrcak.srce.hr/clanak/123"])
  assert.equal(X.hrcakId(url),null);
const DOI="10.0000/rad",updated={"date-parts":[[2026,1,1]]};
const raw={DOI,"updated-by":[{DOI:"10.0000/1",type:"correction",updated,source:"publisher"},
  {DOI:"10.0000/2",type:"retraction",updated,source:"retraction-watch"},
  {DOI:"10.0000/2",type:"retraction",updated,source:"publisher"},
  {DOI:"javascript:test",type:"expression_of_concern",updated}]};
const info=X.obavijesti({message:raw},DOI);
assert.equal(info.promjene.length,3);
assert.deepEqual(info.promjene[1].izvori,["Retraction Watch","izdavač"]);
assert.equal(X.obavijesti(raw,"10.0000/krivi"),null);
assert.equal(X.obavijesti({DOI,"updated-by":{}},DOI),null);
assert.equal(X.upozorenje(info,"10.0000/krivi"),"");
const html=X.upozorenje(info,DOI);
for(const t of ["Ispravak","Povlačenje rada","Izražena zabrinutost","https://doi.org/10.0000/2","1. 1. 2026."])assert.ok(html.includes(t),t);
assert.doesNotMatch(html,/javascript:/);
assert.match(X.upozorenje(X.obavijesti({DOI,"update-to":raw["updated-by"]},DOI),DOI),/Podaci mogu biti nepotpuni/);
async function provjeriCitac(){
  const pozivi=[];
  let type="text/xml;charset=UTF-8",xml="<OAI-PMH/>";
  const citaj=createCrosbi({interval:0,request:async(url,opts)=>{
    pozivi.push(url);
    assert.equal(opts.credentials,"omit");
    assert.equal(opts.redirect,"error");
    return new Response(xml,{headers:{"Content-Type":type}});
  }});
  const upit=p=>citaj(p,new AbortController().signal);
  for(const p of [{hrcak:123,osoba:1},{hrcak:"123"},{hrcak:123,projekt:16},{hrcak:123,privatno:true},{hrcak:-3}])
    await assert.rejects(upit(p),{status:400});
  assert.deepEqual(await upit({hrcak:123}),{id:123,xml});
  assert.deepEqual(pozivi,["https://hrcak.srce.hr/oai/?verb=GetRecord&metadataPrefix=oai_dc&identifier=oai:hrcak.srce.hr:123"]);
  xml="<!DOCTYPE proba><x/>";
  await assert.rejects(upit({hrcak:123}),{status:502});
  xml="x".repeat(1024*1024+1);
  await assert.rejects(upit({hrcak:123}),{status:413});
  type="text/html";
  await assert.rejects(upit({hrcak:123}),{status:502});
}
provjeriCitac().then(()=>console.log("Uvozi · Citation.js, Hrčak i obavijesti uz DOI · prošlo"));
