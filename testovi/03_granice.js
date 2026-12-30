/*
  GRANICE · tik ispod praga, točno na pragu i tik iznad
  ----------------------------------------------------------------------------
  Za svaki prag i svako ograničenje slaže se izmišljeni predmet koji je za jednu osminu boda ispod,
  točno na pragu ili iznad njega. Očekivani ishod dolazi iz neovisnog prijepisa propisa (propis.js),
  a ne iz datoteke pravila.
*/
const T = require("./pomocno.js");
const PROPIS = require("./propis.js");
const { provjera, ocekuj, blizu, rad } = T;

const IZBOR = "2021-06-01";
const RAZINA = { docent: 1, izvanredni: 2, redoviti: 3, trajni: 4 };
const MJESTA = ["nema", "docent", "izvanredni", "redoviti", "trajni"];
const zbroj = (a) => a.reduce((x, y) => x + y, 0);
let redni = 0;

/* Radovi a1 u različitim časopisima koji zajedno daju točno zadani zbroj: cijeli bodovi, polovine i osmine. */
function radoviZa(ukupno, rezim, dodatno) {
  const out = [];
  let ostatak = Math.round(ukupno * 8);
  const jedan = () => { redni += 1; return Object.assign({ oznaka: "G" + redni, skupina: "a1", kvartil: "Q3", casopis_kljuc: "g" + redni, datum_objave: "2023-03-0" + (1 + (redni % 9)), godina: 2023, wos_scopus: true }, dodatno || {}); };
  while (ostatak >= 8) { out.push(rad(Object.assign(jedan(), { broj_autora: 1 }))); ostatak -= 8; }
  while (ostatak >= 4) { out.push(rad(Object.assign(jedan(), { broj_autora: rezim === "redovni" ? 5 : 4, samostalni: false }))); ostatak -= 4; }
  while (ostatak >= 1) { out.push(rad(Object.assign(jedan(), { broj_autora: 8, samostalni: false }))); ostatak -= 1; }
  return out;
}
function slucaj(sadasnje, ciljno, radovi, raniji, dodatno) {
  return T.predmet(Object.assign({ radovi, raniji_bodovi: raniji || { a1: 0, a2: 0, a3: 0, glavni_autor: 0 },
    postupak: Object.assign({ sadasnje, ciljno, zaposlenik: sadasnje !== "nema", natjecaj_otvoren: true, datum_posljednjeg_izbora: sadasnje === "nema" ? null : IZBOR, datum_pokretanja: null, prethodni_izbori: sadasnje === "nema" ? [] : [{ datum: IZBOR, opis: "Izbor" }] }, (dodatno && dodatno.postupak) || {}) }, dodatno && dodatno.ostalo));
}
const ispunjen = (u) => !!u && u.stanje !== "otvoreno";
const uvjetiRadova = (q) => q.uvjeti.filter((u) => u.podrucje === "radovi");
const sviIspunjeni = (q) => uvjetiRadova(q).every(ispunjen);

/* ---------- A. Pragovi bodova, redovni kriteriji ---------- */
for (const [oznakaPuta, vrsta] of [["visi_redovni", "izbor"], ["reizbor", "reizbor"]]) {
  const tablica = PROPIS.redovni[vrsta];
  for (const L of Object.keys(tablica).map(Number)) {
    const t = tablica[L];
    if (!t.nakon) continue;
    const sadasnje = vrsta === "reizbor" ? MJESTA[L] : MJESTA[L - 1], ciljno = vrsta === "reizbor" ? MJESTA[Math.min(4, L + 1)] : MJESTA[L];
    const N = zbroj(t.nakon);
    for (const [naziv, pomak, ocekivano] of [["tik ispod", -0.125, false], ["točno", 0, true], ["tik iznad", 0.125, true]]) {
      provjera("redovni " + vrsta + " razina " + L + " · bodovi nakon izbora " + naziv + " praga " + N, () => {
        const p = slucaj(sadasnje, ciljno, radoviZa(N + pomak, "redovni"), { a1: t.kumulativno[0], a2: t.kumulativno[1], a3: t.kumulativno[2], glavni_autor: 9 });
        const q = T.put(p, oznakaPuta), u = T.uvjet(q, "bodovi_nakon");
        ocekuj(ispunjen(u) === ocekivano, "motor: " + u.stanje + ", ima " + u.ostvareno + ", treba " + u.potrebno);
        if (ocekivano) ocekuj(u.stanje === "dokumentirano", "sve je dokumentirano, a stanje je " + u.stanje);
      });
      provjera("redovni " + vrsta + " razina " + L + " · karijerni zbroj " + naziv + " praga " + zbroj(t.kumulativno), () => {
        const raniji = { a1: t.kumulativno[0] - t.nakon[0], a2: t.kumulativno[1] - t.nakon[1], a3: t.kumulativno[2] - t.nakon[2], glavni_autor: 9 };
        const p = slucaj(sadasnje, ciljno, radoviZa(N + pomak, "redovni"), raniji);
        const u = T.uvjet(T.put(p, oznakaPuta), "bodovi_kumulativno");
        ocekuj(ispunjen(u) === ocekivano, "motor: " + u.stanje + ", ima " + u.ostvareno + ", treba " + u.potrebno);
      });
    }
  }
}
for (const [naziv, pomak, ocekivano] of [["tik ispod", -0.125, false], ["točno", 0, true], ["tik iznad", 0.125, true]]) {
  provjera("redovni natječaj za docenta · karijerni zbroj " + naziv + " praga 6", () => {
    const p = slucaj("nema", "docent", radoviZa(6 + pomak, "redovni"));
    const u = T.uvjet(T.put(p, "natjecaj"), "bodovi_kumulativno");
    ocekuj(ispunjen(u) === ocekivano, "motor: " + u.stanje + ", ima " + u.ostvareno);
  });
}

/* ---------- B. Višak se prenosi samo naniže (čl. 30. st. 11.) ---------- */
const jedinice = (skupina, n) => Array.from({ length: n }, () => { redni += 1; return rad({ oznaka: "V" + redni, skupina, kvartil: skupina === "a1" ? "Q3" : null, casopis_kljuc: "v" + redni, datum_objave: "2023-05-10", godina: 2023 }); });
const visoki = { a1: 20, a2: 20, a3: 20, glavni_autor: 9 };
provjera("prijenos · a1 za osminu ispod, a2 i a3 obilni: nije ispunjeno", () => {
  const p = slucaj("docent", "izvanredni", radoviZa(1.875, "redovni").concat(jedinice("a2", 8), jedinice("a3", 8)), visoki);
  ocekuj(!ispunjen(T.uvjet(T.put(p, "visi_redovni"), "bodovi_nakon")), "niža skupina ne smije pokriti višu");
});
provjera("prijelaz · a1 točno, a2 nula, a3 obilan: nije ispunjeno", () => {
  const p = slucaj("docent", "izvanredni", radoviZa(2, "redovni").concat(jedinice("a3", 10)), visoki);
  ocekuj(!ispunjen(T.uvjet(T.put(p, "visi_redovni"), "bodovi_nakon")), "a3 ne smije pokriti a2");
});
provjera("prijenos · a1 točno, a2 pokriva i a3: ispunjeno", () => {
  const p = slucaj("docent", "izvanredni", radoviZa(2, "redovni").concat(jedinice("a2", 3)), visoki);
  ocekuj(ispunjen(T.uvjet(T.put(p, "visi_redovni"), "bodovi_nakon")), "višak a2 pokriva a3");
});

/* ---------- C. Udio autora ---------- */
for (const rezim of ["redovni", "prijelazni"]) for (const [n, f] of PROPIS[rezim].udio) {
  provjera(rezim + " · bodovi rada Q1 s " + n + " autora", () => {
    const r = rad({ kvartil: "Q1", broj_autora: n });
    ocekuj(blizu(T.M.bodoviRadaTocno(r, T.pravila.rezimi[rezim]), PROPIS[rezim].bodovi.a1_Q1 * f), "motor " + T.M.bodoviRadaTocno(r, T.pravila.rezimi[rezim]));
  });
}

/* ---------- D. Ograničenja ---------- */
function nakonZbroj(p, oznakaPuta) { const q = T.put(p, oznakaPuta || "visi_redovni"); return q.bodovi.radno; }
const uIstom = (n, o) => Array.from({ length: n }, (_, i) => { redni += 1; return rad(Object.assign({ oznaka: "C" + redni, casopis_kljuc: "isti", casopis: "Isti časopis", kvartil: "Q3", datum_objave: "2023-0" + (1 + i) + "-15", godina: 2023 }, o || {})); });
for (const [n, ocekivano] of [[3, 3], [4, 3.5], [6, 3.5]]) provjera("isti časopis Q3 · " + n + " radova daje " + ocekivano + " (polovina od 7, čl. 30. st. 12.)", () => {
  const b = nakonZbroj(slucaj("docent", "izvanredni", uIstom(n), visoki));
  ocekuj(blizu(b.a1, ocekivano), "motor priznaje " + b.a1);
});
provjera("isti časopis Q1 · četiri rada, bez ograničenja", () => { const b = nakonZbroj(slucaj("docent", "izvanredni", uIstom(4, { kvartil: "Q1" }), visoki)); ocekuj(blizu(b.a1, 10), "motor priznaje " + b.a1); });
provjera("isti časopis Q2 · četiri rada, bez ograničenja", () => { const b = nakonZbroj(slucaj("docent", "izvanredni", uIstom(4, { kvartil: "Q2" }), visoki)); ocekuj(blizu(b.a1, 8), "motor priznaje " + b.a1); });
/* Stavak 12. govori o istom znanstvenom časopisu. Knjiga, poglavlje i rad u zborniku nisu radovi u časopisu. */
provjera("knjiga a2 nije pod ograničenjem istog časopisa, redovni, razina 2", () => {
  const b = nakonZbroj(slucaj("docent", "izvanredni", [rad({ oznaka: "K1", skupina: "a2", vrsta: "knjiga", kvartil: null, casopis: "Izdavač", casopis_kljuc: "izd", datum_objave: "2023-05-05", godina: 2023 })], visoki));
  ocekuj(blizu(b.a2, 2.25), "motor priznaje " + b.a2 + " od 2,25 i odbija kao isti časopis");
});
provjera("knjiga a1 nije pod ograničenjem istog časopisa, prijelazni, razina 2", () => {
  const b = nakonZbroj(slucaj("docent", "izvanredni", [rad({ oznaka: "K2", skupina: "a1", vrsta: "knjiga", kvartil: null, casopis: "Izdavač", casopis_kljuc: "izd", datum_objave: "2023-05-05", godina: 2023 })], visoki), "visi_prijelazni");
  ocekuj(blizu(b.a1, 3), "motor priznaje " + b.a1 + " od 3 i odbija kao isti časopis");
});
provjera("knjiga a3 nije pod ograničenjem istog časopisa, reizbor docenta", () => {
  const b = nakonZbroj(slucaj("docent", "izvanredni", [rad({ oznaka: "K3", skupina: "a3", vrsta: "knjiga", kvartil: null, casopis: "Izdavač", casopis_kljuc: "izd", datum_objave: "2023-05-05", godina: 2023 })], visoki), "reizbor");
  ocekuj(blizu(b.a3, 1.5), "motor priznaje " + b.a3 + " od 1,5 i odbija kao isti časopis");
});
provjera("poglavlje i članak istog naziva publikacije ne dijele ograničenje časopisa", () => {
  const radovi = uIstom(4).concat([rad({ oznaka: "P1", vrsta: "poglavlje", kvartil: null, casopis_kljuc: "isti", casopis: "Isti časopis", svezak_kljuc: "knjiga-1", datum_objave: "2023-09-09", godina: 2023 })]);
  const b = nakonZbroj(slucaj("docent", "izvanredni", radovi, visoki));
  ocekuj(blizu(b.a1, 4.5), "motor priznaje " + b.a1 + ", očekivano 3,5 za članke i 1 za poglavlje");
});
for (const [n, ocekivano] of [[4, 4], [5, 14 / 3], [7, 14 / 3]]) provjera("urednička uloga · " + n + " radova daje " + T.M.zaokruzi(ocekivano) + " (trećina od 14, čl. 30. st. 13.)", () => {
  const radovi = Array.from({ length: n }, (_, i) => rad({ oznaka: "U" + i, urednik: true, casopis_kljuc: "u" + i, datum_objave: "2023-04-1" + i, godina: 2023 }));
  const b = nakonZbroj(slucaj("docent", "izvanredni", radovi, visoki));
  ocekuj(blizu(b.tocno.a1, ocekivano, 1e-6), "motor priznaje " + b.tocno.a1);
});
provjera("zbornici · dva rada a2 iz različitih zbornika daju 1,333 (trećina od 4, čl. 30. st. 9.)", () => {
  const radovi = [1, 2].map((i) => rad({ oznaka: "Z" + i, skupina: "a2", kvartil: null, zbornik: true, svezak_kljuc: "zb" + i, casopis_kljuc: "zb" + i, datum_objave: "2023-04-1" + i, godina: 2023 }));
  const b = nakonZbroj(slucaj("docent", "izvanredni", radovi, visoki));
  ocekuj(blizu(b.tocno.a2, 4 / 3, 1e-6), "motor priznaje " + b.tocno.a2);
});
provjera("zbornici · dva rada iz istog zbornika, priznaje se jedan (čl. 30. st. 8.)", () => {
  const radovi = [1, 2].map((i) => rad({ oznaka: "Y" + i, skupina: "a2", kvartil: null, zbornik: true, svezak_kljuc: "zbX", casopis_kljuc: "zbX" + i, datum_objave: "2023-04-1" + i, godina: 2023 }));
  ocekuj(blizu(nakonZbroj(slucaj("docent", "izvanredni", radovi, visoki)).a2, 0.75));
});
provjera("dva poglavlja iste knjige, priznaje se jedno (čl. 30. st. 10.)", () => {
  const radovi = [1, 2].map((i) => rad({ oznaka: "P" + i, vrsta: "poglavlje", kvartil: null, svezak_kljuc: "isbn-1", casopis_kljuc: "kn" + i, datum_objave: "2023-04-1" + i, godina: 2023 }));
  ocekuj(blizu(nakonZbroj(slucaj("docent", "izvanredni", radovi, visoki)).a1, 1));
});
provjera("dva prihvaćena rada, priznaje se vrjedniji (čl. 30. st. 17.)", () => {
  const radovi = [["Q1", "A"], ["Q3", "B"]].map(([k, o]) => rad({ oznaka: "PR" + o, kvartil: k, status_objave: "prihvacen", datum_prihvata: "2026-10-0" + (o === "A" ? 1 : 2), godina: 2026, casopis_kljuc: "pr" + o }));
  ocekuj(blizu(nakonZbroj(slucaj("docent", "izvanredni", radovi, visoki)).a1, 2.5));
});
const iskljucenja = [["prihvaćena knjiga", { vrsta: "knjiga", kvartil: null, status_objave: "prihvacen", datum_prihvata: "2026-10-01", godina: 2026 }], ["nerecenzirani rad", { recenziran: false }], ["rad bodovan u ranijem izboru", { ranije_bodovan: true }], ["rad bez kvačice", { ubrojen: false }], ["rad u stanju otvoreno", { stanje: "otvoreno" }], ["rad u postupku objave", { status_objave: "u_postupku" }], ["rad bez skupine", { skupina: null, kvartil: null }]];
for (const [naziv, o] of iskljucenja) provjera("ne boduje se · " + naziv, () => {
  const b = nakonZbroj(slucaj("docent", "izvanredni", [rad(Object.assign({ oznaka: "X1", datum_objave: "2023-05-05", godina: 2023 }, o))], visoki));
  ocekuj(blizu(b.ukupno, 0), "motor priznaje " + b.ukupno);
});

/* ---------- E. Datumi ---------- */
for (const [datum, ocekivano, naziv] of [["2021-06-01", 0, "na dan izbora"], ["2021-06-02", 1, "dan nakon izbora"], ["2021-05-31", 0, "dan prije izbora"]]) provjera("razdoblje · rad objavljen " + naziv, () => {
  const b = nakonZbroj(slucaj("docent", "izvanredni", [rad({ oznaka: "D1", datum_objave: datum, godina: 2021 })], visoki));
  ocekuj(blizu(b.ukupno, ocekivano), "motor priznaje " + b.ukupno);
});
for (const [datum, ocekivano, naziv] of [["2026-11-20", 1, "na dan pokretanja"], ["2026-11-21", 0, "dan nakon pokretanja"]]) provjera("presjek · rad objavljen " + naziv + " (Zakon, čl. 43. st. 5.)", () => {
  const p = slucaj("docent", "izvanredni", [rad({ oznaka: "D2", datum_objave: datum, godina: 2026 })], visoki, { postupak: { datum_pokretanja: "2026-11-20" } });
  ocekuj(blizu(nakonZbroj(p).ukupno, ocekivano), "motor priznaje " + nakonZbroj(p).ukupno);
});
provjera("razdoblje · godina jednaka godini izbora bez datuma ne može biti dokumentirana", () => {
  const p = slucaj("docent", "izvanredni", radoviZa(4, "redovni").map((r) => Object.assign(r, { datum_objave: null, godina: 2021 })), visoki);
  const u = T.uvjet(T.put(p, "visi_redovni"), "bodovi_nakon");
  ocekuj(u.stanje !== "dokumentirano", "stanje je " + u.stanje);
});

/* ---------- F. Glavni ili samostalni autor (tablica 15) ---------- */
for (const L of [2, 3, 4]) for (const [pomak, ocekivano] of [[-1, false], [0, true]]) provjera("glavni autor · razina " + L + ", " + (PROPIS.redovni.izbor[L].glavni_autor + pomak) + " radova", () => {
  const treba = PROPIS.redovni.izbor[L].glavni_autor;
  const radovi = Array.from({ length: 3 }, (_, i) => rad({ oznaka: "GA" + i, broj_autora: 2, samostalni: false, glavni_autor: i === 0, casopis_kljuc: "ga" + i, datum_objave: "2023-02-1" + i, godina: 2023 }));
  const p = slucaj(MJESTA[L - 1], MJESTA[L], radovi, { a1: 30, a2: 30, a3: 30, glavni_autor: treba - 1 + pomak });
  ocekuj(ispunjen(T.uvjet(T.put(p, "visi_redovni"), "glavni_autor")) === ocekivano);
});

/* ---------- G. Prijelazni kriteriji ---------- */
for (const L of [2, 3, 4]) {
  const N = zbroj(PROPIS.prijelazni.nakon[L]);
  const temelj = (ukupno) => { const r = radoviZa(ukupno, "prijelazni"); r[0].hrvatski = true; r[0].prikaz.jezik = "Hrvatski"; return r; };
  for (const [naziv, pomak, ocekivano] of [["tik ispod", -0.125, false], ["točno", 0, true], ["tik iznad", 0.125, true]]) provjera("prijelazni izbor razina " + L + " · bodovi " + naziv + " praga " + N, () => {
    const q = T.put(slucaj(MJESTA[L - 1], MJESTA[L], temelj(N + pomak)), "visi_prijelazni");
    ocekuj(ispunjen(T.uvjet(q, "bodovi_nakon")) === ocekivano, T.uvjet(q, "bodovi_nakon").ostvareno);
    if (ocekivano) ocekuj(sviIspunjeni(q), "neki uvjet o radovima nije ispunjen: " + uvjetiRadova(q).map((u) => u.kljuc + " " + u.stanje).join(", "));
  });
  provjera("prijelazni izbor razina " + L + " · bez rada na hrvatskom nije ispunjeno", () => {
    const q = T.put(slucaj(MJESTA[L - 1], MJESTA[L], radoviZa(N, "prijelazni")), "visi_prijelazni");
    ocekuj(!ispunjen(T.uvjet(q, "hrvatski")));
  });
  provjera("prijelazni izbor razina " + L + " · jedan samostalni rad nije dovoljan", () => {
    const r = temelj(N); r.forEach((x, i) => { if (i > 0) { x.broj_autora = 2; x.samostalni = false; x.autori = ["A. Primjer", "B. Drugi"]; } });
    ocekuj(!ispunjen(T.uvjet(T.put(slucaj(MJESTA[L - 1], MJESTA[L], r), "visi_prijelazni"), "samostalni")));
  });
}
provjera("prijelazni · WoSCC ili Scopus ne može se zamijeniti knjigom (Prilog I., čl. 18. st. 2.)", () => {
  const radovi = [rad({ oznaka: "W1", datum_objave: "2023-01-10", godina: 2023, hrvatski: true }), rad({ oznaka: "W2", vrsta: "knjiga", kvartil: null, wos_scopus: false, datum_objave: "2023-02-10", godina: 2023 }), rad({ oznaka: "W3", skupina: "a2", kvartil: null, wos_scopus: false, datum_objave: "2023-03-10", godina: 2023 })];
  const u = T.uvjet(T.put(slucaj("docent", "izvanredni", radovi), "visi_prijelazni"), "wos_scopus");
  ocekuj(!ispunjen(u) && blizu(u.ostvareno_broj, 1), "motor: " + u.stanje + ", " + u.ostvareno);
});
provjera("prijelazni · indeksiran zbornik donosi bodove a1, ali ne ispunjava uvjet za časopise (Prilog I., čl. 18. st. 2.)", () => {
  const radovi = [1, 2].map(i => rad({ oznaka: "Z" + i, zbornik: true, svezak_kljuc: "sv" + i, wos_scopus: true }));
  for (const brojCasopisa of [0, 1, 2]) {
    radovi.forEach((r, i) => { r.zbornik = i >= brojCasopisa; });
    const put = T.put(slucaj("docent", "izvanredni", radovi), "visi_prijelazni");
    const u = put.uvjet("wos_scopus");
    ocekuj(blizu(put.bodovi.radno.a1, 2) && blizu(u.ostvareno_broj, brojCasopisa));
    ocekuj(ispunjen(u) === (brojCasopisa === 2));
  }
});
provjera("prijelazni · najveći zbroj mora sačuvati oba boda iz časopisa kad se ograničenja preklapaju", () => {
  const radovi = [
    rad({ oznaka: "I1", casopis_kljuc: "isti", urednik: true }),
    rad({ oznaka: "I2" }),
    rad({ oznaka: "I3", casopis_kljuc: "isti", wos_scopus: false }),
    rad({ oznaka: "I4", wos_scopus: false }),
    rad({ oznaka: "K", vrsta: "knjiga", kvartil: null, urednik: true, wos_scopus: false }),
    ...[1, 2, 3].map(i => rad({ oznaka: "A" + i, skupina: "a2", hrvatski: true }))
  ];
  const put = T.put(slucaj("nema", "docent", radovi), "natjecaj_prijelazni");
  // Za dva boda iz časopisa I1 i I2 vrijede po 1. I3 preostaje 0,5 do granice časopisa, knjizi 1 do granice uredništva.
  ocekuj(blizu(put.uvjet("wos_scopus").ostvareno_broj, 2));
  ocekuj(blizu(put.radovi.I3.priznato, 0.5) && blizu(put.radovi.K.priznato, 1));
  ocekuj(blizu(put.bodovi.radno.ukupno, 6.75));
});
provjera("prijelazni reizbor docenta · polovica uvjeta za izvanrednog profesora (Prilog I., čl. 38.)", () => {
  const q = T.put(slucaj("docent", "izvanredni", []), "reizbor_prijelazni");
  ocekuj(blizu(T.uvjet(q, "bodovi_nakon").potrebno_broj, 4) && blizu(T.uvjet(q, "wos_scopus").potrebno_broj, 1) && T.uvjet(q, "samostalni").potrebno_broj === 1 && T.uvjet(q, "hrvatski").potrebno_broj === 1);
});

/* ---------- H. Nastava (čl. 4. st. 4. do 6., 8. i 13.) ---------- */
for (const L of [2, 3, 4]) for (const udio of [1, 0.5]) for (const [pomak, ocekivano] of [[-0.01, false], [0, true]]) provjera("nastava · razina " + L + ", radno vrijeme " + udio + ", " + (pomak ? "ispod" : "točno"), () => {
  const treba = PROPIS.redovni.nastava[L] * udio;
  const p = slucaj(MJESTA[L - 1], MJESTA[L], [], null, { postupak: { udio_radnog_vremena: udio }, ostalo: { opci_uvjeti: { nastava: { normi_kumulativno: treba + pomak, normi_nakon_izbora: treba + pomak, stanje: "dokumentirano" } } } });
  const u = T.uvjet(T.put(p, "visi_redovni"), "nastava");
  ocekuj(blizu(u.potrebno_broj, treba) && ispunjen(u) === ocekivano, "motor traži " + u.potrebno_broj + ", stanje " + u.stanje);
});
provjera("nastava · docent nema uvjet nastave (čl. 4. st. 3.)", () => ocekuj(T.uvjet(T.put(slucaj("nema", "docent", []), "natjecaj"), "nastava") === null));
provjera("nastava · reizbor traži 2,5 norme nakon izbora (čl. 4. st. 8.)", () => ocekuj(blizu(T.uvjet(T.put(slucaj("docent", "izvanredni", []), "reizbor"), "nastava").potrebno_broj, 2.5)));

/* ---------- I. Posebni kriteriji (tablica 22 i Prilog II., tablica 1) ---------- */
const dop = (rezim, skupina, n, o) => Array.from({ length: n }, (_, i) => Object.assign({ rezim, oznaka: skupina + (20 + i), skupina, naziv: "Kriterij " + skupina + (20 + i), izvor: "", trazi_se: "", ostvareno: "Ostvareno.", stanje: "dokumentirano", ubrojen: true, nakon_izbora: true, dokazi: [] }, o || {}));
for (const rezim of ["redovni", "prijelazni"]) for (const L of [1, 2, 3, 4]) {
  const [ukupno, A, B, C] = PROPIS[rezim].doprinosi[L];
  const sadasnje = MJESTA[L - 1], ciljno = MJESTA[L], oznakaPuta = L === 1 ? (rezim === "redovni" ? "natjecaj" : "natjecaj_prijelazni") : (rezim === "redovni" ? "visi_redovni" : "visi_prijelazni");
  const ocjena = (a, b, c) => ispunjen(T.uvjet(T.put(slucaj(sadasnje, ciljno, [], null, { ostalo: { doprinosi: dop(rezim, "A", a).concat(dop(rezim, "B", b), dop(rezim, "C", c)) } }), oznakaPuta), "doprinosi"));
  const visak = ukupno - A - B - C;
  provjera(rezim + " posebni kriteriji razina " + L + " · točno najmanji brojevi (A " + (A + visak) + ", B " + B + ", C " + C + ")", () => ocekuj(ocjena(A + visak, B, C) === true));
  provjera(rezim + " posebni kriteriji razina " + L + " · jedan manje ukupno", () => ocekuj(ocjena(A + visak - 1, B, C) === false || A + visak - 1 < 0));
  provjera(rezim + " posebni kriteriji razina " + L + " · bez skupine B", () => ocekuj(ocjena(ukupno, 0, C) === false));
  if (C > 0) provjera(rezim + " posebni kriteriji razina " + L + " · bez skupine C, a ukupno dovoljno", () => ocekuj(ocjena(A + visak + C, B, 0) === false, "propis traži najmanje " + C + " iz skupine C, a motor prihvaća i bez njih"));
}
provjera("posebni kriterij u reizboru · jedan nakon izbora je dovoljan", () => ocekuj(ispunjen(T.uvjet(T.put(slucaj("docent", "izvanredni", [], null, { ostalo: { doprinosi: dop("redovni", "B", 1) } }), "reizbor"), "doprinosi"))));
provjera("posebni kriterij u reizboru · samo iz razdoblja prije izbora nije dovoljan", () => ocekuj(!ispunjen(T.uvjet(T.put(slucaj("docent", "izvanredni", [], null, { ostalo: { doprinosi: dop("redovni", "B", 3, { nakon_izbora: false }) } }), "reizbor"), "doprinosi"))));
for (const [n, ocekivano] of [[2, false], [3, true]]) provjera("mentorstva A1 · " + n + " obranjena rada nakon izbora, razina 2 (čl. 43. t. 1.)", () => {
  const mentorstva = Array.from({ length: n }, (_, i) => ({ student: "Student " + i, ustanova: "SP", datum: "2023-07-1" + i, naslov: "Rad", vrsta: "diplomski rad", uloga: "mentor" })).concat([{ student: "Stari", ustanova: "SP", datum: "2020-07-10", naslov: "Rad", vrsta: "diplomski rad", uloga: "mentor" }]);
  const d = [Object.assign(dop("redovni", "A", 1)[0], { oznaka: "A1" })].concat(dop("redovni", "B", 4));
  const u = T.uvjet(T.put(slucaj("docent", "izvanredni", [], null, { ostalo: { doprinosi: d, mentorstva } }), "visi_redovni"), "doprinosi");
  ocekuj(ispunjen(u) === ocekivano, "motor: " + u.stanje + " · " + u.napomena);
});

for (const rezim of ["redovni","prijelazni"]) provjera("mentorstva A1 · " + rezim + " · dvije vrste izvan diplomskih radova", () => {
  const d=[Object.assign(dop(rezim,"A",1)[0],{oznaka:"A1"})];
  const mentorstva=["diplomski rad","završni rad","specijalistički rad","doktorski rad"].map((vrsta,i)=>({
    student:"Student "+i,ustanova:"SP",datum:"2024-06-11",naslov:"Rad "+i,vrsta,uloga:"komentor"
  }));
  const put=T.put(slucaj("docent","izvanredni",[],null,{ostalo:{doprinosi:d,mentorstva}}),"visi_"+rezim);
  const pb=put.doprinosi[0].prebrojano;
  ocekuj(pb.broj===3 && pb.druga_vrsta===1 && pb.ukupno===4);
  ocekuj(!T.M.vrstaObraneA1("specijalistički rad",1));
});

/* ---------- J. Tri stanja ---------- */
provjera("stanja · radovi za potvrdu daju uvjet za potvrdu, a ne dokumentiran", () => {
  const p = slucaj("docent", "izvanredni", radoviZa(4, "redovni").map((r) => Object.assign(r, { stanje: "za_potvrdu" })), visoki);
  ocekuj(T.uvjet(T.put(p, "visi_redovni"), "bodovi_nakon").stanje === "za_potvrdu");
});
provjera("stanja · jedan rad za potvrdu bez kojeg prag nije dosegnut ruši dokumentiranost", () => {
  const r = radoviZa(4, "redovni"); r[0].stanje = "za_potvrdu";
  ocekuj(T.uvjet(T.put(slucaj("docent", "izvanredni", r, visoki), "visi_redovni"), "bodovi_nakon").stanje === "za_potvrdu");
});
provjera("stanja · raniji bodovi za potvrdu ne daju dokumentiran karijerni zbroj", () => {
  const p = slucaj("docent", "izvanredni", radoviZa(4, "redovni"), { a1: 20, a2: 20, a3: 20, glavni_autor: 9, stanje: "za_potvrdu" });
  ocekuj(T.uvjet(T.put(p, "visi_redovni"), "bodovi_kumulativno").stanje === "za_potvrdu");
});

provjera("stanja · odabir ranijih radova ne prenosi iznose u karijerni zbroj", () => {
  const p = slucaj("docent", "izvanredni", radoviZa(4, "redovni"), { a1: null, a2: null, a3: null, stanje: "otvoreno" });
  p.raniji_radovi = [{ oznaka: "P1", ubrojen: true, skupina: "a1", bodovi: null }];
  const put = T.put(p, "visi_redovni"), u = put.uvjet("bodovi_kumulativno");
  ocekuj(put.uvjet("bodovi_nakon").ostvareno_broj === 4 && u.ostvareno_broj === null && !ispunjen(u));
  ocekuj(u.napomena.includes("dvostruko bodovanje") && u.napomena.includes("prenesite") && u.napomena.includes("a1, a2 i a3"));
  p.raniji_bodovi.a1 = 1;
  p.raniji_bodovi.a2 = 0;
  const dio = T.put(p, "visi_redovni").uvjet("bodovi_kumulativno");
  ocekuj(dio.ostvareno_broj === null && dio.napomena.includes("za a3.") && !dio.napomena.includes("prenesite"));
});

process.exitCode = T.sazetak("Granice") ? 0 : 1;
