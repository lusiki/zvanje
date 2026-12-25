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
// Popis članaka po skupinama bez pojedinačnih bodova. Broj članaka, broj
// sveska i stranice nisu bodovi. Izlaganja iz idućeg odjeljka izostavi.
const catalogue=[
  "Ukupno su objavljena 2 rada u kategoriji a1 i 1 u kategoriji a2.",
  "a) Znanstveni radovi a1",
  "• Primjer, I. (2021): „Ponuda i potražnja", "u turizmu“. Primjer časopisa, 8(2).",
  '• Uzorak, A. (2018) "The firm investment strategy in the energy sector".', "Fictional Journal, 9 (4).",
  "b) Znanstveni radovi", "a₂",
  "● Uzorak, A.; Primjer, I.(2017). „Zeleni porezi – od grada do regije“. Grad, 23, 102-115.",
  "4. Ispunjenost uvjeta", "• Primjer, I. (2016). „Izlaganje u drugom odjeljku“."
].join("\n");
const citations=R.procitaj(catalogue);
assert.deepEqual(citations.radovi.map(r=>[r.naslov,r.skupina,r.godina,r.bodovi]),[
  ["Ponuda i potražnja u turizmu","a1",2021,undefined],
  ["The firm investment strategy in the energy sector","a1",2018,undefined],
  ["Zeleni porezi – od grada do regije","a2",2017,undefined]
]);
assert.equal(citations.zbroj,null);
assert.equal(citations.radovi[0].autori,"Primjer, I.");
assert.equal(citations.radovi[0].izvor,"Primjer časopisa, 8(2).");
assert.ok(citations.radovi[1].navod.startsWith("a) Znanstveni radovi a1"));
const record={godina:2018,naslov:"The firm’s investment strategy in the energy sector",doi:"10.1234/energy"};
const linked=R.procitaj(catalogue,[record,{naslov:"Izlaganje u drugom odjeljku",godina:2016}]).radovi;
assert.equal(linked.length,3);
assert.equal(linked[1].doi,record.doi);
assert.equal(R.procitaj(catalogue,[{...record,godina:2019}]).radovi[1].doi,"");
assert.equal(R.procitaj(catalogue,[record,{...record,doi:"10.1234/other"}]).radovi[1].doi,"");
const scanned=R.procitaj("a) Znanstveni radovi aI\n1. Primjer, I. (2019): „Vrijed¬\nnost zlata“. List 3.\nb) Radovi u kategoriji a 3\n2. Cijena bakra – 0,25 bodova");
assert.deepEqual(scanned.radovi.map(r=>[r.naslov,r.skupina,r.bodovi]),[
  ["Vrijednost zlata","a1",undefined],["Cijena bakra","a3",0.25]
]);
const categories=R.procitaj("Naslov rada | Kategorija\nCijena srebra | a3\nNaslov | Skupina | Priznato\nCijena zlata | a2 | 0");
assert.deepEqual(categories.radovi.map(r=>[r.skupina,r.bodovi]),[["a3",undefined],["a2",0]]);
const punctuation=R.procitaj("a) Znanstveni radovi al\n+ Uzorak, I. (2020): ,,Cijene nekretnina u gradovima“. Časopis, 7(2).");
assert.equal(punctuation.radovi[0].naslov,"Cijene nekretnina u gradovima");
assert.equal(punctuation.radovi[0].autori,"Uzorak, I.");
assert.equal(punctuation.radovi[0].izvor,"Časopis, 7(2).");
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
const noPoints={...radovi[1],bodovi:""};
const listOnly={radovi:[radovi[0],noPoints],datum,izvor:"Popis.txt"};
const savedList=R.pripremi(p,listOnly,danas);
assert.deepEqual(savedList.raniji_radovi.map(r=>r.bodovi),[1.5,null]);
assert.equal(savedList.raniji_radovi[1].skupina,"a3");
assert.equal(T.M.bodoviRanijihRadova(savedList.raniji_radovi),null);
assert.deepEqual(savedList.raniji_bodovi,p.raniji_bodovi);
assert.deepEqual(T.M.provjeriPredmet({...p,...savedList},T.pravila,danas),[]);
assert.throws(()=>R.pripremi(p,{...listOnly,prenesi:true},danas),/pojedinačni bodovi/);
assert.throws(()=>R.pripremi(p,{...listOnly,zbroj:{a1:0,a2:0,a3:1}},danas),/iznos za a1/);
assert.equal(R.pripremi(p,{...listOnly,zbroj:{a1:1.5,a2:0,a3:1}},danas).raniji_bodovi.a3,1);
assert.equal(R.pripremi(p,{radovi:[{...noPoints,bodovi:"0"}]},danas).raniji_radovi[0].bodovi,0);
assert.throws(()=>R.pripremi(p,{radovi:[{...noPoints,bodovi:"1,2.3"}]},danas),/kao broj/);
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
const excludedMatch={...match,radovi:[{...match.radovi[0],izvan_vrednovanja:true}]};
assert.throws(()=>R.pripremi(excludedMatch,transfer,danas),/postoji/);
const kept=R.pripremi(excludedMatch,{...transfer,potvrdiPodudaranje:true},danas);
assert.deepEqual(kept.radovi[0],{...excludedMatch.radovi[0],ranije_bodovan:true,ubrojen:false});
assert.deepEqual(kept.raniji_radovi,confirmed.raniji_radovi);
assert.deepEqual(kept.raniji_bodovi,confirmed.raniji_bodovi);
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
// Prijedlog se računa po trenutačno odabranim pravilima, odvojeno od povijesnog iznosa.
const B=require(require("path").join(T.KORIJEN,"sustav/raniji-bodovi.js"));
const {redovni,prijelazni}=T.pravila.rezimi;
const d={skupina:"a1",vrsta:"clanak",broj_autora:4};
assert.equal(B.procijeni(d,redovni).bodovi,1);
assert.equal(B.procijeni(d,redovni).procjena_bodova.donja,true);
assert.equal(B.procijeni(d,redovni).procjena_bodova.kvartil,null);
assert.equal(B.procijeni({...d,kvartil:"Q1"},redovni).bodovi,2.5);
assert.equal(B.procijeni({...d,kvartil:"Q1"},prijelazni).bodovi,1);
assert.equal(B.procijeni({...d,vrsta:"knjiga"},redovni).bodovi,3);
assert.equal(B.procijeni({...d,vrsta:"poglavlje"},redovni).procjena_bodova.donja,false);
assert.equal(B.procijeni({...d,skupina:"a2"},redovni).bodovi,0.75);
assert.equal(B.procijeni({...d,skupina:"a3"},redovni).bodovi,0.5);
assert.equal(B.procijeni({...d,broj_autora:7},redovni).bodovi,1/7);
assert.equal(B.procijeni({...d,broj_autora:null},redovni).bodovi,null);
assert.equal(B.procijeni({...d,vrsta:"ostalo"},redovni).bodovi,null);
assert.equal(B.procijeni({...d,ispravak:"0"},redovni).bodovi,0);
assert.equal(B.procijeni({...d,ispravak:"-1"},redovni).bodovi,null);
const work={...p,postupak:{...p.postupak,datum_posljednjeg_izbora:datum},
  raniji_radovi:[{oznaka:"R1",naslov:paper.naslov,godina:paper.godina,skupina:"a1",bodovi:null,ubrojen:true},
  {oznaka:"R2",naslov:"Službeno priznat iznos",skupina:"a2",bodovi:0.35,ubrojen:true}],
  radovi:[{...paper,broj_autora:2,vrsta:"clanak",ranije_bodovan:true,ubrojen:false}]};
const original=JSON.stringify(work);
const items=B.prijedlozi(work,redovni);
assert.equal(items[0].bodovi,1);
assert.equal(items[1].bodovi,0.35);
assert.equal(B.podaci({...work.raniji_radovi[0],navod:"a1 Q2"},work).kvartil,"Q2");
assert.equal(B.podaci({...work.raniji_radovi[0],navod:"a1 Q1 ili Q2"},work).kvartil,null);
const approved=new Map([[0,{...items[0].d,ispravak:"1,25"}],[1,d]]);
const partial=new Map([[0,{...items[0].d,skupina:"a2",vrsta:"",broj_autora:5}]]);
const draft=B.pripremi(work,redovni,partial,false,true);
assert.equal(draft.raniji_radovi[0].bodovi,null);
assert.equal(draft.raniji_radovi[0].skupina,"a2");
assert.equal(draft.raniji_radovi[0].procjena_bodova.broj_autora,5);
assert.throws(()=>B.pripremi(work,redovni,partial,true,true),/svih/);
const onlyList=B.pripremi(work,redovni,approved,false,true);
assert.equal(onlyList.raniji_bodovi,undefined);
assert.equal(onlyList.raniji_radovi[0].bodovi,1.25);
assert.equal(onlyList.raniji_radovi[0].procjena_bodova.prilagodjeno,true);
assert.deepEqual(onlyList.raniji_radovi[1],work.raniji_radovi[1]);
const career=B.pripremi(work,redovni,approved,true,true);
assert.equal(career.raniji_bodovi.a1,1.25);
assert.equal(career.raniji_bodovi.a2,0.35);
assert.equal(career.raniji_bodovi.stanje,"za_potvrdu");
assert.equal(career.raniji_bodovi.izracun_iz_popisa,true);
assert.equal(career.raniji_bodovi.datum_izbora,datum);
const double={...work,radovi:[{...work.radovi[0],ranije_bodovan:false,ubrojen:true}]};
assert.throws(()=>B.pripremi(double,redovni,approved,true,true),/novi zbroj/);
const earlier="2021-01-15";
const split={...work,postupak:{...work.postupak,datum_znanstvenog_izbora:earlier,
  prethodni_izbori:[{datum},{datum:earlier}]},
  raniji_radovi:work.raniji_radovi.map(r=>({...r,godina:2018}))};
assert.throws(()=>B.pripremi(split,redovni,approved,true,true),/datuma/);
split.raniji_bodovi={...work.raniji_bodovi,datum_izbora:earlier};
assert.equal(B.pripremi(split,redovni,approved,true,true).raniji_bodovi.datum_izbora,earlier);
const corrected={...work,...career,raniji_radovi:[{...career.raniji_radovi[0],bodovi:2},career.raniji_radovi[1]]};
assert.equal(B.pripremi(corrected,redovni,approved,true,true).raniji_bodovi.a1,1.25);
assert.throws(()=>B.pripremi({...corrected,raniji_bodovi:{...career.raniji_bodovi,stanje:"dokumentirano"}},redovni,approved,true,true),/sačuvan/);
assert.throws(()=>B.pripremi(work,redovni,approved,true,false),/karijernog/);
assert.throws(()=>B.pripremi({...work,raniji_bodovi:{a1:3}},redovni,approved,true,true),/sačuvan/);
assert.throws(()=>B.pripremi({...work,postupak:p.postupak},redovni,approved,true,true),/datum/);
assert.equal(original,JSON.stringify(work));
console.log("Uvoz ranijih radova · tablice, izračun, ispravke, prijenos i duplikati · prošlo");
