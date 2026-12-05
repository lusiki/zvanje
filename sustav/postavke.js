/*
  POSTAVKE · adrese koje ovise o tome gdje je aplikacija objavljena
  ----------------------------------------------------------------------------
  Ovdje nema ni pravila ni podataka o pristupniku. Aplikacija radi i kad su sve vrijednosti prazne.

  obavijest_url   Adresa obrasca na kojem posjetitelj ostavlja adresu e-pošte da mu se javi kad pravila
                  za njegovo polje budu unesena. Obrazac vodi vlasnik aplikacije, izvan aplikacije.
                  Dok je prazno, poveznica vodi na primjedbe_url.
  primjedbe_url   Javno mjesto za primjedbe i želje.
  kriteriji_url   Mapa sa stranicama koje ispisuju kriterije iz datoteke pravila (alati/objasnjenje.js).
  Poveznica se otvara samo kad je posjetitelj sam pritisne. Aplikacija na te adrese ništa ne šalje.
*/
(function (root) {
  var postavke = {
    obavijest_url: "",
    primjedbe_url: "https://github.com/lusiki/zvanje/issues",
    kriteriji_url: "kriteriji/"
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = postavke; }
  else { root.ZVANJE = root.ZVANJE || {}; root.ZVANJE.postavke = postavke; }
})(typeof window !== "undefined" ? window : globalThis);
