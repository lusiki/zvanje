/*
  POHRANA · spajanje dviju kartica, omotnica i sigurnosne kopije
  ----------------------------------------------------------------------------
  Provjerava se da se izmjene dviju kartica ne gaze, da se sukob prijavi, da dodani radovi ostanu oba,
  da oštećen ili tuđi zapis ne prođe i da kopija vraća točno ono što je spremljeno.
*/
const T = require("./pomocno.js");
const { P, M, pravila, provjera, ocekuj, kopija } = T;
const provjeri = (p) => M.provjeriPredmet(p, pravila, T.DANAS);
const svjez = () => { const p = kopija(T.primjer); P.dopuniIdentitete(p); return p; };

provjera("spajanje · različita polja ostaju oba", () => {
  const baza = svjez(), moje = kopija(baza), njihovo = kopija(baza);
  moje.radovi[0].kvartil = "Q1"; njihovo.radovi[1].stanje = "dokumentirano"; njihovo.opci_uvjeti.anketa.vrijednost = "4,9 od 5";
  const s = P.spoji(baza, moje, njihovo);
  ocekuj(s.rezultat.radovi[0].kvartil === "Q1" && s.rezultat.radovi[1].stanje === "dokumentirano" && s.rezultat.opci_uvjeti.anketa.vrijednost === "4,9 od 5" && s.sukobi.length === 0, JSON.stringify(s.sukobi));
});
provjera("spajanje · isto polje, različite vrijednosti: ostaje moja i prijavljuje se sukob", () => {
  const baza = svjez(), moje = kopija(baza), njihovo = kopija(baza);
  moje.radovi[0].kvartil = "Q1"; njihovo.radovi[0].kvartil = "Q4";
  const s = P.spoji(baza, moje, njihovo);
  ocekuj(s.rezultat.radovi[0].kvartil === "Q1" && s.sukobi.length === 1 && s.detalji[0].njihovo === "Q4", JSON.stringify(s.detalji));
});
provjera("spajanje · isto polje, ista vrijednost: nema sukoba", () => {
  const baza = svjez(), moje = kopija(baza), njihovo = kopija(baza);
  moje.radovi[0].kvartil = "Q1"; njihovo.radovi[0].kvartil = "Q1";
  ocekuj(P.spoji(baza, moje, njihovo).sukobi.length === 0);
});
provjera("spajanje · ne mijenja ulazna stanja", () => {
  const baza = svjez(), moje = kopija(baza), njihovo = kopija(baza);
  moje.radovi[0].kvartil = "Q1"; njihovo.radovi[2].godina = 2025;
  const a = JSON.stringify(baza), b = JSON.stringify(moje), c = JSON.stringify(njihovo);
  P.spoji(baza, moje, njihovo);
  ocekuj(JSON.stringify(baza) === a && JSON.stringify(moje) === b && JSON.stringify(njihovo) === c);
});
provjera("spajanje · obje kartice dodaju rad s istom oznakom: ostaju oba, s različitim oznakama", () => {
  const baza = svjez(), moje = kopija(baza), njihovo = kopija(baza);
  moje.radovi.push(Object.assign(T.rad({ oznaka: "N7" }), { uid: P.noviId(), naslov: "Moj" }));
  njihovo.radovi.push(Object.assign(T.rad({ oznaka: "N7" }), { uid: P.noviId(), naslov: "Njihov" }));
  const s = P.spoji(baza, moje, njihovo), novi = s.rezultat.radovi.filter((r) => r.naslov === "Moj" || r.naslov === "Njihov");
  ocekuj(novi.length === 2 && novi[0].oznaka !== novi[1].oznaka && s.preimenovano.length === 1, JSON.stringify(novi.map((r) => r.oznaka)) + " " + JSON.stringify(s.preimenovano));
  ocekuj(new Set(s.rezultat.radovi.map((r) => r.oznaka)).size === s.rezultat.radovi.length, "oznake radova nisu jedinstvene");
});
provjera("spajanje · rezultat je i dalje čitljiv predmet koji motor može ocijeniti", () => {
  const r = T.slucajno(7);
  for (let i = 0; i < 200; i++) {
    const baza = svjez(), moje = kopija(baza), njihovo = kopija(baza);
    [moje, njihovo].forEach((x) => { for (let k = 0; k < 3; k++) { const rd = r.izbor(x.radovi); const polje = r.izbor(["kvartil", "stanje", "ubrojen", "broj_autora", "hrvatski"]); rd[polje] = { kvartil: r.izbor(["Q1", "Q2", "Q3"]), stanje: r.izbor(["dokumentirano", "za_potvrdu", "otvoreno"]), ubrojen: r.da(), broj_autora: r.cijeli(1, 5), hrvatski: r.da() }[polje]; } if (r.da(0.3)) x.radovi.splice(r.cijeli(0, x.radovi.length - 1), 1); if (r.da(0.3)) x.radovi.push(Object.assign(T.rad({ oznaka: "N" + (7 + i) }), { uid: P.noviId() })); });
    const s = P.spoji(baza, moje, njihovo);
    ocekuj(provjeri(s.rezultat).length === 0, "spojeni predmet nije čitljiv: " + provjeri(s.rezultat)[0]);
    T.ocijeni(s.rezultat);
    ocekuj(new Set(s.rezultat.radovi.map((x) => x.oznaka)).size === s.rezultat.radovi.length, "dvostruka oznaka rada nakon spajanja, pokušaj " + i);
  }
});

const otisak = P.otisak(JSON.stringify(T.primjer));
provjera("omotnica · sprema se i čita bez promjene", () => {
  const p = svjez(), tekst = JSON.stringify(P.omotnica(p.id, otisak, p.revizija, 3, p, "2026-12-02T10:00:00.000Z", M.gradnja(pravila)));
  const c = P.procitaj(tekst, p.id, otisak, provjeri);
  ocekuj(c.stanje === "u_redu" && JSON.stringify(c.omotnica.predmet) === JSON.stringify(p) && c.omotnica.redni === 3, c.stanje + " " + (c.razlog || ""));
});
const losi = [["prazno", "", "nema"], ["nije JSON", "{nije json", "neispravno"], ["drugi oblik", JSON.stringify({ oblik: "nesto", predmet: {} }), "neispravno"], ["null", "null", "neispravno"], ["polje", "[1,2]", "neispravno"], ["broj", "42", "neispravno"]];
for (const [naziv, tekst, ocekivano] of losi) provjera("omotnica · " + naziv + " daje stanje " + ocekivano, () => ocekuj(P.procitaj(tekst, "primjer-izmisljeni", otisak, provjeri).stanje === ocekivano));
provjera("omotnica · zapis drugog predmeta se ne prihvaća", () => { const p = svjez(); ocekuj(P.procitaj(JSON.stringify(P.omotnica("drugi", otisak, 1, 1, p)), p.id, otisak, provjeri).stanje === "neispravno"); });
provjera("omotnica · promijenjena datoteka predmeta daje stanje drugi_izvor, a zapis ostaje dostupan", () => { const p = svjez(); const c = P.procitaj(JSON.stringify(P.omotnica(p.id, "stari:1", 1, 1, p)), p.id, otisak, provjeri); ocekuj(c.stanje === "drugi_izvor" && !!c.omotnica); });
provjera("omotnica · predmet bez popisa radova se ne prihvaća", () => { const p = svjez(); delete p.radovi; ocekuj(P.procitaj(JSON.stringify(P.omotnica(p.id, otisak, 1, 1, p)), p.id, otisak, provjeri).stanje === "neispravno"); });
provjera("otisak · promjena jednog slova mijenja otisak", () => ocekuj(P.otisak("abc") !== P.otisak("abd") && P.otisak("abc") === P.otisak("abc")));

provjera("kopija · preuzeta pa učitana vraća isti predmet", () => {
  const p = svjez(); p.radovi[0].kvartil = "Q1";
  const c = P.procitajKopiju(JSON.stringify(P.sigurnosnaKopija(p, T.primjer, "2026-12-02T10:00:00.000Z", M.gradnja(pravila))), provjeri);
  ocekuj(c.ok && JSON.stringify(c.predmet) === JSON.stringify(p) && c.id === p.id, c.poruka);
});
for (const [naziv, tekst] of [["nije JSON", "ovo nije kopija"], ["tuđa datoteka", JSON.stringify({ ime: "nešto drugo" })], ["kopija bez predmeta", JSON.stringify({ oblik: P.OBLIK_KOPIJE })], ["oštećen predmet", JSON.stringify({ oblik: P.OBLIK_KOPIJE, predmet: { pristupnik: {} } })]]) provjera("kopija · " + naziv + " se odbija s porukom", () => { const c = P.procitajKopiju(tekst, provjeri); ocekuj(c.ok === false && c.poruka.length > 10, JSON.stringify(c)); });
provjera("kopije · čuva se najviše " + P.NAJVISE_KOPIJA + ", najnovija je prva, a zadržana se ne odbacuje", () => {
  let popis = [];
  for (let i = 0; i < 10; i++) popis = P.dodajKopiju(popis, { predmet: { n: i } });
  ocekuj(popis.length === P.NAJVISE_KOPIJA && popis[0].predmet.n === 9);
  const zadnji = popis[popis.length - 1];
  const dalje = P.dodajKopiju(popis, { predmet: { n: 10 } }, zadnji);
  ocekuj(dalje.indexOf(zadnji) >= 0 && dalje.length === P.NAJVISE_KOPIJA);
});
provjera("identiteti · novi identifikatori se ne ponavljaju", () => { const s = new Set(); for (let i = 0; i < 5000; i++) s.add(P.noviId()); ocekuj(s.size === 5000); });
provjera("identiteti · dopuna identiteta je ponovljiva i ne mijenja već dopunjen predmet", () => { const a = svjez(), b = svjez(); ocekuj(JSON.stringify(a) === JSON.stringify(b)); const c = kopija(a); P.dopuniIdentitete(c); ocekuj(JSON.stringify(c) === JSON.stringify(a)); });

process.exitCode = T.sazetak("Pohrana") ? 0 : 1;
