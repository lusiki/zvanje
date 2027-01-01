/*
  IZVJEŠĆE · Word nacrt za svaki put
  ----------------------------------------------------------------------------
  Za primjer i za niz izmišljenih predmeta slaže se izvješće za svaki otvoreni put. Provjerava se da je
  datoteka ispravan Word dokument, da u tekstu nema besmislenih vrijednosti i da zbroj u izvješću
  odgovara zbroju koji motor daje zaslonima.
  Uz argument --spremi <mapa> izvješća se i spremaju, za pregled u Wordu.
*/
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const T = require("./pomocno.js");
const { M, pravila, provjera, ocekuj, Izvjesce } = T;
const spremi = process.argv.indexOf("--spremi") >= 0 ? process.argv[process.argv.indexOf("--spremi") + 1] : null;

/* Mali čitač zip arhive, dovoljan za Word datoteku. */
function procitajZip(buf) {
  const out = {};
  let kraj = buf.length - 22;
  while (kraj >= 0 && buf.readUInt32LE(kraj) !== 0x06054b50) kraj -= 1;
  if (kraj < 0) throw new Error("Nije zip arhiva.");
  const broj = buf.readUInt16LE(kraj + 10);
  let pos = buf.readUInt32LE(kraj + 16);
  for (let i = 0; i < broj; i++) {
    const metoda = buf.readUInt16LE(pos + 10), stisnuto = buf.readUInt32LE(pos + 20), duljinaImena = buf.readUInt16LE(pos + 28), dodatno = buf.readUInt16LE(pos + 30), komentar = buf.readUInt16LE(pos + 32), lokalno = buf.readUInt32LE(pos + 42);
    const ime = buf.slice(pos + 46, pos + 46 + duljinaImena).toString("utf8");
    const pocetak = lokalno + 30 + buf.readUInt16LE(lokalno + 26) + buf.readUInt16LE(lokalno + 28);
    const sirovo = buf.slice(pocetak, pocetak + stisnuto);
    out[ime] = metoda === 0 ? sirovo : zlib.inflateRawSync(sirovo);
    pos += 46 + duljinaImena + dodatno + komentar;
  }
  return out;
}
const tekstIz = (xml) => xml.replace(/<w:tab\/>/g, " ").replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
const hr = (x, d) => (Math.round(x * 1000) / 1000).toFixed(d == null ? 2 : d).replace(".", ",");

const predmeti = [["primjer", T.kopija(T.primjer)]];
predmeti.push(["bez radova", T.predmet({ id: "prazno", radovi: [], doprinosi: [], mentorstva: [] })]);
predmeti.push(["prvi izbor docenta", T.predmet({ id: "prvi", postupak: { sadasnje: "nema", ciljno: "docent", zaposlenik: false, natjecaj_otvoren: true, datum_posljednjeg_izbora: null, prethodni_izbori: [] } })]);
predmeti.push(["redoviti profesor", T.predmet({ id: "red", postupak: { sadasnje: "izvanredni", ciljno: "redoviti" } })]);
predmeti.push(["trajni izbor", T.predmet({ id: "trajni", postupak: { sadasnje: "redoviti", ciljno: "trajni" } })]);
predmeti.push(["znakovi u naslovu", (() => { const p = T.kopija(T.primjer); p.radovi[0].naslov = "Rad s <znakovima> & \"navodnicima\" 'i' apostrofima € š đ č ć ž"; p.radovi[0].kratki_naslov = p.radovi[0].naslov; p.pristupnik.ime = "Ana-Marija Primjer & Sin"; return p; })()]);
predmeti.push(["mnogo radova", (() => { const p = T.kopija(T.primjer); for (let i = 0; i < 60; i++) p.radovi.push(T.rad({ oznaka: "M" + i, casopis_kljuc: "m" + (i % 7), datum_objave: "2024-0" + (1 + (i % 9)) + "-10", stanje: "za_potvrdu" })); return p; })()]);

const cekanja = [];
for (const [naziv, p0] of predmeti) {
  const oznake = T.ocijeni(p0).putovi.map((q) => q.oznaka);
  for (const oznaka of oznake) {
    const p = T.kopija(p0); p.postupak.odabrani_put = oznaka;
    const oc = T.ocijeni(p), q = oc.odabrani;
    cekanja.push(Izvjesce.izradiMedjuspremnik(p, oc, pravila, { izmjena: 0, otisak: "test", danas: T.DANAS }).then((buf) => {
      provjera("izvješće · " + naziv + " · " + oznaka, () => {
        ocekuj(Buffer.isBuffer(buf) && buf.length > 5000 && buf.slice(0, 2).toString() === "PK", "nije Word datoteka");
        const zip = procitajZip(buf);
        ocekuj(!!zip["word/document.xml"] && !!zip["[Content_Types].xml"], "nedostaju dijelovi dokumenta");
        const xml = zip["word/document.xml"].toString("utf8"), tekst = tekstIz(xml);
        ocekuj(tekst.length > 1500, "dokument je gotovo prazan: " + tekst.length + " znakova");
        const smece = tekst.match(/\b(undefined|NaN|Infinity)\b|\[object Object\]|\bnull\b/g);
        ocekuj(!smece, "u tekstu izvješća: " + (smece || []).slice(0, 3).join(", "));
        ocekuj(tekst.indexOf(p.pristupnik.ime) >= 0, "nema imena pristupnika");
        /* Isti zbroj na zaslonu i u izvješću. */
        const ukupno = hr(q.bodovi.radno.ukupno);
        ocekuj(tekst.indexOf(ukupno) >= 0, "zbroj " + ukupno + " koji motor daje zaslonima ne nalazi se u izvješću");
        /* Pregled nacrta na zaslonu slaže isti kod. Svaki odjeljak iz pregleda mora postojati u Wordu, istim redom. */
        const pg = Izvjesce.pregled(p, oc, pravila, { izmjena: 0, otisak: "test", danas: T.DANAS });
        ocekuj(pg.kazalo.length >= 10 && pg.kazalo[0].naslov === "Podaci o predmetu" && pg.kazalo.every((k) => k.razina === 1 || k.razina === 2), "popis odjeljaka u pregledu: " + pg.kazalo.length);
        let mjesto = -1;
        pg.kazalo.forEach((k) => { const i = tekst.indexOf(k.naslov, mjesto + 1); ocekuj(i > mjesto, "odjeljak iz pregleda nije u Wordu ili nije na svom mjestu: " + k.naslov); mjesto = i; });
        ocekuj(pg.podaci.length >= 8 && pg.podaci[0][1] === p.pristupnik.ime && pg.podaci.every((x) => x.length === 2 && tekst.indexOf(x[0]) >= 0), "podaci o predmetu u pregledu");
        ocekuj(pg.put === oznaka && pg.kriteriji === pravila.rezimi[q.rezim].naziv && pg.pristupnik.indexOf(p.pristupnik.ime) >= 0, "zaglavlje pregleda");
        ocekuj(Izvjesce.pregled(p, oc, pravila, {}).kazalo.length === pg.kazalo.length, "drugi pregled istog predmeta ima drugačiji popis odjeljaka");
        if (spremi) fs.writeFileSync(path.join(spremi, (naziv + "_" + oznaka).replace(/[^a-z0-9_]+/gi, "_") + ".docx"), buf);
      });
    }, (e) => provjera("izvješće · " + naziv + " · " + oznaka, () => { throw e; })));
  }
}
provjera("pregled nacrta · bez otvorenog puta javlja grešku i ne ostavlja trag u sljedećem pregledu", () => {
  const p = T.kopija(T.primjer), oc = T.ocijeni(p);
  let greska = null; try { Izvjesce.pregled(p, { odabrani: null, rokovi: oc.rokovi }, pravila, {}); } catch (err) { greska = err; }
  ocekuj(greska && /nije otvoren/.test(greska.message), "pregled bez puta mora javiti grešku");
  const los = T.kopija(T.primjer); los.pristupnik = null;
  try { Izvjesce.pregled(los, T.ocijeni(T.primjer), pravila, {}); } catch (err) { /* slaganje je prekinuto usred dokumenta */ }
  const a = Izvjesce.pregled(p, oc, pravila, {}).kazalo.length, b = Izvjesce.pregled(p, oc, pravila, {}).kazalo.length;
  ocekuj(a === b && a >= 10, "nakon prekinutog slaganja popis odjeljaka nije čist: " + a + " i " + b);
});

/* Oblik oslovljavanja prati odabir na Početku. Bez odabira ostaje opći oblik. */
{
  const p = T.kopija(T.primjer); p.pristupnik.spol = "ž";
  const oc = T.ocijeni(p);
  cekanja.push(Izvjesce.izradiMedjuspremnik(p, oc, pravila, { izmjena: 0, otisak: "test", danas: T.DANAS }).then((buf) => {
    provjera("izvješće · oblik oslovljavanja", () => {
      const tekst = tekstIz(procitajZip(buf)["word/document.xml"].toString("utf8"));
      ocekuj(/Životopis pristupnice/.test(tekst) && /djelatnosti pristupnice/.test(tekst), "nema ženskog oblika");
      const ostalo = tekst.match(/.{0,50}(pristupnika|Pristupnik\b|pristupnik\b).{0,25}/);
      ocekuj(!ostalo, "ostao je opći oblik: " + (ostalo || [""])[0]);
    });
  }));
}

Promise.all(cekanja).then(() => { process.exitCode = T.sazetak("Izvješće") ? 0 : 1; });
