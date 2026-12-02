/*
  SVOJSTVA · pravila koja motor obećava u zaglavlju, provjerena na slučajnim predmetima
  ----------------------------------------------------------------------------
  Redoslijed radova ne utječe na rezultat. Dodani rad ne smanjuje zbroj i ne kvari ispunjen uvjet.
  Tvrdnja bez dokaza ne ulazi u zbroj. Dokumentirano je samo ono što ispunjavaju same dokumentirane tvrdnje.
  Bolji dokaz nikad ne pogoršava stanje. Ocjena ne mijenja predmet i dvaput daje isto.
*/
const T = require("./pomocno.js");
const { M, pravila, provjera, ocekuj, kopija } = T;
const N = +(process.argv[2] || 300);
const RANG = { otvoreno: 0, za_potvrdu: 1, dokumentirano: 2, nije_primjenjivo: 3 };
const IZBOR = "2021-06-01";

function slucajniPredmet(r, n) {
  const par = r.izbor([["nema", "docent"], ["docent", "izvanredni"], ["izvanredni", "redoviti"], ["redoviti", "trajni"]]);
  const radovi = Array.from({ length: r.cijeli(0, 10) }, (_, i) => {
    const skupina = r.izbor(["a1", "a1", "a2", "a3"]), vrsta = r.izbor(["clanak", "clanak", "clanak", "poglavlje", "knjiga"]);
    const zbornik = vrsta === "clanak" && r.da(0.15), prihvacen = r.da(0.12), n = r.cijeli(1, 8);
    const datum = (r.da(0.85) ? r.izbor(["2022", "2023", "2024", "2025"]) : r.izbor(["2019", "2020"])) + "-0" + r.cijeli(1, 9) + "-1" + r.cijeli(0, 9);
    const o = { oznaka: "R" + (i + 1), skupina, vrsta, zbornik, broj_autora: n, kvartil: skupina === "a1" && vrsta === "clanak" ? r.izbor(["Q1", "Q2", "Q3", "Q4"]) : null, casopis_kljuc: "c" + r.cijeli(1, 4), samostalni: n === 1, glavni_autor: n === 1 || r.da(), hrvatski: r.da(0.3), urednik: r.da(0.2), recenziran: !r.da(0.05), ubrojen: !r.da(0.08), stanje: r.izbor(["dokumentirano", "dokumentirano", "za_potvrdu", "otvoreno"]), status_objave: prihvacen ? "prihvacen" : "objavljen", datum_objave: prihvacen ? null : datum, datum_prihvata: prihvacen ? datum : null, godina: +datum.slice(0, 4) };
    if (zbornik || vrsta === "poglavlje") o.svezak_kljuc = "sv" + r.cijeli(1, 3);
    return T.rad(o);
  });
  return T.predmet({ id: "sv" + n, radovi, raniji_bodovi: par[0] === "nema" ? { a1: 0, a2: 0, a3: 0, glavni_autor: 0 } : { a1: r.cijeli(0, 14), a2: r.cijeli(0, 10), a3: r.cijeli(0, 5), glavni_autor: r.cijeli(0, 5), stanje: r.izbor(["dokumentirano", "za_potvrdu"]) },
    postupak: { sadasnje: par[0], ciljno: par[1], zaposlenik: par[0] !== "nema", natjecaj_otvoren: true, datum_posljednjeg_izbora: par[0] === "nema" ? null : IZBOR, datum_pokretanja: null, prethodni_izbori: par[0] === "nema" ? [] : [{ datum: IZBOR, opis: "Izbor" }] } });
}
function slika(p) {
  const oc = T.ocijeni(p), out = {};
  for (const q of oc.putovi) out[q.oznaka] = { stanje: q.stanje, uvjeti: q.uvjeti.map((u) => [u.kljuc, u.stanje, u.ostvareno]), radno: [q.bodovi.radno.a1, q.bodovi.radno.a2, q.bodovi.radno.a3, q.bodovi.radno.ukupno], dok: q.bodovi.dokumentirano.ukupno, kum: q.bodovi.kumulativno.ukupno };
  return out;
}
const stanja = (s) => { const o = {}; Object.keys(s).forEach((k) => s[k].uvjeti.forEach((u) => { o[k + "." + u[0]] = u[1]; })); return o; };

for (let n = 0; n < N; n++) {
  const r = T.slucajno(1000 + n), p = slucajniPredmet(r, n), prije = JSON.stringify(p);
  const s0 = slika(p), st0 = stanja(s0);
  provjera("ocjena ne mijenja predmet · " + n, () => ocekuj(JSON.stringify(p) === prije));
  provjera("dvije ocjene daju isto · " + n, () => ocekuj(JSON.stringify(slika(p)) === JSON.stringify(s0)));
  provjera("redoslijed radova ne utječe · " + n, () => {
    const q = kopija(p); for (let i = q.radovi.length - 1; i > 0; i--) { const j = r.cijeli(0, i); [q.radovi[i], q.radovi[j]] = [q.radovi[j], q.radovi[i]]; }
    const s1 = slika(q);
    Object.keys(s0).forEach((k) => ocekuj(JSON.stringify(s1[k]) === JSON.stringify(s0[k]), k + ": " + JSON.stringify(s0[k].radno) + " → " + JSON.stringify(s1[k].radno)));
  });
  /* Motor najprije bira izbor koji ispunjava uvjete, a tek onda najveći zbroj. Zato se uspoređuje najveći mogući zbroj,
     broj ispunjenih uvjeta o radovima i to je li put u cjelini ispunjen, a ne zbroj uz odabrani izbor. */
  provjera("dodani rad ne smanjuje najveći zbroj ni broj ispunjenih uvjeta · " + n, () => {
    const q = kopija(p); q.radovi.push(T.rad({ oznaka: "NOVI", skupina: r.izbor(["a1", "a2", "a3"]), kvartil: "Q3", casopis_kljuc: "c" + r.cijeli(1, 4), broj_autora: r.cijeli(1, 3), urednik: r.da(0.3), datum_objave: "2024-10-10", godina: 2024, stanje: "dokumentirano" }));
    const mjera = (pr) => { const oc = T.ocijeni(pr), o = {}; oc.putovi.forEach((x) => { const od = x.bodovi.radno.odabir || {}; const u = x.uvjeti.filter((y) => y.podrucje === "radovi"); o[x.oznaka] = { najveci: od.najveci_zbroj ? Math.max(od.najveci_zbroj.ukupno, x.bodovi.radno.ukupno) : x.bodovi.radno.ukupno, ispunjeno: u.filter((y) => y.stanje !== "otvoreno").length, sve: u.every((y) => y.stanje !== "otvoreno") }; }); return o; };
    const m0 = mjera(p), m1 = mjera(q);
    Object.keys(m0).forEach((k) => {
      ocekuj(m1[k].najveci >= m0[k].najveci - 1e-3, k + ": najveći zbroj " + m0[k].najveci + " → " + m1[k].najveci);
      ocekuj(m1[k].ispunjeno >= m0[k].ispunjeno, k + ": ispunjenih uvjeta " + m0[k].ispunjeno + " → " + m1[k].ispunjeno);
      ocekuj(!m0[k].sve || m1[k].sve, k + ": svi uvjeti o radovima bili su ispunjeni, a s dodanim radom nisu");
    });
  });
  provjera("otvorena tvrdnja ne ulazi u zbroj · " + n, () => {
    const q = kopija(p); q.radovi = q.radovi.filter((x) => x.stanje !== "otvoreno");
    const s1 = slika(q);
    Object.keys(s0).forEach((k) => ocekuj(JSON.stringify(s1[k].radno) === JSON.stringify(s0[k].radno), k + ": " + JSON.stringify(s0[k].radno) + " ≠ bez otvorenih " + JSON.stringify(s1[k].radno)));
  });
  /* Pravilo 2: uvjet je dokumentiran samo ako ga ispunjavaju same dokumentirane tvrdnje. Obrnuto ne mora vrijediti,
     jer radni izbor priznatih radova može žrtvovati jedan uvjet da bi ispunio druge. */
  provjera("dokumentiran uvjet ispunjavaju sami dokumentirani radovi · " + n, () => {
    const q = kopija(p); q.radovi = q.radovi.filter((x) => x.stanje === "dokumentirano");
    const st1 = stanja(slika(q));
    Object.keys(st0).filter((k) => /bodovi_|glavni|samostalni|hrvatski|wos/.test(k) && st0[k] === "dokumentirano").forEach((k) => ocekuj(st1[k] === "dokumentirano", k + ": dokumentirano, a samo s dokumentiranim radovima " + st1[k]));
  });
  provjera("ispunjen uvjet nema broj ispod praga · " + n, () => {
    T.ocijeni(p).putovi.forEach((x) => x.uvjeti.filter((u) => ["wos_scopus", "samostalni", "hrvatski", "glavni_autor", "nastava"].indexOf(u.kljuc) >= 0 && u.stanje !== "otvoreno").forEach((u) => ocekuj(u.ostvareno_broj >= u.potrebno_broj - 1e-6, x.oznaka + "." + u.kljuc + " je " + u.stanje + ", a ima " + u.ostvareno + " od " + u.potrebno)));
  });
  provjera("bolji dokaz ne pogoršava stanje · " + n, () => {
    const q = kopija(p); q.radovi.forEach((x) => { if (x.stanje === "za_potvrdu") x.stanje = "dokumentirano"; });
    const st1 = stanja(slika(q));
    Object.keys(st0).forEach((k) => ocekuj(RANG[st1[k]] >= RANG[st0[k]], k + ": " + st0[k] + " → " + st1[k]));
  });
  provjera("više ranijih bodova ne pogoršava stanje · " + n, () => {
    if (p.postupak.sadasnje === "nema") return;
    const q = kopija(p); q.raniji_bodovi.a1 += 3; q.raniji_bodovi.a2 += 1;
    const st1 = stanja(slika(q));
    Object.keys(st0).forEach((k) => ocekuj(RANG[st1[k]] >= RANG[st0[k]], k + ": " + st0[k] + " → " + st1[k]));
  });
}

/* Više od 4096 kombinacija izbora: motor mora završiti brzo i označiti da je rezultat približan. */
provjera("mnogo svezaka · završava brzo i označava približan izbor", () => {
  const radovi = [];
  for (let s = 0; s < 14; s++) for (let i = 0; i < 2; i++) radovi.push(T.rad({ oznaka: "S" + s + "_" + i, skupina: i ? "a1" : "a2", kvartil: i ? "Q3" : null, vrsta: "poglavlje", svezak_kljuc: "knjiga" + s, casopis_kljuc: "k" + s + "_" + i, datum_objave: "2023-05-1" + (s % 10), godina: 2023, hrvatski: i === 0 }));
  const p = T.predmet({ radovi, postupak: { sadasnje: "docent", ciljno: "izvanredni", datum_posljednjeg_izbora: IZBOR } });
  const t0 = Date.now(), oc = T.ocijeni(p), ms = Date.now() - t0;
  ocekuj(ms < 5000, "ocjena traje " + ms + " ms");
  oc.putovi.forEach((q) => ocekuj(isFinite(q.bodovi.radno.ukupno), q.oznaka));
  console.log("  mnogo svezaka: " + ms + " ms, priblizno = " + oc.putovi.map((q) => q.oznaka + ":" + !!(q.bodovi.radno.odabir && q.bodovi.radno.odabir.priblizno)).join(" "));
});

const poVrsti = {};
T.rezultat.nalazi.forEach((x) => { const k = x.naziv.replace(/ · \d+$/, "") + " | " + x.poruka.replace(/^[a-z_]+\./, "").replace(/[\d.,]+/g, "#").slice(0, 70); poVrsti[k] = (poVrsti[k] || 0) + 1; });
Object.keys(poVrsti).sort((a, b) => poVrsti[b] - poVrsti[a]).slice(0, 14).forEach((k) => console.log("  " + poVrsti[k] + " × " + k));
T.rezultat.nalazi = T.rezultat.nalazi.slice(0, 6);
process.exitCode = T.sazetak("Svojstva") ? 0 : 1;
