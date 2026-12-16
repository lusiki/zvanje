/* Izmišljeni datumi i radovi za provjeru odvojenih razdoblja i prijenosa bodova. */
const T = require("./pomocno.js");
const { M, pravila, DANAS, predmet, rad, ocijeni, provjera, ocekuj } = T;
const zvanje = "2020-05-01", mjesto = "2021-08-03", pokretanje = "2026-06-18";

function dvaIzbora() {
  const p = predmet({
    postupak: {
      datum_znanstvenog_izbora: zvanje, datum_posljednjeg_izbora: mjesto,
      datum_pokretanja: pokretanje, odabrani_put: "visi_redovni",
      prethodni_izbori: [{ datum: zvanje }, { datum: mjesto }]
    },
    radovi: [rad({ oznaka: "X", godina: 2020, datum_objave: "2020-11-02" })],
    raniji_bodovi: { datum_izbora: zvanje, a1: 6, a2: 4, a3: 3, glavni_autor: 1 }
  });
  p.raniji_radovi = [];
  return p;
}

function ocjena(p) { return ocijeni(p).put("visi_redovni"); }
function pogreske(p) { return M.provjeriPredmet(p, pravila, DANAS); }

provjera("Odvojeni izbori vrijede samo za radove na odabranom redovnom putu", () => {
  const p = dvaIzbora(), o = ocijeni(p), v = o.put("visi_redovni");
  ocekuj(!pogreske(p).length, pogreske(p).join(" "));
  ocekuj(o.rokovi.izbor === mjesto && v.razdoblje.od === mjesto);
  ocekuj(v.razdoblje_radova.od === zvanje && v.razdoblje_radova.do === pokretanje);
  ocekuj(v.radovi.X.priznat && v.bodovi.dokumentirano.ukupno === 1);
  ocekuj(v.uvjet("bodovi_kumulativno").ostvareno_broj === 14);
  ["visi_prijelazni", "reizbor", "natjecaj"].forEach((put) => {
    const drugi = o.put(put);
    ocekuj(drugi.razdoblje_radova.od === mjesto && !drugi.radovi.X.ulazi, put);
  });
  p.postupak.odabrani_put = "reizbor";
  ocekuj(ocjena(p).radovi.X.priznat, "Ocjena ovisi o putu koji se računa.");
});

provjera("Bez obiju aktivnih odluka ostaje datum radnog mjesta", () => {
  [0, 1].forEach((i) => {
    const p = dvaIzbora();
    p.postupak.prethodni_izbori[i].neaktivan = true;
    ocekuj(M.izborZaRadove(p.postupak) === mjesto && !ocjena(p).radovi.X.ulazi);
  });
  const p = dvaIzbora();
  p.postupak.sadasnje = "nema";
  ocekuj(M.izborZaRadove(p.postupak) === null);
});

provjera("Datum izbora je isključen, a datum pokretanja uključen", () => {
  const p = dvaIzbora();
  [[zvanje, "prije"], ["2020-05-02", "nakon"], [pokretanje, "nakon"], ["2026-06-19", "poslije_presjeka"]].forEach(([dan, razdoblje]) => {
    const r = rad({ godina: +dan.slice(0, 4), datum_objave: dan });
    ocekuj(M.razdobljeRada(r, p.postupak).razdoblje === razdoblje, dan);
  });
});

provjera("Donja granica objave vrijedi samo za radni zbroj", () => {
  const p = dvaIzbora(), r = p.radovi[0];
  r.datum_objave = null;
  r.objava_ne_prije = "2020-08-10";
  const v = ocjena(p);
  ocekuj(v.bodovi.radno.ukupno === 1 && v.bodovi.dokumentirano.ukupno === 0);
  ocekuj(!v.radovi.X.razdoblje_pouzdano && v.uvjet("glavni_autor").dokumentirano_broj === 1);
  p.postupak.datum_pokretanja = "2020-08-09";
  ocekuj(M.razdobljeRada(r, p.postupak).razdoblje === "poslije_presjeka");
});

provjera("Nepodudarno razdoblje ne prenosi ni bodove ni autorstvo", () => {
  const p = dvaIzbora();
  p.raniji_bodovi.datum_izbora = mjesto;
  const v = ocjena(p), k = v.uvjet("bodovi_kumulativno");
  ocekuj(k.neuskladjeno_razdoblje && !k.raniji_primjenjuju_se && k.ostvareno_broj === null && k.stanje === "otvoreno");
  ocekuj(v.uvjet("glavni_autor").ostvareno_broj === 1);
  ocekuj(p.raniji_bodovi.a1 === 6 && p.raniji_bodovi.datum_izbora === mjesto);
});

provjera("Stariji predmet bez oznake razdoblja i strukturiranog popisa ostaje čitljiv", () => {
  const p = dvaIzbora();
  delete p.raniji_bodovi.datum_izbora;
  delete p.postupak.datum_znanstvenog_izbora;
  p.raniji_radovi = [{ naslov: "Raniji članak" }];
  ocekuj(M.bodoviRanijihRadova(p.raniji_radovi) === null && !pogreske(p).length);
  ocekuj(ocjena(p).uvjet("bodovi_kumulativno").ostvareno_broj === 13);
});

provjera("Popis provjerava ručni unos po skupinama bez dvostrukog zbrajanja", () => {
  const p = dvaIzbora();
  p.raniji_radovi = [
    { oznaka: "A", skupina: "a1", bodovi: 6, ubrojen: true },
    { oznaka: "B", skupina: "a2", bodovi: 4, ubrojen: true },
    { oznaka: "C", skupina: "a3", bodovi: 3, ubrojen: true },
    { oznaka: "D", skupina: "a3", bodovi: 1, ubrojen: false }
  ];
  const z = M.bodoviRanijihRadova(p.raniji_radovi);
  ocekuj(!pogreske(p).length && z.ukupno === 13 && z.broj === 3);
  const k = ocjena(p).uvjet("bodovi_kumulativno");
  ocekuj(k.ostvareno_broj === 14 && k.stanje === "dokumentirano");
  p.raniji_radovi[2].skupina = "a2";
  const promjena = ocjena(p).uvjet("bodovi_kumulativno");
  ocekuj(promjena.neuskladjeni_raniji && promjena.stanje === "za_potvrdu" && promjena.ostvareno_broj === 14);
});

provjera("Isti rad ne može dvaput u obračun", () => {
  const p = dvaIzbora();
  p.raniji_radovi = [{ oznaka: "X", skupina: "a2", bodovi: 1, ubrojen: true }];
  ocekuj(pogreske(p).length > 0);
  p.raniji_radovi[0].oznaka = "A";
  p.raniji_radovi.push({ ...p.raniji_radovi[0] });
  ocekuj(pogreske(p).length > 0);
});

provjera("Ograničenje može samo smanjiti priznate bodove i čuva kvartil", () => {
  const p = dvaIzbora(), r = p.radovi[0];
  r.bodovni_limit = 0.4;
  r.bodovni_limit_razlog = "Traži se dio bodova.";
  ocekuj(!pogreske(p).length && ocjena(p).bodovi.dokumentirano.ukupno === 0.4 && r.kvartil === "Q3");
  r.bodovni_limit = 10;
  ocekuj(ocjena(p).bodovi.radno.ukupno === 1);
  r.bodovni_limit = 0;
  ocekuj(ocjena(p).bodovi.radno.ukupno === 0);
});

provjera("Uvoz odbija neispravne datume, ograničenja i ranije bodove", () => {
  [
    p => { p.postupak.datum_znanstvenog_izbora = "2022-02-29"; },
    p => { p.raniji_bodovi.datum_izbora = "2021-13-01"; },
    p => { p.radovi[0].objava_ne_prije = "2020"; },
    p => { p.radovi[0].bodovni_limit = -1; },
    p => { p.radovi[0].bodovni_limit_razlog = 4; },
    p => { p.raniji_radovi = [{ oznaka: "A", skupina: "a2", bodovi: -1, ubrojen: true }]; },
    p => { p.raniji_radovi = [{ oznaka: "A", skupina: "a2", bodovi: 1, ubrojen: "ne" }]; }
  ].forEach((promijeni) => {
    const p = dvaIzbora();
    promijeni(p);
    ocekuj(pogreske(p).length > 0, String(promijeni));
  });
});

provjera("Zarezi između prezimena i inicijala ne mijenjaju doprinos", () => {
  const r = rad({ autori: ["Alfa, A.", "Beta, B.", "Gama, C."], broj_autora: 3 });
  for (const veznik of [", ", " i ", ", & "]) {
    for (const godina of ["", " (2024)."]) {
      r.prikaz.referenca = "Alfa, A., Beta, B." + veznik + "Gama, C." + godina + " " + r.naslov + ".";
      const razlike = M.uskladjenostPrikaza(r).razlike;
      ocekuj(!M.promijenjeneZa(razlike, "doprinos_pristupnika").length, r.prikaz.referenca);
    }
  }
});

provjera("Dodavanje, uklanjanje i promjena redoslijeda autora traže provjeru doprinosa", () => {
  const r = rad();
  r.prikaz.referenca = "Alfa, A., Beta, B., & Gama, C. (2024). " + r.naslov + ".";
  for (const popis of [
    ["Alfa, A.", "Beta, B."],
    ["Alfa, A.", "Beta, B.", "Gama, C.", "Delta, D."],
    ["Beta, B.", "Alfa, A.", "Gama, C."]
  ]) {
    r.autori = popis;
    ocekuj(M.uskladjenostPrikaza(r).razlike.includes("autori"));
  }
});

provjera("Isti svezak ne može dati različite radove u dva razdoblja", () => {
  const p = predmet({
    postupak: { sadasnje: "izvanredni", ciljno: "redoviti" },
    raniji_bodovi: { a1: 9.5, a2: 3, a3: 3 },
    radovi: [
      rad({ oznaka: "A", kvartil: "Q1" }),
      rad({ oznaka: "B", skupina: "a2" }),
      rad({ oznaka: "C", godina: 2020, ranije_bodovan: false, vrsta: "poglavlje", svezak_kljuc: "isti" }),
      rad({ oznaka: "D", status_objave: "prihvacen", zbornik: true, svezak_kljuc: "isti", broj_autora: 9 }),
      rad({ oznaka: "E", status_objave: "prihvacen", skupina: "a3", broj_autora: 8 })
    ]
  });
  for (const radovi of [p.radovi, p.radovi.slice().reverse()]) {
    const v = ocijeni({ ...p, radovi }).put("reizbor");
    ocekuj(v.bodovi.radno.tocno.ukupno === 3.3125 && v.bodovi.dokumentirano.tocno.ukupno === 3.3125);
    ocekuj(v.radovi.C.priznato_kumulativno === 1 && v.radovi.E.priznat);
    ocekuj(v.radovi.D.priznato === 0 && v.radovi.D.priznato_kumulativno === 0);
    ocekuj(v.uvjet("bodovi_kumulativno").stanje === "dokumentirano");
    ocekuj(v.bodovi.radno.odabir.najveci_zbroj.ukupno > v.bodovi.radno.ukupno);
  }
});

provjera("Noviji rad istog profila može biti nužan i uz manju punu vrijednost", () => {
  const p = predmet({
    postupak: { sadasnje: "izvanredni", ciljno: "redoviti" },
    raniji_bodovi: { a1: 10, a2: 7, a3: 4 },
    radovi: [
      rad({ oznaka: "A", kvartil: "Q1" }),
      rad({ oznaka: "B", godina: 2020, ranije_bodovan: false, vrsta: "poglavlje", svezak_kljuc: "isti" }),
      rad({ oznaka: "C", vrsta: "poglavlje", svezak_kljuc: "isti", broj_autora: 5 })
    ]
  });
  const v = ocijeni(p).put("reizbor");
  ocekuj(v.radovi.B.iskljuceno === "isti_svezak" && v.radovi.C.priznato_kumulativno === 0.5);
  ocekuj(v.uvjet("bodovi_nakon").stanje === "dokumentirano" && v.bodovi.radno.ukupno === 3);
});

process.exitCode = T.sazetak("Razdoblja i raniji bodovi") ? 0 : 1;
