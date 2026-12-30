/* Izmišljene potvrde. Prijedlozi za jednu ispravu, bez promjene godišnjih normi. */
"use strict";
const assert=require("node:assert/strict");
const {analiziraj}=require("../sustav/opci-analiza.js");
const katalog=[{kljuc:"nastava",naziv:"Nastava"}];
function procitaj(tekst) {
  const rezultat=analiziraj({tekst,ime:"Ana Primjer",katalog,datumIzbora:"2016-03-01"});
  assert.ok(tekst.includes(rezultat.isjecak) && rezultat.isjecak.length<=1400);
  return rezultat;
}
const potvrda=[
  "Potvrđujemo da je Ana Primjer izvodila nastavu",
  "Akademska | Kolegij | Norma sati | Radni sati",
  "godina",
  "2015./2016. Kolegij o valu 17,5 48",
  ...Array(8).fill("Vježbe | 10 20"),
  "2016./2017. Drugi kolegij 17 42",
  "UKUPNO: 114,5 norma sati / 250 radnih sati"
].join("\n");
const a=procitaj(potvrda);
assert.equal(a.alternative[0].kljuc,"nastava");
assert.deepEqual(a.polja,{norma_sati:114.5,radni_sati:250,razdoblje:"2015./2016. – 2016./2017."});
assert.ok(a.isjecak.includes("2015./2016.") && a.isjecak.includes("250 radnih sati"));
assert.ok(a.provjeriti.some(t=>t.includes("nakon posljednjeg izbora")));
assert.deepEqual(procitaj("Ukupno 1.230,50 norma-sati / 2.891 radnih sati").polja,{norma_sati:1230.5,radni_sati:2891});
assert.deepEqual(procitaj("2015/16. SVEUKUPNO: Radni sati: 50 | Norma sati: 20,5").polja,
  {norma_sati:20.5,radni_sati:50,razdoblje:"2015./2016."});
assert.deepEqual(procitaj("Ukupno 40 radnih sati").polja,{radni_sati:40});
assert.deepEqual(procitaj("UKUPNO 65 norma-sati").polja,{norma_sati:65});
assert.deepEqual(procitaj("Ukupno 30 norma sati / 70 radnih sati. Kumulativno 2 godišnje norme.").polja,
  {norma_sati:30,radni_sati:70,normi_kumulativno:2});
assert.deepEqual(procitaj("2014./2015.\n2018./2019.\nUkupno 56 radnih sati").polja,
  {radni_sati:56,razdoblje:"2014./2015., 2018./2019."});
assert.deepEqual(procitaj("2014./2016. Ukupno 56 radnih sati").polja,{radni_sati:56});
assert.deepEqual(procitaj("2014./2015.\n"+"Kolegij\n".repeat(220)+"2015./2016.\nUkupno 56 radnih sati").polja,
  {radni_sati:56});
assert.deepEqual(procitaj("Ukupno 44 radnih sati\nUkupno 8 radnih sati\nSveukupno 52 radna sata").polja,
  {radni_sati:52});
for (const tekst of [
  "Ukupno 80 sati nastave", "Ukupno -50 norma sati", "Ukupno 52 kontaktna sata",
  "Planirano ukupno 200 radnih sati", "Nije održano ukupno 15 norma sati",
  "Ukupno 25 norma sati / 36 norma sati", potvrda+"\n"+potvrda,
  "Norma sati  |  Radni sati\n20 36\nUKUPNO 20 36"
]) assert.deepEqual(procitaj(tekst).polja,{},tekst.slice(0,40));
console.log("Satnica · razdoblje, izričiti zbrojevi, odvojene jedinice i nejasne isprave · prošlo");
