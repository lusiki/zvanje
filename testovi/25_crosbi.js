"use strict";
const assert=require("node:assert/strict");
const cb=require("../sustav/crosbi").crosbi;
const M=require("../sustav/motor");
for(const v of ["123","https://www.croris.hr/osobe/profil/123?lang=en","https://croris.hr/crosbi/searchByContext/2/00123#top"]) {
  assert.equal(cb.osoba(v),123);
}
for(const v of ["",0,-1,"2147483648","https://croris.hr.example.org/osobe/profil/123",
  "https://www.croris.hr/osobe/profil/resolve/irb/crosbi/123","https://bib.irb.hr/pregled/profil/123"]) {
  assert.equal(cb.osoba(v),null);
}
const item={id:9,naslov:"Primjer članka",autori:"Proba, Ana; Primjer, Ivo",uloge:["Autor"],
  godina:"2023",casopis:"Časopis",volumen:"3",svescic:"4",pocetnaStranica:"22",zavrsnaStranica:"41",
  vrsta:"Rad u časopisu",tip:"Izvorni znanstveni rad",status:"Objavljeno",doi:"https://doi.org/10.0000/proba",
  sazetak:"Sažetak",indeksi:["Scopus"]};
const r=cb.prijedlog(item);
assert.deepEqual(r.autori,["Ana Proba","Ivo Primjer"]);
assert.equal(r.broj_autora,2);
assert.equal(r.izdanje,"Časopis, 3 (4) 2023, str. 22–41");
assert.equal(r.vrsta,"clanak");
assert.equal(r.status_objave,"objavljen");
assert.equal(r.doi,"10.0000/proba");
assert.equal(r.recenziran,null);
assert.equal(r.ranije_bodovan,null);
assert.equal(r.crosbi.autor,true);
assert.equal(r.crosbi.indeksi,"Scopus");
assert.equal(r.wos_scopus,undefined);
const linked=cb.prijedlog({...item,poveznice:["javascript:void(0)","https://publisher.example.org/work"]});
assert.equal(linked.url,"https://publisher.example.org/work");
assert.equal(cb.postojeci(linked,[{url:linked.url}]),undefined);
assert.equal(cb.postojeci(linked,[{url:r.url}]).url,r.url);
assert.equal(M.prihvatljivost({...r,skupina:"a1",ubrojen:true},{}).moze,false);
for(const old of [{crosbi:{id:9}},{url:r.url},{doi:"10.0000/PROBA"},{naslov:r.naslov,godina:r.godina}])
  assert.equal(cb.postojeci(r,[old]),old);
assert.equal(cb.postojeci(r,[{naslov:r.naslov,godina:2022}]),undefined);
const other=cb.prijedlog({...item,vrsta:"Rad u zborniku",tip:"Sažetak",uloge:["Urednik"],status:"Neobjavljeno"});
assert.equal(other.crosbi.autor,false);
assert.equal(other.status_objave,"u_postupku");
assert.equal(other.vrsta,"ostalo");
other.crosbi.ceka=false;
assert.equal(M.prihvatljivost({...other,skupina:"a2"},{}).moze,false);
assert.equal(cb.prijedlog({...item,vrsta:"Poglavlje u knjizi"}).vrsta,"poglavlje");
assert.equal(cb.prijedlog({...item,status:"Prihvaćeno za objavljivanje"}).status_objave,"prihvacen");
console.log("CroRIS · profil, podaci o radovima, podudaranja i provjera prije bodovanja · prošlo");
