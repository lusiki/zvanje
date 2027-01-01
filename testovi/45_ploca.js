/* Nadzorna ploča · retci uvjeta, rezerva bodova i brojači vremena na izmišljenom predmetu. */
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const T = require("./pomocno.js");
const M = require(path.join(T.KORIJEN,"sustav/motor.js"));
const P = require(path.join(T.KORIJEN,"sustav/ploca.js"));
const pravila = require(path.join(T.KORIJEN,"pravila/drustvene_ekonomija.js"));
const kopija = x => JSON.parse(JSON.stringify(x));
const primjer = () => kopija(require("./primjer.js"));
const ocijeni = (p,dan) => M.ocijeniPredmet(p,pravila,dan);
const DAN = "2026-12-02";

T.provjera("Svaki uvjet ima redak, a stanja se zbrajaju u ukupan broj",()=>{
  const p = primjer(), o = ocijeni(p,DAN), ploca = P.ploca(p,o,pravila,DAN);
  assert.equal(ploca.retci.length,o.odabrani.uvjeti.length);
  assert.equal(ploca.stanja.ukupno,ploca.retci.length);
  assert.equal(ploca.stanja.dokumentirano+ploca.stanja.za_potvrdu+ploca.stanja.otvoreno,ploca.retci.length);
  for (const r of ploca.retci) {
    const u = o.odabrani.uvjet(r.kljuc);
    assert.equal(r.stanje,u.stanje);
    assert.ok(["radovi","doprinosi","opci"].includes(r.zaslon),r.kljuc);
    if (!r.brojcano) { assert.equal(r.rezerva,null); assert.equal(r.traka,null); continue; }
    assert.equal(r.rezerva,Math.round((u.ostvareno_broj-u.potrebno_broj)*100)/100,r.kljuc);
    for (const k of ["ostvareno","prag"]) assert.ok(r.traka[k] >= 0 && r.traka[k] <= 1,r.kljuc+" "+k);
    assert.ok(r.traka.ostvareno === 1 || r.traka.prag === 1,r.kljuc);
    if (r.traka.dokumentirano != null) assert.ok(r.traka.dokumentirano <= r.traka.ostvareno,r.kljuc);
  }
  assert.equal(ploca.ispunjeno,ploca.stanja.otvoreno === 0);
  const manjak = ploca.retci.find(r=>r.kljuc === "doprinosi");
  assert.ok(manjak.rezerva < 0 && manjak.stanje === "otvoreno");
});

T.provjera("Ploča ne mijenja predmet ni ocjenu",()=>{
  const p = primjer(), prije = JSON.stringify(p), o = ocijeni(p,DAN), bodovi = o.odabrani.uvjet("bodovi_kumulativno").ostvareno_broj;
  P.ploca(p,o,pravila,DAN);
  assert.equal(JSON.stringify(p),prije);
  assert.equal(o.odabrani.uvjet("bodovi_kumulativno").ostvareno_broj,bodovi);
  assert.deepEqual(P.ploca({radovi:[]},{rokovi:{}},pravila,DAN).retci,[]);
});

T.provjera("Obračun bez jednog rada pokazuje koji rad drži prag",()=>{
  const p = primjer(), o = ocijeni(p,DAN), puni = o.odabrani.uvjet("bodovi_kumulativno").ostvareno_broj;
  const svi = P.bezRada(p,o.odabrani,pravila,DAN);
  assert.ok(svi.length >= 2);
  assert.ok(svi.every(x=>x.kumulativno <= puni && x.drzi));
  // Kad najveći rad nije u zbroju, rezerva je manja od sljedećeg velikog rada.
  const najveci = svi.reduce((a,b)=>b.kumulativno < a.kumulativno ? b : a).oznaka;
  p.radovi.find(r=>r.oznaka === najveci).ubrojen = false;
  const o2 = ocijeni(p,DAN), ploca = P.ploca(p,o2,pravila,DAN);
  assert.ok(!ploca.bez_rada.some(x=>x.oznaka === najveci));
  assert.ok(ploca.presudni.length >= 1);
  for (const x of ploca.bez_rada) assert.equal(x.drzi,x.drzi_nakon && x.drzi_kumulativno);
  assert.deepEqual(ploca.presudni,ploca.bez_rada.filter(x=>!x.drzi).map(x=>x.oznaka));
});

T.provjera("Prozor za pokretanje ima stanja prije, otvoren, pokrenuto i istekao",()=>{
  const p = primjer();
  p.postupak.datum_posljednjeg_izbora = "2022-11-15";
  delete p.postupak.datum_pokretanja;
  const v = dan => P.vrijeme(ocijeni(p,dan).rokovi,pravila,dan);
  assert.deepEqual([v("2026-11-01").prozor.stanje,v("2026-11-01").prozor.dana],["prije",14]);
  const otvoren = v(DAN);
  assert.deepEqual([otvoren.prozor.stanje,otvoren.prozor.dana,otvoren.prozor.preostalo],["otvoren",17,348]);
  assert.equal(otvoren.izbor.proslo,1478);
  assert.equal(otvoren.istek.dana,348);
  assert.equal(otvoren.dokazi.stanje,"ne_tece");
  assert.deepEqual([v("2027-11-16").prozor.stanje,v("2027-11-16").prozor.dana],["istekao",1]);
  assert.deepEqual([v("2026-11-15").prozor.stanje,v("2026-11-15").prozor.dana],["otvoren",0]);
  p.postupak.datum_pokretanja = "2026-11-25";
  assert.equal(v(DAN).prozor.stanje,"pokrenuto");
});

T.provjera("Rok za dokaze teče, upozorava zadnja tri dana i kaže koliko je dana prošlo",()=>{
  const p = primjer();
  p.postupak.datum_posljednjeg_izbora = "2022-11-15";
  p.postupak.datum_pokretanja = "2026-11-25";
  const d = dan => P.vrijeme(ocijeni(p,dan).rokovi,pravila,dan).dokazi;
  assert.equal(d(DAN).rok,"2026-12-10");
  assert.deepEqual([d(DAN).stanje,d(DAN).dana],["tece",8]);
  assert.deepEqual([d("2026-12-07").stanje,d("2026-12-07").dana],["zadnji_dani",3]);
  assert.deepEqual([d("2026-12-10").stanje,d("2026-12-10").dana],["zadnji_dani",0]);
  assert.deepEqual([d("2026-12-11").stanje,d("2026-12-11").dana],["istekao",1]);
  assert.equal(d("2026-11-20").stanje,"planirano");
  p.postupak.datum_pokretanja = "2026-11-02";
  assert.deepEqual([d(DAN).stanje,d(DAN).dana,d(DAN).rok],["istekao",15,"2026-11-17"]);
  // Prijestupna godina.
  assert.equal(P.dana("2028-02-28","2028-03-01"),2);
  assert.equal(P.dana("2027-02-28","2027-03-01"),1);
});

T.provjera("Koraci postupka i prijelazni kriteriji čitaju se iz pravila",()=>{
  const p = primjer(), dan = DAN, v = P.vrijeme(ocijeni(p,dan).rokovi,pravila,dan);
  assert.deepEqual(v.koraci.map(k=>k.dana),[15,30,30,8,90]);
  assert.equal(v.koraci_ukupno,173);
  assert.ok(v.koraci.every(k=>/^čl\. 43\. st\. \d\.$/.test(k.izvor)));
  assert.equal(v.prijelazni.do,pravila.prijelazno_do);
  assert.equal(v.prijelazni.dana,P.dana(dan,pravila.prijelazno_do));
});

T.provjera("Prihvaćeni rad broji dane od prihvata",()=>{
  const p = primjer(), dan = DAN;
  Object.assign(p.radovi[0],{status_objave:"prihvacen",datum_prihvata:"2026-09-17"});
  const r = P.radovi(p,ocijeni(p,dan).odabrani,dan);
  assert.equal(r.ukupno,p.radovi.length);
  assert.equal(r.prihvaceni.find(x=>x.oznaka === p.radovi[0].oznaka).dana,76);
  assert.ok(r.prihvaceni.every(x=>x.datum ? x.dana >= 0 : x.dana === null));
});
if (!T.sazetak("Nadzorna ploča")) process.exitCode = 1;
