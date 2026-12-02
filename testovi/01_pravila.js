/*
  PRAVILA · dvostruki unos
  ----------------------------------------------------------------------------
  Svaki broj iz datoteke pravila uspoređuje se s neovisnim prijepisom iz propisa (propis.js).
  Uz to se provjerava da svaka tablica ima naveden izvor.
*/
const T = require("./pomocno.js");
const PROPIS = require("./propis.js");
const { pravila, M, provjera, ocekuj, blizu } = T;
const G = ["a1", "a2", "a3"];
const tri = (o) => (o ? G.map((g) => o[g]) : null);
const isto = (a, b) => (a === null || b === null ? a === b : a.length === b.length && a.every((x, i) => blizu(x, b[i])));

for (const rezim of ["redovni", "prijelazni"]) {
  const R = pravila.rezimi[rezim], Pp = PROPIS[rezim];
  Object.keys(Pp.bodovi).forEach((k) => provjera(rezim + " · bodovi " + k, () => ocekuj(R.bodovi[k] === Pp.bodovi[k], "pravila " + R.bodovi[k] + ", propis " + Pp.bodovi[k])));
  provjera(rezim + " · nema kategorija kojih u propisu nema", () => ocekuj(Object.keys(R.bodovi).sort().join() === Object.keys(Pp.bodovi).sort().join(), Object.keys(R.bodovi).join()));
  Pp.udio.forEach(([n, f]) => provjera(rezim + " · udio za " + n + " autora", () => ocekuj(blizu(M.udioAutora(n, R.udio_autora), f), "pravila " + M.udioAutora(n, R.udio_autora) + ", propis " + f)));
  [1, 2, 3, 4].forEach((L) => provjera(rezim + " · posebni kriteriji, razina " + L, () => {
    const d = R.doprinosi.izbor[L], p = Pp.doprinosi[L];
    ocekuj(d.ukupno === p[0] && d.A === p[1] && d.B === p[2] && (d.C || 0) === p[3], "pravila " + JSON.stringify(d) + ", propis ukupno " + p[0] + ", A " + p[1] + ", B " + p[2] + ", C " + p[3]);
  }));
  provjera(rezim + " · posebni kriterij u reizboru", () => ocekuj(R.doprinosi.reizbor.ukupno === Pp.doprinosi_reizbor && R.doprinosi.reizbor.samo_nakon_izbora === true, JSON.stringify(R.doprinosi.reizbor)));
  [1, 2, 3, 4].forEach((L) => provjera(rezim + " · mentorstva A1, razina " + L, () => ocekuj(R.doprinosi.iz_popisa.A1.najmanje[L] === Pp.mentorstva[L], "pravila " + R.doprinosi.iz_popisa.A1.najmanje[L] + ", propis " + Pp.mentorstva[L])));
  provjera(rezim + " · najviše jedan prihvaćeni rad", () => ocekuj(R.rad.prihvaceni_najvise === Pp.prihvaceni_najvise));
  provjera(rezim + " · isti časopis", () => ocekuj(R.ogranicenja.isti_casopis.udio === Pp.isti_casopis_udio && R.ogranicenja.isti_casopis.izuzete_kategorije.join() === "a1_Q1,a1_Q2"));
  provjera(rezim + " · urednička uloga", () => ocekuj(blizu(R.ogranicenja.urednik.udio, Pp.urednik_udio)));
  /* Svaka tablica mora imati izvor u propisu. */
  ["bodovi_izvor", "udio_autora_izvor", "izbor_izvor", "reizbor_izvor", "prijenos_viska_izvor"].forEach((k) => provjera(rezim + " · naveden " + k, () => ocekuj(typeof R[k] === "string" && /čl\./.test(R[k]), String(R[k]))));
  Object.keys(R.ogranicenja).forEach((k) => provjera(rezim + " · ograničenje " + k + " ima izvor", () => ocekuj(/čl\./.test(R.ogranicenja[k].izvor || ""))));
}

const Rr = pravila.rezimi.redovni, Rp = pravila.rezimi.prijelazni;
[1, 2, 3, 4].forEach((L) => provjera("redovni · tablica 15, razina " + L, () => {
  const a = Rr.izbor[L], p = PROPIS.redovni.izbor[L];
  ocekuj(isto(tri(a.kumulativno), p.kumulativno) && isto(tri(a.nakon), p.nakon) && a.glavni_autor === p.glavni_autor, JSON.stringify(a));
}));
[1, 2, 3].forEach((L) => provjera("redovni · tablica 16, razina " + L, () => {
  const a = Rr.reizbor[L], p = PROPIS.redovni.reizbor[L];
  ocekuj(isto(tri(a.kumulativno), p.kumulativno) && isto(tri(a.nakon), p.nakon), JSON.stringify(a));
}));
provjera("redovni · reizbor trajnog izbora ne postoji", () => ocekuj(Rr.reizbor[4] === undefined));
provjera("redovni · zbornici", () => ocekuj(blizu(Rr.ogranicenja.zbornici.udio, PROPIS.redovni.zbornici_udio)));
[3, 4].forEach((L) => provjera("redovni · horizontalni kriteriji, razina " + L, () => ocekuj(Rr.horizontalni[L].potrebno === PROPIS.redovni.horizontalni[L][0] && Rr.horizontalni[L].od === PROPIS.redovni.horizontalni[L][1] && Rr.horizontalni.popis.length === 7)));
[3, 4].forEach((L) => provjera("redovni · najmanji broj citata za H4, razina " + L + " (čl. 8., tablica 1)", () => {
  const h4 = Rr.horizontalni.popis.filter((h) => h.oznaka === "H4")[0];
  ocekuj(h4 && h4.najmanje && h4.najmanje[L] === PROPIS.redovni.citati[L], "u pravilima nema broja, propis traži " + PROPIS.redovni.citati[L]);
}));
[2, 3, 4].forEach((L) => provjera("nastava, razina " + L, () => ocekuj(Rr.opci.nastava_normi[L] === PROPIS.redovni.nastava[L] && Rp.opci.nastava_normi[L] === PROPIS.redovni.nastava[L])));
provjera("nastava u reizboru", () => ocekuj(Rr.opci.nastava_normi_reizbor === PROPIS.redovni.nastava_reizbor && Rp.opci.nastava_normi_reizbor === PROPIS.redovni.nastava_reizbor));
provjera("docent nema uvjet nastave", () => ocekuj(Rr.opci.nastava_normi[1] === undefined));
[1, 2, 3, 4].forEach((L) => provjera("prijelazni · bodovi nakon izbora, razina " + L, () => ocekuj(isto(tri(Rp.izbor[L].nakon), PROPIS.prijelazni.nakon[L]) && Rp.izbor[L].kumulativno === null, JSON.stringify(Rp.izbor[L]))));
provjera("prijelazni · WoSCC ili Scopus", () => ocekuj(Rp.polje.wos_scopus_bodovi_nakon === PROPIS.prijelazni.wos_scopus));
[1, 2, 3, 4].forEach((L) => provjera("prijelazni · samostalni radovi, razina " + L, () => ocekuj(Rp.polje.samostalni_radovi_nakon[L] === PROPIS.prijelazni.samostalni[L])));
provjera("prijelazni · rad na hrvatskom", () => ocekuj(Rp.hrvatski_rad_nakon === PROPIS.prijelazni.hrvatski));
provjera("prijelazni · polovica u reizboru", () => ocekuj(Rp.reizbor_razlika.udio === PROPIS.prijelazni.reizbor_udio && !!Rp.reizbor_razlika.tumacenje));
provjera("prijelazni · nema ograničenja zbornika", () => ocekuj(Rp.ogranicenja.zbornici === undefined));
Object.keys(PROPIS.rokovi).forEach((k) => provjera("rok " + k, () => ocekuj(pravila.rokovi[k] === PROPIS.rokovi[k], "pravila " + pravila.rokovi[k] + ", propis " + PROPIS.rokovi[k])));
provjera("stupanje na snagu i kraj prijelaznog razdoblja", () => ocekuj(pravila.vrijedi_od === PROPIS.vrijedi_od && pravila.prijelazno_do === PROPIS.prijelazno_do));
provjera("prijelazni put na slobodnom mjestu samo za docenta (čl. 98. st. 1.)", () => ocekuj(pravila.putovi.natjecaj_prijelazni.samo_ciljno.join() === "docent"));
provjera("popis postupaka koje aplikacija ne računa nije prazan", () => ocekuj((pravila.nije_uneseno || []).length > 0, "Zakon poznaje i ugovor na temelju naslovnog izbora (čl. 43. st. 12.) i priznavanje razdoblja na drugoj ustanovi (čl. 43. st. 14.), a popis nije_uneseno je prazan."));

/* Popis posebnih kriterija za odabir u aplikaciji. */
for (const rezim of ["redovni", "prijelazni"]) {
  const popis = pravila.rezimi[rezim].doprinosi.popis, broj = PROPIS.popis_kriterija[rezim];
  ["A", "B", "C"].forEach((s, i) => provjera(rezim + " · popis kriterija, skupina " + s + " ima " + broj[i] + " točaka redom", () => ocekuj(popis[s].length === broj[i] && popis[s].every((k, n) => k.oznaka === s + (n + 1)), popis[s].map((k) => k.oznaka).join())));
  provjera(rezim + " · svaki kriterij u popisu ima naziv, uvjet i izvor", () => [].concat(popis.A, popis.B, popis.C).forEach((k) => ocekuj(k.naziv.length > 5 && k.trazi.length > 15 && /čl\./.test(k.izvor), k.oznaka)));
  provjera(rezim + " · kriteriji iz primjera postoje u popisu", () => T.primjer.doprinosi.filter((d) => d.rezim === rezim).forEach((d) => ocekuj(popis[d.skupina].some((k) => k.oznaka === d.oznaka), d.oznaka)));
  provjera(rezim + " · kriterij koji se broji iz popisa obrana postoji u popisu", () => Object.keys(pravila.rezimi[rezim].doprinosi.iz_popisa || {}).forEach((oz) => ocekuj([].concat(popis.A, popis.B, popis.C).some((k) => k.oznaka === oz), oz)));
}

process.exitCode = T.sazetak("Pravila") ? 0 : 1;
