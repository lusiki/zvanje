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
  // Oznake ostaju stabilne pri promjeni kriterija. Stari odgovor „ne” isključuje samo WoSCC i Scopus.
  const casopisi = [["wos","Web of Science Core Collection (WoSCC)"],["scopus","Scopus"],["obje","WoSCC i Scopus"]];
  const ostale = [["econlit","EconLit"],["psycinfo","PsycINFO"],["socindex","SocINDEX"],
    ["asc","Academic Search Complete"],["erc","Education Research Complete"],["inspec","Inspec"],
    ["westlaw","Westlaw"],["lexis","LexisNexis"],["lisa","LISA"],["erih","ERIH PLUS"]];
  const posebne = [["proquest","ProQuest"],["hein","HeinOnline"],["pq-sspc","ProQuest Social Science Premium Collection"]];
  const dodatne = rezim => ostale.concat(rezim.oznaka==="prijelazni" ? posebne.slice(2) : posebne.slice(0,2));
  propisi.jeWS = k => ["wos","scopus","obje","ws"].includes(k);
  propisi.baze = function(rezim,trenutna) {
    const opcije = [...casopisi];
    if(trenutna==="ws") opcije.push(["ws","WoSCC ili Scopus · bez pojedinosti"]);
    if(rezim) opcije.push(...dodatne(rezim));
    const stara = posebne.concat(ostale).find(([k])=>k===trenutna);
    if(stara && !opcije.some(([k])=>k===trenutna)) opcije.push([trenutna,stara[1]+" · provjerite kriterije"]);
    return opcije.concat([["ne","Ni WoSCC ni Scopus"],["np","Nije primjenjivo ili nema potvrde"]]);
  };
  propisi.provjeriBazu = function(rezim,r) {
    if(!rezim || r.vrsta!=="clanak" || r.zbornik || !r.baza || r.baza==="np") return "";
    const ws=propisi.jeWS(r.baza);
    if(!ws && r.baza!=="ne" && !dodatne(rezim).some(([k])=>k===r.baza))
      return "Provjerite vrijedi li odabrana baza za trenutačne kriterije.";
    if(!r.skupina) return "";
    if(ws && r.skupina!=="a1") return "Provjerite skupinu. Časopis u WoSCC-u ili Scopusu pripada skupini a1.";
    if(!ws && r.skupina==="a1") return "Za članak a1 provjerite je li časopis zastupljen u WoSCC-u ili Scopusu.";
    if(!ws && r.baza!=="ne" && r.skupina==="a3") return "Odabrana baza upućuje na skupinu a2. Provjerite razvrstavanje.";
    return "";
  };
  // U starim zapisima odgovor je bio samo da/ne. Novi obrazac razlikuje nepoznato od izričitog „ne”.
  propisi.casopisWS = r => r.zbornik || r.vrsta!=="clanak" || r.baza==="np" || r.baza==="" ? null : r.wos_scopus;
  propisi.opisBaze = function(rezim,r) {
    if(!r.baza) return "";
    const naziv=propisi.baze(rezim,r.baza).find(([k])=>k===r.baza)?.[1];
    if(!naziv) return "";
    return ["Indeksiranost publikacije · "+naziv,propisi.provjeriBazu(rezim,r)].filter(Boolean).join(". ");
  };
  propisi.skupine = function(rezim,id) {
    if(!rezim) return "";
    const prijelazni=rezim.oznaka==="prijelazni";
    return '<details class="ru-detalji rad-propis" id="'+id+'"><summary>Kako odrediti skupinu i kvartil?</summary><div class="stupac g8 tekst">'+
      '<p><b>Ekonomija · znanstveni članci u časopisima</b><br>Provjerite potvrdu knjižnice. CroRIS i Google Scholar služe za uvoz popisa radova.</p>'+
      '<p><b>a1</b> · Časopis je u WoSCC-u ili Scopusu. Za kvartil usporedite JCR i SJR, godinu predaje i godinu objave te odaberite najpovoljniji kvartil i predmetnu kategoriju. Ako podaci još nisu objavljeni, provjerite posljednje izvješće. Q4 vrijedi i kad u njemu nema ni čimbenika odjeka ni kvartila.</p>'+
      '<p><b>a2</b> · '+dodatne(rezim).map(([,ime])=>ime).join(", ")+', uključujući pripadajuće zbirke i module.</p>'+
      '<p><b>a3</b> · Ostali znanstveni časopisi izvan a1 i a2. Ako vam nedostaje potvrda, ostavite skupinu otvorenom.</p>'+
      (prijelazni ? '<p>Provjerite indeksiranost u godini objave ili izdavanja uredničke potvrde o prihvatu i predaji rada. Za zbirke i module pogledajte čl. 17. st. 6. Priloga I.</p>' :
        '<p>Za zbirku, indeks ili modul provjerite je li bio dio navedene baze u trenutku predaje ili objave rada.</p>')+
      '<p>Za zbornike, knjige i poglavlja vrijede zasebna pravila. '+
      (prijelazni ? prilog(49,"NN 42/26 · Prilog I., čl. 17.")+' '+prilog(51,"Dodatni uvjeti za ekonomiju · čl. 18.") : prilog(15,"NN 42/26 · čl. 30.")+' '+prilog(16,"Bodovanje · čl. 31."))+'</p></div></details>';
  };
  if (typeof module !== "undefined" && module.exports) module.exports = propisi;
  else root.ZVANJE.propisi = propisi;
})(typeof window !== "undefined" ? window : globalThis);
