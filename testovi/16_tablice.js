/* Izmišljeni primjeri potvrda i anketa. Pokretanje bez OCR-a i osobnih isprava. */
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const T = require("./pomocno.js");
global.window = {ZVANJE:{}};
require(path.join(T.KORIJEN,"sustav/tablice.js"));
const {procitaj} = window.ZVANJE.tablice;
const ime = "Pristupnica Primjer";
const sati = text => procitaj(text,ime,"11");
const ankete = text => procitaj(text,ime,"12");

const dvije = [
  "P O T V R D A",
  "kojom potvrđujemo da je doc. dr. sc. "+ime+" izvodila nastavu na Fakultetu oglednih znanosti",
  "u akademskim godinama kako slijedi",
  "Akademska godina | Naziv kolegija | Norma sati | Radni sati",
  "2013./2014. | Tehnike prikazivanja podataka 12,5 34",
  "Lo | Uvod u modeliranje | 9 23",
  "složenih procesa",
  "2014./2015. Tehnike prikazivanja podataka 18.5 | 40",
  "UKUPNO: 40 norma sati / 97 radnih sati"
].join("\n");

const jedna = [
  "Potvrda kojom se potvrđuje da je dr. sc. "+ime+" održala u svojstvu",
  "suradnice na Oglednom fakultetu nastavu, i to kako slijedi",
  "Održani",
  "Ak. god. STUDIJ SEMESTAR KOLEGIJI radni sati",
  "2015./.2016. Prijediplomski studij 2,3,4 Teorija igara 24,5",
  "2016./2017. Diplomski studij 1 Igre 2 17",
  "Potvrda se izdaje na zahtjev pristupnice."
].join("\n");

const anketa = [
  "Ogledno sveučilište",
  "Studentsko vrednovanje rada nastavnika na kolegiju",
  "Anketni list za procjenu nastavnika (V4)",
  ime,
  "Teorija igara - seminar",
  "Zimski semestar ak. godine 2015./2016.",
  "Nastavna grupa: TG1",
  "Broj studenata koji su sudjelovali u anketi: 9",
  "Tablica 2",
  "M sd D N",
  "9. Drugo pitanje 4.00 0.00 4 9",
  "10. Koju biste opću ocjenu dali ovom nastavniku/nastavnici u cjelini? 4.20 0.40 4 5",
  "Tablica 3b",
  "10. Koju biste opću ocjenu dali ovom nastavniku/nastavnici u cjelini? 0% 0% 0% 80% 20%"
].join("\n");

T.provjera("Datum zahtjeva ispred izdavatelja i zasebne izvedbe s istim nazivom",()=>{
  const predlozak = [
    "Na zahtjev (broj 1) od 3. veljače 2024. godine, Ogledno sveučilište izdaje sljedeću",
    "Potvrdu da je doc. dr. sc. "+ime+", nastavnica, sudjelovala u izvođenju nastave",
    "u trajanju od sveukupno 83.5 radnih sati iz sljedećih kolegija",
    "1. u akademskoj godini 2021./2022. (ukupno 40 radnih sati)",
    "• Metode, ukupno: 20 radnih sati", "• Metode, ukupno: 20 radnih sati",
    "2. u akademskoj godini 2022./2023. (ukupno 43.5 radnih sati)",
    "• Analiza mjerenja, ukupno: 43.5 radnih sati"
  ].join("\n");
  const rows=sati(predlozak);
  assert.deepEqual(rows.map(x=>x.row.radni_sati),[20,20,43.5]);
  assert.ok(rows.every(x=>x.row.ustanova==="Ogledno sveučilište"));
  assert.deepEqual(sati(predlozak.replace("ukupno 40","ukupno 39")),[]);
  assert.deepEqual(sati(predlozak.replace(ime,"Druga Osoba")),[]);
});
T.provjera("Dvije vrste sati, višeredni kolegij i promjena godine",()=>{
  const rows = sati(dvije);
  assert.equal(rows.length,3);
  assert.ok(rows.every(x=>x.type==="nastava" && x.ocr && x.check!==false));
  assert.deepEqual(rows[1].row,{ustanova:"Fakultet oglednih znanosti",godina:"2013./2014.",
    kolegij:"Uvod u modeliranje složenih procesa",norma_sati:9,radni_sati:23});
  assert.equal(rows[2].row.godina,"2014./2015.");
  assert.equal(rows[2].row.norma_sati,18.5);
  assert.equal(rows[0].row.norma_sati,12.5);
});
T.provjera("Mrlja ispred godine ne premješta kolegije u prethodnu godinu",()=>{
  for (const mrlja of ["B 2014./2015. Tehnike","Lo | 2014./2015. Tehnike","B 2014./2015. | Tehnike","a b 2014./2015. Tehnike"]) {
    const rows = sati(dvije.replace("2014./2015. Tehnike",mrlja));
    assert.equal(rows.length,3,mrlja);
    assert.equal(rows[1].row.godina,"2013./2014.",mrlja);
    assert.equal(rows[2].row.godina,"2014./2015.",mrlja);
    assert.equal(rows[2].row.kolegij,"Tehnike prikazivanja podataka",mrlja);
  }
});
T.provjera("Velika slova ispred naziva miču se samo kad isti naziv bez njih postoji u drugom retku",()=>{
  const mrlja = sati(dvije.replace("2014./2015. Tehnike","2014./2015. NR Tehnike"));
  assert.equal(mrlja.length,3);
  assert.equal(mrlja[2].row.kolegij,"Tehnike prikazivanja podataka");
  const kratica = sati(dvije.replace(/Tehnike prikazivanja/g,"IT Tehnike prikazivanja"));
  assert.deepEqual(kratica.map(x=>x.row.kolegij).filter(k=>k.startsWith("IT ")).length,2);
  const jedina = sati(dvije.replace("2014./2015. Tehnike prikazivanja podataka","2014./2015. EU Uvod u gospodarstvo"));
  assert.equal(jedina[2].row.kolegij,"EU Uvod u gospodarstvo");
});
T.provjera("Za uvoz su potrebna oba odgovarajuća zbroja",()=>{
  for (const bad of [dvije.replace("12,5","12,6"),dvije.replace("97","96"),
    dvije.split("UKUPNO")[0],dvije.replace("2014./2015","2014./2017"),
    dvije.replace("2014./2015","2014./XXXX")]) assert.deepEqual(sati(bad),[]);
});
T.provjera("Točka tisućica u zbroju, decimalni zarez u retku",()=>{
  const rows = sati(dvije.replace("18.5 | 40","1018,5 | 2040").replace("40 norma","1.040 norma").replace("97 radnih","2.097 radnih"));
  assert.equal(rows[2].row.norma_sati,1018.5);
  assert.equal(rows[2].row.radni_sati,2040);
});
T.provjera("Više potvrda u istom tekstu nije jedna tablica",()=>{
  assert.deepEqual(sati(dvije+"\n"+jedna),[]);
  assert.deepEqual(sati(jedna+"\n"+dvije),[]);
});
T.provjera("Nulti ispis i plan nastave ne daju prijedlog izvedenih sati",()=>{
  assert.deepEqual(sati("Izvještaj o realiziranoj nastavi\nIzvođač: "+ime+"\n2016./2017. Igre 0 0"),[]);
  assert.deepEqual(sati(dvije.replace("izvodila","planirala")),[]);
  assert.deepEqual(sati(jedna.replace("24,5","0").replace("17\nPotvrda","0\nPotvrda")),[]);
});
T.provjera("Bez kontrolnog zbroja obvezna je pojedinačna provjera radnih sati",()=>{
  const rows = sati(jedna);
  assert.equal(rows.length,2);
  assert.equal(rows[0].row.ustanova,"Ogledni fakultet");
  assert.ok(rows.every(x=>x.check===false && x.row.norma_sati===null));
  assert.deepEqual(rows.map(x=>[x.row.kolegij,x.row.radni_sati]),[["Teorija igara",24.5],["Igre 2",17]]);
  assert.deepEqual(sati(jedna.replace("radni sati","kontaktni sati")),[]);
});
T.provjera("Ime nositelja i odabrana stavka moraju odgovarati ispravi",()=>{
  for (const [text,slot] of [[dvije,"11"],[jedna,"11"],[anketa,"12"]]) {
    assert.deepEqual(procitaj(text+"\nDruga Pristupnica","Druga Pristupnica",slot),[]);
    assert.deepEqual(procitaj(text,ime,slot==="12"?"11":"12"),[]);
  }
});
T.provjera("Ocjena B10 i broj odgovora iz istog retka, odvojene nastavne grupe",()=>{
  const rows = ankete(anketa+"\n"+anketa.replace("TG1","TG2"));
  assert.equal(rows.length,2);
  assert.deepEqual(rows[0].row,{ustanova:"Ogledno sveučilište",semestar:"zimski 2015./2016.",
    kolegij:"Teorija igara",oblik:"seminar (grupa TG1)",studij:"",ocjena:4.2,odgovora:5});
  assert.notEqual(rows[1].row.oblik,rows[0].row.oblik);
});
T.provjera("Bez odgovora ocjena ostaje prazna",()=>{
  const empty = anketa.replace("4.20 0.40 4 5","— — — 0");
  const none = anketa.replace("anketi: 9","anketi: 0").split("Tablica 2")[0];
  for (const text of [empty,none]) {
    const [{row}] = ankete(text);
    assert.equal(row.ocjena,null);
    assert.equal(row.odgovora,0);
  }
});
T.provjera("Manjkav decimalni zapis zahtijeva izričitu provjeru",()=>{
  const [item] = ankete(anketa.replace("4.20","420"));
  assert.equal(item.row.ocjena,4.2);
  assert.equal(item.check,false);
  assert.match(item.note,/420/);
});
T.provjera("Provjera zaokružene sredine s obzirom na broj odgovora",()=>{
  assert.equal(ankete(anketa.replace("4.20 0.40 4 5","4.25 0.40 4 5"))[0].check,false);
  assert.equal(ankete(anketa.replace("4.20 0.40 4 5","4.33 0.47 4 3"))[0].check,true);
});
T.provjera("Neispravan ili izostavljen B10 ne zamjenjuje se drugim rezultatima",()=>{
  for (const bad of [anketa.replace("4.20","5.20"),anketa.replace("anketi: 9","anketi: 3"),
    anketa.replace("M sd D N","N sd D M"),anketa.replace("4.20 0.40 4 5","— — — 5"),
    anketa.replace("4.20 0.40 4 5",""),anketa.split("10. Koju")[0]]) assert.deepEqual(ankete(bad),[]);
});
if (!T.sazetak("Tablice nastave i anketa")) process.exitCode = 1;
