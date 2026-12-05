/*
  UVOZ · podaci o radu iz javnog registra, prema DOI-ju
  ----------------------------------------------------------------------------
  Pristupnik upiše DOI i sam pritisne gumb. Tek tada preglednik pita javni registar Crossref za taj jedan DOI.
  Registru se šalje samo DOI i ništa drugo: ni ime, ni predmet, ni učitane datoteke. Bez pritiska na gumb
  aplikacija ne šalje ništa.

  Odgovor registra nije pouzdan izvor za bodovanje. Ne kaže skupinu ni kvartil, a popis autora i naziv časopisa
  mogu se razlikovati od onoga što knjižnica potvrdi. Zato uvoz samo popunjava polja, a rad ostaje tvrdnja
  koju pristupnik razvrstava i potvrđuje sam.

  Ovdje nema ni crtanja ni mreže. Čišćenje DOI-ja i čitanje odgovora čiste su funkcije i provjeravaju se u Nodeu.
*/
(function (root) {
  var U = {};
  U.REGISTAR = "https://api.crossref.org/works/";
  U.NAZIV_REGISTRA = "Crossref";
  U.NAJVISE_AUTORA = 200;

  /* DOI iz onoga što je upisano: prihvaća i poveznicu i oblik s prefiksom doi. Vraća prazan tekst ako nije DOI. */
  U.doi = function (tekst) {
    var t = String(tekst == null ? "" : tekst).trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");
    if (!/^10\.\d{4,9}\/[^\s"<>]+$/.test(t) || t.length > 256) return "";
    /* Dio koji se sastoji samo od točaka u adresi bi značio drugu mapu, a u DOI-ju ne postoji. */
    return t.split("/").some(function (dio) { return /^\.*$/.test(dio); }) ? "" : t;
  };
  /* Adresa upita za jedan DOI. Kose crte ostaju, jer su dio DOI-ja, a sve drugo se kodira, pa upisani tekst
     ne može promijeniti ni poslužitelj ni putanju upita. Za tekst koji nije DOI adrese nema i upit se ne šalje. */
  U.adresa = function (doi) { var d = U.doi(doi); return d ? U.REGISTAR + d.split("/").map(encodeURIComponent).join("/") : ""; };

  function tekst(x, najvise) {
    if (Array.isArray(x)) x = x[0];
    if (x == null || typeof x === "object") return "";
    var t = String(x).replace(/\s+/g, " ").trim();
    return t.length > najvise ? t.slice(0, najvise) : t;
  }
  /* Sažetak u registru dolazi s oznakama (JATS). Ovdje ostaje samo tekst. */
  function bezOznaka(x) {
    var t = String(x == null ? "" : x).replace(/<[^>]*>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");
    return t.replace(/\s+/g, " ").trim();
  }
  function datum(d) {
    var dp = d && Array.isArray(d["date-parts"]) && Array.isArray(d["date-parts"][0]) ? d["date-parts"][0] : null;
    if (!dp || !(+dp[0] >= 1900 && +dp[0] <= 2100)) return null;
    var g = +dp[0], m = +dp[1], dan = +dp[2];
    var puni = m >= 1 && m <= 12 && dan >= 1 && dan <= 31 ? g + "-" + ("0" + m).slice(-2) + "-" + ("0" + dan).slice(-2) : null;
    if (puni) { var p = new Date(Date.UTC(g, m - 1, dan)); if (p.getUTCMonth() !== m - 1) puni = null; }
    return { godina: g, datum: puni };
  }
  var VRSTE = {
    "journal-article": "clanak", "proceedings-article": "clanak",
    "book-chapter": "poglavlje", "book-section": "poglavlje", "book-part": "poglavlje",
    "book": "knjiga", "monograph": "knjiga", "edited-book": "knjiga", "reference-book": "knjiga",
    "posted-content": "radni_rad", "report": "radni_rad"
  };

  /* Čita odgovor registra. Vraća { ok, polja, poruka }. Polja nose samo ono što je u odgovoru stvarno bilo. */
  U.izCrossrefa = function (odgovor) {
    var m = odgovor && typeof odgovor === "object" ? (odgovor.message && typeof odgovor.message === "object" ? odgovor.message : odgovor) : null;
    if (!m || Array.isArray(m)) return { ok: false, poruka: "Odgovor registra nije čitljiv." };
    var naslov = bezOznaka(tekst(m.title, 600));
    if (!naslov) return { ok: false, poruka: "Registar za ovaj DOI ne navodi naslov rada." };
    var polja = { naslov: naslov };
    var autori = (Array.isArray(m.author) ? m.author : []).slice(0, U.NAJVISE_AUTORA).map(function (a) {
      if (!a || typeof a !== "object") return "";
      return bezOznaka(tekst([tekst(a.given, 120), tekst(a.family, 120)].filter(Boolean).join(" ") || a.name, 240)).replace(/,/g, " ").replace(/\s+/g, " ").trim();
    }).filter(Boolean);
    if (autori.length) { polja.autori = autori; polja.broj_autora = Array.isArray(m.author) ? Math.max(autori.length, m.author.length) : autori.length; }
    var casopis = bezOznaka(tekst(m["container-title"], 300));
    if (casopis) polja.casopis = casopis;
    var d = datum(m.published) || datum(m["published-print"]) || datum(m["published-online"]) || datum(m.issued);
    if (d) { polja.godina = d.godina; if (d.datum) polja.datum_objave = d.datum; }
    var svezak = tekst(m.volume, 40), broj = tekst(m.issue, 40), stranice = tekst(m.page, 60).replace(/-/g, "–");
    var dijelovi = [(svezak || "") + (broj ? "(" + broj + ")" : ""), stranice, d ? String(d.godina) : ""].filter(Boolean);
    if (casopis && dijelovi.length) polja.izdanje = casopis + " " + dijelovi.join(", ") + ".";
    var vrsta = VRSTE[tekst(m.type, 60)];
    if (vrsta) polja.vrsta = vrsta;
    if (tekst(m.type, 60) === "proceedings-article") polja.zbornik = true;
    /* Naslov odjeljka (Abstract) u registru je zasebna oznaka i ne pripada tekstu sažetka. Riječ na početku samog teksta ostaje. */
    var sazetak = typeof m.abstract === "string" ? bezOznaka(m.abstract.replace(/<(jats:)?title>[\s\S]*?<\/(jats:)?title>/gi, " ")) : "";
    if (sazetak) polja.sazetak = sazetak.length > 6000 ? sazetak.slice(0, 6000) : sazetak;
    var jezik = tekst(m.language, 12).toLowerCase();
    if (jezik) polja.hrvatski = jezik === "hr" || jezik === "hrv";
    var isbn = tekst(m.ISBN, 40);
    if (isbn && (vrsta === "poglavlje" || polja.zbornik)) polja.svezak_kljuc = isbn;
    var doi = U.doi(m.DOI);
    if (doi) polja.doi = doi;
    return { ok: true, polja: polja, poruka: "" };
  };

  /* Popis preuzetih polja riječima, za poruku uz rad. */
  U.opisPolja = function (polja) {
    var nazivi = { naslov: "naslov", autori: "autori", casopis: "publikacija", godina: "godina", datum_objave: "datum objave", izdanje: "izdanje", vrsta: "vrsta rada", sazetak: "sažetak", hrvatski: "jezik" };
    return Object.keys(nazivi).filter(function (k) { return polja[k] !== undefined; }).map(function (k) { return nazivi[k]; });
  };

  if (typeof module !== "undefined" && module.exports) { module.exports = U; }
  else { root.ZVANJE = root.ZVANJE || {}; root.ZVANJE.uvoz = U; }
})(typeof window !== "undefined" ? window : globalThis);
