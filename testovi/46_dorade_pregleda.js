/* Dorade pretrage, pokusa, potvrđenih odlomaka, provjere prije izvoza i prijeloma A4, na izmišljenim podacima. */
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const T = require("./pomocno.js");
const K = require(path.join(T.KORIJEN, "sustav/trazilica.js"));
const A = require(path.join(T.KORIJEN, "sustav/objasni.js"));
const R = require(path.join(T.KORIJEN, "sustav/prije-izvoza.js"));
const TR = require(path.join(T.KORIJEN, "sustav/tekst-rada.js"));
const PR = require(path.join(T.KORIJEN, "sustav/prijedlog-rada.js"));
const S = require(path.join(T.KORIJEN, "sustav/stranice.js"));
const kopija = (x) => JSON.parse(JSON.stringify(x));
const primjer = () => kopija(require("./primjer.js"));

T.provjera("Pretraga nalazi riječ i kad je upit u drugom padežu", () => {
  for (const [a, b] of [["nastava", "nastavi"], ["zakljucak", "zakljucka"], ["konvergencija", "konvergenciju"], ["ankete", "anketom"], ["citati", "citata"], ["radovima", "radova"], ["pocetak", "pocetku"]])
    assert.equal(K.korijen(a), K.korijen(b), a + " i " + b);
  // Kratke riječi, oznake i brojevi ostaju cijeli, da pretraga po oznaci ostane točna.
  for (const w of ["b11", "n10", "rad", "data", "2026", "a1"]) assert.equal(K.korijen(w), w);
  const p = T.predmet({ radovi: [{ ...T.rad(), uid: "r1", naslov: "Članak o ponudi zemljišta" }] });
  p.odbor = { zakljucak: "Povjerenstvo predlaže izbor." };
  p.opci_uvjeti.nastava = { ...p.opci_uvjeti.nastava, redovi: [{ kolegij: "Uvod u ekonomiju", godina: "2024./2025.", radni_sati: 60 }, { kolegij: "Statistika", godina: "2024./2025.", radni_sati: 45 }] };
  p.citiranost = [{ baza: "Izmišljena baza", citati: "12", h_indeks: 3 }];
  const o = T.ocijeni(p), rezim = T.pravila.rezimi[o.odabrani.rezim];
  const ix = K.indeks(K.zapisi(p, o, rezim, []));
  // Polje izvješća zove se Prijedlog zaključka. Upit u nominativu mora ga naći.
  assert.ok(ix.nadji("zaključak").some((x) => x.tip === "Tekst izvješća" && x.polje === "zakljucak"));
  assert.ok(ix.nadji("zemljištu").some((x) => x.tip === "Rad"));
  const statistika = ix.nadji("statistiku").find((x) => x.tip === "Nastava");
  assert.equal(statistika.nastava, 1, "rezultat nosi mjesto kolegija u popisu");
  // Citiranost je u pretrazi i vodi na stavku 8 radnog lista.
  const citati = ix.nadji("h-indeks 3");
  assert.equal(citati[0].tip, "Citiranost");
  assert.equal(citati[0].cilj, "#izvjesce-8");
  assert.equal(ix.nadji("citati")[0].tip, "Citiranost");
  // Rezultat za uvjet nosi ključ retka na ploči uvjeta.
  const uvjet = ix.nadji(o.odabrani.uvjeti[0].naziv).find((x) => x.tip === "Uvjet");
  assert.equal(uvjet.uvjet, o.odabrani.uvjeti[0].kljuc);
  assert.match(K.izrez("Prijedlog zaključka povjerenstva", "zaključak"), /zaključka/);
});

T.provjera("Sažetak pokusa navodi svaku promijenjenu mjeru i uvjet koji više nije ispunjen", () => {
  const p = primjer(), o = T.ocijeni(p), put = o.odabrani;
  const glavna = put.uvjet("bodovi_nakon") ? "bodovi_nakon" : "bodovi_kumulativno";
  let promjena = 0, pad = 0;
  for (const r of T.M.radoviZaVrednovanje(p).filter((x) => x.ubrojen)) {
    const q = A.probaj(p, put, new Map([[r.oznaka, false]]), T.ocijeni);
    const tekst = A.sazetak(put, q, glavna);
    assert.doesNotMatch(tekst, /undefined|NaN/);
    for (const u of q.uvjeti) {
      const prije = put.uvjet(u.kljuc);
      if (Number.isFinite(u.ostvareno_broj) && Number.isFinite(prije.ostvareno_broj) && u.ostvareno_broj !== prije.ostvareno_broj) {
        assert.ok(tekst.includes(u.naziv + " · "), r.oznaka + " · " + u.naziv);
        promjena++;
      }
      if (u.stanje === "otvoreno" && prije.stanje !== "otvoreno") {
        assert.match(tekst, /Više nije ispunjeno · /);
        assert.ok(tekst.slice(tekst.indexOf("Više nije ispunjeno")).includes(u.naziv));
        pad++;
      }
    }
  }
  assert.ok(promjena > 0, "primjer mora imati rad čije izostavljanje mijenja zbroj");
  // Ako izmišljeni predmet nema presudnog rada, pad se provjerava na predmetu s jednim radom.
  if (!pad) {
    const jedan = T.predmet({ radovi: [T.rad()] }), oc = T.ocijeni(jedan), pt = oc.odabrani, rad = T.M.radoviZaVrednovanje(jedan)[0];
    const q = A.probaj(jedan, pt, new Map([[rad.oznaka, false]]), T.ocijeni);
    const palo = q.uvjeti.filter((u) => u.stanje === "otvoreno" && pt.uvjet(u.kljuc).stanje !== "otvoreno");
    if (palo.length) assert.match(A.sazetak(pt, q, "bodovi_nakon"), /Više nije ispunjeno · /);
  }
});

T.provjera("Potvrđeni odlomak koji Word zamjenjuje napomenom nalazi se na popisu za ponovnu provjeru", () => {
  const r = { ...T.rad(), naslov: "Izmišljeni rad", prikaz: { obrazlozenje: "Rad je razvrstan prema podacima knjižnice." } };
  const p = T.predmet({ radovi: [r] }), rezim = T.pravila.rezimi.redovni, c = TR.kontekst(p, rezim);
  assert.deepEqual(TR.povuceni(p, rezim), [], "tekst bez potvrde nije na popisu");
  assert.ok(TR.promijeni(p.radovi[0], c, "obrazlozenje", "potvrdi", r.prikaz.obrazlozenje));
  assert.deepEqual(TR.povuceni(p, rezim), []);
  p.radovi[0].kvartil = p.radovi[0].kvartil === "Q1" ? "Q2" : "Q1";
  const popis = TR.povuceni(p, rezim);
  assert.equal(popis.length, 1);
  assert.equal(popis[0].oznaka, p.radovi[0].oznaka);
  assert.equal(popis[0].naziv, "Kategorizacija rada");
  // Isti rad Word tada dobiva bez tog odlomka.
  assert.equal(TR.zaIzvjesce(p.radovi[0], p, rezim).prikaz.obrazlozenje, "");
  p.radovi[0].izvan_vrednovanja = true;
  assert.deepEqual(TR.povuceni(p, rezim), [], "izdvojeni rad ne ulazi u izvješće");
});

T.provjera("Provjera prije izvoza zbraja jednaka označena mjesta", () => {
  assert.deepEqual(R.prebroji(["[Dopuniti prema izvoru.]", "  [Dopuniti   prema izvoru.] ", "", "Dopuna 1 (otvoreno)"]),
    [["[Dopuniti prema izvoru.]", 2], ["Dopuna 1 (otvoreno)", 1]]);
  assert.deepEqual(R.prebroji([]), []);
});

T.provjera("Prijelom A4 drži razmak iznad bloka, a ne ispod njega", () => {
  // Uz razmak ispod bloka Paged.js je na duljem nacrtu prekidao slaganje i ostatak teksta je izostao.
  assert.equal(typeof S.stil, "string");
  assert.doesNotMatch(S.stil, /margin-bottom/);
  for (const m of S.stil.matchAll(/margin:([^;}]+)[;}]/g)) {
    const d = m[1].trim().split(/\s+/);
    if (d.length >= 3 && !/@page/.test(S.stil.slice(Math.max(0, m.index - 30), m.index))) assert.match(d[2], /^0(?:[a-z%]*)?$/, "donji razmak u pravilu · " + m[0]);
  }
});

T.provjera("Prijedlog slaže glagol s nazivom metode u množini", () => {
  const r = { naslov: "Analiza vremenskih nizova cijena", vrsta: "clanak", godina: 2025, casopis: "Izmišljeni časopis",
    sazetak: "Rezultati pokazuju da kointegracija vrijedi u cijelom uzorku." };
  const t = PR.predlozi(r, { polje: "ekonomija", rezim: { oznaka: "redovni" } }).doprinos_polju;
  assert.match(t, /se spominju vremenski nizovi\./);
  const jedan = PR.predlozi({ ...r, naslov: "Regresijska analiza plaća", sazetak: "Rezultati pokazuju da regresija potvrđuje vezu." }, { polje: "ekonomija", rezim: { oznaka: "redovni" } }).doprinos_polju;
  assert.match(jedan, /se spominje regresijska analiza\./);
});

T.sazetak("Dorade pregleda");
