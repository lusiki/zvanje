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
    var t = String(tekst == null ? "" : tekst).trim().replace(/^doi:\s*/i, "");
    if (/^https?:\/\/(?:dx\.)?doi\.org\//i.test(t)) {
      try { t = decodeURIComponent(t.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,"").split(/[?#]/)[0]); }
      catch { return ""; }
    }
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
    const podnaslov=bezOznaka(tekst(m.subtitle,600));
    if (podnaslov && !naslov.toLowerCase().endsWith(podnaslov.toLowerCase()))
      naslov=naslov.replace(/[:\s]+$/,"")+": "+podnaslov;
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
    var vrsta = Object.hasOwn(VRSTE,tekst(m.type,60)) && VRSTE[tekst(m.type,60)];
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
    poljaObrasca(polja,m.ISSN,m.ISBN,m.publisher,jezik);
    return { ok: true, polja: polja, poruka: "" };
  };

  /* Na poveznici izdavača DOI može biti u putanji ili u parametru doi.
     Ne šaljemo upitu za DOI proizvoljne dijelove adrese, posebno privremene tokene. */
  U.doiIzPoveznice = function (value) {
    try {
      const url = new URL(value);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password) return "";
      const path = decodeURIComponent(url.pathname);
      return U.doi(url.searchParams.get("doi")) || U.doi(path.match(/\/(10\.\d{4,9}\/[^?#]+)$/i)?.[1]?.replace(/\.pdf$|\/(?:full|abstract|pdf)\/?$|\/$/i, ""));
    } catch { return ""; }
  };

  function redak(t, re) { return t.match(re)?.[1]?.trim() || ""; }
  function cisto(v, max=600) { return bezOznaka(tekst(v, max)); }
  function godinaIDatum(v) {
    const t = cisto(v, 120), m = t.match(/\b((?:19|20)\d{2})(?:[./-](\d{1,2})[./-](\d{1,2}))?/);
    if (!m) return {};
    const hr = t.match(/\b(\d{1,2})\.\s*(\d{1,2})\.\s*((?:19|20)\d{2})/);
    const d = datum({"date-parts": [hr ? [hr[3],hr[2],hr[1]] : m.slice(1)]});
    return d.datum ? { godina:d.godina, datum_objave:d.datum } : { godina:d.godina };
  }
  function izdanje(casopis, svezak, broj, stranice, godina) {
    const brojevi = [svezak + (broj ? "(" + broj + ")" : ""), stranice, godina].filter(Boolean);
    return brojevi.length && (casopis || svezak || broj || stranice) ?
      [casopis, brojevi.join(", ")].filter(Boolean).join(" ") + "." : "";
  }
  function imena(autori) {
    const niz = autori.flatMap(a => cisto(a).split(/\s*(?:;|\||\s+and\s+|\s+&\s+|\s+i\s+)\s*/))
      .flatMap(a => {
        const d = a.split(",").map(x=>x.trim()).filter(Boolean);
        if (d.length===2 && !d[0].includes(" ")) return [d.reverse().join(" ")];
        return d;
      }).filter(Boolean);
    return niz.length ? { autori:niz.slice(0,U.NAJVISE_AUTORA), broj_autora:niz.length } : {};
  }
  function vrstaRada(s) {
    if (/bookchapter|chapter|poglavlje/i.test(s)) return "poglavlje";
    if (/book|knjiga|monograph/i.test(s)) return "knjiga";
    if (/report|preprint|radna inačica/i.test(s)) return "radni_rad";
    if (/article|članak|journal|conference|znanstveni rad|stručni rad|izlaganje|paper/i.test(s)) return "clanak";
  }
  function popunjeno(data) {
    return Object.fromEntries(Object.entries(data).filter(([,v])=>v !== "" && v != null));
  }
  // Odvojeno od rad.prikaz. Služi samo za odabir u obrascu nakon provjere uvoza.
  function poljaObrasca(polja,issn,isbn,izdavac,jezik) {
    const oznake=(v,re)=>[...new Set([].concat(v||[]).slice(0,6).map(x=>cisto(x,60))
      .filter(x=>re.test(x)))].join(" / ");
    const podaci=popunjeno({
      issn:oznake(issn,/^\d{4}-?\d{3}[\dX]$/i),
      isbn:oznake(isbn,/^(?:\d[- ]?){9}(?:(?:\d[- ]?){3})?[\dX]$/i),
      izdavac:cisto(izdavac,500),jezik:cisto(jezik,24)
    });
    if(Object.keys(podaci).length)polja.obrazac=podaci;
    return polja;
  }
  /* Podnožje prve stranice PDF može vratiti i prije naslova. Iza raspona
     stranica katkad još jednom stoji broj trenutačne stranice. */
  function zaglavljeRada(redci) {
    for (const red of redci) {
      if (red.length>220) continue;
      const raspon = red.match(/[,;: ]+(?:str\.|pp\.)?\s*(\d{1,5})\s*[-–—]\s*(\d{1,5})\.?(?:\s+\d{1,5})?$/i);
      if (!raspon || +raspon[1]>+raspon[2]) continue;
      const izvor = red.slice(0,raspon.index);
      const god = izvor.match(/[, ]+\(?((?:19|20)\d{2})\.?\)?(?=[, ]|$)/);
      if (!god) continue;
      const m = izvor.replace(god[0],"").match(/^(.{3,110}?)[, ]+(\d{1,3})(?:\s*\(([\d/–-]+)\))?$/);
      if (!m || !/\p{L}/u.test(m[1])) continue;
      return {red, casopis:m[1], godina:+god[1], svezak:m[2], broj:m[3], stranice:raspon[1]+"–"+raspon[2]};
    }
    return {};
  }
  function bezOznakaAutora(s) {
    return s.replace(/[¹²³⁰⁴-⁹*†‡]+/g,"").replace(/(\p{L})\s*\d{1,2}(?=\s*[,;&]|$)/gu,"$1").trim();
  }
  function imenaIzRetka(s) {
    if (s.length>450 || /[:@/]|university|sveučilište|fakultet|department|journal|sažetak|abstract/i.test(s)) return;
    const niz = imena([bezOznakaAutora(s)]).autori;
    if (niz?.every(a=>/^\p{Lu}[\p{L}.'’-]*(?: (?:van |von |de |da |del |di )?\p{Lu}[\p{L}.'’-]*){1,3}$/u.test(a))) return niz;
  }
  function naslovIAutori(linije, zaglavlje) {
    const oznaka = /^(?:(?:autori?|authors?|by)\s*[:–-]|doi\b|UD[KČ]|UDC\b|ISSN|published|received|accepted|primljeno|prihvaćeno|zaprimljeno|časopis|journal|izdanje|datum|godina|objavljeno|https?:|www\.|10\.\d+\/|copyright|©|orcid)/i;
    const vrsta = /^(?:(?:izvorni|pregledni|stručni|znanstveni) .*rad|prethodno priopćenje|(?:original |scientific |research |review )+(?:article|paper))$/i;
    const ustanova = /^[\d¹²³* ]*(?:sveučilište|university|fakultet|faculty|department)\b/i;
    const redci = linije.filter(v=>v!==zaglavlje && /\p{L}/u.test(v) && !oznaka.test(v) && !vrsta.test(v) &&
      !ustanova.test(v) && !/(?:\bvol(?:ume)?\.? \d|\bdoi:|@)/i.test(v));
    if (!redci.length) return {};
    const prvi = redci[0];
    let naslov = redci.find(v=>v.length>=8 && v.length<450), autori;
    // Najjači znak potpisa je niz imena, osobito uz oznake afilijacija.
    const potpisi = redci.slice(0,8).map(imenaIzRetka);
    let i = potpisi.findIndex((a,k)=>a && (a.length>1 || /[¹²³*†‡]/.test(redci[k])));
    if (i<0) i = potpisi.findLastIndex((a,k)=>k>0 && a && !/^\p{Lu}[\p{Lu} ]+$/u.test(redci[k]));
    if (i<0 && potpisi[1] && !potpisi[0]) i=1;
    if (i<0 && potpisi[0] && redci.length>1) i=0;
    if (i>=0 && redci.length>1) {
      while (i>1 && potpisi[i-1] && /^\p{Lu}\p{Ll}+ \p{Lu}\p{Ll}+$/u.test(redci[i-1])) i--;
      autori = potpisi[i].slice();
      if (i>0) for(let k=i+1;k<potpisi.length && potpisi[k];k++) autori.push(...potpisi[k]);
      const dijelovi = i===0 ? [redci[1]] : redci.slice(0,i);
      naslov = dijelovi.join(" ");
      // U naslovu s podnaslovom druga cjelina često počinje velikim slovom.
      if (i>1 && /\p{Ll}{3}$/u.test(prvi) && /^\p{Lu}\p{Ll}/u.test(redci[1]) &&
          !prvi.includes(":") && !/\b(?:and|the|of|for|ili|prema)$/i.test(prvi))
        naslov = prvi+": "+dijelovi.slice(1).join(" ");
    }
    return {naslov, autori};
  }
  /* U izvatku ili prvim stranicama rada traže se samo naslovni podaci.
     DOI iz bibliografije i tekst nakon ključnih riječi ne pripisuju se radu. */
  U.izTeksta = function (source) {
    const t = String(source || "").slice(0,32000).normalize("NFC").replace(/\r\n?/g,"\n")
      .replace(/(\p{Ll})- *\n *(?=\p{Ll})/gu,"$1").replace(/[ \t]+/g," ")
      .split(/^\s*(?:references|bibliography|literatura|popis literature|izvori)\s*[:.]?\s*$/im)[0];
    const vrh = t.split(/(?:^|\n)\s*(?:sažetak|abstract)\b/i)[0].slice(0,4500);
    const linije = vrh.split("\n").map(v=>v.trim()).filter(Boolean);
    const citat = zaglavljeRada(t.slice(0,6000).split("\n").map(v=>v.trim()));
    const prijedlog = naslovIAutori(linije,citat.red);
    const naslov = redak(vrh,/^\s*(?:naslov(?: rada)?|title)\s*[:–-]\s*(.+)$/im) || prijedlog.naslov;
    const autori = redak(vrh,/^\s*(?:autori?|authors?|by)\s*[:–-]\s*(.+)$/im);
    const doi = U.doi(redak(vrh,/(?:\bdoi\s*[:=]?\s*|doi\.org\/|^\s*)(10\.\d{4,9}\/[^\s"'<>]+)/im).replace(/[.,;:]+$/,""));
    const sazetak = redak(t,/(?:^|\n)\s*(?:sažetak|abstract)\b[.:–— -]*\s*([\s\S]{1,6500})/i)
      .split(/(?:\n|\s)(?:key\s*words|ključne riječi|jel(?: classification)?|(?:1\.?\s+)?(?:uvod|introduction))\s*[:.–\n -]/i)[0];
    const zaglavlje = linije.find(v=>/\b(?:vol(?:ume)?\.?|svezak)\s*\d+/i.test(v)) || "";
    const casopis = redak(vrh,/^\s*(?:časopis|publikacija|journal(?: title)?)\s*[:–-]\s*(.+)$/im) ||
      citat.casopis || redak(zaglavlje,/^(.{3,100}?)[,\s·|]+(?:vol(?:ume)?\.?|svezak)\s*\d+/i);
    const kada = godinaIDatum(redak(vrh,/^\s*(?:published(?: online)?|publication date|godina(?: objave)?|datum objave|objavljeno)\s*[:–-]?\s*(.+)$/im) || citat.godina || zaglavlje);
    const prihvat = godinaIDatum(redak(vrh,/^\s*(?:accepted|prihvaćeno|datum prihvata)\s*[:–-]?\s*(.+)$/im));
    const svezak = citat.svezak || redak(vrh,/(?:\bvol(?:ume)?\.?|\bsvezak)\s*[:.]?\s*([\w.-]+)/i);
    const broj = citat.broj || redak(vrh,/(?:\bissue|\bno\.|\bbroj|\bbr\.)\s*[:.]?\s*([\w.-]+)/i);
    const stranice = citat.stranice || redak(vrh,/(?:\bstr\.|\bpp\.|\bpages)\s*[:.]?\s*(\d+\s*[-–—]\s*\d+)/i).replace(/\s*[-–—]\s*/,"–");
    const polja=popunjeno({naslov:cisto(naslov), ...imena(autori ? [bezOznakaAutora(autori)] : prijedlog.autori || []),
      doi, sazetak:cisto(sazetak,6000), casopis:cisto(casopis,300), ...kada, datum_prihvata:prihvat.datum_objave,
      izdanje:cisto(redak(vrh,/^\s*(?:izdanje|edition)\s*[:–-]\s*(.+)$/im)) || izdanje(casopis,svezak,broj,stranice,kada.godina),
      vrsta:vrstaRada(redak(vrh,/^\s*(?:vrsta(?: rada)?|type)\s*[:–-]\s*(.+)$/im) ||
        redak(vrh,/^\s*((?:(?:izvorni|pregledni|stručni|znanstveni) ){1,2}rad|(?:research|review) article)\s*$/im) || (casopis && "journal"))});
    return poljaObrasca(polja,
      [...vrh.matchAll(/\b(?:e-?)?issn\s*:?\s*(\d{4}-?\d{3}[\dX])\b/ig)].map(m=>m[1]),
      redak(vrh,/\bisbn\s*:?\s*([\dX -]+)\s*$/im),
      redak(vrh,/^\s*(?:izdavač|nakladnik|publisher)\s*[:–-]\s*(.+)$/im));
  };

  /* Metapodaci stranice imaju prednost pred slobodnim opisom. Ne uzimamo popis
     autora ili DOI iz referenci, predloženih radova ili iz druge stavke u popisu. */
  U.izStranice = function (page) {
    const meta = (...keys) => cisto(keys.map(k=>page.meta(k)[0]).find(Boolean));
    const tip = v => [].concat(v?.["@type"] || []).join(" ");
    const zapisi = page.jsonld || [];
    const rad = zapisi.find(x=>/ScholarlyArticle|JournalArticle|Chapter|MedicalScholarlyArticle/i.test(tip(x))) ||
      zapisi.find(x=>/\b(?:Article|Book|Report|CreativeWork)\b/i.test(tip(x))) || {};
    const ref = x => x?.["@id"] ? zapisi.find(a=>a?.["@id"]===x["@id"] && a.name) || x : x;
    const dio = [ref(rad.isPartOf)];
    for (let i=0;i<2;i++) dio.push(ref(dio[i]?.isPartOf));
    const casopis = meta("citation_journal_title","citation_conference_title","citation_book_title","prism.publicationname","dc.source") ||
      cisto(dio.find(x=>/Periodical|Journal|Book/i.test(tip(x)))?.name || dio[0]?.name);
    const svezak = meta("citation_volume","prism.volume") || cisto(rad.volumeNumber || dio.find(x=>x?.volumeNumber)?.volumeNumber,40);
    const broj = meta("citation_issue","prism.number") || cisto(rad.issueNumber || dio.find(x=>x?.issueNumber)?.issueNumber,40);
    const od = meta("citation_firstpage","prism.startingpage") || cisto(rad.pageStart,40);
    const doStr = meta("citation_lastpage","prism.endingpage") || cisto(rad.pageEnd,40);
    const stranice = cisto(rad.pagination,60) || [od,doStr!==od && doStr].filter(Boolean).join("–");
    const kada = godinaIDatum(meta("citation_publication_date","citation_date","citation_year","prism.publicationdate","dc.date","article:published_time","datepublished") || rad.datePublished);
    const autori = ["citation_author","citation_authors","dc.creator","dcterms.creator"].map(k=>page.meta(k)).find(a=>a.length) ||
      [].concat(rad.author || rad.creator || page.meta("author")).map(ref).map(x=>typeof x==="string"?x:x?.name || [x?.givenName,x?.familyName].filter(Boolean).join(" "));
    const doi = [page.doi,meta("citation_doi","prism.doi","dc.identifier"),...[].concat(rad.identifier || []).map(x=>x?.value || x),rad.sameAs,page.url]
      .map(x=>U.doi(x) || U.doiIzPoveznice(x)).find(Boolean);
    const s = page.text || "";
    const oznaka = meta("citation_article_type","citation_type","dc.type","og:type") || tip(rad);
    const vrsta = vrstaRada(oznaka) || (meta("citation_journal_title","citation_conference_title") ? "clanak" : "");
    const naslov = meta("citation_title","dc.title","dcterms.title") || cisto(rad.headline || rad.name) || meta("headline","og:title") || cisto(page.h1) || cisto(page.title);
    // Hrčak i pojedini časopisi prelamaju sažetak elementima <br>.
    const odlomak=redak(s,/(?:^|\n)[ \t]*(?:sažetak|abstract)\b[.:\s–-]*([\s\S]{1,6000}?)\n[ \t]*(?:ključne riječi|key\s*words|hrčak id|uvod|introduction|references|literatura)\b/i);
    const sazetak = cisto(["citation_abstract","dc.description","dcterms.abstract","abstract"].map(k=>page.meta(k)[0]).find(Boolean) ||
      rad.abstract || odlomak || redak(s,/(?:^|\n)\s*(?:sažetak|abstract)\b[.:\s–-]*([^\n]{30,6000})/i) ||
      rad.description || (naslov && (doi||casopis||autori.length) ? page.meta("og:description")[0] || page.meta("description")[0] : ""), 6000);
    const jezik = (meta("citation_language","dc.language") || cisto(rad.inLanguage)).toLowerCase();
    const polja=popunjeno({ naslov, ...imena(autori), doi, casopis, sazetak, ...kada,
      izdanje:izdanje(casopis,svezak,broj,stranice,kada.godina), vrsta,
      zbornik:meta("citation_conference_title") ? true : undefined,
      hrvatski:jezik ? /^hr(?:v|-|$)/.test(jezik) : undefined });
    const izdavac=ref(rad.publisher);
    return poljaObrasca(polja,
      [...page.meta("citation_issn"),...page.meta("citation_eissn"),meta("prism.issn"),rad.issn,dio.find(x=>x?.issn)?.issn],
      meta("citation_isbn","prism.isbn") || rad.isbn || dio.find(x=>x?.isbn)?.isbn,
      meta("citation_publisher","dc.publisher","dcterms.publisher") || izdavac?.name || izdavac,jezik);
  };

  U.duplikat = function (polja, radovi, izuzmi) {
    const naslov = v => String(v || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
    const doi = U.doi(polja.doi).toLowerCase(), n = naslov(polja.naslov);
    return radovi.find(r=>r!==izuzmi && ((doi && doi===U.doi(r.doi).toLowerCase()) ||
      (n && n===naslov(r.naslov) && (!r.godina || !polja.godina || +r.godina===+polja.godina))));
  };

  /* Popis preuzetih polja riječima, za poruku uz rad. */
  U.opisPolja = function (polja) {
    var nazivi = { naslov: "naslov", autori: "autori", casopis: "publikacija", godina: "godina", datum_objave: "datum objave", izdanje: "izdanje", vrsta: "vrsta rada", sazetak: "sažetak", hrvatski: "jezik" };
    return Object.keys(nazivi).filter(function (k) { return polja[k] !== undefined; }).map(function (k) { return nazivi[k]; });
  };

  if (typeof module !== "undefined" && module.exports) { module.exports = U; }
  else { root.ZVANJE = root.ZVANJE || {}; root.ZVANJE.uvoz = U; }
})(typeof window !== "undefined" ? window : globalThis);
