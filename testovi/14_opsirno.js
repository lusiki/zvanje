/* Opširni prikaz i zasebna evidencija isprava. Svi unosi su izmišljeni. */
"use strict";
const path = require("node:path");
const assert = require("node:assert/strict");
const T = require("./pomocno.js");
const O = require(path.join(T.KORIJEN,"sustav/odbor.js"));
const Zip = require(path.join(T.KORIJEN,"sustav/jszip.min.js"));

async function read(data) {
  const zip = await Zip.loadAsync(data,{checkCRC32:true});
  const xml = await zip.file("word/document.xml").async("string");
  assert.ok(!/\b(NaN|Infinity|undefined)\b|\[object Object\]/.test(xml),"Nepotpun podatak u Wordu.");
  const text = xml.replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
  return {xml,text};
}
const has = (text,...args)=>args.forEach(a=>assert.ok(text.includes(a),"Nedostaje „"+a+"“."));
const lacks = (text,...args)=>args.forEach(a=>assert.ok(!text.includes(a),"Višak „"+a+"“."));
const portion = (text,start,end)=>{
  const a = text.lastIndexOf(start), b = text.indexOf(end,a+start.length);
  assert.ok(a>=0 && b>a,"Redoslijed odjeljaka "+start+" – "+end);
  return text.slice(a,b);
};
const proof = (naziv,opis)=>({prilog:"primjer_"+naziv,naziv:naziv+".pdf",opis});
const register = [{naziv:"Dokument pokusnog prijenosa",vrsta:"Uvjetna isprava",izdaje:"Ogledni ured",
  temelj:"Interna evidencija primjera",stanje:"Dostavljeno za provjeru",datoteke:"upis.pdf\nprilog.pdf",napomena:"Treba ovjeriti presliku."}];
const expanded = {opsirno:true,evidencija:register};
const draft = {evidencija:register};
const generate = (p,meta)=>readWord(p,T.ocijeni(p),meta);
async function readWord(p,e,meta) {
  const before = JSON.stringify([p,meta]);
  const result = await read(await O.izradiMedjuspremnik(p,e,T.pravila,meta));
  assert.equal(JSON.stringify([p,meta]),before,"Izvoz mijenja podatke.");
  return result;
}
function example() {
  const paper = T.rad({oznaka:"R11",dokazi:[proof("izvadak","Detalj iz potvrde o časopisu.")]});
  paper.prikaz.opsirno = "Širi kontekst istraživanja.\nUsporedba dviju metoda.";
  const unselected = T.rad({oznaka:"R12",ubrojen:false});
  unselected.prikaz.opsirno = "Obrazloženje neuvrštenog rada.";
  const p = T.predmet({radovi:[paper,unselected],doprinosi:[
    {oznaka:"B4",naziv:"Uređivanje časopisa",rezim:"redovni",skupina:"B",ubrojen:true,stanje:"dokumentirano",
      obrazlozenje:"Opis rada u uredništvu.",dokazi:[proof("urednistvo","Podatak iz impresuma.")]},
    {oznaka:"B7",naziv:"Sudjelovanje u odboru",rezim:"redovni",skupina:"B",ubrojen:false,stanje:"otvoreno",
      obrazlozenje:"Privremena tvrdnja izvan zbroja.",dokazi:[proof("skup","Opis privremene potvrde.")]}
  ]});
  p.raniji_radovi = [{oznaka:"R0",naslov:"Rad o cijenama",autori:["A. Primjer"],izvor:"Glasnik za primjer",
    godina:2018,skupina:"a2",bodovi:0.75,ubrojen:true,obrazlozenje:"Ranije utvrđena vrijednost."}];
  const u = p.opci_uvjeti;
  u.nastava.obrazlozenje = "Objašnjenje rasporeda predavanja.";
  u.nastava.radni_sati_po_normi = 100;
  u.nastava.redovi = ["Osnove","Vježbe"].map(kolegij=>({ustanova:"Ogledna škola",godina:"2024./25.",
    kolegij,norma_sati:12,radni_sati:20}));
  u.anketa.redovi = [4.1,4.7].map((ocjena,i)=>({ustanova:"Ogledna škola",semestar:"Ljetni",kolegij:"Predmet "+i,ocjena,odgovora:12}));
  p.odbor = {analize:{znanost:"Granice primjene rezultata.\n"+"Dulji unos. ".repeat(1200)+"Kraj analize.",
    nastava:"Opis dodatne nastave.",doprinosi:"Zaseban osvrt na aktivnosti.",zakljucak:"Radna formulacija mišljenja."},
    stavke:[{id:"5",naziv:"Doktorat",stanje:"za_potvrdu",obrazlozenje:"Sažetak obrane.",
      tekst:"Privatni podsjetnik za provjeru.",dokazi:[proof("obrana","Podatak s obrane.")] }]};
  return p;
}
async function run() {
  const p = example(), standard = await generate(p,draft), report = await generate(p,expanded);
  const manual = await read(await O.rucnoMedjuspremnik(p,expanded));
  const short = await read(await O.rucnoMedjuspremnik(p,draft));
  const {text,xml} = report;
  T.provjera("Analiza se uključuje izričito, u redovnom i ručnom prikazu",()=>{
    for (const result of [report,manual]) has(result.text,"Širi kontekst istraživanja.","Usporedba dviju metoda.",
      "Obrazloženje neuvrštenog rada.","Opis rada u uredništvu.","Privremena tvrdnja izvan zbroja.",
      "Sažetak obrane.","Objašnjenje rasporeda predavanja.","Kraj analize.","Opis dodatne nastave.",
      "Zaseban osvrt na aktivnosti.","Nacrt obrazloženja zaključka za provjeru","Radna formulacija mišljenja.",
      "Podatak s obrane.","Detalj iz potvrde o časopisu.","Ranije utvrđena vrijednost.");
    for (const result of [standard,short]) lacks(result.text,"Širi kontekst istraživanja.","Kraj analize.",
      "Podatak s obrane.","Opis rada u uredništvu.","Sažetak obrane.","Radna formulacija mišljenja.");
    lacks(manual.text,"Priznato u razdoblju","Raspodjela bodova i pragovi","Radni zbroj iznosi");
  });
  T.provjera("Evidencija ostaje na radnom listu u svim inačicama, odvojena od mišljenja",()=>{
    for (const result of [standard,report,manual,short]) {
      const start = result.text.lastIndexOf("RADNI LIST ZA DOPUNE");
      assert.ok(start>0);
      lacks(result.text.slice(0,start),"Dokument pokusnog prijenosa","Privatni podsjetnik za provjeru.");
      has(result.text.slice(start),"Privatni podsjetnik za provjeru.",...Object.values(register[0]).flatMap(v=>v.split("\n")));
    }
  });
  T.provjera("Uvršteni i dodatni kriteriji te odvojena provjera pragova",()=>{
    const put = T.ocijeni(p).odabrani;
    for (const result of [standard,report]) has(result.text,"Radni zbroj iznosi "+T.M.fmt(put.bodovi.radno.ukupno),
      "kumulativni zbroj iznosi "+T.M.fmt(put.uvjet("bodovi_kumulativno").ostvareno_broj));
    has(text,"Sastav kumulativnog zbroja","Provjera razdoblja i bodovanja rada R11","Kriteriji uključeni u radni zbroj",
      "Dodatni i otvoreni kriteriji izvan zbroja","Zapis nije odabran za uključivanje u zbroj.");
    lacks(text,"Provjera razdoblja i bodovanja rada R12");
    has(portion(text,"PRILOG 4.","PRILOG 5."),"Ranije utvrđena vrijednost.","Usporedba ranijih zapisa");
  });
  T.provjera("Sažeci nastave i anketa izvedeni su iz redaka bez promjene predmeta",()=>{
    has(text,"Nastava po ustanovi i akademskoj godini","2 24,00 40,00 0,40",
      "Raspon evidentiranih ocjena po semestrima","2 4,10 4,70 24");
  });
  T.provjera("Kazalo ima poveznice i polja stranica, opis je u odgovarajućem prilogu",()=>{
    has(portion(text,"PRILOG 12.","PRILOG 13."),"Opis privremene potvrde.");
    has(portion(text,"PRILOG 13.","PRILOG 14."),"Podatak iz impresuma.");
    has(portion(text,"PRILOG 16.","PRILOG 17."),"Podatak s obrane.");
    for (let n=5;n<=17;n++) assert.equal(xml.split("PAGEREF prilog_"+n+" ").length-1,2);
    const links = Array.from(xml.matchAll(/w:anchor="([^"]+)"/g),m=>m[1]);
    for (const target of links) has(xml,'w:name="'+target+'"');
  });
  const alternate = T.kopija(p);
  alternate.postupak.odabrani_put = "visi_prijelazni";
  alternate.doprinosi = [7,8,9,11].map(n=>({rezim:"prijelazni",oznaka:"B"+n,naziv:"Kriterij "+n,
    skupina:"B",stanje:"za_potvrdu",ubrojen:true,dokazi:[proof("zapis"+n,"Prilog za kriterij "+n+".")]}));
  const other = await generate(alternate,expanded);
  T.provjera("Dokazi se razvrstavaju prema odabranom režimu",()=>{
    [7,8,9,11].forEach((n,i)=>has(portion(other.text,"PRILOG "+(11+i)+".","PRILOG "+(12+i)+"."),"Prilog za kriterij "+n+"."));
    lacks(other.text,"Podatak iz impresuma.");
  });
  const changed = T.kopija(p);
  changed.radovi[0].prikaz.vrijedi_za = "a2|";
  const old = await generate(changed,expanded);
  T.provjera("Zastarjela proširena analiza ne izlazi kao važeće obrazloženje",()=>{
    has(old.text,"Uskladiti dodatnu analizu");
    lacks(old.text,"Širi kontekst istraživanja.");
  });
  const empty = await read(await O.rucnoMedjuspremnik({},{opsirno:true}));
  T.provjera("Prazan unos ne stvara zamišljene isprave ni odluke",()=>{
    lacks(empty.text,"Evidencija potrebnih i zaprimljenih isprava","Nacrt obrazloženja zaključka","Dostavljeno za provjeru");
  });
  if (!T.sazetak("Opširno izvješće i evidencija isprava")) process.exitCode = 1;
}
run().catch(e=>{console.error(e);process.exitCode=1;});
