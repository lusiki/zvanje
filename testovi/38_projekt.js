/* Izmišljeni javni zapis projekta. Uloga se dokazuje zasebno. */
"use strict";
const assert=require("node:assert/strict");
const P=require("../sustav/projekt");
const tumacenje=require("../sustav/tumacenje-projekta");
const url="https://www.croris.hr/projekti/projekt/123";
for(const u of ["123"," 123 ",url,url+"/",url+"?lang=hr#sadrzaj","croris.hr/projekti/projekt/123"]) assert.equal(P.broj(u),123);
for(const u of [null,1,"", "0","-4","001","2147483648","1e4","12.5","123?lang=hr",
  "https://example.org/projekti/projekt/123","http://www.croris.hr/projekti/projekt/123",
  "https://www.croris.hr/osobe/123","https://ime@croris.hr/projekti/projekt/123",url+"/dokument"]) assert.equal(P.broj(u),null);
const zapis={id:123,naslov:"Primjer istraživanja",akronim:"PRIM",pocetak:"01.03.2024",kraj:"31.12.2025",osoba:"Tajno"};
const z=P.izvor(123,zapis);
assert.equal(z.url,url);
assert.equal(z.vrsta,"web");
assert.equal(z.tekst,"Naziv projekta: Primjer istraživanja\nAkronim: PRIM\nPočetak provedbe projekta: 1. 3. 2024.\nKraj provedbe projekta: 31. 12. 2025.");
const nacrt=tumacenje(z.tekst);
assert.match(nacrt.formulacija,/Primjer istraživanja/);
assert.match(nacrt.formulacija,/1\. 3\. 2024\. – 31\. 12\. 2025\./);
assert.doesNotMatch(nacrt.formulacija,/voditelj|prijav|Tajno/);
assert.doesNotMatch(JSON.stringify(z),/Tajno/);
assert.throws(()=>P.izvor(12,zapis));
assert.throws(()=>P.izvor(123,{id:123,naslov:" "}));
assert.equal(P.izvor(123,{id:123,naslov:"Rad",pocetak:"29.02.2023"}).tekst,"Naziv projekta: Rad");
console.log("CroRIS projekt · prošle su provjere poveznice, razdoblja i odvajanja uloge od zapisa projekta.");
