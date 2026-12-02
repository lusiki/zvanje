/*
  POMOĆNO · zajednički dio svih provjera
  ----------------------------------------------------------------------------
  Učitava pravila, motor, pohranu i izvješće iz mape aplikacije i daje male tvornice
  za izmišljene predmete. Mapa aplikacije je mapa iznad ove, ili ona iz varijable ZVANJE_KORIJEN.
  Ništa ne treba instalirati. Pokreće se s: node testovi/pokreni.js
*/
const path = require("path");
const KORIJEN = process.env.ZVANJE_KORIJEN ? path.resolve(process.env.ZVANJE_KORIJEN) : path.resolve(__dirname, "..");

const pravila = require(path.join(KORIJEN, "pravila/drustvene_ekonomija.js"));
const primjer = require(path.join(KORIJEN, "predmet/primjer.js"));
const M = require(path.join(KORIJEN, "sustav/motor.js"));
const P = require(path.join(KORIJEN, "sustav/pohrana.js"));
let Izvjesce = null;
try { Izvjesce = require(path.join(KORIJEN, "sustav/izvjesce.js")); } catch (e) { Izvjesce = null; }

const DANAS = "2026-12-02";
const kopija = (x) => JSON.parse(JSON.stringify(x));

/* Generator slučajnih brojeva sa sjemenom, da se svaki nalaz može ponoviti. */
function slucajno(sjeme) {
  let s = sjeme >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.cijeli = (od, doo) => od + Math.floor(r() * (doo - od + 1));
  r.izbor = (lista) => lista[Math.floor(r() * lista.length)];
  r.da = (p) => r() < (p == null ? 0.5 : p);
  return r;
}

/* Jedan rad. Zadano je objavljeni recenzirani članak nakon izbora, s dokumentiranim stanjem. */
let brojac = 0;
function rad(o) {
  o = o || {};
  brojac += 1;
  const oznaka = o.oznaka || ("T" + brojac);
  const brojAutora = o.broj_autora == null ? 1 : o.broj_autora;
  const autori = o.autori || Array.from({ length: Math.max(1, Math.min(brojAutora, 12)) }, (_, i) => (i === 0 ? "A. Primjer" : "K. Autor" + i));
  const skupina = o.skupina === undefined ? "a1" : o.skupina;
  const r = {
    oznaka, godina: o.godina == null ? 2024 : o.godina, kratki_naslov: "Rad " + oznaka, naslov: "Rad " + oznaka, autori, broj_autora: brojAutora,
    casopis: o.casopis || ("Časopis " + oznaka), izdanje: (o.casopis || ("Časopis " + oznaka)) + ", " + (o.godina == null ? 2024 : o.godina) + ".",
    casopis_kljuc: o.casopis_kljuc || ("c_" + oznaka), vrsta: o.vrsta || "clanak", skupina, kvartil: o.kvartil === undefined ? (skupina === "a1" ? "Q3" : null) : o.kvartil,
    samostalni: o.samostalni == null ? brojAutora === 1 : o.samostalni, glavni_autor: o.glavni_autor == null ? true : o.glavni_autor,
    hrvatski: !!o.hrvatski, wos_scopus: o.wos_scopus == null ? skupina === "a1" : o.wos_scopus, urednik: !!o.urednik, zbornik: !!o.zbornik,
    ubrojen: o.ubrojen == null ? true : o.ubrojen, stanje: o.stanje || "dokumentirano", dopune: [], pitanja: [],
    doi: null, datoteka: null, url: null, razdoblje: o.razdoblje || "nakon", autorstvo_dokumentirano: o.autorstvo_dokumentirano == null ? true : o.autorstvo_dokumentirano,
    status_objave: o.status_objave || "objavljen", recenziran: o.recenziran == null ? true : o.recenziran,
    datum_objave: o.datum_objave === undefined ? null : o.datum_objave, datum_prihvata: o.datum_prihvata === undefined ? null : o.datum_prihvata,
    ranije_bodovan: o.ranije_bodovan === undefined ? null : o.ranije_bodovan, razlog_iskljucenja: "",
    prikaz: { referenca: "", casopis: "", jezik: o.hrvatski ? "Hrvatski" : "Engleski", vrsta_rada: "", obrazlozenje: "", dokaz: "", opis: "", doprinos_polju: "", doprinos_pristupnika: "", vrijedi_za: "" }
  };
  if (o.svezak_kljuc) r.svezak_kljuc = o.svezak_kljuc;
  if (o.dokazi) r.dokazi = o.dokazi;
  return r;
}

/* Jedan predmet. Polazi od objavljenog primjera, pa je zapis uvijek čitljiv, a zatim mijenja ono što se traži. */
function predmet(o) {
  o = o || {};
  const p = kopija(primjer);
  p.id = o.id || "test";
  Object.assign(p.postupak, o.postupak || {});
  if (o.radovi) p.radovi = o.radovi;
  if (o.raniji_bodovi) p.raniji_bodovi = Object.assign({ a1: 0, a2: 0, a3: 0, glavni_autor: 0, stanje: "dokumentirano", dopuna: null, napomena: "" }, o.raniji_bodovi);
  if (o.doprinosi) p.doprinosi = o.doprinosi;
  if (o.mentorstva) p.mentorstva = o.mentorstva;
  if (o.opci_uvjeti) Object.keys(o.opci_uvjeti).forEach((k) => { p.opci_uvjeti[k] = Object.assign({}, p.opci_uvjeti[k], o.opci_uvjeti[k]); });
  return p;
}

function ocijeni(p, danas) { return M.ocijeniPredmet(p, pravila, danas || DANAS); }
function put(p, oznaka, danas) { const q = kopija(p); q.postupak.odabrani_put = oznaka; const oc = ocijeni(q, danas); return oc.put(oznaka); }
function uvjet(putOcjena, kljuc) { return putOcjena ? (putOcjena.uvjeti || []).filter((u) => u.kljuc === kljuc)[0] || null : null; }

/* Mali pokretač provjera. */
const rezultat = { proslo: 0, palo: 0, nalazi: [] };
function provjera(naziv, fn) {
  try { fn(); rezultat.proslo += 1; }
  catch (e) { rezultat.palo += 1; rezultat.nalazi.push({ naziv, poruka: String(e && e.message || e).slice(0, 1200) }); }
}
function ocekuj(uvjetIstinit, poruka) { if (!uvjetIstinit) throw new Error(poruka || "Očekivanje nije ispunjeno."); }
function blizu(a, b, eps) { return Math.abs(a - b) <= (eps == null ? 1e-9 : eps); }
function sazetak(naslov) {
  console.log("\n" + naslov + ": prošlo " + rezultat.proslo + ", palo " + rezultat.palo);
  rezultat.nalazi.slice(0, 60).forEach((n) => console.log("  ✗ " + n.naziv + "\n      " + n.poruka));
  if (rezultat.nalazi.length > 60) console.log("  … i još " + (rezultat.nalazi.length - 60));
  return rezultat.palo === 0;
}

module.exports = { KORIJEN, pravila, primjer, M, P, Izvjesce, DANAS, kopija, slucajno, rad, predmet, ocijeni, put, uvjet, provjera, ocekuj, blizu, sazetak, rezultat };
