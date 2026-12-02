/*
  DATOTEKE · arhiva predmeta i provjera učitanih datoteka
  ----------------------------------------------------------------------------
  Zip koji aplikacija slaže mora se pročitati natrag bez gubitka, s našim slovima u imenima,
  a oštećena arhiva i nedopuštena datoteka moraju biti odbijene s porukom.
  Spremište u pregledniku (IndexedDB) provjerava se u testovi/preglednik/novi_pristupnik.py.
*/
const path = require("path");
const T = require("./pomocno.js");
const { provjera, ocekuj } = T;
const D = require(path.join(T.KORIJEN, "sustav/datoteke.js"));
const bajtovi = (n, sjeme) => { const r = T.slucajno(sjeme), u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = r.cijeli(0, 255); return u; };
const isti = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

provjera("crc32 · poznata vrijednost", () => ocekuj(D.crc32(D.utf8("123456789")) === 0xCBF43926 && D.crc32(new Uint8Array(0)) === 0));
provjera("zip · složen pa pročitan vraća iste datoteke", () => {
  const stavke = [{ ime: "predmet.json", podaci: D.utf8(JSON.stringify({ a: "čćžšđ", b: [1, 2, 3] })) }, { ime: "prilozi/1__Potvrda knjižnice šđčćž.pdf", podaci: bajtovi(70000, 1) }, { ime: "prilozi/2__fotografija.jpg", podaci: bajtovi(3, 2) }, { ime: "prazna.txt", podaci: new Uint8Array(0) }];
  const natrag = D.procitajZip(D.sloziZip(stavke));
  ocekuj(natrag.length === stavke.length);
  stavke.forEach((s, i) => ocekuj(natrag[i].ime === s.ime && isti(natrag[i].podaci, s.podaci) && natrag[i].crc === D.crc32(s.podaci), s.ime));
});
provjera("zip · prazna arhiva", () => ocekuj(D.procitajZip(D.sloziZip([])).length === 0));
provjera("zip · dva ista imena se odbijaju", () => { let palo = false; try { D.sloziZip([{ ime: "a", podaci: new Uint8Array(1) }, { ime: "a", podaci: new Uint8Array(1) }]); } catch (e) { palo = true; } ocekuj(palo); });
provjera("zip · tekst koji nije arhiva se odbija", () => { let poruka = ""; try { D.procitajZip(D.utf8("ovo nije arhiva, nego običan tekst koji je dovoljno dug")); } catch (e) { poruka = e.message; } ocekuj(/nije zip/.test(poruka), poruka); });
provjera("zip · odrezana arhiva se odbija", () => { const z = D.sloziZip([{ ime: "a.pdf", podaci: bajtovi(5000, 3) }]); let palo = false; try { D.procitajZip(z.subarray(0, z.length - 40)); } catch (e) { palo = true; } ocekuj(palo); });
provjera("zip · slučajne arhive, 200 puta", () => {
  const r = T.slucajno(11);
  for (let n = 0; n < 200; n++) {
    const stavke = Array.from({ length: r.cijeli(0, 8) }, (_, i) => ({ ime: "prilozi/" + i + "__" + D.sigurnoIme("Datoteka " + r.cijeli(0, 999) + r.izbor([".pdf", ".jpg", " čž.png"])), podaci: bajtovi(r.cijeli(0, 4000), n * 10 + i) }));
    const natrag = D.procitajZip(D.sloziZip(stavke));
    ocekuj(natrag.length === stavke.length && stavke.every((s, i) => natrag[i].ime === s.ime && isti(natrag[i].podaci, s.podaci)), "pokušaj " + n);
  }
});
const cekanje = D.raspakiraj(D.sloziZip([{ ime: "a.txt", podaci: D.utf8("zdravo") }])).then((l) => provjera("zip · raspakiraj provjerava zbroj i vraća podatke", () => ocekuj(l.length === 1 && D.izUtf8(l[0].podaci) === "zdravo")));
const osteceno = (() => { const z = D.sloziZip([{ ime: "a.txt", podaci: D.utf8("zdravo svijete") }]); z[35] ^= 0xFF; return D.raspakiraj(z).then(() => provjera("zip · promijenjen bajt se otkriva", () => ocekuj(false, "oštećena arhiva je prošla")), (e) => provjera("zip · promijenjen bajt se otkriva", () => ocekuj(/oštećena/.test(e.message), e.message))); })();

for (const [naziv, ocekivano] of [["rad.pdf", "rad.pdf"], ["../../etc/passwd", ".._.._etc_passwd"], ["a/b\\c:d*e?.pdf", "a_b_c_d_e_.pdf"], ["   .skriveno", "skriveno"], ["", "datoteka"], ["Potvrda knjižnice, 2026.pdf", "Potvrda knjižnice, 2026.pdf"]]) provjera("ime u arhivi · " + JSON.stringify(naziv), () => { const s = D.sigurnoIme(naziv); ocekuj(!/[\/\\:*?"<>|]/.test(s) && !/^\./.test(s) && s.length > 0, s); if (naziv === "rad.pdf" || naziv === "") ocekuj(s === ocekivano, s); });
provjera("ime u arhivi · predugo ime se krati, a nastavak ostaje", () => { const s = D.sigurnoIme("x".repeat(300) + ".pdf"); ocekuj(s.length === 120 && /\.pdf$/.test(s)); });
for (const [naziv, vrsta, velicina, ok] of [["rad.pdf", "application/pdf", 1000, true], ["slika.JPG", "", 1000, true], ["slika.heic", "", 5000, true], ["potvrda.png", "image/png", 10, true], ["skripta.html", "text/html", 100, false], ["program.exe", "application/octet-stream", 100, false], ["tablica.xlsx", "", 100, false], ["rad.pdf", "application/pdf", 0, false], ["velik.pdf", "application/pdf", D.NAJVECA_DATOTEKA + 1, false], ["slika.svg", "image/svg+xml", 100, false]]) provjera("učitavanje · " + naziv + " " + (ok ? "se prihvaća" : "se odbija s porukom"), () => { const p = D.provjeri(naziv, vrsta, velicina); ocekuj(p.ok === ok && (ok || p.poruka.length > 10), JSON.stringify(p)); });
provjera("vrsta · stranica i slika s kodom nikad nisu dopuštena vrsta, ma što zapis tvrdio", () => ocekuj(D.vrsta("zlo.html", "text/html") === "" && D.vrsta("zlo.svg", "image/svg+xml") === "" && D.vrsta("rad.pdf", "text/html") === "application/pdf" && D.vrsta("bez nastavka", "") === ""));
provjera("veličina · ispis", () => ocekuj(D.velicinaTekst(500) === "500 B" && D.velicinaTekst(2048) === "2 kB" && D.velicinaTekst(1572864) === "1,5 MB"));
provjera("prilozi predmeta · skupljaju se sa svih mjesta", () => {
  const p = T.kopija(T.primjer);
  p.radovi[0].dokazi = [{ id: "1", naziv: "Rad.pdf", prilog: "f1" }, { id: "2", naziv: "Poveznica", url: "https://example.org" }];
  p.doprinosi[0].dokazi = [{ id: "3", naziv: "Potvrda.jpg", prilog: "f2" }];
  p.opci_uvjeti.doktorat.dokazi = [{ id: "4", naziv: "Diploma.pdf", prilog: "f3" }];
  p.raniji_bodovi.dokazi = [{ id: "5", naziv: "Izvješće.pdf", prilog: "f4" }];
  const l = D.priloziPredmeta(p);
  ocekuj(l.map((x) => x.id).join() === "f1,f2,f3,f4", JSON.stringify(l));
});
provjera("predmet s prilozima · i dalje je čitljiv i ocjenjiv", () => {
  const p = T.kopija(T.primjer);
  p.radovi[0].dokazi = [{ id: "1", naziv: "Rad.pdf", prilog: "f1", vrsta: "application/pdf", velicina: 1000 }]; p.radovi[0].sazetak = "Sažetak rada.";
  ocekuj(T.M.provjeriPredmet(p, T.pravila, T.DANAS).length === 0, String(T.M.provjeriPredmet(p, T.pravila, T.DANAS)[0]));
  T.ocijeni(p);
});
Promise.all([cekanje, osteceno]).then(() => { process.exitCode = T.sazetak("Datoteke") ? 0 : 1; });
