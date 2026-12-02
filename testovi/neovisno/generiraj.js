/*
  GENERIRAJ · slučajni predmeti i ocjena motora, za usporedbu s neovisnim bodovanjem
  ----------------------------------------------------------------------------
  Ispisuje JSON s predmetima i s onim što je motor za njih izračunao. Neovisno bodovanje
  (bodovanje.py) čita isti zapis, računa samo iz teksta propisa i uspoređuje.
  Pokretanje: node testovi/neovisno/generiraj.js <broj predmeta> <sjeme> --u slucajevi.json
*/
const T = require("../pomocno.js");
const { M, pravila } = T;
const N = +(process.argv[2] || 500), SJEME = +(process.argv[3] || 1);
const r = T.slucajno(SJEME);

const IZBOR = "2021-06-01";
function datumNakon() { return r.izbor(["2021", "2022", "2023", "2024", "2025"]) + "-" + r.izbor(["07", "09", "11"]) + "-15"; }
function datumPrije() { return r.izbor(["2018", "2019", "2020"]) + "-0" + r.cijeli(1, 9) + "-10"; }

let datumSveska = {};
function slucajniRad(i, bogato) {
  const skupina = r() < 0.55 ? "a1" : (r() < 0.6 ? "a2" : "a3");
  const vrsta = r() < 0.8 ? "clanak" : (r() < 0.6 ? "poglavlje" : "knjiga");
  const zbornik = vrsta === "clanak" && r.da(0.15);
  const brojAutora = r() < 0.5 ? r.cijeli(1, 3) : r.cijeli(1, 9);
  const prihvacen = r.da(bogato ? 0.2 : 0.08);
  /* Stvarni predmeti: prihvaćeni, a neobjavljeni rad je iz sadašnjeg razdoblja, a radovi iz istog sveska imaju isti datum. */
  const sv = zbornik || vrsta === "poglavlje" ? "sv" + r.cijeli(1, bogato ? 2 : 5) : null;
  let prije = !prihvacen && r.da(0.15);
  let datum = prije ? datumPrije() : datumNakon();
  if (sv && !prihvacen) { if (!datumSveska[sv]) datumSveska[sv] = datum; datum = datumSveska[sv]; prije = datum <= IZBOR; }
  const o = {
    oznaka: "R" + (i + 1), skupina, vrsta, zbornik, broj_autora: brojAutora,
    kvartil: skupina === "a1" && vrsta === "clanak" ? r.izbor(["Q1", "Q2", "Q3", "Q4", null]) : null,
    casopis_kljuc: "c" + r.cijeli(1, bogato ? 3 : 8), casopis: null,
    samostalni: brojAutora === 1, glavni_autor: brojAutora === 1 ? true : r.da(0.5),
    hrvatski: r.da(0.25), urednik: r.da(bogato ? 0.3 : 0.1), wos_scopus: skupina === "a1" && vrsta === "clanak" ? r.da(0.9) : false,
    recenziran: !r.da(0.05), ranije_bodovan: r.da(0.05) ? true : (prije && r.da(0.5) ? false : null), ubrojen: !r.da(0.07),
    status_objave: prihvacen ? "prihvacen" : "objavljen",
    datum_objave: prihvacen ? null : datum, datum_prihvata: prihvacen ? datum : null, godina: +datum.slice(0, 4)
  };
  o.casopis = "Publikacija " + o.casopis_kljuc;
  if (sv) o.svezak_kljuc = sv;
  return T.rad(o);
}

const PAROVI = [["nema", "docent"], ["docent", "izvanredni"], ["izvanredni", "redoviti"], ["redoviti", "trajni"]];
const slucajevi = [];
for (let n = 0; n < N; n++) {
  const [sadasnje, ciljno] = r.izbor(PAROVI);
  const bogato = r.da(0.5);
  const brojRadova = r.cijeli(0, bogato ? 16 : 9);
  datumSveska = {};
  const radovi = Array.from({ length: brojRadova }, (_, i) => slucajniRad(i, bogato));
  const raniji = sadasnje === "nema" ? { a1: 0, a2: 0, a3: 0, glavni_autor: 0 } : { a1: r.cijeli(0, 14), a2: r.cijeli(0, 10), a3: r.cijeli(0, 5), glavni_autor: r.cijeli(0, 5) };
  const p = T.predmet({ id: "s" + n, radovi, raniji_bodovi: raniji, postupak: { sadasnje, ciljno, zaposlenik: sadasnje !== "nema", natjecaj_otvoren: true, datum_posljednjeg_izbora: sadasnje === "nema" ? null : IZBOR, datum_pokretanja: null, prethodni_izbori: sadasnje === "nema" ? [] : [{ datum: IZBOR, opis: "Izbor" }] } });
  const oc = T.ocijeni(p);
  const putovi = {};
  for (const q of oc.putovi) {
    const poRadu = {};
    Object.keys(q.radovi).forEach((k) => { const x = q.radovi[k]; poRadu[k] = { bodovi: x.bodovi, priznato: x.priznato, priznato_kumulativno: x.priznato_kumulativno, ulazi: x.ulazi, ulazi_kumulativno: x.ulazi_kumulativno, iskljuceno: x.iskljuceno || null, razdoblje: x.razdoblje, prihvatljiv: x.prihvatljiv }; });
    const tocno = (b) => (b && b.tocno ? { a1: b.tocno.a1, a2: b.tocno.a2, a3: b.tocno.a3 } : null);
    putovi[q.oznaka] = {
      razina: q.razina, rezim: q.rezim, vrsta: q.vrsta, stanje: q.stanje,
      uvjeti: q.uvjeti.filter((u) => u.podrucje === "radovi").map((u) => ({ kljuc: u.kljuc, stanje: u.stanje, potrebno: u.potrebno_broj, ostvareno: u.ostvareno_broj, potrebno_tekst: u.potrebno, ostvareno_tekst: u.ostvareno })),
      radno: { a1: q.bodovi.radno.a1, a2: q.bodovi.radno.a2, a3: q.bodovi.radno.a3, ukupno: q.bodovi.radno.ukupno, tocno: tocno(q.bodovi.radno), priblizno: !!(q.bodovi.radno.odabir && q.bodovi.radno.odabir.priblizno), razlog: (q.bodovi.radno.odabir && q.bodovi.radno.odabir.razlog) || "" },
      kumulativno: { a1: q.bodovi.kumulativno.a1, a2: q.bodovi.kumulativno.a2, a3: q.bodovi.kumulativno.a3, ukupno: q.bodovi.kumulativno.ukupno },
      radovi: poRadu
    };
  }
  slucajevi.push({ id: p.id, sadasnje, ciljno, izbor: p.postupak.datum_posljednjeg_izbora, raniji, radovi: radovi.map((x) => ({ oznaka: x.oznaka, skupina: x.skupina, vrsta: x.vrsta, kvartil: x.kvartil, zbornik: x.zbornik, broj_autora: x.broj_autora, casopis_kljuc: x.casopis_kljuc, svezak_kljuc: x.svezak_kljuc || null, samostalni: x.samostalni, glavni_autor: x.glavni_autor, hrvatski: x.hrvatski, urednik: x.urednik, wos_scopus: x.wos_scopus, recenziran: x.recenziran, ranije_bodovan: x.ranije_bodovan, ubrojen: x.ubrojen, status_objave: x.status_objave, datum: x.datum_objave || x.datum_prihvata })), putovi });
}
/* Uz --u <datoteka> zapis ide u datoteku, inače na standardni izlaz. */
const uDatoteku = process.argv.indexOf("--u") >= 0 ? process.argv[process.argv.indexOf("--u") + 1] : null;
if (uDatoteku) require("fs").writeFileSync(uDatoteku, JSON.stringify({ sjeme: SJEME, slucajevi }));
else process.stdout.write(JSON.stringify({ sjeme: SJEME, slucajevi }));
