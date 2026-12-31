/* Izmišljeni primjeri. Tumačenje ne donosi odluku o projektu ni o ulozi osobe. */
"use strict";
const assert = require("node:assert/strict");
const protumaci = require("../sustav/tumacenje-projekta");

for (const tekst of [
  null, "", "Ana Primjer bila je na skupu.", "Projektna nastava u ljetnom semestru.",
  "»kompetitivni razvojno-stručni projekt« je projekt kojem je cilj izgradnja laboratorija na javnom pozivu.",
  "Kriterij prijavljivanja projekata traži dvije pozitivno ocijenjene prijave.",
  "Ana vodi projekt „Magla”, a Ivan vodi projekt „Kiša”.",
  "Recenzentica projekta „Ušće” ocijenila je prijavu.", "Naziv projekta: A1\nNaziv projekta: A2"
]) assert.equal(protumaci(tekst),null);

const odluka = protumaci("Za projekt „Kuća valova” doc. dr. sc. Ana Primjer, imenuje se voditeljicom istraživačkog tima Sveučilišta. Razdoblje provedbe projekta je od 1. rujna 2028. do 1. rujna 2030.");
assert.match(odluka.formulacija,/Ana Primjer vodi istraživački tim na projektu „Kuća valova”/);
assert.match(odluka.formulacija,/1\. rujna 2028\. – 1\. rujna 2030\./);
assert.doesNotMatch(odluka.formulacija,/vodi projekt|pozitivno|financir/i);
assert.match(odluka.tumacenje,/glavnog istraživača/);
assert.match(odluka.tumacenje,/redovni B11.*dvije pozitivno ocijenjene prijave/);

const stranica = [
  "Naziv projekta: Sustav mjerenja razine mora", "Skraćenica: VAL",
  "Nositelj projekta: Marina Pokus d.o.o.", "Partneri: Sveučilište Primjer",
  "Naziv poziva: Primijenjeno istraživanje", "Izvor financiranja: EFRR",
  "Početak provedbe projekta: siječanj 2030.", "Kraj provedbe projekta: prosinac 2031.",
  "Ukupna vrijednost projekta: 10.200,50 EUR", "Voditeljica projekta: doc. dr. sc. Ema Pokus"
];
for (const sep of ["\n"," "]) {
  const {formulacija,tumacenje} = protumaci(stranica.join(sep));
  assert.match(formulacija,/„Sustav mjerenja razine mora”/);
  assert.match(formulacija,/Marina Pokus d\.o\.o\./);
  assert.match(formulacija,/doc\. dr\. sc\. Ema Pokus/);
  assert.match(formulacija,/siječanj 2030\. – prosinac 2031\./);
  assert.match(formulacija,/izvor financiranja navodi se EFRR/);
  assert.match(formulacija,/10\.200,50 EUR/);
  assert.match(formulacija,/poziv „Primijenjeno istraživanje”/);
  assert.doesNotMatch(formulacija,/ispunjen|kompetitivn|partneri|skraćenica/i);
  assert.match(tumacenje,/mogući kompetitivni razvojno-stručni projekt/);
  assert.match(tumacenje,/znanstvenim centrom izvrsnosti/);
  assert.match(tumacenje,/anonimnih međunarodnih znanstvenih recenzija/);
}
const kratak = protumaci("Projekt „Pilot” u suradnji s gospodarstvom. Trajanje projekta: 7 mjeseci.");
assert.match(kratak.tumacenje,/kraće je od 12 mjeseci/);
assert.doesNotMatch(kratak.tumacenje,/mogući kompetitivni/);
const fond = protumaci("Naziv projekta: Stare karte\nIzvor financiranja: HRZZ");
assert.match(fond.tumacenje,/t\. 5\..*znanstveno-istraživačkih rezultata/);
assert.doesNotMatch(fond.tumacenje,/anonimnih/);
const negacija = protumaci("Ivan Pokus nije imenovan voditeljem projekta „Mali most”.");
assert.doesNotMatch(negacija.formulacija,/voditelj|vodi/);
assert.match(negacija.tumacenje,/negaciju/);
const uredjen = protumaci("Projekt „Vjetar”\nVoditelj projekta: Ivan Pokus OIB 00000000000\nNositelj projekta: ured@example.invalid");
assert.doesNotMatch(uredjen.formulacija,/00000000000|@/);
assert.equal(protumaci("X".repeat(12000)+" Projekt „Višak”"),null);
const prozor = {};
require("node:vm").runInNewContext(require("node:fs").readFileSync(require.resolve("../sustav/tumacenje-projekta"),"utf8"),{window:prozor});
const preglednik = prozor.ZVANJE.tumacenjeProjekta("Projekt »Gaj« odabran na javnom pozivu. Potpisan je ugovor o dodjeli bespovratnih sredstava.");
assert.match(preglednik.formulacija,/„Gaj”.*javni poziv.*ugovor/);
console.log("Tumačenje projektnih isprava prošlo.");
