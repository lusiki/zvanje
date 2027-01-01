/* Izmišljeni predmeti. Vodič nudi radnju, bez promjena odgovora ili ocjene. */
"use strict";
const assert=require("node:assert/strict");
const T=require("./pomocno.js");
const plan=require(require("node:path").join(T.KORIJEN,"sustav/vodic-uvjeti.js"));

function vodi(p,rucno=false) {
  const prije=JSON.stringify(p);
  const ocjena=rucno?{pravila_unesena:false}:T.ocijeni(p);
  const rezultat=plan({predmet:p,ocjena,put:ocjena.odabrani,pravila:T.pravila,rucno,vlastiti:true});
  assert.equal(JSON.stringify(p),prije);
  const svi=Object.values(rezultat).flat();
  assert.equal(new Set(svi.map(x=>x.id)).size,svi.length);
  for (const x of svi) {
    assert.ok(x.naslov && x.razlog && x.akcija && x.ekran && x.cilj);
    if (x.klik) assert.match(x.cilj,/\[data-(dk|opci-dokaz)[=\]]/);
  }
  assert.equal(rezultat.izvjesce.find(x=>x.id==="izvjesce-izvoz").cilj,'[data-a="izradi-izvjesce"]');
  return rezultat;
}
function prazno() {
  const p=T.predmet({radovi:[],doprinosi:[],mentorstva:[]});
  p.opci_uvjeti={};
  p.dopune=[];
  p.horizontalni=[];
  return p;
}

const p=prazno();
const obrane=vodi(T.predmet()).doprinosi[0];
assert.equal(obrane.ekran,"opci");
assert.equal(obrane.cilj,"#mentorstva");
let v=vodi(p);
assert.equal(v.doprinosi[0].cilj,"#dk-trazi");
assert.equal(v.opci[0].id,"opci-nastava");
assert.ok(v.opci[0].klik);
assert.equal(v.dopune[0].dopuna,"1");
assert.equal(v.izvjesce[0].cilj,"#rl-odabir");

p.doprinosi.push({rezim:"redovni",oznaka:"B1",skupina:"B",ubrojen:true,nakon_izbora:true,stanje:"otvoreno",dokazi:[]});
v=vodi(p);
assert.ok(v.doprinosi[0].klik);
assert.match(v.doprinosi[0].cilj,/B1/);
p.doprinosi[0].dokazi.push({naziv:"Dokaz"});
Object.assign(p.doprinosi[0],{ubrojen:false,stanje:"dokumentirano"});
assert.match(vodi(p).doprinosi[0].cilj,/ubroji-doprinos/);
Object.assign(p.doprinosi[0],{ubrojen:true,stanje:"otvoreno"});
p.odbor={stavke:[{id:"11",stanje:"za_potvrdu",dokazi:[{prilog:"primjer",naziv:"Potvrda.pdf"}]}]};
v=vodi(p);
assert.ok(!v.doprinosi[0].klik);
assert.match(v.opci[0].cilj,/normi_kumulativno/);
p.odbor.stavke[0].dokazi[0].sha256="c".repeat(64);
assert.equal(vodi(p).opci[0].cilj,'[data-nt="izracun"]');
delete p.odbor.stavke[0].dokazi[0].sha256;
assert.equal(v.izvjesce[0].cilj,"#analiza-start");
assert.equal(v.dopune[0].dopuna,"11");
p.evidencija={"11":{predaje:[{oznake:["primjer"]}]}};
assert.ok(!vodi(p).dopune.some(x=>x.dopuna==="11"));

p.postupak.odabrani_put="reizbor";
assert.match(vodi(p).opci[0].cilj,/normi_nakon_izbora/);
Object.assign(p.postupak,{sadasnje:"nema",ciljno:"docent",odabrani_put:"natjecaj",natjecaj_otvoren:true});
v=vodi(p);
assert.ok(!v.opci.some(x=>x.id==="opci-nastava"));
assert.ok(v.opci.some(x=>x.id==="opci-nastupno"));
assert.ok(!v.dopune.some(x=>x.dopuna==="11"));

const manual=prazno();
manual.pristupnik.ime="Ime i prezime";
v=vodi(manual,true);
assert.deepEqual(v.doprinosi,[]);
assert.deepEqual(v.opci,[]);
assert.equal(v.izvjesce[0].ekran,"izvjesce");
assert.match(v.izvjesce[0].cilj,/ime/);
assert.ok(v.izvjesce.some(x=>x.id==="izvjesce-radovi"));
assert.equal(v.dopune[0].cilj,"#ev-trazi");
manual.radovi.push(T.rad());
assert.match(vodi(manual,true).izvjesce.find(x=>x.id==="izvjesce-pregled-radova").cilj,/data-rucno/);
console.log("Vodič kroz doprinose, uvjete, dopune i izvješće · prošlo");
