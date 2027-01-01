/* Izmišljeni zapisi za granične slučajeve zbrajanja. Provjere ne spremaju podatke. */
"use strict";
const assert=require("node:assert/strict");
const path=require("node:path");
const T=require("./pomocno.js");
const {M,pravila,DANAS,rad,predmet,ocijeni,provjera}=T;
const modul=ime=>require(path.join(T.KORIJEN,"sustav",ime+".js"));
const P=modul("ploca"), R=modul("recenzije"), I=modul("ranije-izvjesce");
const doprinos=(oznaka,nakon_izbora=false,rezim="redovni")=>({
  rezim,oznaka,skupina:oznaka[0],naziv:"Primjer "+oznaka,stanje:"dokumentirano",ubrojen:true,nakon_izbora,dokazi:[]
});
const put=(p,k="visi_redovni")=>M.ocijeniPut(pravila.putovi[k],p,pravila,DANAS);
const obrana=i=>({student:"Student "+i,naslov:"Tema "+i,vrsta:"završni rad",datum:"2024-07-12",uloga:"mentor"});
const broj=p=>put(p).uvjet("doprinosi").ostvareno_broj;

provjera("A15 je samo za docenta, a prijelazni A6 i A7 samo za viša mjesta",()=>{
  const p=predmet({doprinosi:[doprinos("A15",true),doprinos("A6",true,"prijelazni"),doprinos("A7",true,"prijelazni")]});
  assert.equal(broj(p),0);
  assert.equal(put(p,"visi_prijelazni").uvjet("doprinosi").ostvareno_broj,2);
  assert.match(put(p).doprinosi[0].razlog,/docenta/);
  Object.assign(p.postupak,{sadasnje:"nema",ciljno:"docent",datum_posljednjeg_izbora:null,natjecaj_otvoren:true});
  assert.equal(put(p,"natjecaj").uvjet("doprinosi").ostvareno_broj,1);
  assert.equal(put(p,"natjecaj_prijelazni").uvjet("doprinosi").ostvareno_broj,0);
});
provjera("Ručna tvrdnja treba oznaku razdoblja samo gdje je propisana",()=>{
  for(const [rezim,oznake,ostalo] of [["redovni",["A3","B1","B2","B8","B13"],"B4"],
    ["prijelazni",["A2","A4","A6","A7","A9","B1","B2","B6","B9"],"A3"]]){
    const p=predmet({doprinosi:[...oznake,ostalo].map(k=>doprinos(k,false,rezim))});
    const prije=put(p,"visi_"+rezim);
    assert.equal(prije.uvjet("doprinosi").ostvareno_broj,1);
    assert.equal(prije.uvjet("doprinosi").scenarij,undefined);
    assert.equal(prije.doprinosi[0].ubrojen,false);
    p.doprinosi.forEach(d=>d.nakon_izbora=true);
    assert.equal(put(p,"visi_"+rezim).uvjet("doprinosi").ostvareno_broj,1+oznake.length);
    p.doprinosi[0].nakon_izbora="false";
    assert.ok(M.provjeriPredmet(p,pravila,DANAS).length);
  }
});
provjera("A1 broji različite obrane s valjanom ulogom do presjeka i nakon brisanja posljednje",()=>{
  const p=predmet({doprinosi:[doprinos("A1",true)],mentorstva:[obrana(1),obrana(2),obrana(3)]});
  assert.equal(broj(p),1);
  p.mentorstva[2]={...obrana(1),student:"STUDENT 1",naslov:"Tema 1."};
  p.mentorstva.push({...obrana(4),datum:"2027-01-03"},{...obrana(5),uloga:"član povjerenstva"});
  const pregled=put(p).doprinosi[0].prebrojano;
  assert.deepEqual([pregled.broj,pregled.ponovljeno,pregled.nejasno,pregled.nakon_presjeka],[2,1,1,1]);
  assert.equal(broj(p),0);
  p.mentorstva[2]={...obrana(3),uloga:"komentor"};
  assert.equal(broj(p),1);
  p.postupak.datum_pokretanja="2024-07-11";
  assert.equal(broj(p),0);
  p.postupak.datum_pokretanja=null;
  p.mentorstva.length=0;
  assert.equal(broj(p),0);
  assert.equal(put(p).doprinosi[0].prebrojano.broj,0);
  assert.equal(p.doprinosi[0].stanje,"dokumentirano");
});
provjera("A1 zadržava svih osam obrana, a broji samo sedam kad se jedna izdvoji",()=>{
  const p=predmet({doprinosi:[doprinos("A1"),doprinos("A3",true)],mentorstva:Array.from({length:8},(_,i)=>obrana(i))});
  p.mentorstva[2].izvan_a1=true;
  assert.deepEqual(M.provjeriPredmet(p,pravila,DANAS),[]);
  const a1=put(p).obrane_a1;
  assert.deepEqual([a1.broj,a1.ukupno,a1.izvan_a1],[7,8,1]);
  assert.equal(put(p).doprinosi[0].prebrojano.broj,7);
  assert.equal(a1.redovi[2].ubrojen,false);
  assert.match(a1.redovi[2].razlog,/Izdvojeno/);
  assert.equal(broj(p),2);
  p.mentorstva[2].izvan_a1=false;
  assert.equal(put(p).obrane_a1.broj,8);
  p.mentorstva[2].izvan_a1="ne";
  assert.ok(M.provjeriPredmet(p,pravila,DANAS).length);
});
provjera("B13 i B6 čuvaju godinu ili raspon potvrde i zahtijevaju cijelo razdoblje unutar granica",()=>{
  const sha="a".repeat(64),d=doprinos("B13");
  d.dokazi=[{prilog:"primjer",naziv:"Uredništvo.txt",sha256:sha}];
  const p=predmet({doprinosi:[d,doprinos("B6",false,"prijelazni")],postupak:{datum_pokretanja:"2025-12-01"}});
  const zapisi=[{godina:2023},{od:2023,do:2024},{od:"2022-03-16",do:"2025-12-01"},{datum:"2023-02-05"},{godina:2024},
    {godina:2022},{godina:2025},{od:"2022-03-15",do:"2022-04-04"},{godina:2023,izvori:[]},{godina:2024,vrsta:"poziv"}];
  p.recenzije=zapisi.map((z,i)=>({uid:"u"+i,oznaka:"R"+i,casopis:"Izmišljeni list",vrsta:"potvrda",izvori:[sha],...z}));
  assert.deepEqual(M.provjeriPredmet(p,pravila,DANAS),[]);
  for(const k of ["visi_redovni","visi_prijelazni","reizbor"]){
    const o=put(p,k), r=o.recenzije;
    assert.equal(r.broj,5);
    assert.equal(r.potvrde,1);
    assert.equal(o.uvjet("doprinosi").ostvareno_broj,1);
    assert.equal(r.redovi[0].datum,null);
    assert.equal(r.redovi[0].datum_tekst,"2023.");
    assert.equal(r.redovi[1].datum_tekst,"2023. – 2024.");
    assert.match(r.redovi[5].opis,/granicu/);
    assert.ok(r.redovi.slice(5).every(x=>!x.ubrojeno));
  }
  p.recenzije[0].nedostupni=[sha];
  assert.equal(broj(p),0);
  p.recenzije[1].do=2021;
  assert.ok(M.provjeriPredmet(p,pravila,DANAS).length);
  p.recenzije[1]={...p.recenzije[0],uid:"z",datum:"2023-03-27"};
  assert.ok(M.provjeriPredmet(p,pravila,DANAS).length);
});
provjera("Unos recenzije razlikuje dan, godinu, raspon i neispravan unos",()=>{
  const citaj=t=>R.procitajRazdoblje(t,x=>M.jeDatum(x)?x:null,M);
  assert.deepEqual(citaj("2024."),{datum:null,godina:2024});
  assert.deepEqual(citaj("2023-2024"),{datum:null,od:2023,do:2024});
  assert.deepEqual(citaj("2024-02-29"),{datum:"2024-02-29"});
  assert.deepEqual(citaj("2024-02-29 – 2024-03-04"),{datum:null,od:"2024-02-29",do:"2024-03-04"});
  for(const t of ["2024 – 2023","2023-02-29","2024–","2024-04-05 – 2024-04-01"])assert.equal(citaj(t),null);
});
provjera("Godina objave nije datum prihvata, a donja granica ostaje radna",()=>{
  const r=rad({oznaka:"X",godina:2024,datum_prihvata:"2021-12-04"}),p=predmet({radovi:[r]});
  assert.equal(put(p).radovi.X.razdoblje,"nakon");
  assert.equal(put(p).radovi.X.priznat,true);
  Object.assign(r,{godina:2022,datum_prihvata:"2022-07-03"});
  assert.equal(put(p).radovi.X.razdoblje_pouzdano,false);
  assert.equal(put(p).uvjet("bodovi_nakon").dokumentirano_broj,0);
  Object.assign(r,{godina:2022,datum_prihvata:"2021-12-04"});
  assert.equal(put(p).radovi.X.razdoblje,"nejasno");
});
provjera("Budući radovi ne ulaze u zbroj. Prihvat do presjeka vrijedi prema vrsti rada",()=>{
  const p=predmet({radovi:[rad({oznaka:"X",godina:2028}),rad({oznaka:"Y",godina:2026,datum_objave:"2026-12-12"}),
    rad({oznaka:"Z",godina:2028,datum_prihvata:"2028-01-03",status_objave:"prihvacen"})]});
  assert.equal(put(p).uvjet("bodovi_nakon").ostvareno_broj,0);
  p.postupak.datum_pokretanja="2028-06-01";
  assert.equal(put(p).uvjet("bodovi_nakon").ostvareno_broj,0);
  p.radovi[0].datum_prihvata="2025-01-23";
  assert.equal(put(p).radovi.X.status_na_presjek,"prihvacen");
  assert.equal(put(p).radovi.X.priznat,true);
  p.radovi[0].vrsta="knjiga";
  assert.equal(put(p).radovi.X.priznat,false);
});
provjera("DOI se boduje samo jednom, uključujući ranije priznate radove",()=>{
  const x={...rad({oznaka:"X",stanje:"za_potvrdu"}),doi:"https://dx.doi.org/10.1234/TEST."};
  const y={...rad({oznaka:"Y"}),doi:"doi:10.1234/test"};
  const p=predmet({radovi:[x,y]});
  assert.equal(put(p).radovi.Y.priznat,true);
  assert.match(put(p).radovi.X.razlog_izvan,/DOI/);
  assert.equal(put(p).uvjet("bodovi_nakon").ostvareno_broj,1);
  y.ubrojen=false;
  assert.equal(put(p).radovi.X.priznat,true);
  p.raniji_radovi=[{oznaka:"S",doi:"10.1234/test",skupina:"a1",bodovi:1,ubrojen:true}];
  assert.equal(put(p).uvjet("bodovi_nakon").ostvareno_broj,0);
  p.raniji_radovi.push({...p.raniji_radovi[0],oznaka:"S2"});
  assert.equal(M.bodoviRanijihRadova(p.raniji_radovi),null);
  assert.equal(put(p).uvjet("bodovi_kumulativno").neuskladjeni_raniji,true);
});
provjera("Sadržaj, broj stranice i opći opis pravila nisu raniji bodovi",()=>{
  const bezOznake=I.procitaj("1. Pregled časopisa a1 13\n2.2 Prikaz članaka u časopisima a2 10\n3. Sveučilišne publikacije a3 12");
  assert.deepEqual(bezOznake.radovi,[]);
  assert.equal(bezOznake.zbroj,null);
  assert.deepEqual(I.procitaj("Cijene najma a2 0,75\nPonuda rada a1 Q1 2\nTeorija cijena a3 (12)").radovi,[]);
  const oznaceni=I.procitaj("Tržište rada a2 · Priznato 0,75\nTablična raspodjela a1 Q1 · Bodovi: 2\nNaslov | Skupina | Priznati bodovi\nTržište usluga | a3 | 1");
  assert.deepEqual(oznaceni.radovi.map(r=>r.bodovi),[0.75,2,1]);
  const neBodovi=I.procitaj("Naslov | Skupina | Priznati radovi\nPrimjer | a1 | 13");
  assert.equal(neBodovi.radovi[0].bodovi,undefined);
  const popis=I.procitaj(["Sadržaj","2.4.1. Znanstveni radovi prve skupine (a1).................. 13",
    "2.4.2. Znanstveni radovi druge skupine (a2)\t22","2.4.3. Radovi treće skupine (a3) 26",
    "Predložena kategorija a1 (Q3) 20","kriterija vrednuje se kao rad druge skupine (a2) s 0,75 boda.",
    "30. stavak 9. najviše 1,33 0,00 Bodovi iz istog časopisa u skupini a1, kumulativno – članak 30.",
    "Rad „Model potražnje“ vrednovan je u skupini a2 s 0,75 bodova."].join("\n"));
  assert.deepEqual(popis.radovi.map(r=>[r.naslov,r.bodovi]),[["Model potražnje",0.75]]);
});
provjera("Ploča razlikuje radni zbroj, ručnu oznaku i povezan prilog",()=>{
  const p=predmet({radovi:[rad({oznaka:"X"}),rad({oznaka:"Y",stanje:"za_potvrdu"})],raniji_bodovi:{a1:12,stanje:"za_potvrdu"}});
  const oc=ocijeni(p), k=oc.odabrani.uvjet("bodovi_kumulativno");
  assert.equal(k.ostvareno_broj,14);
  assert.equal(k.dokumentirano_broj,1);
  assert.equal(k.stanje,"za_potvrdu");
  assert.equal(P.ploca(p,oc,pravila,DANAS).povezani_prilozi,0);
  p.raniji_bodovi.stanje="dokumentirano";
  assert.equal(put(p).uvjet("bodovi_kumulativno").dokumentirano_broj,13);
  p.radovi.forEach(r=>r.dokazi=[{prilog:"ista-datoteka"}]);
  const ploca=P.ploca(p,{odabrani:{uvjeti:[k]}},pravila,DANAS);
  assert.equal(ploca.povezani_prilozi,1);
  assert.equal(ploca.radno_ispunjeno,true);
  assert.equal(ploca.ispunjeno,false);
});
provjera("Nedosegnuti i neizračunani pragovi ne proizvode presudne radove",()=>{
  const p=predmet({radovi:[rad()],raniji_bodovi:{a1:null}});
  const ploca=P.ploca(p,ocijeni(p),pravila,DANAS);
  assert.equal(ploca.bez_rada[0].drzi_kumulativno,null);
  assert.deepEqual(ploca.presudni,[]);
});
if(!T.sazetak("Integritet obračuna"))process.exitCode=1;
