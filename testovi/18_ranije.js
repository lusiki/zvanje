/* Izmišljeno izvješće. Primjena prolazi isti model kao ručni unos. */
"use strict";
const assert=require("node:assert/strict");
const T=require("./pomocno.js");
const R=require(require("path").join(T.KORIJEN,"sustav/ranije-izvjesce.js"));
const danas="2026-12-22", datum="2022-03-15";
const doc=[
  "Datum izbora na radno mjesto: 15. 3. 2022.",
  "Oznaka | Rad i godina | Kategorija | Bodovi",
  "S1 | Model hrvatske trgovine, 2021 | a1 Q2 | 1,50",
  "S2 | Studentski proračuni | a2 | izostavljen",
  "S3 | Fiskalne politike | a₃ | 0.75",
  "Autori\tNaslov rada\tGodina\tSkupina\tOsnovica\tPriznato\tDOI",
  "Ivana Primjer\tRast zaposlenosti\t2020\ta2\t3\t1,25\t10.1234/primjer",
  "Ukupno a1: 1,50 a2: 1,25 a3: 0,75"
].join("\n");
const report=R.procitaj(doc);
assert.equal(report.datum.datum,datum);
assert.deepEqual(report.zbroj.vrijednosti,{a1:1.5,a2:1.25,a3:0.75});
assert.deepEqual(report.radovi.map(r=>[r.naslov,r.skupina,r.bodovi]),[
  ["Model hrvatske trgovine","a1",1.5],["Fiskalne politike","a3",0.75],["Rast zaposlenosti","a2",1.25]
]);
assert.equal(report.radovi[0].godina,2021);
assert.equal(report.radovi[2].doi,"10.1234/primjer");
assert.equal(report.radovi[2].autori,"Ivana Primjer");
assert.equal(report.radovi[2].godina,2020);
assert.ok(report.radovi[2].navod.includes("Rast zaposlenosti"));
const prose=R.procitaj([
  "Rad „Model ponude“ vrednovan je u skupini a1 s 1,50 bodova.",
  "S2. Analiza zaposlenosti – a2 – 0.75 bodova.",
  "Naziv rada: Uvoz kave", "Skupina: a2","Priznato: 1,25 bodova.",
  "Izabrana je na radno mjesto docentice dana 3. 2. 2020.",
  "Datum izbora: 3. 1. 2025."
].join("\n"));
assert.deepEqual(prose.radovi.map(r=>r.naslov),["Model ponude","Analiza zaposlenosti","Uvoz kave"]);
assert.equal(prose.datum,null);
assert.equal(prose.razlicitiDatumi,true);
const labeled=R.procitaj([
  "2.2. Radovi u skupini a1", "1. Tržište nafte, 2021 – 2 boda", "2. Tržište zlata – 1,25 bodova",
  "Napomena", "3. Rad iz druge skupine – 0,25 bodova",
  "Skupina\tPriznati bodovi", "a1\t3,25", "a2\t0", "a3\t0"
].join("\n"));
assert.deepEqual(labeled.radovi.map(r=>r.naslov),["Tržište nafte","Tržište zlata"]);
assert.deepEqual(labeled.zbroj.vrijednosti,{a1:3.25,a2:0,a3:0});
assert.ok(labeled.radovi[0].navod.startsWith("2.2. Radovi u skupini a1"));
for (const ignored of ["Skupina a1 2,00","Potrebno je najmanje 3 boda iz skupine a1.",
  "Ukupno priznato 5,00 bodova.","Rad „Novi naslov“ nije bodovan u skupini a1 s 2 boda.",
  "Rad primjera a2 -1,5 bodova", "Prag A1 10", "Radovi iz skupine a2 1,25 bodova",
  "Učinak prodaje a1 od 2 boda sveden je na 1 bod."]) {
  assert.deepEqual(R.procitaj(ignored).radovi,[],ignored);
}
const p=T.predmet({postupak:{sadasnje:"docent",odabrani_put:"visi_redovni",datum_posljednjeg_izbora:null,prethodni_izbori:[]},
  radovi:[], raniji_bodovi:{a1:null,a2:null,a3:null,glavni_autor:null,stanje:"otvoreno"}});
p.raniji_radovi=[];
const before=JSON.stringify(p);
const {radovi}=report;
const transfer={radovi,datum,prenesi:true,izvor:"Odluka 2022.pdf"};
const onlyRows=R.pripremi(p,{radovi},danas);
assert.equal(onlyRows.raniji_bodovi.a1,null);
assert.equal(onlyRows.raniji_radovi.length,3);
for (const bad of [{radovi:[]},{...transfer,datum:null},{...transfer,datum:"2030-01-01"},
  {radovi:[radovi[0],radovi[0]]},{radovi:[{...radovi[1],bodovi:"-3"}]},
  {radovi:[{...radovi[1],skupina:"a4"}]}, {radovi,datum,zbroj:{a1:0,a2:1.25,a3:0.75}}]) {
  assert.throws(()=>R.pripremi(p,bad,danas));
}
assert.equal(JSON.stringify(p),before);
const updated={...p,...R.pripremi(p,transfer,danas)};
assert.equal(updated.raniji_bodovi.a1,1.5);
assert.equal(updated.raniji_bodovi.stanje,"za_potvrdu");
assert.equal(updated.raniji_bodovi.glavni_autor,null);
assert.equal(updated.postupak.datum_posljednjeg_izbora,datum);
assert.equal(T.M.bodoviRanijihRadova(updated.raniji_radovi).ukupno,3.5);
assert.deepEqual(T.M.provjeriPredmet(updated,T.pravila,danas),[]);
assert.throws(()=>R.pripremi(updated,{radovi},danas),/već je/);
assert.throws(()=>R.pripremi(updated,{radovi:[],zbroj:report.zbroj.vrijednosti},danas),/već postoje/);
const match={...p,radovi:[{oznaka:"R1",naslov:"Model hrvatske TRGOVINE.",ubrojen:true}]};
assert.throws(()=>R.pripremi(match,transfer,danas),/postoji/);
const confirmed=R.pripremi(match,{...transfer,potvrdiPodudaranje:true},danas);
assert.equal(confirmed.raniji_radovi[0].oznaka,"R2");
assert.equal(confirmed.radovi[0].ranije_bodovan,true);
assert.equal(confirmed.radovi[0].ubrojen,false);
assert.ok(R.podudaranje({doi:"https://doi.org/10.1234/PRIMJER"},updated.raniji_radovi));
assert.equal(R.podudaranje({naslov:"Drugi rad"},updated.raniji_radovi),null);
const paper={naslov:"Zeleni porezi u Europi",godina:2020,doi:"10.1234/green",oznaka:"N1",autori:["Ana Primjer"]};
const newer={...paper,godina:2021,doi:"10.1234/new",oznaka:"N2"};
assert.equal(R.podudaranje({naslov:paper.naslov},[paper,newer]),null);
assert.equal(R.podudaranje({naslov:paper.naslov,godina:2021},[paper,newer]),newer);
assert.equal(R.podudaranje({naslov:paper.naslov,doi:newer.doi},[paper]),null);
assert.equal(R.podudaranje({naslov:paper.naslov,doi:newer.doi},[paper,newer]),newer);
const prior=R.procitaj("Datum posljednjeg izbora: 12/12/2021\n1. Zeleni porezi\nu Europi a1 2 boda",[paper]);
assert.equal(prior.datum.datum,"2021-12-12");
assert.equal(prior.radovi.length,1);
assert.equal(prior.radovi[0].naslov,paper.naslov);
assert.equal(prior.radovi[0].bodovi,2);
assert.equal(prior.radovi[0].skupina,"a1");
assert.equal(prior.radovi[0].doi,paper.doi);
assert.equal(prior.radovi[0].autori,"Ana Primjer");
assert.equal(prior.radovi[0].navod,"1. Zeleni porezi u Europi a1 2 boda");
const incomplete=R.procitaj("Radovi u skupini a2\n1. Zeleni porezi u Europi",[paper]);
assert.equal(incomplete.radovi.length,1);
assert.equal(incomplete.radovi[0].skupina,"a2");
assert.equal(incomplete.radovi[0].bodovi,undefined);
assert.equal(R.procitaj("Izvješće\nZeleni porezi u Europi nisu bodovani",[paper]).radovi.length,0);
assert.equal(R.procitaj("Izvješće\n10.1234/GREEN\nSkupina a3",[paper]).radovi[0].naslov,paper.naslov);
assert.throws(()=>R.pripremi({...p,radovi:[paper,newer]},{
  radovi:[{naslov:paper.naslov,skupina:"a2",bodovi:1}],potvrdiPodudaranje:true},danas),/Više radova/);
console.log("Uvoz ranijih radova · tablice, odluka, navodi, provjera, prijenos i duplikati · prošlo");
