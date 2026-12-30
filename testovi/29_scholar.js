"use strict";
const assert=require("node:assert/strict");
const {crosbi:cb}=require("../sustav/crosbi");
const M=require("../sustav/motor");

const csv='\uFEFF"Authors","Title","Publication","Volume","Number","Pages","Year","Publisher"\r\n'+
  '"Proba, Ana; Primjer, Ivo; ","Rast, ""pad"" i\r\noporavak","Časopis",3,2,11-23,2024,"Primjer d.o.o."\r\n'+
  '\r\n"Proba, Ana","Drugi rad",,,,,,\r\n'+
  ',"Treći rad",,,,,nepoznato,';
const [rad,drugi,treci]=cb.scholar(csv);
assert.deepEqual(rad.autori,["Ana Proba","Ivo Primjer"]);
assert.equal(rad.broj_autora,2);
assert.equal(rad.naslov,'Rast, "pad" i oporavak');
assert.equal(rad.izdanje,"Časopis, 3 (2) 2024, str. 11-23");
assert.equal(rad.prikaz.izdavac,"Primjer d.o.o.");
assert.equal(rad.crosbi.izvor,"Google Scholar");
assert.equal(rad.prikaz.dokaz,undefined);
assert.equal(rad.crosbi.id,undefined);
assert.equal(rad.url,undefined);
assert.equal(rad.crosbi.ceka,true);
assert.equal(rad.crosbi.autor,false);
assert.equal(rad.status_objave,null);
assert.equal(rad.recenziran,null);
assert.equal(rad.ranije_bodovan,null);
assert.equal(rad.wos_scopus,undefined);
assert.equal(M.prihvatljivost({...rad,skupina:"a1",ubrojen:true},{}).moze,false);
assert.equal(cb.sljedeci([rad,drugi]),rad);
assert.equal(drugi.broj_autora,1);
assert.equal(drugi.godina,null);
assert.equal(treci.godina,null);
assert.equal(treci.broj_autora,null);

const [isti]=cb.scholar('Godina;Naslov;Autori;DOI\n2024;"Rast, pad i oporavak";"Proba, Ana; Primjer, Ivo";https://doi.org/10.0000/proba');
assert.equal(isti.doi,"10.0000/proba");
assert.equal(cb.postojeci(isti,[rad]),rad);
assert.equal(cb.postojeci(drugi,[rad]),undefined);
const postojeci=cb.prijedlog({id:9,naslov:isti.naslov,godina:2024});
assert.equal(cb.postojeci(rad,[postojeci]),postojeci);
assert.equal(cb.postojeci(postojeci,[rad]),rad);
assert.equal(cb.postojeci(rad,[{naslov:isti.naslov,godina:2023}]),undefined);
const izvan={naslov:"Drukčiji naslov",doi:"10.0000/PROBA",izvan_vrednovanja:true};
assert.equal(cb.postojeci(isti,[izvan]),izvan);

assert.throws(()=>cb.scholar("ime,opis\n1,2"),/Authors i Title/);
assert.throws(()=>cb.scholar("Authors,Title\n"),/zaglavlje/);
assert.throws(()=>cb.scholar("Authors,Title\nAutor,"),/Nedostaje naslov/);
for(const unos of ['"Primjer, Ana","Rad','"Primjer"n,Rad','Ana,Rad,2024']) {
  assert.throws(()=>cb.scholar("Authors,Title\n"+unos),/Redak 2/);
}
assert.throws(()=>cb.scholar("Authors,Title\n\uFFFD,Rad"),/UTF-8/);
assert.throws(()=>cb.scholar("Authors,Title\n"+"Ana,Rad\n".repeat(1001)),/1 000/);
console.log("Google Scholar · CSV, nacrti bez bodova i podudaranja s drugim izvorima · prošlo");
