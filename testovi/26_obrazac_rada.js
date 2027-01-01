/* Izmišljeni podaci, bez dohvaćanja izvora. */
const assert=require("node:assert/strict");
const O=require("../sustav/obrazac-rada.js"), U=require("../sustav/uvoz.js"), M=require("../sustav/motor.js");
const polja=U.izCrossrefa({message:{
  title:["Fiktivna studija"],"container-title":["Pokus"],type:"journal-article",
  published:{"date-parts":[[2024]]},volume:7,issue:2,page:"41-55",language:"en",
  ISSN:["1111-2222","1234-567X","1111-2222","nepoznato"],publisher:"Probna naklada",DOI:"10.0000/studija",
  abstract:"Izmišljeni opis."
}}).polja;
const {doi,naslov,casopis,godina,obrazac}=polja;
const r={...polja,prijedlog_obrasca:{...obrazac,doi,naslov,casopis,godina},prikaz:{doprinos_pristupnika:"Moj tekst."}};
const prije=structuredClone(r),p=O.prijedlozi(r);
assert.deepEqual(r,prije);
assert.deepEqual(p,{issn:"1111-2222 / 1234-567X",izdavac:"Probna naklada",broj_godina:"7(2), 2024",
  stranice:"41–55",jezik:"Engleski",vrsta_rada:"Članak",dokaz:"Zapis rada · DOI 10.0000/studija",opis:"Sažetak rada. Izmišljeni opis."});
assert.ok(M.uskladjenostPrikaza({...r,prikaz:p}).uskladjeno);
for(const izmjena of [{broj_godina:"7(3), 2024"},{broj_godina:"8(2), 2024"},{stranice:"41–56"}])
  assert.ok(M.uskladjenostPrikaza({...r,prikaz:{...p,...izmjena}}).razlike.includes("izdanje"));
assert.deepEqual(O.prijedlozi({...r,prikaz:p}),{});
assert.equal(O.prijedlozi({...r,prikaz:{issn:"Moj ISSN"}}).issn,undefined);
assert.equal(O.prijedlozi({...r,prikaz:{opis:"Moj opis"}}).opis,undefined);
assert.equal(O.prijedlozi({...r,casopis:"Druga publikacija"}).issn,undefined);
assert.equal(O.prijedlozi({...r,doi:"10.0000/drugi"}).izdavac,undefined);
assert.equal(O.prijedlozi({...r,godina:2022}).broj_godina,undefined);
assert.equal(O.prijedlozi({...r,status_objave:"prihvacen"}).stranice,undefined);
assert.equal(O.prijedlozi({...r,hrvatski:true}).jezik,"Hrvatski");
assert.deepEqual(O.prijedlozi({svezak_kljuc:"978-1-0000-0000-2"}),{isbn:"978-1-0000-0000-2"});
assert.deepEqual(O.prijedlozi({svezak_kljuc:"Radna oznaka",hrvatski:false,samostalni:true,glavni_autor:true,
  crosbi:{jezik_naslova:"Engleski",discipline:"Područje"}}),{});
assert.deepEqual(O.prijedlozi({izdanje:"Pokus, 7 (2024), 2; 41–55.",casopis,godina}),{broj_godina:"7 (2024), 2",stranice:"41–55"});
const meta={citation_title:"Provjera",citation_issn:"1234-567X",citation_isbn:"978-1-0000-0000-2",citation_publisher:"Probni izdavač",citation_language:"fr"};
assert.deepEqual(U.izStranice({meta:k=>meta[k]?[meta[k]]:[]}).obrazac,
  {issn:"1234-567X",isbn:"978-1-0000-0000-2",izdavac:"Probni izdavač",jezik:"fr"});
const tekst=U.izTeksta("Naslov: Pokus\nISSN 1111-2222\ne-ISSN 1111-222X\nIzdavač: Probna naklada\nSažetak\nTekst.\nLiteratura\nISBN 9781000000002");
assert.deepEqual(tekst.obrazac,{issn:"1111-2222 / 1111-222X",izdavac:"Probna naklada"});
assert.doesNotMatch(O.prikaz({...r,sazetak:"</p><img src=test>",prikaz:{opis:"</textarea><img src=test>"}},{}),/<img/);
const odabrano={...r,credit:["formal-analysis","methodology"]};
assert.equal(O.credit(r).match(/data-or-uloga=/g).length,14);
assert.doesNotMatch(O.credit(r),/ checked|Koju ste analizu/);
assert.match(O.credit(odabrano),/Koju ste analizu/);
assert.deepEqual(O.prijedlozi(odabrano),p);
for(const credit of ["methodology",["methodology","methodology"],["__proto__"],[null],["<img>"]])
  assert.equal(O.valjaneUloge({credit}),false);
console.log("Obrazac rada · provjera podataka, izvora, praznih polja i usklađenosti · prošlo");
