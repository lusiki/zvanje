/* Izmišljeni popis više obrana u jednoj ispravi. */
"use strict";
const assert=require("node:assert/strict");
const T=require("./pomocno.js");
const A=require("../sustav/opci-analiza.js");
const U=require("../sustav/mentorstva-uvoz.js");
const D=require("../sustav/datoteke.js");

const ime="Ana Proba";
const prvi=["Ivan Uzorak, Institut Primjer • 13. 3. 2025.",
  "Istraživanje tržišta • završni rad.",
  "Ana Proba • Mentorica • Datum obrane 2025-03-13",
  "Repozitorij • primjer1"].join("\n");
const drugi=["Žana Nova, Fakultet Primjer • 13. 3. 2025.",
  "Dug naslov o učincima razvoja\nželjeznice na trgovinu • diplomski rad.",
  "Ana Proba • Komentorica / sumentorica • Datum obrane 2025-03-13",
  "Izvor • primjer2"].join("\n");
const tekst="Popis od 14. travnja 2025.\n"+prvi+"\nNova stranica\n"+drugi;
const obrane=A.obrane({tekst,ime});
assert.equal(obrane.length,2);
assert.deepEqual(obrane.map(r=>r.isjecak),[prvi,drugi]);
assert.deepEqual(obrane.map(r=>r.student),["Ivan Uzorak","Žana Nova"]);
assert.deepEqual(obrane.map(r=>r.ustanova),["Institut Primjer","Fakultet Primjer"]);
assert.equal(obrane[1].naslov,"Dug naslov o učincima razvoja željeznice na trgovinu");
assert.deepEqual(obrane.map(r=>r.uloga),["mentor","komentor"]);
assert.deepEqual(obrane.map(r=>r.vrsta),["završni rad","diplomski rad"]);
assert.ok(obrane.every(r=>r.datum==="2025-03-13"));
assert.match(U.opis(obrane),/mentorstvo za 1 rad i komentorstvo za 1 rad/);
assert.match(U.opis(obrane),/1 završni rad i 1 diplomski rad/);
for (const ime of ["","Ivo Drugi"]) assert.ok(A.obrane({tekst,ime}).every(r=>!r.uloga));
assert.equal(A.obrane({tekst:prvi.replace("2025-03-13","2025-03-14"),ime})[0].datum,undefined);
assert.equal(A.obrane({tekst:prvi.replace("Datum obrane","Planirani datum obrane"),ime}).length,0);
assert.deepEqual(A.obrane({tekst:"Potrebne su tri obrane do 15. 7. 2026.",ime}),[]);

const zapis="Student: Dino Primjer\nNaslov rada: Promjene tečaja\nVrsta rada: diplomski rad\nDatum obrane: 2. 4. 2024.\nMentorica: Ana Proba";
const dva=A.obrane({tekst:zapis+"\n"+zapis.replace("Dino","Ena").replace("Mentorica","Komentorica"),ime});
assert.deepEqual(dva.map(r=>[r.student,r.uloga]),[["Dino Primjer","mentor"],["Ena Primjer","komentor"]]);

const stari={uid:"z0",student:"Ivan Uzorak",datum:"2025-03-13",naslov:"Ručno dopunjen naslov",dokazi:[]};
const predmet=T.predmet({mentorstva:[stari],doprinosi:[]});
const izvor={id:"z1",naziv:"Primjer.txt",prilog:"izvor-1",sha256:"1".repeat(64),izvor_potvrde:"z2"};
const pot={id:"z2",naziv:"Potvrda.pdf",prilog:"potvrda-1",vrsta:"application/pdf",sha256:"2".repeat(64),potvrda:{
  verzija:1,potvrdjeno:true,oznaka:"A1",rezim:"redovni",potpun:false,vrsta:"datoteka",naslov:izvor.naziv,url:"",
  izvor_id:izvor.id,sha256:izvor.sha256,dohvaceno:"2026-02-01",potvrdjeno_u:"2026-02-02",isjecak:tekst,obrazlozenje:U.opis(obrane)}};
const dokazi=[izvor,pot];
const kopija=structuredClone(predmet);
const novi=U.izmjene(predmet,[...obrane,obrane[1]],dokazi);
assert.deepEqual(predmet,kopija);
assert.equal(novi.mentorstva.length,2);
assert.equal(novi.mentorstva[0],stari);
assert.equal(novi.mentorstva[1].dokazi[0].prilog,izvor.prilog);
assert.ok(!novi.mentorstva[1].dokazi[0].izvor_potvrde);
assert.equal(izvor.izvor_potvrde,pot.id);
assert.throws(()=>U.izmjene(predmet,obrane,[izvor]),/izvornikom/);
const dop={oznaka:"A1",skupina:"A",rezim:"redovni",stanje:"za_potvrdu",ubrojen:true,dokazi};
const rezultat={...predmet,...novi,doprinosi:[dop]};
assert.deepEqual(T.M.provjeriPredmet(rezultat,T.pravila,T.DANAS),[]);
assert.equal(new Set(D.priloziPredmeta(rezultat).map(d=>d.id)).size,2);
assert.equal(U.izmjene(rezultat,obrane,dokazi).mentorstva.length,2);
const svi=U.izmjene({mentorstva:[]},obrane,dokazi).mentorstva;
assert.equal(new Set(svi.map(r=>r.uid)).size,2);
assert.equal(new Set(svi.map(r=>r.dokazi[0].id)).size,2);
assert.equal(new Set(svi.map(r=>r.dokazi[0].prilog)).size,1);
const dugi=Array.from({length:32},(_,i)=>({isjecak:"Primjer "+i+" · "+"a".repeat(300)}));
const {isjecak:izvadak,skraceno}=U.izvadci(dugi);
assert.ok(skraceno);
assert.ok(izvadak.length<=8192 && izvadak.includes("Primjer 31 · ") && izvadak.endsWith("[…]"));
assert.deepEqual(U.izvadci(obrane),{isjecak:obrane.map(r=>r.isjecak).join("\n[…]\n"),skraceno:false});
console.log("Uvoz mentorstava · datumi, uloge, izvatci, duplikati i zajednički izvor · prošlo");
