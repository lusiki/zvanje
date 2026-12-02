/*
  PUTOVI · sve kombinacije odgovora i datuma
  ----------------------------------------------------------------------------
  Za svaku kombinaciju sadašnjeg i ciljnog mjesta, zaposlenja, natječaja, vrste mjesta, polja,
  datuma izbora i datuma pokretanja provjerava se da motor ne pada, da ne vraća besmislene
  vrijednosti i da otvara samo putove koje propis dopušta.
*/
const T = require("./pomocno.js");
const { M, pravila, provjera, ocekuj } = T;

const RED = ["nema", "docent", "izvanredni", "redoviti", "trajni"];
const STANJA = ["dokumentirano", "za_potvrdu", "otvoreno", "nije_primjenjivo"];
const SVI_PUTOVI = Object.keys(pravila.putovi);

/* Što propis dopušta. Zapisano neovisno o motoru, iz Zakona čl. 40., 42. i 43. te Kriterija čl. 98. st. 1. */
function dopusteno(o, prijelazno) {
  const iS = RED.indexOf(o.sadasnje), iC = RED.indexOf(o.ciljno), out = [];
  if (o.zaposlenik && iS >= 1 && iC === iS + 1) { out.push("visi_redovni"); if (prijelazno) out.push("visi_prijelazni"); }
  if (o.zaposlenik && iS >= 1 && iS <= 3) { out.push("reizbor"); if (prijelazno) out.push("reizbor_prijelazni"); }
  if (iC >= 1) { out.push("natjecaj"); if (prijelazno && o.ciljno === "docent") out.push("natjecaj_prijelazni"); }
  return out;
}

function imaSmece(x, staza, nalazi) {
  if (x == null) return;
  if (typeof x === "number") { if (!isFinite(x)) nalazi.push(staza + " = " + x); return; }
  if (typeof x === "string") { if (/\b(NaN|undefined|null|Infinity)\b|\[object Object\]/.test(x)) nalazi.push(staza + " = " + JSON.stringify(x.slice(0, 80))); return; }
  if (typeof x === "function") return;
  if (Array.isArray(x)) { x.forEach((v, i) => imaSmece(v, staza + "[" + i + "]", nalazi)); return; }
  if (typeof x === "object") Object.keys(x).forEach((k) => imaSmece(x[k], staza + "." + k, nalazi));
}

const datumiIzbora = [null, "2022-03-15", "2020-02-29", "2026-06-01", "2015-01-10"];
const datumiPokretanja = [null, "2026-03-01", "2026-04-28", "2026-04-29", "2026-09-29", "2026-11-20", "2031-04-29", "2031-04-30", "2021-01-01"];
const polja = [["5", "5.01"], ["5", "5.02"], ["1", "1.01"], ["9", "9.99"]];
const vrste = ["znanstveno-nastavno", "znanstveno", "nastavno", "umjetničko-nastavno"];
let kombinacija = 0, ocjena = 0;
const zapazanja = {};
function zapazi(k, primjer) { zapazanja[k] = zapazanja[k] || { broj: 0, primjer }; zapazanja[k].broj += 1; }

for (const sadasnje of RED) for (const ciljno of RED.slice(1)) for (const zaposlenik of [true, false]) for (const natjecaj of [true, false])
for (const dIzbor of datumiIzbora) for (const dPokr of datumiPokretanja) for (const [pod, polje] of polja) for (const vrsta of vrste) for (const udio of [1, 0.5]) {
  kombinacija += 1;
  const opis = [sadasnje, ciljno, zaposlenik ? "zaposlenik" : "vanjski", natjecaj ? "natječaj" : "bez natječaja", dIzbor, dPokr, polje, vrsta, udio].join(" | ");
  const p = T.predmet({ postupak: { sadasnje, ciljno, zaposlenik, natjecaj_otvoren: natjecaj, datum_posljednjeg_izbora: dIzbor, datum_pokretanja: dPokr, podrucje_sifra: pod, polje_sifra: polje, vrsta_mjesta: vrsta, udio_radnog_vremena: udio, odabrani_put: "visi_redovni" } });
  provjera("ne pada: " + opis, () => {
    const zapis = M.provjeriPredmet(p, pravila, T.DANAS);
    ocekuj(Array.isArray(zapis), "provjeriPredmet ne vraća popis");
    const oc = M.ocijeniPredmet(p, pravila, T.DANAS);
    const referentni = dPokr || T.DANAS;
    const prijelazno = referentni >= pravila.vrijedi_od && referentni <= pravila.prijelazno_do;
    const ocekivano = dopusteno({ sadasnje, ciljno, zaposlenik }, prijelazno);
    ocekuj(JSON.stringify(oc.nadjeno.putovi) === JSON.stringify(ocekivano), "putovi " + JSON.stringify(oc.nadjeno.putovi) + ", očekivano " + JSON.stringify(ocekivano));
    const uneseno = vrsta === "znanstveno-nastavno" && polje === "5.01";
    ocekuj(oc.pravila_unesena === uneseno, "pravila_unesena = " + oc.pravila_unesena);
    if (!uneseno) ocekuj(oc.putovi.length === 0, "polje bez pravila, a ocijenjeno je putova: " + oc.putovi.length);
    const smece = [];
    imaSmece({ rokovi: oc.rokovi, nadjeno: oc.nadjeno }, "ocjena", smece);
    for (const q of oc.putovi) {
      ocjena += 1;
      ocekuj(STANJA.indexOf(q.stanje) >= 0, "nepoznato stanje puta " + q.stanje);
      for (const u of q.uvjeti) ocekuj(STANJA.indexOf(u.stanje) >= 0, "nepoznato stanje uvjeta " + u.kljuc + ": " + u.stanje);
      imaSmece({ uvjeti: q.uvjeti, bodovi: { radno: q.bodovi && q.bodovi.radno && { a1: q.bodovi.radno.a1, a2: q.bodovi.radno.a2, a3: q.bodovi.radno.a3 } } }, q.oznaka, smece);
      /* Put je dokumentiran samo kad je svaki uvjet dokumentiran ili neprimjenjiv. */
      if (q.stanje === "dokumentirano") ocekuj(q.uvjeti.every((u) => u.stanje === "dokumentirano" || u.stanje === "nije_primjenjivo"), "put dokumentiran, a uvjet nije");
      /* Zapažanja koja nisu pad, nego pitanje smisla. Skupljaju se i ispisuju na kraju. */
      const iS = RED.indexOf(sadasnje), iC = RED.indexOf(ciljno);
      if (q.oznaka.indexOf("natjecaj") === 0 && iC <= iS && q.stanje !== "nije_primjenjivo") zapazi("natječaj za isto ili niže mjesto ocijenjen kao primjenjiv", opis);
      if (q.oznaka.indexOf("natjecaj") === 0 && iC > iS + 1 && q.stanje !== "nije_primjenjivo") zapazi("natječaj uz preskakanje mjesta ocijenjen", opis);
      if (!dIzbor && sadasnje !== "nema" && q.vrsta !== "natjecaj" && q.stanje !== "otvoreno") zapazi("izbor ili reizbor bez datuma posljednjeg izbora nije otvoren", opis + " → " + q.oznaka + " " + q.stanje);
    }
    ocekuj(smece.length === 0, "besmislene vrijednosti: " + smece.slice(0, 4).join("; "));
    /* Upozorenja na datume koja bi pristupnik očekivao. */
    const r = oc.rokovi;
    if (dPokr && dPokr < pravila.vrijedi_od && uneseno && oc.putovi.length && !r.upozorenja.some((x) => /prije stupanja|prijašnj|ranij|na snag/i.test(x))) zapazi("postupak pokrenut prije 29. 4. 2026., a nema upozorenja da vrijede raniji propisi (Kriteriji čl. 98. st. 7.)", opis);
    if (r.istek && dPokr && dPokr > r.istek && !r.upozorenja.some((x) => /istek|rok/i.test(x))) zapazi("postupak pokrenut nakon isteka pet godina, a nema upozorenja (Zakon čl. 43. st. 2.)", opis);
    if (r.istek && !dPokr && T.DANAS > r.istek && !r.upozorenja.length) zapazi("pet godina je isteklo, postupak nije pokrenut, a nema upozorenja", opis);
  });
}

console.log("kombinacija: " + kombinacija + ", ocijenjenih putova: " + ocjena);
console.log("\nZapažanja o smislu (nisu pad provjere):");
Object.keys(zapazanja).forEach((k) => console.log("  • " + k + " · " + zapazanja[k].broj + " kombinacija · npr. " + zapazanja[k].primjer));
const ok = T.sazetak("Putovi");
process.exitCode = ok ? 0 : 1;
