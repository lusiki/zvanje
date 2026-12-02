/*
  PRIMJER · izmišljeni predmet za pokazivanje aplikacije
  ----------------------------------------------------------------------------
  Sve osobe, radovi, časopisi i ustanove u ovoj datoteci su izmišljeni. Predmet služi tome
  da se aplikacija može pokazati ili objaviti bez osobnih podataka stvarnog pristupnika.
  Otvara ga Primjer.html. Isprave ne postoje, pa nijedna tvrdnja nema poveznicu na dokaz.
*/
(function (root) {
  function rad(oznaka, godina, naslov, casopis, kljuc, skupina, kvartil, autori, dodatno) {
    var r = {
      oznaka: oznaka, godina: godina, kratki_naslov: naslov, naslov: naslov, autori: autori, broj_autora: autori.length,
      casopis: casopis, izdanje: casopis + ", " + godina + ".", casopis_kljuc: kljuc, vrsta: "clanak", skupina: skupina, kvartil: kvartil,
      samostalni: autori.length === 1, glavni_autor: autori[0] === "A. Primjer", hrvatski: false, wos_scopus: skupina === "a1", urednik: false, zbornik: false,
      ubrojen: true, stanje: "za_potvrdu", dopune: ["D02"], pitanja: [{ tekst: "Potvrda knjižnice o skupini i kvartilu.", tezina: "za_potvrdu" }],
      doi: null, datoteka: null, url: null, razdoblje: "nakon", autorstvo_dokumentirano: true,
      status_objave: "objavljen", recenziran: true, datum_objave: null, datum_prihvata: null, ranije_bodovan: null, razlog_iskljucenja: "",
      prikaz: { referenca: autori.join(", ") + ". " + naslov + ". " + casopis + ", " + godina + ".", casopis: casopis, jezik: "Engleski", vrsta_rada: "Izvorni znanstveni članak", obrazlozenje: "Izmišljeni primjer razvrstavanja.", dokaz: "Knjižnična potvrda [D02].", opis: "Izmišljeni rad za pokazivanje aplikacije.", doprinos_polju: "Izmišljeni primjer.", doprinos_pristupnika: autori.length === 1 ? "Jedini autor rada." : "Jedan od autora.", vrijedi_za: skupina + "|" + (skupina === "a1" ? kvartil : "") }
    };
    Object.keys(dodatno || {}).forEach(function (k) { r[k] = dodatno[k]; });
    /* Opis rada mora odgovarati podacima o radu. Inače aplikacija s pravom javlja da ga treba uskladiti. */
    if (r.hrvatski) r.prikaz.jezik = "Hrvatski";
    if (r.vrsta === "radni_rad") r.prikaz.vrsta_rada = "Radni materijal";
    if (r.status_objave === "prihvacen") { r.izdanje = casopis + ", prihvaćen za objavu."; r.prikaz.referenca = autori.join(", ") + ". " + naslov + ". " + casopis + ", prihvaćen za objavu."; }
    return r;
  }
  function doprinos(rezim, oznaka, skupina, naziv, ostvareno, stanje, ubrojen) {
    return { rezim: rezim, oznaka: oznaka, skupina: skupina, naziv: naziv, izvor: rezim === "redovni" ? "čl. 43. do 45." : "Prilog II., čl. 2.", trazi_se: "Uvjet prema propisu.", ostvareno: ostvareno, stanje: stanje, ubrojen: ubrojen, nakon_izbora: true, dokazi: [] };
  }
  var predmet = {
    verzija: 2, id: "primjer-izmisljeni", revizija: 1, stanje_na_dan: "2026-11-18",
    revizija_opis: "Izmišljeni predmet. Nijedan podatak ne odnosi se na stvarnu osobu.",
    pristupnik: { ime: "Ana Primjer", titula: "doc. dr. sc.", ustanova: "Sveučilište Primjer", ustanova_genitiv: "Sveučilišta Primjer", ustanova_kratko: "SP", jedinica: "Odjel za ekonomiju", mjesto: "Zagreb", podrucje: "društvene znanosti", polje: "ekonomija", croris: "00000", mbz: "000000" },
    postupak: {
      vrsta_mjesta: "znanstveno-nastavno", sadasnje: "docent", ciljno: "izvanredni", podrucje_sifra: "5", polje_sifra: "5.01", zaposlenik: true,
      datum_posljednjeg_izbora: "2022-03-15", datum_pokretanja: null, natjecaj_otvoren: false, udio_radnog_vremena: 1, odabrani_put: "visi_redovni",
      prethodni_izbori: [{ datum: "2022-03-15", opis: "Izbor na radno mjesto docenta u polju ekonomije, Senat Sveučilišta Primjer" }]
    },
    raniji_bodovi: { a1: 5, a2: 3, a3: 2, glavni_autor: 1, stanje: "za_potvrdu", dopuna: "D01", napomena: "Brojevi su izmišljeni i čekaju usvojeno izvješće iz 2022." },
    radovi: [
      rad("N1", 2023, "Tržište rada i plaće u malom otvorenom gospodarstvu", "Primjer Economic Review", "per", "a1", "Q2", ["A. Primjer"]),
      rad("N2", 2024, "Inflacijska očekivanja kućanstava", "Časopis za primijenjenu ekonomiju", "cpe", "a1", "Q3", ["A. Primjer", "B. Uzorak"]),
      rad("N3", 2024, "Regionalne razlike u produktivnosti", "Časopis za primijenjenu ekonomiju", "cpe", "a1", "Q3", ["B. Uzorak", "A. Primjer", "C. Ogled"]),
      rad("N4", 2025, "Javni dug i rast", "Ekonomske bilješke", "eb", "a2", null, ["A. Primjer"], { hrvatski: true }),
      rad("N5", 2026, "Digitalne platforme i cijene", "Primjer Economic Review", "per", "a1", "Q2", ["A. Primjer", "C. Ogled"], { status_objave: "prihvacen", stanje: "za_potvrdu", pitanja: [{ tekst: "Prihvaćen za objavu, čeka potvrdu uredništva s datumom.", tezina: "za_potvrdu" }] }),
      rad("N6", 2025, "Radna inačica o poreznoj politici", "Serija radnih materijala", "srm", null, null, ["A. Primjer"], { vrsta: "radni_rad", recenziran: false, ubrojen: false, stanje: "dokumentirano", pitanja: [{ tekst: "Nerecenzirana radna inačica, ne boduje se.", tezina: "dokumentirano" }], dopune: [] })
    ],
    raniji_radovi: [{ oznaka: "S1", godina: 2020, naslov: "Raniji rad iz razdoblja prije izbora", autori: "A. Primjer", izvor: "Ekonomske bilješke 5(1), 1–20" }],
    doprinosi: [
      doprinos("redovni", "A1", "A", "Mentorstvo završnih i diplomskih radova", "Četiri obranjena rada nakon izbora.", "dokumentirano", true),
      doprinos("redovni", "A13", "A", "Nastava na stranom jeziku", "Kolegij na engleskom jeziku, 30 sati.", "za_potvrdu", true),
      doprinos("redovni", "B4", "B", "Uredništvo znanstvenog časopisa", "Članica uredništva jednu godinu.", "dokumentirano", true),
      doprinos("redovni", "B13", "B", "Recenzije znanstvenih radova", "Pet recenzija nakon izbora.", "za_potvrdu", true),
      doprinos("redovni", "C10", "C", "Upravno tijelo strukovne udruge", "Članica upravnog odbora udruge.", "otvoreno", true),
      doprinos("prijelazni", "A1", "A", "Mentorstvo", "Pet obranjenih radova.", "dokumentirano", true),
      doprinos("prijelazni", "A3", "A", "Usavršavanje", "Boravak na inozemnom sveučilištu.", "za_potvrdu", true),
      doprinos("prijelazni", "B1", "B", "Izlaganja na skupovima", "Tri međunarodna izlaganja.", "za_potvrdu", true),
      doprinos("prijelazni", "B6", "B", "Recenzije", "Pet recenzija nakon izbora.", "dokumentirano", true)
    ],
    opci_uvjeti: {
      doktorat: { stanje: "dokumentirano", vrijednost: "Doktorat iz ekonomije", dokazi: [] },
      upisnik: { stanje: "za_potvrdu", vrijednost: "MBZ 000000", napomena: "Čeka se izvadak iz Upisnika.", dokazi: [] },
      nastava: { normi_kumulativno: 3.2, normi_nakon_izbora: 3.2, stanje: "za_potvrdu", dopuna: "D03", napomena: "Brojevi su izmišljeni i čekaju potvrdu službe za nastavu.", dokazi: [] },
      anketa: { stanje: "dokumentirano", vrijednost: "4,6 od 5", napomena: "Izmišljena studentska anketa.", dokazi: [] },
      croris: { stanje: "za_potvrdu", vrijednost: "profil 00000", napomena: "Uskladiti popis radova.", dokazi: [] },
      dodatni_uvjeti: { stanje: "otvoreno", vrijednost: "", dopuna: "D04", napomena: "Čeka se potvrda ustanove.", dokazi: [] }
    },
    mentorstva: [{ student: "Student Jedan", ustanova: "SP", datum: "2024-07-10", naslov: "Izmišljeni završni rad", vrsta: "završni rad", uloga: "mentor" }],
    dopune: [
      { oznaka: "D01", naziv: "Usvojena izvješća iz prethodnih izbora", izdaje: "Tajništvo", rjesava: "Karijerni zbroj bodova.", stanje: "otvoreno", radnja: null },
      { oznaka: "D02", naziv: "Potvrda knjižnice o indeksiranosti i kvartilima", izdaje: "Sveučilišna knjižnica", rjesava: "Skupine i bodove radova.", stanje: "otvoreno", radnja: null },
      { oznaka: "D03", naziv: "Potvrda o održanoj nastavi", izdaje: "Služba za nastavu", rjesava: "Nastavnu normu.", stanje: "otvoreno", radnja: null },
      { oznaka: "D04", naziv: "Dodatni kriteriji ustanove", izdaje: "Pravna služba", rjesava: "Dodatne uvjete za ovo mjesto.", stanje: "otvoreno", radnja: null }
    ]
  };

  if (typeof module !== "undefined" && module.exports) { module.exports = predmet; }
  else { root.ZVANJE = root.ZVANJE || {}; root.ZVANJE.predmet = predmet; }
})(typeof window !== "undefined" ? window : globalThis);
