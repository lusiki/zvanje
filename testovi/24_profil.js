/* Izmišljeni profili bez mrežnih zahtjeva. */
"use strict";
const assert = require("node:assert/strict");
const {izvor} = require("../sustav/profil.js").profil;
const procitaj = text => izvor({text});
const cro="https://www.croris.hr/osobe/profil/123";
assert.deepEqual(izvor({url:cro,text:"Ime\nAna\nPrezime\nPrimjer Proba\nTitula ispred imena"}),
  {ime:"Ana Primjer Proba",croris:cro});
assert.equal(procitaj("Ime\nAna\nPrezime\nProba\nIme\nIva\nPrezime\nPrimjer").ime,undefined);

const biografija = "Doc. dr. sc. Žana Školjić zaposlena je na Primjerskome tehničkom sveučilištu. "+
  "Doktorirala je na Sveučilištu u Primjeru. Prije toga radila je na drugoj ustanovi. ".repeat(5);
const kartica = "doc. dr. sc. Žana Školjić\nSveučilišni odjel/Fakultet\nSveučilišni odjel za statistiku";
const stranica = [
  "Skoči na sadržaj", "Glavna navigacija", "Odjeli i fakulteti", "Hrvatski English", "Pretraga", "Žana Školjić",
  biografija, "Kolegiji", ...Array(31).fill("Osnove statistike"), "Projekti",
  "Projekt (voditeljica: izv. prof. dr. sc. Nika Primjer)", kartica, "E-pošta", "primjer@example.org", "Telefon",
  "Publikacije", "CroRIS", "Poveznice", "CroRIS", "Ulica 1", "HR – 31 000 Osijek",
  "IBAN", "Kontakt", "© 2026 | Primjersko tehničko sveučilište", "Povećaj tekst"
].join("\n");
const osoba = {ime:"Žana Školjić",titula:"dr. sc.",sadasnje:"docent"};
const zaposlena = {...osoba,ustanova:"Primjersko tehničko sveučilište"};
const profil = {...zaposlena,jedinica:"Sveučilišni odjel za statistiku",mjesto:"Osijek"};
for (const tekst of [stranica,stranica.replace(/\n/g," "),stranica.replace(/\n/g,"\\\r\n"),
    stranica.normalize("NFD").replace(/ /g,"\u00a0"),stranica.replace(/\n/g,"\r")]) {
  assert.deepEqual(procitaj(tekst),profil);
}
assert.deepEqual(procitaj(biografija),zaposlena);
assert.deepEqual(procitaj("Doc. dr. sc. Žana Školjić\nPrimjersko tehničko sveučilište"),zaposlena);
assert.equal(procitaj(stranica+"\nCroRIS profil: https://www.croris.hr/osobe/00041").croris,"https://www.croris.hr/osobe/00041");
assert.equal(procitaj(stranica+"\nhttps://croris.hr/osobe/2\nhttps://croris.hr/osobe/3").croris,undefined);
const adrese=(...urls)=>izvor({links:urls.map(href=>({href}))}).croris;
const izravna="https://www.croris.hr/osobe/profil/76543";
assert.equal(adrese("https://www.croris.hr/",izravna+"?tab=1"),izravna);
assert.equal(adrese(izravna,izravna+"1"),undefined);
assert.equal(adrese("https://www.bib.irb.hr:8443/pregled/profil/55555"),"https://www.croris.hr/osobe/profil/resolve/irb/crosbi/55555");
assert.equal(adrese("https://www.bib.irb.hr.example.org/pregled/profil/55555","https://www.croris.hr/"),undefined);
assert.equal(adrese("https://www.croris.hr:9090/osobe/profil/12345","https://www.croris.hr/osobe/profil/12345suffix"),undefined);
assert.equal(procitaj("https://www.croris.hr/osobe/profil/76543").croris,izravna);
assert.equal(procitaj("Department of Natural Sciences").jedinica,"Department of Natural Sciences");
assert.equal(izvor({podnaslovi:["Search","Iva Proba"],title:"Iva Proba | Staff",h1:"Staff directory"}).ime,"Iva Proba");
assert.deepEqual(procitaj("Izbornik\n".repeat(90)+kartica),{...osoba,jedinica:profil.jedinica});
assert.deepEqual(procitaj("IZBORNIK\nDoc. dr. sc. Žana Školjić radi na Sveučilištu u Primjeru."),
  {...osoba,ustanova:"Sveučilište u Primjeru"});
assert.deepEqual(procitaj("Izv. prof. dr. sc. Ivan Test je zaposlen na Primjerskom fakultetu."),
  {ime:"Ivan Test",titula:"dr. sc.",sadasnje:"izvanredni",ustanova:"Primjerski fakultet"});
assert.deepEqual(procitaj("Žana Školjić\nDoc. dr. sc. Žana Školjić\nIzv. prof. dr. sc. Nika Primjer"),osoba);
assert.deepEqual(procitaj("Doc. dr. sc. Žana Školjić\nIzv. prof. dr. sc. Nika Primjer"),{});
assert.deepEqual(procitaj("Nastavnici\nGlavna navigacija\nSveučilišni odjel/Fakultet\nE-pošta\nHR-20000 Dubrovnik\nCroRIS"),{});
assert.deepEqual(procitaj("Doc. dr. sc. Ivan Test bio je zaposlen na Sveučilištu u Primjeru.\n© 2026 | Sveučilište u Primjeru"),{});
assert.equal(procitaj(stranica+"\nHR-10000 Zagreb").mjesto,undefined);
assert.equal(procitaj(stranica+"\nUstanova: Druga ustanova").ustanova,"Druga ustanova");
assert.equal(procitaj("Ime i prezime: Iva Proba\nIzvanredna profesorica").sadasnje,"izvanredni");
const uvod = "I'm an Assistant Professor of Linguistics at the Example University in London. My research concerns language.";
const kopija = "Skip to content\nIva Proba\n" + uvod;
const prijedlog = {ime:"Iva Proba", sadasnje:"docent", ustanova:"Example University", mjesto:"London"};
assert.deepEqual(procitaj(kopija),prijedlog);
assert.deepEqual(procitaj(kopija.replace("I'm","I’m").replace(/\n/g,"\r\n")),prijedlog);
assert.deepEqual(procitaj("Žana Školjić\nI am currently an associate professor at the University of New Town."),
  {ime:"Žana Školjić",sadasnje:"izvanredni",ustanova:"University of New Town"});
assert.deepEqual(procitaj(uvod),{});
assert.deepEqual(procitaj("About Me\n"+uvod),{});
assert.deepEqual(procitaj("Iva Proba\nNika Primjer\n"+uvod),{});
assert.deepEqual(procitaj(kopija+"\nNika Primjer\n"+uvod),{});
assert.deepEqual(izvor({text:kopija,jsonld:[{"@type":"Person",name:"Nika Primjer"},{"@type":"Person",name:"Iva Proba"}]}),{});
assert.deepEqual(izvor({text:kopija,h1:"Nika Primjer"}),{ime:"Nika Primjer"});
assert.deepEqual(izvor({text:kopija,jsonld:[{"@type":"Person",name:"Iva Proba",jobTitle:"Full Professor",
  worksFor:{name:"Sveučilište Primjer"}}]}),{ime:"Iva Proba",sadasnje:"redoviti",ustanova:"Sveučilište Primjer"});
for (const pocetak of ["I was","I would be","I hope to become","If I am","I am no longer","I used to be"]) {
  assert.deepEqual(procitaj(kopija.replace("I'm",pocetak)),{});
}
assert.deepEqual(procitaj(kopija.replace("an Assistant","a former Assistant")),{});
assert.deepEqual(procitaj(kopija.replace("in London.","until 2018.")),{});
assert.deepEqual(izvor({text:stranica,jsonld:[{"@type":"Person",name:"Nika Primjer",jobTitle:"Full Professor",
  worksFor:{name:"Sveučilište Primjer",address:{addressLocality:"Pula"}}}]}).sadasnje,"redoviti");
console.log("Uvoz profila · biografija, kartica, odjel, sjedište, višeznačni podaci i odabir osobe · prošlo");
