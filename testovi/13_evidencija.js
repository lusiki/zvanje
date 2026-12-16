/* Izmišljeni predmet. Valjanost isprave i predaja različiti su događaji. */
const assert=require("node:assert/strict");
const E=require("../sustav/evidencija.js"),M=require("../sustav/motor.js");
const p=structuredClone(require("../predmet/primjer.js"));
const r=require("../pravila/drustvene_ekonomija.js");
const score=()=>M.ocijeniPredmet(p,r,"2026-12-16");
const rows=()=>E.pregled(p,score());
const get=id=>rows().find(d=>d.id===id);
const proof={id:"dok1",naziv:"Dokaz za probu.pdf",prilog:"p-001",sha256:"a".repeat(64)};
assert.equal(new Set(E.katalog.map(d=>d.id)).size,39);
for(const d of rows()){
  assert.match(d.url,/^https:\/\/(narodne-novine\.nn\.hr|nvvoztr\.gov\.hr|mzom\.gov\.hr)\//);
  for(const key of ["naziv","sto","izdaje","kada","temelj","vrsta","kategorija"])assert.ok(d[key]?.trim());
  const text=E.dopis(p,score(),r,d.id);
  assert.ok(text.includes(p.pristupnik.ime));
  assert.doesNotMatch(text,/undefined|null|\[object Object\]/);
  assert.equal(d.logs.length,0);
}
assert.equal(get("natjecaj").prim,false);
assert.equal(get("objave").prim,false);
assert.equal(get("1").prim,true);
assert.match(E.dopis(p,score(),r,"1"),/članka 43\./);
assert.doesNotMatch(E.dopis(p,score(),r,"1"),/Priloga I\./);
assert.ok(E.dopis(p,score(),r,"8").includes(p.radovi[0].naslov));
p.odbor={stavke:[{id:"8",stanje:"za_potvrdu",dokazi:[proof,{...proof,id:"isto"}]}]};
assert.equal(get("8").files.length,1);
assert.doesNotMatch(get("8").stanje,/Predano/);
const row=E.zapis(p,"8");
row.predaje=[{sadrzaj:proof.naziv,datum:"2026-02-17",kome:"Ogledni ured",oznake:[proof.prilog]}];
assert.equal(get("8").stanje,"Predano");
assert.equal(get("8").more,false);
assert.deepEqual(E.validate(p),[]);
assert.match(E.popis(p,score()).find(x=>x.naziv===get("8").naziv).napomena,/Ogledni ured/);
p.odbor.stavke[0].dokazi.push({...proof,prilog:"p-002",sha256:"b".repeat(64)});
assert.ok(get("8").more);
assert.equal(get("11").logs.length,0);
row.predaje[0].datum="2026-02-31";
assert.ok(E.validate(p).length);
assert.equal(E.zapis(p,"__proto__"),null);
for(const put of score().putovi){
  p.postupak.odabrani_put=put.oznaka;
  const report=E.dopis(p,score(),r,"1");
  if(put.vrsta!=="izbor")assert.doesNotMatch(report,/podnosim zahtjev za izbor/);
  if(put.rezim==="prijelazni")assert.match(E.dopis(p,score(),r,"prijelazni"),/98\./);
}
assert.ok(E.pregled(p,{pravila_unesena:false}).every(d=>d.vrsta==="Provjeriti s ustanovom"));
console.log("Evidencija i dopisi · prošlo 39 stavki, primjenjivost, predaja i kontrola unosa");
