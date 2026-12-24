/* Stalni predložak bez osobnih podataka. Isti ključ zadržava postojeće predmete,
   privitke i sigurnosne kopije iz ranijih inačica aplikacije. */
(function (root) {
  function otvoreno(dopuna) {
    const zapis = { stanje: "otvoreno", vrijednost: "", napomena: "", dokazi: [] };
    if (dopuna) zapis.dopuna = dopuna;
    return zapis;
  }
  const predmet = {
    verzija: 2, id: "primjer-izmisljeni", vlastiti: true, revizija: 1, stanje_na_dan: null, revizija_opis: "",
    pristupnik: { ime: "Ime i prezime", titula: "", ustanova: "", ustanova_genitiv: "", ustanova_kratko: "",
      jedinica: "", mjesto: "", podrucje: "", polje: "", croris: "", mbz: "" },
    postupak: { nepotpun: true, vrsta_mjesta: "", sadasnje: "", ciljno: "", podrucje_sifra: "", polje_sifra: "",
      zaposlenik: false, datum_posljednjeg_izbora: null, datum_pokretanja: null, natjecaj_otvoren: false,
      udio_radnog_vremena: 1, odabrani_put: null, prethodni_izbori: [] },
    raniji_bodovi: { a1: null, a2: null, a3: null, glavni_autor: null, stanje: "otvoreno", dopuna: "D01", napomena: "" },
    radovi: [], raniji_radovi: [], doprinosi: [], mentorstva: [],
    opci_uvjeti: {
      doktorat: otvoreno(), upisnik: otvoreno(),
      nastava: { normi_kumulativno: null, normi_nakon_izbora: null, stanje: "otvoreno", dopuna: "D03", napomena: "", dokazi: [] },
      anketa: otvoreno(), croris: otvoreno(), dodatni_uvjeti: otvoreno("D04")
    },
    dopune: [
      { oznaka: "D01", naziv: "Usvojena izvješća iz prethodnih izbora", izdaje: "Tajništvo", rjesava: "Karijerni zbroj bodova.", stanje: "otvoreno", radnja: null },
      { oznaka: "D02", naziv: "Potvrda knjižnice o indeksiranosti i kvartilima", izdaje: "Sveučilišna knjižnica", rjesava: "Skupine i bodove radova.", stanje: "otvoreno", radnja: null },
      { oznaka: "D03", naziv: "Potvrda o održanoj nastavi", izdaje: "Služba za nastavu", rjesava: "Nastavnu normu.", stanje: "otvoreno", radnja: null },
      { oznaka: "D04", naziv: "Dodatni kriteriji ustanove", izdaje: "Pravna služba", rjesava: "Dodatne uvjete za ovo mjesto.", stanje: "otvoreno", radnja: null }
    ]
  };
  if (typeof module !== "undefined" && module.exports) module.exports = predmet;
  else { root.ZVANJE = root.ZVANJE || {}; root.ZVANJE.predmet = predmet; }
})(typeof window !== "undefined" ? window : globalThis);
