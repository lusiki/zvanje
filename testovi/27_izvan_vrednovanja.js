/* Izdvajanje mijenja obračun i nacrt. Izvorni zapis ostaje u predmetu i kopiji. */
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const T = require("./pomocno.js");
const {M, P, pravila, kopija, rad, predmet, ocijeni} = T;
const ucitaj = ime => require(path.join(T.KORIJEN,"sustav",ime+".js"));
const O = ucitaj("odbor"), E = ucitaj("evidencija"), D = ucitaj("datoteke"), Zip = ucitaj("jszip.min");
const U = ucitaj("uvoz"), C = ucitaj("crosbi").crosbi;
const Z = {motor:M, pravila};
global.window = {ZVANJE:Z};
for (const ime of ["bibliografija","boduj","prosudba"]) ucitaj(ime);
delete global.window;

const aktivan = rad({oznaka:"N1",casopis_kljuc:"isti"});
const raniji = rad({oznaka:"S1",godina:2020,ranije_bodovan:false});
const bodovan = rad({oznaka:"S2",godina:2020,ranije_bodovan:true,ubrojen:false});
const uvoz = Object.assign(rad({oznaka:"N2"}),{crosbi:{id:1234,ceka:true}});
const dokaz = {prilog:"p-001",naziv:"PrilogIzvan.pdf",vrsta:"application/pdf",velicina:172};
const izdvojen = Object.assign(rad({oznaka:"N3",broj_autora:2,kvartil:"Q1",casopis_kljuc:"isti",dokazi:[dokaz]}),
  {naslov:"Izdvojena studija",doi:"10.0000/izdvojen",procjena:{naslov:"Izdvojena studija",tema:"Zasebna tema"}});
izdvojen.prikaz.opis = "Izdvojeni opis";
const prihvacen = rad({oznaka:"N4",status_objave:"prihvacen",datum_prihvata:"2024-12-01"});
const otvoren = rad({oznaka:"N5",stanje:"otvoreno"});
const ostali = [izdvojen, raniji, bodovan, otvoren, uvoz, prihvacen];
const p = predmet({radovi:[...ostali,aktivan], raniji_bodovi:{a1:3}});
const izvorni = kopija(p), pocetak = ocijeni(p);
const osnovni = {...p,radovi:[aktivan]}, jedinacni = ocijeni(osnovni);
assert.ok(pocetak.odabrani.bodovi.radno.ukupno > jedinacni.odabrani.bodovi.radno.ukupno);
assert.equal(pocetak.odabrani.radovi.S1.ulazi_kumulativno,true);
for (const r of ostali) M.postaviIzvanVrednovanja(r,true);
assert.deepEqual(M.radoviZaVrednovanje(p),[aktivan]);
const ocjena = ocijeni(p);
for (const put of ocjena.putovi) {
  const samoAktivni = kopija(put);
  for (const r of ostali) {
    const zapis = put.radovi[r.oznaka];
    assert.ok(zapis.izvan_vrednovanja && !zapis.prihvatljiv && !zapis.ulazi && !zapis.ulazi_kumulativno && !zapis.priznat);
    assert.deepEqual([zapis.bodovi,zapis.priznato,zapis.priznato_kumulativno],[0,0,0]);
    assert.match(zapis.razlog_izvan,/izdvojen/);
    delete samoAktivni.radovi[r.oznaka];
  }
  // Svi brojevi, ograničenja, scenariji i uvjeti moraju odgovarati predmetu s jedinim aktivnim radom.
  assert.deepEqual(samoAktivni,kopija(jedinacni.put(put.oznaka)));
}
assert.equal(T.uvjet(ocjena.odabrani,"bodovi_kumulativno").sastav.raniji,3);
for (const rezim of Object.values(pravila.rezimi)) {
  assert.equal(M.bodoviRadaTocno(izdvojen,rezim),0);
  assert.deepEqual(M.zbroj(p.radovi,rezim,null,{nakon:p.radovi}), M.zbroj([aktivan],rezim,null,{nakon:[aktivan]}));
}
assert.equal(Z.boduj.procijeni(izdvojen,[],p).patch,null);
assert.deepEqual(Z.prosudba.aggregate(p,ocjena.odabrani),Z.prosudba.aggregate(osnovni,jedinacni.odabrani));
assert.deepEqual(E.pregled(p,ocjena),E.pregled(osnovni,jedinacni));
for (const id of ["8","9","10"]) assert.equal(E.dopis(p,ocjena,pravila,id), E.dopis(osnovni,jedinacni,pravila,id));

// Uvoz i sigurnosna kopija koriste sve zapise, uključujući izdvojene.
assert.equal(C.postojeci(kopija(uvoz),p.radovi),uvoz);
assert.equal(U.duplikat({doi:izdvojen.doi},p.radovi),izdvojen);
const provjeri = x => M.provjeriPredmet(x,pravila,T.DANAS);
const tekst = JSON.stringify(P.sigurnosnaKopija(p,T.primjer,"2026-01-01T10:00:00.000Z",M.gradnja(pravila)));
const ucitano = P.procitajKopiju(tekst,provjeri);
assert.ok(ucitano.ok,ucitano.poruka);
assert.deepEqual(ucitano.predmet,p);
assert.ok(D.priloziPredmeta(ucitano.predmet).some(x=>x.id===dokaz.prilog));
assert.ok(provjeri({...p,radovi:[{...aktivan,izvan_vrednovanja:"true"}]}).some(x=>x.includes("izdvajanja")));

async function provjeriWord() {
  for (const izradi of [
    () => O.izradiMedjuspremnik(p,ocjena,pravila,{opsirno:true}),
    () => O.rucnoMedjuspremnik(p,{opsirno:true}),
    () => T.Izvjesce.izradiMedjuspremnik(p,ocjena,pravila)
  ]) {
    const zip = await Zip.loadAsync(await izradi(),{checkCRC32:true});
    const xml = await zip.file("word/document.xml").async("string");
    assert.ok(xml.includes(aktivan.naslov));
    assert.doesNotMatch(xml,/Izdvojena studija|Izdvojeni opis|PrilogIzvan\.pdf|10\.0000\/izdvojen/);
  }
  // Povratak ne potvrđuje uvoz niti mijenja odluku iz ranijeg izbora.
  for (const r of ostali) M.postaviIzvanVrednovanja(r,false);
  assert.deepEqual(p,izvorni);
  assert.deepEqual(kopija(ocijeni(p).putovi),kopija(pocetak.putovi));
  assert.equal(pocetak.odabrani.radovi.N2.prihvatljiv,false);
  assert.equal(pocetak.odabrani.radovi.S2.prihvatljiv,false);
  console.log("Izdvajanje radova, svi putovi, prilozi, uvoz i povratak te tri Word nacrta prošli su provjeru.");
}
provjeriWord().catch(e=>{console.error(e);process.exitCode=1;});
