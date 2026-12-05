/*
  REGISTAR · pravila po poljima
  ----------------------------------------------------------------------------
  Svako polje ima svoju datoteku u mapi pravila. Datoteka sama kaže koja polja pokriva (polja)
  i tko ju je provjerio (provjera). Registar iz popisa učitanih datoteka odgovara na dva pitanja:
  koja pravila vrijede za zadano polje i koja su polja uopće unesena.

  Novo polje dodaje se ovako
    1. nova datoteka u mapi pravila, s istim oblikom kao postojeća i sa svojim popisom polja
    2. njezin redak u index.html, prije sustav/registar.js
    3. oznaka uneseno uz to polje u katalogu područja, koji stoji u prvoj datoteci pravila
    4. drugi, neovisni prijepis propisa u mapi testovi, da se brojevi mogu usporediti
  Motor, zasloni i izvješće pritom se ne mijenjaju.

  Katalog područja i polja jedan je za sve i uzima se iz prvih učitanih pravila. Je li polje uneseno,
  ne čita se iz kataloga nego iz samog registra, pa oznaka u katalogu ne može tvrditi nešto čega nema.
  Ovdje nema crtanja ni brojeva iz propisa. Sve su funkcije čiste i provjeravaju se u Nodeu.
*/
(function (root) {
  var R = {};

  R.izradi = function (popis) {
    popis = (popis || []).filter(function (x) { return x && typeof x === "object"; });
    var poPolju = {};
    popis.forEach(function (pr) { (pr.polja || []).forEach(function (sifra) { if (!poPolju[sifra]) poPolju[sifra] = pr; }); });
    var zadana = popis[0] || null;
    var katalog = zadana && Array.isArray(zadana.katalog_podrucja) ? zadana.katalog_podrucja : [];
    /* Motor čita katalog iz pravila koja dobije. Pravila bez vlastitog kataloga dobivaju zajednički. */
    popis.forEach(function (pr) { if (!Array.isArray(pr.katalog_podrucja)) pr.katalog_podrucja = katalog; });

    function zaPolje(sifra) { return sifra != null && poPolju[String(sifra)] ? poPolju[String(sifra)] : null; }
    /* Sva polja redom kojim su u katalogu. Područje bez popisa polja daje jedan redak bez šifre polja. */
    function polja() {
      var out = [];
      katalog.forEach(function (pod) {
        if (!pod.polja || !pod.polja.length) { out.push({ podrucje: pod.sifra, podrucje_naziv: pod.naziv, sifra: "", naziv: pod.naziv, uneseno: false, pravila: null }); return; }
        pod.polja.forEach(function (x) { var pr = zaPolje(x.sifra); out.push({ podrucje: pod.sifra, podrucje_naziv: pod.naziv, sifra: x.sifra, naziv: x.naziv, uneseno: !!pr, pravila: pr }); });
      });
      return out;
    }
    function unesena() { return polja().filter(function (x) { return x.uneseno; }); }
    /* Tko je i kada provjerio pravila za polje. Vraća null ako polje nije uneseno. */
    function provjera(sifra) {
      var pr = zaPolje(sifra); if (!pr) return null;
      var p = pr.provjera || {};
      return { tko: p.tko || "", datum: p.datum || pr.inacica || null, opis: p.opis || "", strucnjak_polja: p.strucnjak_polja || null, oznaka: pr.oznaka || "" };
    }
    /* Razlike između kataloga i registra. Prazan popis znači da se slažu. Provjerava se u testovima. */
    function neuskladjeno() {
      var n = [], uKatalogu = {};
      katalog.forEach(function (pod) {
        (pod.polja || []).forEach(function (x) {
          uKatalogu[x.sifra] = true;
          if (!!x.uneseno !== !!zaPolje(x.sifra)) n.push("Polje " + x.sifra + " u katalogu " + (x.uneseno ? "jest" : "nije") + " označeno kao uneseno, a pravila " + (zaPolje(x.sifra) ? "postoje" : "ne postoje") + ".");
        });
        var imaUnesenoPolje = (pod.polja || []).some(function (x) { return !!zaPolje(x.sifra); });
        if (!!pod.uneseno !== imaUnesenoPolje) n.push("Područje " + pod.sifra + " u katalogu " + (pod.uneseno ? "jest" : "nije") + " označeno kao uneseno, a " + (imaUnesenoPolje ? "ima" : "nema") + " uneseno polje.");
      });
      Object.keys(poPolju).forEach(function (s) { if (!uKatalogu[s]) n.push("Pravila pokrivaju polje " + s + " kojeg nema u katalogu."); });
      popis.forEach(function (pr) { if (!Array.isArray(pr.polja) || !pr.polja.length) n.push("Pravila " + (pr.oznaka || "bez oznake") + " ne navode koja polja pokrivaju."); });
      return n;
    }
    return { zadana: zadana, popis: popis, katalog: katalog, zaPolje: zaPolje, polja: polja, unesena: unesena, provjera: provjera, neuskladjeno: neuskladjeno };
  };

  if (typeof module !== "undefined" && module.exports) { module.exports = R; }
  else { root.ZVANJE = root.ZVANJE || {}; root.ZVANJE.registar = R; }
})(typeof window !== "undefined" ? window : globalThis);
