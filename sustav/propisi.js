/* Iste poveznice u aplikaciji i na samostalnim stranicama kriterija.
   Brojevi stranica odnose se na PDF pojedinačnog akta u Narodnim novinama. */
(function (root) {
  "use strict";
  const nn = "https://narodne-novine.nn.hr/";
  const tekst = (id, naziv) => veza("clanci/sluzbeni/" + id + ".html", naziv);
  const prilog = (stranica, naziv) => veza("eli/sluzbeni/2026/42/506/pdf#page=" + stranica, naziv);
  function veza(put, naziv) {
    return '<a href="' + nn + put + '" target="_blank" rel="noopener noreferrer">' + naziv + '</a>';
  }
  function propisi() {
    return '<section class="stupac g16" id="propisi" tabindex="-1" aria-labelledby="propisi-naslov">' +
      '<h2 id="propisi-naslov">Propisi u Narodnim novinama</h2>' +
      '<div class="stupac g4">' + tekst("2022_10_119_1834", "Zakon o visokom obrazovanju i znanstvenoj djelatnosti · NN 119/22") +
      tekst("2026_09_110_1308", "Izmjene i dopune Zakona · NN 110/26") + '</div>' +
      '<div class="stupac g8">' + tekst("2026_04_42_506", "Nacionalni sveučilišni, znanstveni i umjetnički kriteriji · NN 42/26") +
      '<div class="tekst">Prijelazne odredbe i prilozi (PDF)</div><div class="gumbi">' +
      prilog(42, "Članak 98.") + prilog(43, "Prilog I.") + prilog(56, "Prilog II.") +
      prilog(59, "Prilog III.") + prilog(60, "Prilog IV.") + '</div></div>' +
      '<div class="stupac g4">' + tekst("2024_01_3_70", "Pravilnik o radu matičnih odbora · NN 3/24") +
      tekst("2024_07_82_1407", "Izmjene i dopune Pravilnika o radu matičnih odbora · NN 82/24") + '</div>' +
      tekst("2024_01_3_69", "Pravilnik o područjima, poljima i granama znanosti i umjetnosti · NN 3/24") +
      '<p class="tekst">Dodatne kriterije provjerite na stranici svoje ustanove.</p></section>';
  }
  if (typeof module !== "undefined" && module.exports) module.exports = propisi;
  else root.ZVANJE.propisi = propisi;
})(typeof window !== "undefined" ? window : globalThis);
