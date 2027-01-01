/* Samo izmišljene isprave u memoriji. Bez mreže, preglednika i trajnog spremanja. */
"use strict";
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const D=require("../sustav/datoteke.js"),K=require("../sustav/knjiga.js");
const L=require("../sustav/pdf-lib.min.js"),{obrane}=require("../sustav/opci-analiza.js");
global.window={ZVANJE:{datoteke:D,knjiga:K}};
require("../sustav/tablice.js");
require("../sustav/analiza.js");
require("../sustav/knjiga-ui.js");
const {tablice,analiza,knjigaUI}=window.ZVANJE;
const bytes=s=>new TextEncoder().encode(s);
const hash=b=>crypto.createHash("sha256").update(b).digest("hex");
const id="Ana Primjer",files=new Map();
function source(naziv,data,extra={}){
  const prilog="p"+(files.size+1);
  files.set(prilog,{naziv,podaci:data});
  return {naziv,prilog,id:"v"+prilog,sha256:hash(data),velicina:data.length,...extra};
}
const dohvati=async id=>files.get(id);
async function test(){
  assert.ok(D.provjeri("veći.pdf","application/pdf",52*1024*1024).ok);
  assert.ok(!D.provjeri("prevelik.pdf","application/pdf",64*1024*1024+1).ok);
  const src=await L.PDFDocument.create();
  for(let i=0;i<4;i++){
    const pg=src.addPage([612,792]);pg.drawText("Ogledni izvor "+i);
    pg.setRotation(L.degrees(90*i));
  }
  const doc=source("Isti naziv.pdf",await src.save(),{uloga:"rad"});
  const pub=source("Isti naziv.pdf",bytes("Tekst isprave."),{uloga:"baza"});
  const red=source("Uredništvo.txt",bytes("Ogledno uredništvo, odluka."),{url:"https://example.test/izvor",opis:"Uloga za provjeru."});
  const old=source("Odluka.txt",bytes("Odluka vijeća.")),prior=source("Raniji rad.txt",bytes("Raniji rad."));
  const cit=source("Potvrda.txt",bytes("Citiranost.")),extra=source("Dopuna.txt",bytes("Dopuna."));
  const priv=source("Privatno.txt",bytes("Čuvati u arhivi."),{privatno:true});
  const summary=source("Preslika privatnog.pdf",bytes("Privatna potvrda."),{potvrda:{potvrdjeno:true,sha256:priv.sha256,isjecak:"Privatni navod"}});
  const excluded=source("Popis.txt",bytes("Izvan vrednovanja.")),other=source("Raniji izbor.txt",bytes("Drugi režim."));
  const opci=source("Slika.png",Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64"));
  const p={pristupnik:{ime:id,ustanova:"Ogledno sveučilište"},dorade:[{tekst:"Interna napomena"}],postupak:{prethodni_izbori:[{datum:"2020-03-01",dokazi:[old]}]},
    radovi:[{oznaka:"N1",dokazi:[doc,pub]},{oznaka:"N2",izvan_vrednovanja:true,dokazi:[excluded]}],
    raniji_radovi:[{oznaka:"S1",dokazi:[prior]}],citiranost:[{baza:"Baza",dokazi:[cit]}],
    dopune:[{broj:11,dokazi:[extra]}],odbor:{stavke:[{id:"16",dokazi:[doc]}]},
    evidencija:{urednistvo:{dokazi:[red],biljeska:"Privatno"}},opci_uvjeti:{doktorat:{dokazi:[opci]}},
    doprinosi:[{oznaka:"B4",rezim:"redovni",ostvareno:"Ručno uneseni opis",dokazi:[red,priv,summary]},
      {oznaka:"A3",rezim:"redovni",dokazi:[{...doc,uloga:"",id:"v93"}]},
      {oznaka:"B7",rezim:"prijelazni",dokazi:[other]}]};
  const all=D.priloziPredmeta(p);
  assert.deepEqual(new Set(all.map(x=>x.id)),new Set(files.keys()),"Arhiva uključuje sve izvorne veze.");
  const m=K.manifest(p,{rezim:"redovni"});
  assert.equal(m.length,8);
  assert.deepEqual(K.nadji(m,doc).prilozi,[17,10]);
  assert.deepEqual(K.nadji(m,doc).oznake,["N1","A3"]);
  assert.deepEqual(K.nadji(m,pub).prilozi,[6]);
  assert.deepEqual(K.nadji(m,red).prilozi,[13]);
  assert.equal(K.nadji(m,other),null);
  assert.equal(K.nadji(m,priv),null);
  assert.equal(K.nadji(m,summary),null);
  assert.equal(K.nadji(m,excluded),null);
  assert.ok(m.every(x=>!K.raspon(x)));
  const clone=K.zaDijeljenje(p);
  assert.equal(clone.radovi.length,1);assert.equal(p.radovi.length,2);
  assert.equal(clone.dorade,undefined);assert.equal(clone.evidencija.urednistvo.biljeska,undefined);
  assert.equal(clone.doprinosi[0].ostvareno,p.doprinosi[0].ostvareno);
  assert.equal(clone.doprinosi[0].dokazi.length,1);
  const before=JSON.stringify(p), steps=[];
  const book=await K.izradi(p,{dohvati,rezim:"redovni",progress:s=>steps.push(s)});
  assert.equal(JSON.stringify(p),before);assert.ok(steps.length>=m.length);
  assert.equal(book.upozorenja.length,1,"Neispravni PDF ostaje samo u kazalu.");
  assert.equal(K.raspon(K.nadji(book.manifest,pub)),"");
  const sourceRow=K.nadji(book.manifest,doc);
  assert.equal(sourceRow.kraj-sourceRow.pocetak,3);
  assert.equal(book.stranice,book.manifest.at(-1).kraj);
  const result=await L.PDFDocument.load(book.bytes);
  assert.equal(result.getPageCount(),book.stranice);
  assert.ok(result.catalog.get(L.PDFName.of("Outlines")));
  assert.ok(result.getPage(1).node.Annots()?.size());
  const back=result.getPage(sourceRow.pocetak-1).node.Annots();
  const target=result.context.lookup(back.get(0)).get(L.PDFName.of("Dest")).get(0);
  assert.equal(target,result.getPage(1).ref);
  assert.equal(result.getPage(sourceRow.pocetak).getRotation().angle,90);
  assert.equal(result.getPage(sourceRow.pocetak).getHeight(),792);
  assert.ok(result.getPage(sourceRow.pocetak).getWidth()>612);
  const fake={doprinosi:[{oznaka:"A3",dokazi:[
    source("Ponuda.docx",bytes("Ručna provjera.")),{naziv:"Poveznica",url:"https://example.test/izvor"},
    {naziv:"Izgubljen.pdf",prilog:"nema"},{...old,sha256:"8".repeat(64)}]}]};
  const missing=await K.izradi(fake,{dohvati});
  assert.equal(missing.upozorenja.length,3);assert.ok(missing.manifest.every(e=>!K.raspon(e)));
  const many={dokazi:Array.from({length:39},(_,i)=>source("Odluka "+i+".txt",bytes("Odluka "+i)))};
  const full=await K.izradi({raniji_bodovi:many},{dohvati});
  assert.ok(full.manifest[0].pocetak>3);
  assert.equal(full.manifest.at(-1).kraj,full.stranice);
  for(let i=1;i<39;i++)assert.equal(full.manifest[i].pocetak,full.manifest[i-1].kraj+1);
  assert.ok(analiza.broj({radovi:[{dokazi:[doc]}]})===1);
  assert.ok(analiza.broj({doprinosi:[{oznaka:"A1",dokazi:[priv,doc]}]})===1);
  const html=knjigaUI.prikaz(p,"redovni");
  assert.match(html,/knjiga-pregled/);assert.match(html,/Uredništvo\.txt/);
  let onChange,saves=0;
  global.document={addEventListener:(event,fn)=>{if(event==="change")onChange=fn;},querySelector:()=>null};
  knjigaUI.povezi({get:()=>p,save:()=>saves++});
  const targetEl={dataset:{knjigaPolje:"prilog_broj"},value:"5",closest:()=>({dataset:{knjigaRed:doc.sha256}})};
  onChange({target:targetEl});assert.equal(saves,1);
  assert.deepEqual(K.nadji(K.manifest(p),doc).prilozi,[5]);
  onChange({target:{...targetEl,dataset:{knjigaPolje:"privatno"},checked:true}});
  assert.equal(K.nadji(K.manifest(p),doc),null);
  assert.ok(D.priloziPredmeta(p).some(x=>x.id===doc.prilog));
  for(const s of [" • "," – "," "]){
    const t=["Ivo Cvijet, UN"+s+"7. 3. 2025.","Ogledna tema"+s+"Diplomski rad.",id+s+"Mentor"+s+"datum obrane prema zapisu 2025-03-07"].join("\n");
    const rows=obrane({ime:id,tekst:t});
    assert.equal(rows.length,1);
    assert.equal(rows[0].datum,"2025-03-07");assert.equal(rows[0].uloga,"mentor");
  }
  const uvod="Temeljem zahtjeva (broj 1) Ogledno sveučilište izdaje sljedeću Potvrdu ";
  const survey=uvod+"o institucijskom istraživanju kvalitete nastavnog rada "+id+", docentica. 1. Analiza, sveučilišni diplomski studij Teorija (zimski semestar ak. god. 2024./2025.). Anketu je ispunilo 31,50% studenata, prosječna ocjena nastavnika je 4,71.";
  const row=tablice.procitaj(survey,id,"12")[0].row;
  assert.equal(row.odaziv,31.5);assert.equal(row.ocjena,4.71);assert.equal(row.odgovora,null);
  const teaching=uvod+"da je "+id+", sudjelovala u izvođenju nastave u trajanju od sveukupno 25 radnih sati iz sljedećih kolegija u akademskoj godini 2024./2025. (ukupno 25 radnih sati) o Sveučilišni diplomski studij Teorija • Analiza, ukupno: 25 radnih sati";
  assert.equal(tablice.procitaj(teaching,id,"11")[0].row.studij,"Sveučilišni diplomski studij Teorija");
  console.log("Knjiga dokaza, privatnost, poveznice, preslike i prijenos podataka · prošlo");
}
test().catch(err=>{console.error(err);process.exitCode=1;});
