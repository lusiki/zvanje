/* Jedan opis projekta ili odluka o timu. Izvodi samo podatke iz izvora.
   Upute za provjeru odnose se na NN 42/26, čl. 2. i čl. 44. t. 11. */
(function (Z) {
  "use strict";
  const cisto = s => (s || "").replace(/\s+/g," ").trim();
  const malo = s => s.toLowerCase().replace(/[čć]/g,"c").replace(/đ/g,"d").replace(/š/g,"s").replace(/ž/g,"z");
  const navod = s => "„"+s.replace(/^[»„“"]|[«“”"]$/g,"")+"”";
  const privatno = /@|https?:\/\/|\b\d{9,}\b|\b(?:OIB|JMBG|MBZ|URBROJ|KLASA|adresa|telefon|potpis)\b/i;

  // Pri kopiranju web-stranice više polja može završiti u istom retku.
  function polje(tekst, oznaka) {
    const red = oznaka.exec(tekst)?.[1] || "";
    const dio = red.split(/\s+(?=(?:skraćenica|akronim|oznaka|uloga|naziv|nositelj|partneri?|izvor|program|početak|kraj|trajanje|voditelj\w*|ukupna|suradnici|o projektu)\b[^:]{0,40}:)|[;|]/i)[0]
      .split(/(?<!sc|dr|prof|doc)\.\s+(?=[A-ZČĆĐŠŽ])/)[0];
    return privatno.test(dio) ? "" : cisto(dio).replace(/\.$/,"");
  }

  // Ne pridružujemo najbliže ime ulozi. Uvijek tražimo izričito imenovanje.
  function imenovanje(t) {
    const uloga = /(?:^|[.:]\s+)((?:[A-ZČĆĐŠŽ][a-zčćđšž-]+ ){1,3}[A-ZČĆĐŠŽ][a-zčćđšž-]+),? (?:imenuje se|je imenovana?) (?:za )?voditelj(?:em|icom|a|icu) (istraživačkog tima|znanstvenog tima|projekta)\b/g;
    const nalazi = [...t.matchAll(uloga)];
    if (nalazi.length!==1) return "";
    const [,ime,vrsta] = nalazi[0];
    const tim = vrsta==="istraživačkog tima" ? "istraživački" : "znanstveni";
    return ime+" "+(vrsta==="projekta" ? "vodi projekt" : "vodi "+tim+" tim na projektu");
  }

  function procitajRazdoblje(t) {
    const mjeseci = t.match(/\b(?:trajanje projekta|projekt traje|projekt u trajanju od|razdoblje provedbe projekta)\s*(?::|je)?\s*(\d{1,3})\s+mjesec[ai]?\b/i);
    if (mjeseci) return {tekst:cisto(mjeseci[0].slice(mjeseci[0].indexOf(mjeseci[1]))),kratko:+mjeseci[1]<12};
    const datum = /(?:\d{1,2}\.\s*)?(?:\d{1,2}\.|siječ\w+|veljač[ae]|ožuj\w+|trav\w+|svib\w+|lip\w+|srp\w+|kolovoz[ai]?|ruj\w+|listopad[ai]?|studen\w+|prosin\w+|prosinca)\s*(?:19|20)\d{2}\.?/i;
    const raspon = new RegExp("(?:provedb[ae] projekta|trajanje projekta|projekt (?:se provodi|traje))\\s*(?::|je)?\\s*(?:od )?("+datum.source+")\\s*(?:do|[–—-])\\s*("+datum.source+")","i").exec(t);
    const od = raspon?.[1] || new RegExp("početak provedbe projekta\\s*:\\s*("+datum.source+")","i").exec(t)?.[1];
    const kraj = raspon?.[2] || new RegExp("kraj provedbe projekta\\s*:\\s*("+datum.source+")","i").exec(t)?.[1];
    return od && kraj ? {tekst:od+" – "+kraj} : null;
  }

  function tumacenjeProjekta(tekst) {
    if (typeof tekst!=="string") return null;
    // Ograniči podatke na isti izvadak koji autor vidi i sprema.
    const izvor = tekst.slice(0,12000).normalize("NFC");
    const t = cisto(izvor), m = malo(t);
    if (!/\bprojekt\w*\b/.test(m)) return null;
    const nazivi = new Set([...t.matchAll(/\bprojekt[au]?\s*[„“"»]([^“”"«]{2,180})[“”"«]/gi)].map(x=>cisto(x[1])));
    const oznaka = polje(izvor,/\bnaziv projekta\s*:\s*([^\r\n]{2,180})/i) || nazivi.values().next().value;
    const naslov = oznaka && !privatno.test(oznaka) ? oznaka : "";
    const tim = /\b(?:voditelj\w* (?:istrazivackog|znanstvenog) tima|(?:vodi|vodila|vodio) (?:istrazivacki|znanstveni) tim)\b/.test(m);
    const voditelj = /\bvoditelj\w* projekta\b/.test(m);
    const prijava = /\b(?:pozitivno ocijenjen\w* (?:projektn\w* )?prijav\w*|projekt\w* (?:je )?odobren\w* za financiranje|ugovor\w* o dodjeli bespovratnih sredstava)\b/.exec(m);
    const trajanje = procitajRazdoblje(t);
    const izvorNovca = polje(izvor,/\b(?:izvor financiranja|financijer)(?: projekta)?\s*:\s*([^\r\n]{2,120})/i);
    const poziv = polje(izvor,/\b(?:naziv|oznaka|kod) poziva\s*:\s*([^\r\n]{2,130})/i);
    const javni = /\bjavn\w* (?:objavljen\w* )?(?:kompetitivn\w* )?poziv\w*\b/.test(m);
    // Sam propis, popis projekata ili potvrda recenzentu nisu dokaz voditeljstva.
    if (/\bprojekt[«”"]? je projekt kojem|u smislu ovih nacionalnih kriterija|kriterij prijavljivanja projekata|prijave na kompetitivni znanstveno-istrazivacki projekt/.test(m) ||
        (m.match(/\bnaziv projekta\s*:/g)||[]).length>1 ||
        nazivi.size>1 ||
        /\b(?:recenzent\w*|ocjenjivac\w*|recenzirao|recenzirala) (?:je )?projekt/.test(m)) return null;
    if (!naslov && !tim && !prijava && !trajanje && !izvorNovca && !poziv &&
        !(voditelj && /\b(?:imen\w*|prijav\w*|voditelj\w* projekta\s*:)/.test(m))) return null;
    const predmet = naslov ? "projekt "+navod(naslov) : "projekt";
    if (/\b(?:nije|nisu|ne|bez|prijedlog odluke|nacrt odluke|odbijen\w*|povucen\w*|opozvan\w*|razrijesen\w*|ponisten\w*)\b/.test(m))
      return {formulacija:"Izvor se odnosi na "+predmet+".",tumacenje:"Tekst može sadržavati nacrt, negaciju ili promjenu odluke. Prije preuzimanja provjerite ishod prijave i ulogu osobe u izvorniku."};

    const ime = imenovanje(t);
    const recenice = [];
    const razdoblje=trajanje?.tekst.includes(" – ")? " ("+trajanje.tekst+")":"";
    if (ime) recenice.push(ime+(naslov ? " "+navod(naslov) : "")+razdoblje+".");
    else if (tim) recenice.push("U izvoru se navodi vođenje istraživačkog tima na projektu"+(naslov ? " "+navod(naslov) : "")+razdoblje+".");
    else {
      const osoba = polje(izvor,/\bvoditelj(?:ica)? projekta\s*:\s*([^\r\n]{2,90})/i);
      if (osoba) recenice.push("U opisu projekta"+(naslov?" "+navod(naslov):"")+razdoblje+
        " uz ulogu voditelja navodi se "+osoba+".");
      else recenice.push("Izvor opisuje "+predmet+razdoblje+(voditelj?" i ulogu voditelja projekta":"")+".");
    }
    const nositelj = polje(izvor,/\bnositelj projekta\s*:\s*([^\r\n]{2,100})/i);
    if (nositelj) recenice.push("Nositelj je "+nositelj+".");
    if (trajanje && !razdoblje) recenice.push("Projekt traje "+trajanje.tekst+".");
    const fond = izvorNovca || t.match(/\b(?:EFRR|HRZZ|UKF|Obzor Europa|Obzor 2020|Europsk(?:i|og) fond(?:a)? za regionalni razvoj)\b/i)?.[0];
    if (fond) recenice.push((izvorNovca ? "Kao izvor financiranja navodi se " : "U tekstu se spominje ")+fond+".");
    const vrijednost = t.match(/\bukupna vrijednost projekta\s*:\s*(\d[\d., ]{0,26}\s*(?:EUR|€))/i)?.[1];
    if (vrijednost) recenice.push("Ukupna vrijednost projekta iznosi "+vrijednost+".");
    if (poziv) recenice.push("Naveden je poziv "+navod(poziv)+".");
    else if (javni) recenice.push("Izvor spominje javni poziv.");
    if (prijava) {
      const ishod = prijava[0].startsWith("pozitivno") ? "pozitivno ocijenjena prijava" :
        prijava[0].startsWith("ugovor") ? "ugovor o dodjeli bespovratnih sredstava" : "odobrenje financiranja projekta";
      recenice.push("U izvoru se spominje "+ishod+".");
    }

    const upute = [];
    if (tim) upute.push("Vođenje tima samo po sebi ne dokazuje vođenje cijelog projekta. Za radni paket provjerite ulogu glavnog istraživača i prihvatljivost programa (čl. 2. t. 11.).");
    const suradnja = /\bsuradnj\w* (?:s |sa )?(?:gospodarstv|tvrtk|poduzec|javn\w* sektor|udrug)|\b(?:partner\w*|nositelj\w*)\b.{0,80}\bd\.\s*o\.\s*o\./.test(m);
    const infrastruktura = /\b(?:opremanj\w* laboratorij|nabav\w* oprem|razvoj\w* (?:nov\w* )?studijsk\w* program|razvoj\w* (?:obrazovne|znanstvene|umjetnicke) infrastruktur)/.test(m);
    if (trajanje?.kratko) upute.push("Navedeno trajanje kraće je od 12 mjeseci koje traži čl. 2. t. 4.");
    else if (suradnja || infrastruktura) {
      upute.push((infrastruktura ? "Razvoj infrastrukture" : "Suradnja s partnerima")+" upućuje na mogući kompetitivni razvojno-stručni projekt (čl. 2. t. 4.). Provjerite stručni cilj, trajanje od najmanje 12 mjeseci i odobrenje financiranja na javnom kompetitivnom pozivu.");
    }
    if (/\befrr\b|europsk\w* fond\w* za regionalni razvoj/.test(m))
      upute.push("Za znanstveno-istraživački projekt po čl. 2. t. 5. provjerite je li financiranje iz EFRR-a povezano sa znanstvenim centrom izvrsnosti.");
    if (/\b(?:hrzz|ukf|obzor europa|obzor 2020|fp[67])\b/.test(m))
      upute.push("Čl. 2. t. 5. navodi taj program ili fond. Provjerite financiranje i cilj ostvarivanja vrhunskih znanstveno-istraživačkih rezultata.");
    else if (/\b(?:istrazivanj|istrazivack|efrr|znanstven)/.test(m))
      upute.push("Za druge izvore iz čl. 2. t. 5. provjerite trajanje novih znanstvenih istraživanja od najmanje 12 mjeseci i odobrenje na temelju javnog kompetitivnog poziva i anonimnih međunarodnih znanstvenih recenzija.");
    if (voditelj || tim || prijava) upute.push("Za redovni B11 (čl. 44. t. 11.) provjerite dvije pozitivno ocijenjene prijave u ulozi voditelja projekta ili institucijskog voditelja radnog paketa.");
    if (!upute.length) upute.push("Provjerite cilj, financiranje, trajanje i način odabira projekta prema čl. 2. t. 4. i 5. U prijavi potražite ime i ulogu pristupnika.");
    return {formulacija:recenice.join(" "),tumacenje:upute.join("\n\n")};
  }
  if (typeof module!=="undefined" && module.exports) module.exports=tumacenjeProjekta;
  else Z.tumacenjeProjekta=tumacenjeProjekta;
})(typeof window!=="undefined" ? (window.ZVANJE ||= {}) : null);
