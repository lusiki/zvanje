/*
  MOTOR · računa bodove, primjenjuje ograničenja i ocjenjuje putove
  ----------------------------------------------------------------------------
  Motor ne sadrži nijedan prag ni tablicu. Sve brojeve čita iz pravila
  (pravila/*.js), a sve činjenice o pristupniku iz predmeta (predmet/predmet.js).
  Isti kod radi u pregledniku, u izvješću i u provjerama (provjere/provjera.js).
  Zasloni i Word izvješće ne računaju ništa sami, nego čitaju ono što motor vrati.

  Tri stanja tvrdnje
    dokumentirano   isprava je u spisu
    za_potvrdu      radna ocjena, čeka ispravu ili odluku
    otvoreno        nema dokaza ili uvjet nije ispunjen

  Pravila koja vrijede svuda
    1. Tvrdnja u stanju otvoreno ne ulazi ni u jedan zbroj. Kvačica bez dokaza
       vidi se samo u scenariju "kad bi se ubrojilo i otvoreno".
    2. Uvjet je dokumentiran samo ako ga ispunjavaju same dokumentirane tvrdnje.
    3. Računa se bez zaokruživanja. Zaokružuje se tek prikaz, na tri decimale.
    4. Redoslijed radova u predmetu ne utječe na rezultat.
    5. Ono što motor ne zna ocijeniti vraća kao otvoren uvjet s oznakom neocijenjeno,
       pa put nikad ne može ispasti dokumentiran bez te ocjene.
    6. Rad koji je cijeli isključen (prihvaćeni preko granice, drugi iz istog sveska, neobjavljena knjiga)
       ne broji se ni u bodovima ni u uvjetima koji broje radove. Djelomični odbitak bodova to ne mijenja.
    7. Razdoblje koje nije potvrđeno datumom ostaje radno. Takav rad može ući u radni zbroj,
       ali nikad u dokumentirani.
    8. Kad se može birati (koji prihvaćeni rad, koji rad iz sveska, na koji rad pada odbitak), bira se
       ono što ispunjava uvjete puta, a tek zatim ono što daje najveći zbroj. Ako se ta dva cilja razilaze,
       ocjena to kaže i navodi drugi izbor.
    9. Zapisi o ranijim izborima koji se uz sadašnje odgovore ne primjenjuju ne nose ni bodove ni radove.
   10. Tvrdnja koja ovisi o razdoblju nakon izbora prebrojava se iz popisa s datumima kad takav popis postoji.
   11. Brza provjera, popis onoga što nedostaje i kalendar rokova ne računaju ništa sami. Čitaju istu ocjenu
       koju motor daje zaslonima, pa ne mogu pokazati drugi broj.
*/
(function (root) {
  var M = {};
  var recenzije = typeof module !== "undefined" && module.exports ? require("./recenzije.js") : root.ZVANJE.recenzije;
  M.jeRecenzijaRada = recenzije.zaRad;
  var EPS = 1e-9;
  var SKUPINE = ["a1", "a2", "a3"];

  function zaokruzi(x) { return Math.round(x * 1000) / 1000; }
  function cisto(x) { return Math.round(x * 1e9) / 1e9; }            // uklanja šum binarnog zapisa, ne mijenja vrijednost
  M.zaokruzi = zaokruzi;

  /* ---------- Datumi (bez vremenskih zona) ---------- */
  M.jeDatum = function (iso) {
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    var p = iso.split("-"), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return d.getUTCFullYear() === +p[0] && d.getUTCMonth() === +p[1] - 1 && d.getUTCDate() === +p[2];
  };
  M.datum = function (iso) { var p = iso.split("-"); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); };
  M.iso = function (d) { return d.toISOString().slice(0, 10); };
  M.dodajGodine = function (iso, n) { var d = M.datum(iso); d.setUTCFullYear(d.getUTCFullYear() + n); return M.iso(d); };
  M.dodajMjesece = function (iso, n) { var d = M.datum(iso); d.setUTCMonth(d.getUTCMonth() + n); return M.iso(d); };
  M.dodajDane = function (iso, n) { var d = M.datum(iso); d.setUTCDate(d.getUTCDate() + n); return M.iso(d); };
  /* Ispisuje samo ispravan datum. Sve drugo daje prazan tekst, pa se u ispis ne može provući ništa osim znamenki i točaka. */
  M.hrDatum = function (iso) { if (!M.jeDatum(iso)) return ""; var p = iso.split("-"); return (+p[2]) + ". " + (+p[1]) + ". " + (+p[0]) + "."; };

  /* ---------- Inačica ---------- */
  /* Oznaka koda mijenja se pri svakoj izmjeni aplikacije. Zajedno s oznakom pravila ispisuje se na zaslonu,
     u izvješću, u sigurnosnoj kopiji i u zapisu u pohrani, da se uz svaki rezultat zna čime je izrađen.
     Revizija predmeta govori samo o podacima i ne mijenja se kad se promijeni kod. */
  M.INACICA = { oznaka: "2.37.0", datum: "2027-01-01", opis: "Izvješće povjerenstva, knjiga dokaza i provjera uvjeta" };
  M.gradnja = function (pravila) {
    var pr = pravila || {};
    var g = { aplikacija: M.INACICA.oznaka, aplikacija_datum: M.INACICA.datum, pravila: pr.oznaka || null, pravila_inacica: pr.inacica || null, stanje_propisa: pr.stanje_propisa || null };
    g.kratko = "Aplikacija " + g.aplikacija + " od " + M.hrDatum(g.aplikacija_datum);
    g.tekst = g.kratko + (g.pravila ? " Pravila " + g.pravila + (g.pravila_inacica ? ", inačica " + M.hrDatum(g.pravila_inacica) : "") + (g.stanje_propisa ? " Stanje propisa " + M.hrDatum(g.stanje_propisa) : "") : "");
    return g;
  };

  /* Posljednji izbor koji vrijedi za račun. Uz odgovor "bez prethodnog izbora" datum i zapisi
     o ranijim izborima ostaju sačuvani u predmetu, ali se ne primjenjuju ni na rokove ni na razdoblja. */
  M.djelatniIzbor = function (postupak) {
    if (!postupak || postupak.sadasnje === "" || postupak.sadasnje === "nema") return null;
    return M.jeDatum(postupak.datum_posljednjeg_izbora) ? postupak.datum_posljednjeg_izbora : null;
  };
  M.aktivniIzbori = function (postupak) {
    if (!postupak || postupak.sadasnje === "nema") return [];
    return (postupak.prethodni_izbori || []).filter(function (x) { return x && !x.neaktivan; });
  };
  /* Posebna polazna točka za radove u redovnom izboru na više mjesto.
     Vrijedi samo uz upisanu odluku o izboru u zvanje i pripadnu odluku o radnom mjestu.
     Rokovi, mentorstva i nastavni kriteriji uvijek se računaju od izbora na radno mjesto. */
  M.izborZaRadove = function (postupak, oznakaPuta) {
    var izbor = M.djelatniIzbor(postupak), zvanje = postupak && postupak.datum_znanstvenog_izbora;
    if (!izbor || !M.jeDatum(zvanje) || zvanje >= izbor || (oznakaPuta || postupak.odabrani_put) !== "visi_redovni") return izbor;
    var izbori = M.aktivniIzbori(postupak);
    return izbori.some(function (i) { return i.datum === zvanje; }) &&
           izbori.some(function (i) { return i.datum === izbor; }) ? zvanje : izbor;
  };
  /* Zapisi koji su u predmetu, a uz sadašnje odgovore se ne primjenjuju. */
  M.sacuvanaPovijest = function (postupak) {
    var svi = (postupak && postupak.prethodni_izbori) || [], aktivni = M.aktivniIzbori(postupak);
    var datum = postupak && postupak.sadasnje === "nema" ? (M.jeDatum(postupak.datum_posljednjeg_izbora) ? postupak.datum_posljednjeg_izbora : (M.jeDatum(postupak.sacuvani_datum_izbora) ? postupak.sacuvani_datum_izbora : null)) : null;
    return { zapisa: svi.length - aktivni.length, datum: datum };
  };

  M.rokovi = function (predmet, pravila, danas) {
    var r = pravila.rokovi, p = predmet.postupak, izbor = M.djelatniIzbor(p);
    // Za nepotpun odabir ili nepodržano polje zadržavamo zajedničke rokove.
    const imaPravila = p.vrsta_mjesta === "znanstveno-nastavno" && pravila.polja?.includes(p.polje_sifra) && !M.nepotpunPostupak(p, pravila);
    var out = { izbor: izbor, istek: null, najranije_pokretanje: null, pokretanje: M.jeDatum(p.datum_pokretanja) ? p.datum_pokretanja : null, rok_za_dokaze: null, prijelazno_do: imaPravila ? pravila.prijelazno_do : null, upozorenja: [], sacuvano: M.sacuvanaPovijest(p) };
    if (izbor && p.sadasnje !== "trajni") {
      out.istek = M.dodajGodine(izbor, r.trajanje_izbora_godina);
      out.najranije_pokretanje = M.dodajGodine(out.istek, -r.najranije_pokretanje_godina_prije);
    }
    if (out.pokretanje) {
      out.rok_za_dokaze = M.dodajDane(out.pokretanje, r.rok_za_dokaze_dana);
      if (izbor && out.pokretanje <= izbor) out.upozorenja.push("Datum pokretanja nije nakon posljednjeg izbora.");
      else if (out.najranije_pokretanje && out.pokretanje < out.najranije_pokretanje) out.upozorenja.push("Datum pokretanja je prije najranijeg dopuštenog, " + M.hrDatum(out.najranije_pokretanje) + " Vrijedi za izbor na više mjesto i reizbor, Zakon čl. 43. st. 2.");
      /* Postupak se pokreće najkasnije do isteka izbora. Nakon isteka nadležno tijelo pokreće reizbor. */
      else if (out.istek && out.pokretanje > out.istek) out.upozorenja.push("Datum pokretanja je nakon isteka izbora, " + M.hrDatum(out.istek) + " Izbor na više mjesto pokreće se najkasnije do isteka, Zakon čl. 43. st. 2. Nakon isteka pokreće se reizbor, čl. 42. st. 1.");
      /* Postupci pokrenuti prije stupanja kriterija na snagu dovršavaju se prema ranijim propisima. */
      if (pravila.vrijedi_od && out.pokretanje < pravila.vrijedi_od) out.upozorenja.push("Postupak pokrenut prije " + M.hrDatum(pravila.vrijedi_od) + " dovršava se prema ranijim propisima, Kriteriji čl. 98. st. 7. Pravila unesena u aplikaciju na njega se ne primjenjuju.");
    }
    else if (out.istek && M.jeDatum(danas) && danas > out.istek) {
      out.istekao = true;
      out.upozorenja.push("Izbor je istekao " + M.hrDatum(out.istek) + " Datum pokretanja postupka nije upisan. Ako je postupak pokrenut, upišite datum. Nakon isteka nadležno tijelo pokreće reizbor, Zakon čl. 42. st. 1.");
    }
    return out;
  };

  /* Provjera datuma prije upisa u predmet. Vraća { ok, poruka, upozorenje }. */
  M.provjeriDatum = function (kljuc, vrijednost, predmet, pravila, danas) {
    var p = predmet.postupak;
    if (kljuc === "datum_pokretanja" && (vrijednost === "" || vrijednost == null)) return { ok: true, poruka: "" };
    if (!M.jeDatum(vrijednost)) return { ok: false, poruka: "Datum nije ispravan." };
    if (kljuc === "datum_posljednjeg_izbora") {
      if (danas && vrijednost > danas) return { ok: false, poruka: "Posljednji izbor ne može biti u budućnosti. Danas je " + M.hrDatum(danas) };
      if (M.jeDatum(p.datum_pokretanja) && vrijednost >= p.datum_pokretanja) return { ok: false, poruka: "Posljednji izbor mora biti prije upisanog datuma pokretanja postupka, " + M.hrDatum(p.datum_pokretanja) };
      return { ok: true, poruka: "" };
    }
    if (kljuc === "datum_pokretanja") {
      var zadnji = M.djelatniIzbor(p);
      if (zadnji && vrijednost <= zadnji) return { ok: false, poruka: "Postupak se ne može pokrenuti prije posljednjeg izbora, " + M.hrDatum(zadnji) };
      var rok = M.rokovi({ postupak: { sadasnje: p.sadasnje, datum_posljednjeg_izbora: p.datum_posljednjeg_izbora, datum_pokretanja: vrijednost } }, pravila);
      return { ok: true, poruka: "", upozorenje: rok.upozorenja.join(" ") };
    }
    return { ok: true, poruka: "" };
  };

  /* ---------- Bodovanje jednog rada ---------- */
  M.kategorija = function (rad) {
    if (!rad.skupina) return null;
    if (rad.vrsta === "knjiga") return rad.skupina + "_knjiga";
    if (rad.skupina === "a1") {
      if (rad.vrsta === "poglavlje") return "a1_poglavlje";
      return "a1_" + (rad.kvartil || "Q4");            // bez kvartila smatra se Q4
    }
    return rad.skupina;                                  // članak ili poglavlje a2 odnosno a3
  };
  M.oznakaKategorije = function (rad) {
    if (!rad.skupina) return "bez";
    if (rad.kvartil_procjena && !rad.kvartil && rad.skupina==="a1") return "a1 (donja procjena, kvartil za provjeru)";
    return rad.skupina + (rad.skupina === "a1" && rad.vrsta !== "knjiga" && rad.vrsta !== "poglavlje" ? " " + (rad.kvartil || "Q4") : "") + (rad.vrsta === "knjiga" ? ", knjiga" : rad.vrsta === "poglavlje" ? ", poglavlje" : "");
  };

  M.udioAutora = function (brojAutora, ljestvica) {
    for (var i = 0; i < ljestvica.length; i++) {
      if (brojAutora <= ljestvica[i].do_autora) {
        return ljestvica[i].podijeli_s_brojem_autora ? 1 / brojAutora : ljestvica[i].faktor;
      }
    }
    return 0;
  };

  /* Izdvajanje je neovisno o odluci o bodovanju. Povratak čuva tu odluku
     i ponovno primjenjuje sve provjere, uključujući potvrdu uvoza. */
  M.izvanVrednovanja = function (rad) { return rad?.izvan_vrednovanja === true; };
  function uVrednovanju(rad) { return !M.izvanVrednovanja(rad); }
  M.radoviZaVrednovanje = function (predmet) { return Array.isArray(predmet.radovi) ? predmet.radovi.filter(uVrednovanju) : []; };
  M.postaviIzvanVrednovanja = function (rad, izvan) {
    if (izvan === true) rad.izvan_vrednovanja = true;
    else if (izvan === false) delete rad.izvan_vrednovanja;
    return rad;
  };

  /* Točna vrijednost, bez zaokruživanja. Njome se računa. */
  M.bodoviRadaTocno = function (rad, rezim) {
    if (M.izvanVrednovanja(rad)) return 0;
    var k = M.kategorija(rad);
    if (!k || rezim.bodovi[k] == null) return 0;
    var n = +rad.broj_autora;
    var osnovno = rezim.bodovi[k] * M.udioAutora(n >= 1 ? n : 1, rezim.udio_autora);
    // Pristupnik može tražiti manje bodova. Ograničenje ne mijenja kvartil.
    return typeof rad.bodovni_limit === "number" && isFinite(rad.bodovni_limit) && rad.bodovni_limit >= 0 ? Math.min(osnovno, rad.bodovni_limit) : osnovno;
  };
  /* Vrijednost za prikaz, na tri decimale. */
  M.bodoviRada = function (rad, rezim) { return zaokruzi(M.bodoviRadaTocno(rad, rezim)); };

  /* Smije li se rad uopće bodovati. Posjedovanje dokumenta nije isto što i pravo na bodove. */
  M.prihvatljivost = function (rad, rezim) {
    if (M.izvanVrednovanja(rad)) return { moze:false, razlog:"Rad je izdvojen iz vrednovanja.", izvor:"" };
    if (rad.crosbi?.ceka) return { moze:false, razlog:"Prije bodovanja provjerite i potvrdite podatke o uvezenom radu.", izvor:"" };
    if (rad.vrsta==="ostalo" && rad.crosbi) return { moze:false, razlog:"Zapis je izvan bodovanja.", izvor:"" };
    var pr = rezim.rad || {};
    if (!rad.skupina) return { moze: false, razlog: "Rad nije razvrstan u skupinu.", izvor: "" };
    if (pr.recenzija_obvezna && rad.recenziran === false) return { moze: false, razlog: "Rad nije recenziran, pa se ne boduje.", izvor: pr.recenzija_izvor || "" };
    if (rad.status_objave === "u_postupku") return { moze: false, razlog: "Rad još nije prihvaćen za objavu.", izvor: pr.prihvaceni_izvor || "" };
    if (rad.ranije_bodovan === true) return { moze: false, razlog: "Rad je bodovan u prethodnom izboru i ne boduje se ponovno.", izvor: pr.ranije_bodovan_izvor || "" };
    /* Dva razloga koja se rješavaju upisom podatka. Kvačica pritom ostaje, pa rad ulazi u zbroj čim se podatak upiše. */
    if (M.moraBitiObjavljen(rad, rezim) && rad.status_objave === "prihvacen") return { moze: false, ceka_podatak: true, razlog: "Knjiga se boduje tek kad je objavljena. Potvrda o prihvaćanju za objavu nije dovoljna.", izvor: pr.objava_obvezna_izvor || "" };
    var sv = M.svezakRada(rad);
    if (pr.jedan_po_svesku_izvor && sv.potreban && !sv.kljuc) return { moze: false, ceka_podatak: true, razlog: "Za poglavlje i rad u zborniku upišite knjigu odnosno zbornik i izdanje, ili ISBN. Iz istog sveska priznaje se jedan rad, pa se bez tog podatka pravilo ne može provjeriti.", izvor: pr.jedan_po_svesku_izvor };
    return { moze: true, razlog: "", izvor: "" };
  };

  /* Vrste rada koje se boduju tek kad su objavljene (pravila, rad.objava_obvezna). */
  M.moraBitiObjavljen = function (rad, rezim) {
    var popis = (rezim && rezim.rad && rezim.rad.objava_obvezna) || [];
    return popis.indexOf(rad.vrsta) >= 0;
  };

  /* ---------- Nazivi, svezak i bibliografski zapis ---------- */
  /* Naziv sveden na slova i znamenke, bez dijakritika, velikih slova i interpunkcije.
     Dva naziva koja se tako podudaraju smatraju se istom publikacijom. */
  M.normNaziv = function (s) {
    var t = String(s == null ? "" : s).toLowerCase().replace(/đ/g, "d");
    if (t.normalize) t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    var cist = t.replace(/[^a-z0-9]+/g, " ").trim();
    return cist || t.replace(/\s+/g, " ").trim();          // naziv na drugom pismu ostaje kakav jest
  };
  // Čl. 43. t. 1. i Prilog II., čl. 2. A. t. 1. Razlikovati sve obrane od onih koje se broje za A1.
  M.vrstaObraneA1 = function (vrsta, razina) {
    var naziv = M.normNaziv(vrsta);
    return /^(zavrsni|diplomski)( rad)?$/.test(naziv) ||
      (razina >= 2 && /^(poslijediplomski )?specijalisticki( rad)?$/.test(naziv));
  };
  /* Razina i razdoblje iz kataloga posebnih kriterija. Ista se oznaka u
     prijelaznom postupku može odnositi na posve drukčiju aktivnost. */
  M.primjenjivostDoprinosa = function (oznaka, put, postupak) {
    var visi = put.razina > 1, prijelazni = put.rezim === "prijelazni";
    var razlog = !prijelazni && visi && oznaka === "A15" ? "A15 vrijedi samo za docenta." :
      prijelazni && put.razina === 1 && ["A6", "A7"].includes(oznaka) ? oznaka + " vrijedi samo za viša radna mjesta." : "";
    var nakon = prijelazni ? ["A1","A2","A4","A6","A7","A9","B1","B2","B6","B9"] : ["A1","A3","B1","B2","B8","B13"];
    return { primjenjivo: !razlog, razlog: razlog, nakon_izbora: put.vrsta === "reizbor" ||
      ((visi || (!prijelazni && M.djelatniIzbor(postupak) && ["B2","B8","B13"].includes(oznaka))) && nakon.includes(oznaka)) };
  };
  M.datumPresjeka = function (postupak, danas) {
    var pokretanje = postupak && postupak.datum_pokretanja;
    if (M.jeDatum(pokretanje) && (!M.jeDatum(danas) || pokretanje <= danas)) return pokretanje;
    return M.jeDatum(danas) ? danas : null;
  };
  /* Popis obrana ostaje cjelovit. Izdvajanje za drugi kriterij ne briše
     ni obranu ni priloge i ne znači da je taj drugi kriterij ispunjen. */
  M.pregledObranaA1 = function (popis, postupak, razina, danas) {
    var vidjeni = new Set(), pregled = { broj:0, ukupno:popis.length, izvan_a1:0, druga_vrsta:0, ponovljeno:0,
      nejasno:0, bez_datuma:0, nakon_presjeka:0, prije:0 };
    pregled.redovi = popis.map(function (m) {
      var kada = M.razdobljeZapisa(m?.datum, postupak, danas);
      function izvan(kljuc, razlog) { pregled[kljuc]++; return { ubrojen:false, razlog:razlog, razdoblje:kada }; }
      if (m?.izvan_a1 === true) return izvan("izvan_a1","Izdvojeno po odabiru korisnika");
      if (kada === "bez_datuma") return izvan("bez_datuma","Bez datuma obrane");
      if (kada === "poslije_presjeka") return izvan("nakon_presjeka","Nakon presjeka");
      if (kada === "prije") return izvan("prije","Do posljednjeg izbora");
      if (!M.vrstaObraneA1(m.vrsta,razina)) return izvan("druga_vrsta","Vrsta rada izvan A1");
      var student = M.normNaziv(m.student), naslov = M.normNaziv(m.naslov);
      if (!/^(ko|su)?mentor(ica)?$/.test(M.normNaziv(m.uloga)) || (!student && !naslov))
        return izvan("nejasno","Provjerite rad i ulogu mentora ili komentora");
      var kljuc = student + "|" + naslov + (student && naslov ? "" : "|" + m.datum);
      if (vidjeni.has(kljuc)) return izvan("ponovljeno","Ponovljena obrana");
      vidjeni.add(kljuc);
      pregled.broj++;
      return { ubrojen:true, razlog:"", razdoblje:kada };
    });
    return pregled;
  };
  /* Svezak iz kojeg se priznaje jedan rad: knjiga za poglavlje, zbornik za rad u zborniku.
     Vrijedi upisana oznaka (ISBN ili svezak_kljuc), a bez nje publikacija zajedno s izdanjem. */
  M.svezakRada = function (rad) {
    var potreban = rad.vrsta === "poglavlje" || !!rad.zbornik;
    var rucno = String(rad.svezak_kljuc == null ? "" : rad.svezak_kljuc).trim();
    if (rucno) return { potreban: potreban, kljuc: "oznaka:" + M.normNaziv(rucno), temelj: "oznaka", naziv: rad.casopis || rucno };
    if (!potreban) return { potreban: false, kljuc: null, temelj: null, naziv: "" };
    var naziv = M.normNaziv(rad.casopis), izdanje = M.normNaziv(rad.izdanje);
    if (naziv && izdanje) return { potreban: true, kljuc: "naziv:" + naziv + "|" + izdanje, temelj: "naziv", naziv: rad.casopis };
    return { potreban: true, kljuc: null, temelj: null, naziv: rad.casopis || "" };
  };
  /* Samostalni rad ima jednog autora. Oznaka uz više autora je proturječna i ne broji se. */
  M.jeSamostalni = function (rad) { return !!rad.samostalni && !(+rad.broj_autora > 1); };

  M.popisAutora = function (autori) {
    var a = (Array.isArray(autori) ? autori : (autori ? [autori] : [])).map(function (x) { return String(x).trim(); }).filter(Boolean);
    if (a.length < 2) return a.join("");
    return a.slice(0, -1).join(", ") + " i " + a[a.length - 1];
  };
  function sTockom(t) { t = String(t == null ? "" : t).trim(); return t ? (/[.!?]$/.test(t) ? t : t + ".") : ""; }
  function godinaRada(rad) { return rad.godina != null && rad.godina !== "" && !isNaN(+rad.godina) ? +rad.godina : null; }
  function godineU(tekst) { return (String(tekst || "").match(/\b(19|20)\d{2}\b/g) || []).map(Number); }
  var PRIHVACEN_TEKST = /prihva[cć]en\S*\s+za\s+objav/i;
  M.spominjePrihvat = function (tekst) { return PRIHVACEN_TEKST.test(String(tekst == null ? "" : tekst)); };
  /* Izdanje kako se ispisuje. Ako upisano izdanje navodi drugu godinu od godine rada, ili još kaže da je rad
     prihvaćen za objavu iako je objavljen, ispisuje se publikacija s godinom rada, da ispis ne proturječi podacima. */
  M.izdanjeRada = function (rad) {
    var izd = String(rad.izdanje == null ? "" : rad.izdanje).trim(), g = godinaRada(rad), gi = godineU(izd);
    var status = rad.status_objave || "objavljen";
    var zastarjelo = status === "objavljen" && M.spominjePrihvat(izd);
    if (izd && !zastarjelo && (g == null || !gi.length || gi.indexOf(g) >= 0)) return izd;
    var cas = String(rad.casopis == null ? "" : rad.casopis).trim();
    if (!cas) return "";
    if (status === "prihvacen") return cas + ", prihvaćen za objavu.";
    return cas + (g != null ? ", " + g + "." : ".");
  };
  /* Bibliografski zapis složen iz sadašnjih podataka o radu. */
  M.referencaRada = function (rad) {
    return [sTockom(M.popisAutora(rad.autori)), sTockom(rad.naslov || rad.kratki_naslov), sTockom(M.izdanjeRada(rad))].filter(Boolean).join(" ");
  };

  /* Opis rada u izvješću (rad.prikaz) napisan je uz određene činjenice o radu. Ova tablica kaže o kojim
     činjenicama ovisi koji dio opisa. Kad se činjenica promijeni, dio koji o njoj ovisi više se ne preuzima
     neprovjeren: bibliografski podaci ispisuju se iz sadašnjih podataka, a slobodni tekst dobiva oznaku [Uskladiti].
     Činjenice: naslov, autori, casopis (publikacija), godina, izdanje (svezak, broj i stranice), status (objave),
     vrsta (rada) i jezik. */
  M.OVISNOSTI_PRIKAZA = {
    referenca: ["naslov", "autori", "casopis", "godina", "izdanje", "status"],
    casopis: ["casopis"],
    issn: ["casopis"],
    izdavac: ["casopis"],
    broj_godina: ["casopis", "godina", "izdanje", "status"],
    stranice: ["casopis", "godina", "izdanje", "status"],
    jezik: ["jezik", "naslov"],
    vrsta_rada: ["vrsta", "casopis"],
    obrazlozenje: ["casopis", "godina", "vrsta", "status"],
    predmetna_kategorija: ["casopis", "godina", "vrsta"],
    dokaz: ["casopis", "godina", "vrsta", "status"],
    opis: ["naslov"],
    doprinos_polju: ["naslov"],
    doprinos_pristupnika: ["autori"]
  };
  /* Koje su se činjenice o kojima ovisi zadani dio opisa promijenile. */
  M.promijenjeneZa = function (razlike, dio) { return (M.OVISNOSTI_PRIKAZA[dio] || []).filter(function (c) { return (razlike || []).indexOf(c) >= 0; }); };
  /* Vrsta rada kako je navodi opis, svedena na vrste koje poznaje predmet. */
  function vrstaIzOpisa(tekst) {
    var t = M.normNaziv(tekst);
    if (!t) return null;
    if (/nastajanju|radni rad|radna inacica|radni materijal|working paper/.test(t)) return "radni_rad";
    if (/poglavlj/.test(t)) return "poglavlje";
    if (/knjig|monografij/.test(t)) return "knjiga";
    return "clanak";
  }
  /* Vraća koje se činjenice razlikuju od onoga što piše u opisu, i zapis koji se ispisuje:
     spremljeni dok se podudara sa svime o čemu ovisi, inače složen iz sadašnjih podataka. */
  M.uskladjenostPrikaza = function (rad) {
    var x = rad.prikaz || {}, ref = String(x.referenca || ""), razlike = [];
    var nRef = M.normNaziv(ref), naslov = M.normNaziv(rad.naslov), gdje = naslov ? nRef.indexOf(naslov) : -1;
    if (ref) {
      if (gdje < 0) razlike.push("naslov");
      var autori = (rad.autori || []).map(M.normNaziv).filter(Boolean);
      /* Zarez može odvajati prezime od inicijala. Uspoređuje se cijeli popis prije
         naslova, s izvornim redoslijedom i bez godine u zagradi iza zadnjeg autora. */
      var pocetak = gdje >= 0 ? ref.toLowerCase().indexOf(String(rad.naslov).trim().toLowerCase()) : -1;
      var prije = pocetak > 0 ? M.normNaziv(ref.slice(0, pocetak).replace(/\(\s*\d{4}\s*\)\s*\.?\s*$/, "")) : "";
      var drugiAutori = prije && autori.length ?
        prije !== autori.join(" ") && prije !== M.normNaziv(M.popisAutora(autori)) :
        autori.some(function (a) { return nRef.indexOf(a) < 0; });
      if (drugiAutori) razlike.push("autori");
    }
    /* Publikacija je ista samo kad se naziv podudara u cijelosti. Naziv koji jednako počinje nije dokaz da je riječ o istoj publikaciji. */
    var casP = M.normNaziv(x.casopis), cas = M.normNaziv(rad.casopis);
    if (casP && cas && casP !== cas) razlike.push("casopis");
    var g = godinaRada(rad), gp = godineU(x.broj_godina);
    if (g != null && gp.length && gp.indexOf(g) < 0) razlike.push("godina");
    var bibliografija = ref + " " + String(x.broj_godina || "");
    if (bibliografija.trim()) {
      /* Status objave: opis ili kaže da je rad prihvaćen za objavu, ili ga navodi kao objavljen. */
      var status = rad.status_objave || "objavljen", opisPrihvacen = M.spominjePrihvat(bibliografija);
      if (status !== (opisPrihvacen ? "prihvacen" : "objavljen")) razlike.push("status");
      /* Izdanje: svezak, broj i godina iz opisa moraju stajati i u sadašnjem izdanju. Stranice iz opisa vrijede samo uz to izdanje. */
      var bg = M.normNaziv(x.broj_godina), izd = M.normNaziv(rad.izdanje);
      if (razlike.indexOf("casopis") < 0) {
        if (opisPrihvacen) { if (izd && !M.spominjePrihvat(rad.izdanje)) razlike.push("izdanje"); }
        else if (bg && (" " + izd + " ").indexOf(" " + bg + " ") < 0) {
          // Zapis izdavača može navesti stranice između broja i godine. U obrascu imaju zasebno polje.
          var izvor = String(rad.izdanje || ""), raspon = izvor.match(/,\s*(\d{1,5}\s*[-–—]\s*\d{1,5}),\s*((?:19|20)\d{2})\.?\s*$/);
          if (!raspon || +raspon[2] !== g || (x.stranice && M.normNaziv(x.stranice) !== M.normNaziv(raspon[1])) ||
              !(" " + M.normNaziv(izvor.slice(0, raspon.index)) + " " + g).endsWith(" " + bg)) razlike.push("izdanje");
        }
      }
    }
    var vo = vrstaIzOpisa(x.vrsta_rada);
    if (vo && vo !== (rad.vrsta || "clanak")) razlike.push("vrsta");
    if (x.jezik && /hrvatsk/i.test(x.jezik) !== !!rad.hrvatski) razlike.push("jezik");
    var spremljena = !!ref && !M.promijenjeneZa(razlike, "referenca").length;
    return { uskladjeno: !razlike.length, razlike: razlike, referenca: spremljena ? ref : M.referencaRada(rad), referenca_spremljena: spremljena, ima_prikaz: !!ref || !!x.casopis };
  };
  var NAZIV_CINJENICE = { naslov: "naslov", autori: "autori", casopis: "publikacija", godina: "godina", izdanje: "izdanje", status: "status objave", vrsta: "vrsta rada", jezik: "jezik" };
  M.nazivRazlika = function (razlike) { return (razlike || []).map(function (k) { return NAZIV_CINJENICE[k] || k; }).join(", "); };

  /* Provjere jednog rada koje ne ovise o putu: proturječni ili nepotpuni podaci.
     Vraća popis { kljuc, tekst }. Sučelje ih ispisuje uz uređivač, a izvješće uz rad. */
  M.provjereRada = function (rad) {
    var n = [], imena = (rad.autori || []).length, broj = +rad.broj_autora, g = godinaRada(rad);
    if (imena && broj >= 1 && imena !== broj) n.push({ kljuc: "broj_autora", tekst: "Upisano je imena autora: " + imena + ", a broj autora je " + broj + ". Bodovi se računaju prema broju autora, pa uskladite popis i broj." });
    if (rad.samostalni && broj > 1) n.push({ kljuc: "samostalni", tekst: "Rad je označen kao samostalni, a ima " + broj + " autora. Oznaka se ne broji dok se ne uskladi." });
    var izd = String(rad.izdanje == null ? "" : rad.izdanje).trim(), gi = godineU(izd);
    if (izd && g != null && gi.length && gi.indexOf(g) < 0) n.push({ kljuc: "izdanje", tekst: "Izdanje navodi godinu " + gi.join(", ") + ", a godina rada je " + g + ". Dok se ne uskladi, ispisuje se publikacija s godinom rada." });
    ["datum_objave", "datum_prihvata"].forEach(function (k) {
      if (!M.jeDatum(rad[k]) || g == null) return;
      var gd = +rad[k].slice(0, 4);
      if (k === "datum_objave" && gd !== g) n.push({ kljuc: k, tekst: "Datum objave je u godini " + gd + ", a godina rada je " + g + "." });
      if (k === "datum_prihvata" && gd > g) n.push({ kljuc: k, tekst: "Datum prihvata je u godini " + gd + ", nakon godine rada " + g + "." });
    });
    if (M.jeDatum(rad.datum_objave) && M.jeDatum(rad.datum_prihvata) && rad.datum_prihvata > rad.datum_objave) n.push({ kljuc: "datumi", tekst: "Datum prihvata je nakon datuma objave." });
    if (rad.status_objave === "prihvacen" && M.jeDatum(rad.datum_objave)) n.push({ kljuc: "status_objave", tekst: "Upisan je datum objave, a status je prihvaćen za objavu. Uskladite status." });
    if ((rad.status_objave || "objavljen") === "objavljen" && M.spominjePrihvat(izd)) n.push({ kljuc: "izdanje_status", tekst: "Izdanje još navodi da je rad prihvaćen za objavu, a status je objavljen. Upišite svezak, broj, godinu i stranice. Dotad se ispisuje publikacija s godinom rada." });
    var sv = M.svezakRada(rad);
    if (sv.potreban && !sv.kljuc) n.push({ kljuc: "svezak", tekst: "Nedostaje knjiga odnosno zbornik i izdanje, ili ISBN. Bez toga se rad ne boduje." });
    var u = M.uskladjenostPrikaza(rad);
    if (!u.uskladjeno) n.push({ kljuc: "prikaz", tekst: "Opis rada u izvješću napisan je prije izmjene podataka (" + M.nazivRazlika(u.razlike) + "). Bibliografski zapis ispisuje se iz sadašnjih podataka, a opis treba uskladiti." });
    return n;
  };

  /* Kojem razdoblju rad pripada. Računa se iz datuma, a ne iz zapisane oznake,
     pa promjena datuma izbora odmah mijenja i razvrstavanje radova. */
  M.razdobljeRada = function (rad, postupak, oznakaPuta, danas) {
    var izbor = M.izborZaRadove(postupak, oznakaPuta);
    var presjek = M.datumPresjeka(postupak, danas), pokrenut = presjek && presjek === postupak.datum_pokretanja;
    var dObj = M.jeDatum(rad.datum_objave) ? rad.datum_objave : null, dPri = M.jeDatum(rad.datum_prihvata) ? rad.datum_prihvata : null;
    var g = godinaRada(rad);
    /* Prihvat nije datum objave. Ako objava tek slijedi, na dan presjeka
       vrednuje se samo prihvat koji je do tada već nastupio. */
    var objavaPoslije = presjek && (dObj ? dObj > presjek : g != null && g > +presjek.slice(0, 4));
    var prihvacen = objavaPoslije && dPri && dPri <= presjek;
    var d = prihvacen ? dPri : dObj || ((rad.status_objave === "prihvacen" || g == null) ? dPri : null);
    /* pouzdano: razdoblje je potvrđeno datumom ili godinom koja ne ostavlja dvojbu.
       status: status objave na dan presjeka. Rad prihvaćen do tog dana, a objavljen poslije, tada je prihvaćeni rad. */
    var out = { razdoblje: rad.razdoblje || "nakon", temelj: "zapis", napomena: "", pouzdano: true, status: rad.status_objave || "objavljen" };
    if (prihvacen) out.status = "prihvacen";
    if (!izbor) { out.razdoblje = "nakon"; out.temelj = "bez_izbora"; }
    else if (d) { out.temelj = "datum"; out.razdoblje = d > izbor ? "nakon" : "prije"; }
    else if (g != null) {
      var gi = +izbor.slice(0, 4);
      out.temelj = "godina";
      out.razdoblje = g > gi ? "nakon" : (g < gi ? "prije" : "nejasno");
      /* Primjerice, datum pristupa izvoru citiranom u radu daje samo donju granicu.
         Ona podupire radni obračun, ali nije točan datum objave. */
      var granica = [rad.objava_ne_prije, dPri].filter(dan => M.jeDatum(dan) && dan.slice(0,4) === izbor.slice(0,4) && dan > izbor).sort().pop();
      if (g === gi && granica) {
        out.temelj = "donja_granica";
        out.razdoblje = "nakon";
        out.pouzdano = false;
        out.napomena = "Radni obračun prema najranijoj mogućoj objavi " + M.hrDatum(granica) + " Točan datum objave treba potvrditi.";
      }
    }
    else { out.pouzdano = false; out.napomena = "Rad nema ni datum ni godinu, pa razdoblje nije potvrđeno. Upišite datum objave ili prihvata."; }
    if (out.razdoblje === "nakon" && presjek) {
      var gp = +presjek.slice(0, 4);
      if (dObj && dObj <= presjek) { /* objavljen do presjeka */ }
      else if (dPri && dPri <= presjek) {
        if (dObj || out.status === "prihvacen") out.status = "prihvacen";
        else if (pokrenut && out.status === "objavljen" && (g == null || g >= gp)) { out.pouzdano = false; out.napomena = "Rad je prihvaćen do pokretanja postupka, " + M.hrDatum(presjek) + " Nije upisano je li do tog dana i objavljen. Upišite datum objave."; }
      }
      else if (d || dPri) {
        out.razdoblje = "poslije_presjeka";
        out.dvojba = !dPri && !!dObj;          // objavljen poslije, a datum prihvata nije upisan
      }
      else if (g != null) {
        if (g > gp || (out.temelj === "donja_granica" && granica > presjek)) out.razdoblje = "poslije_presjeka";
        else if (pokrenut && g === gp) { out.pouzdano = false; out.napomena = "Godina rada jednaka je godini pokretanja postupka, a datum nije upisan. Upišite datum objave ili prihvata, da se potvrdi da je rad nastao do " + M.hrDatum(presjek); }
      }
      else { out.pouzdano = false; out.napomena = "Rad nema ni datum ni godinu, pa nije potvrđeno da je nastao do " + M.hrDatum(presjek) + " Upišite datum objave ili prihvata."; }
    }
    if (out.razdoblje === "prije") out.napomena = (out.status === "prihvacen" ? "Prihvaćen" : "Objavljen") + " do izbora mjerodavnog za radove, " + M.hrDatum(izbor) + " Ne ulazi u bodove nakon izbora.";
    else if (out.razdoblje === "nejasno") out.napomena = "Godina rada jednaka je godini izbora. Upišite točan datum objave ili prihvata.";
    else if (out.razdoblje === "poslije_presjeka") out.napomena = (pokrenut ? "Nastao nakon pokretanja postupka, " : "Datum ili godina rada je u budućnosti. Stanje na dan ") + M.hrDatum(presjek) + " Postignuća se utvrđuju do tog dana." + (out.dvojba ? " Ako je rad prihvaćen do tog dana, upišite datum prihvata." : "");
    if (out.razdoblje !== "nakon") out.pouzdano = out.razdoblje !== "nejasno" && out.temelj !== "zapis";
    return out;
  };

  /* ---------- Mali linearni program ---------- */
  /* Traži x >= 0 uz A x <= b (b >= 0) koji redom važnosti daje najveću vrijednost svakog cilja: prvi cilj je
     najvažniji, a svaki sljedeći bira samo među rješenjima koja su za prethodne najbolja.
     Simpleks s više redaka cilja. Dok je važniji cilj na najvećoj vrijednosti, u bazu smije ući samo stupac koji ga ne kvari.
     Stupac i redak biraju se uvijek po najmanjem rednom broju (Blandovo pravilo), pa postupak završava i ne ovisi o slučaju.
     Vraća x, ili null ako se ne završi u predviđenom broju koraka. */
  function linearno(ciljevi, A, b) {
    var m = A.length, n = ciljevi[0].length, K = ciljevi.length, TOL = 1e-9, sirina = n + m + 1;
    var T = [], C = [], baza = [], i, j, k;
    for (i = 0; i < m; i++) {
      var red = [];
      for (j = 0; j < sirina; j++) red.push(j < n ? A[i][j] : 0);
      red[n + i] = 1; red[sirina - 1] = b[i] > 0 ? b[i] : 0;
      T.push(red); baza.push(n + i);
    }
    for (k = 0; k < K; k++) {
      var c = [];
      for (j = 0; j < sirina; j++) c.push(j < n ? -ciljevi[k][j] : 0);
      C.push(c);
    }
    var koraka = 0, najvise = 200 + 60 * (m + n);
    for (k = 0; k < K; k++) {
      for (;;) {
        var ulazi = -1;
        for (j = 0; j < n + m && ulazi < 0; j++) {
          if (C[k][j] >= -TOL) continue;
          var smije = true;
          for (var l = 0; l < k; l++) if (C[l][j] > TOL) { smije = false; break; }
          if (smije) ulazi = j;
        }
        if (ulazi < 0) break;
        var izlazi = -1, omjer = Infinity;
        for (i = 0; i < m; i++) {
          if (T[i][ulazi] <= TOL) continue;
          var q = T[i][sirina - 1] / T[i][ulazi];
          if (izlazi < 0 || q < omjer - TOL || (q <= omjer + TOL && baza[i] < baza[izlazi])) { omjer = Math.min(q, omjer); izlazi = i; }
        }
        if (izlazi < 0 || ++koraka > najvise) return null;
        var p = T[izlazi][ulazi];
        for (j = 0; j < sirina; j++) T[izlazi][j] /= p;
        for (i = 0; i < m; i++) {
          var f = T[i][ulazi];
          if (i === izlazi || f === 0) continue;
          for (j = 0; j < sirina; j++) T[i][j] -= f * T[izlazi][j];
        }
        for (var kk = 0; kk < K; kk++) {
          var g = C[kk][ulazi];
          if (g === 0) continue;
          for (j = 0; j < sirina; j++) C[kk][j] -= g * T[izlazi][j];
        }
        baza[izlazi] = ulazi;
      }
    }
    var x = [];
    for (j = 0; j < n; j++) x.push(0);
    for (i = 0; i < m; i++) if (baza[i] < n) x[baza[i]] = T[i][sirina - 1];
    return x;
  }
  M.linearno = linearno;

  /* ---------- Zbroj skupa radova uz ograničenja ---------- */
  /* osnovice: { skupina: {a1,a2,a3}, urednik_osnovica: n, zbornici_osnovica: n } ovisno o pravilu.

     Dvije su vrste ograničenja i vode se odvojeno.

     Isključenje cijelog rada. Rad se ne priznaje uopće i ne broji se ni u uvjetima koji broje radove:
       0. knjiga koja je tek prihvaćena za objavu, a nije objavljena
       1. od više prihvaćenih, a neobjavljenih radova priznaje se onoliko koliko pravilo dopušta
       2. iz istog sveska (zbornik, knjiga) priznaje se jedan rad

     Granica na priznate bodove. Rad ostaje priznat, a zbroj priznatih bodova skupa radova ne smije prijeći granicu:
       3. isti časopis, po skupini
       4. urednička uloga
       5. zbornici
     Isti rad može teretiti više granica, pa odbitak na njemu smanjuje sve njih odjednom. Zato se odbici ne računaju
     jedan za drugim, nego svi zajedno: traže se priznati bodovi po radu koji poštuju sve granice (linearni program).

     Mjerilo je isto za izbor radova (1. i 2.) i za raspored odbitaka (3. do 5.), ovim redom:
       a. što manje neispunjenih uvjeta puta koji ovise o radovima, i što manji manjak prema njima (opcije.cilj)
       b. najveći zbroj
       c. uz jednak zbroj više bodova u višoj skupini, jer se višak prenosi samo naniže
       d. uz sve jednako, priznaje se rad veće pune vrijednosti, a odbitak pada na rad koji tereti više prijeđenih
          granica (npr. isti časopis i uredničku ulogu), zatim na rad koji je kasniji po oznaci
     Bez zadanog cilja mjerilo počinje od b. Dodavanje rada zato ne može smanjiti zbroj ni pokvariti ispunjen uvjet.
     Kad izbor koji ispunjava uvjete nije i izbor s najvećim zbrojem, to se kaže (odabir.razlog), a drugi se izbor
     navodi u odabir.najveci_zbroj.

     Isprobaju se sve dopuštene kombinacije. Od radova iz istog sveska koji terete ista ograničenja i broje se u
     istim uvjetima dovoljno je isprobati najvrjedniji. Ako kombinacija i tada ima više od NAJVISE_KOMBINACIJA,
     polazi se od izbora po punoj vrijednosti i mijenja jedna po jedna odluka dok to poboljšava ishod.
     Takav rezultat nikad nije lošiji od polaznog i nosi oznaku odabir.priblizno.

     opcije.cilj = { bodovi: [{ potrebno: {a1,a2,a3}, polaziste: {a1,a2,a3} }], zbrojevi: [{ potrebno, sadrzi(rad) }],
                     broj: [{ potrebno, polaziste, sadrzi(rad) }] }
       bodovi    prag po skupinama, uz prijenos viška naniže. polaziste su bodovi koji se pribrajaju izvana (raniji bodovi).
       zbrojevi  najmanji zbroj priznatih bodova radova koji zadovoljavaju sadrzi (npr. časopisi u WoSCC-u ili Scopusu)
       broj      najmanji broj priznatih radova koji zadovoljavaju sadrzi (npr. radovi glavnog autora)
     opcije.odabir = { prihvaceni: [oznake], svezak: { kljuc: oznaka } } zadaje izbor koji je već donesen
     na užem skupu radova (bodovi nakon izbora), da karijerni zbroj priznaje iste radove.
     opcije.nakon i opcije.ciljNakon služe zajedničkom odabiru kad i stariji radovi ulaze u izračun.
     Tada se za svaki mogući izbor u karijeri posebno vrednuje njegov dio nakon izbora. */
  function usporedi(a, b) { return a < b ? -1 : (a > b ? 1 : 0); }
  function kljucStavke(s) {
    var r = s.rad;
    return [String(s.oznaka == null ? "" : s.oznaka), String(r.casopis_kljuc || ""), String(s.kategorija || ""), String(r.broj_autora || 1), r.urednik ? "1" : "0", r.zbornik ? "1" : "0", String(r.status_objave || "")].join("\u0001");
  }
  var NAJVISE_KOMBINACIJA = 4096;
  M.NAJVISE_KOMBINACIJA = NAJVISE_KOMBINACIJA;
  function kombinacije(n, k) {
    var out = [];
    (function dalje(od, uzeto) {
      if (uzeto.length === k) { out.push(uzeto.slice()); return; }
      for (var i = od; i <= n - (k - uzeto.length); i++) { uzeto.push(i); dalje(i + 1, uzeto); uzeto.pop(); }
    })(0, []);
    return out;
  }
  M.zbroj = function (radovi, rezim, osnovice, opcije) {
    radovi = radovi.filter(uVrednovanju);
    var og = rezim.ogranicenja || {}, pr = rezim.rad || {}, zadano = (opcije && opcije.odabir) || {};
    var nakon = opcije?.nakon?.filter(uVrednovanju), noviji = nakon && new Set(nakon.map(function (r) { return r.oznaka; }));
    var cilj = (opcije && opcije.cilj) || {}, ciljBodovi = cilj.bodovi || [], ciljZbrojevi = cilj.zbrojevi || [], ciljBroj = cilj.broj || [];
    function suma(lista) { return lista.reduce(function (a, s) { return a + s.priznato; }, 0); }
    function poVrijednosti(a, b) { return (b.bodovi - a.bodovi) || (a.red - b.red); }
    /* Skup radova iz istog časopisa i skupine na koji se odnosi granica 3. Prazno ako rad nije pod tom granicom. */
    function skupCasopisa(s) {
      if (!og.isti_casopis || !osnovice || !osnovice.skupina || !s.rad.casopis_kljuc || !s.skupina) return "";
      if ((og.isti_casopis.izuzete_kategorije || []).indexOf(s.kategorija) >= 0) return "";
      /* Koje vrste radova granica obuhvaća određuju pravila (vrste, zbornici). Bez tih podataka obuhvaća sve radove. */
      if (og.isti_casopis.vrste && og.isti_casopis.vrste.indexOf(s.rad.vrsta || "clanak") < 0) return "";
      if (og.isti_casopis.zbornici === false && s.rad.zbornik) return "";
      return s.rad.casopis_kljuc + "|" + s.skupina;
    }
    var imaUrednik = !!(og.urednik && osnovice && osnovice.urednik_osnovica != null);
    var imaZbornike = !!(og.zbornici && osnovice && osnovice.zbornici_osnovica != null);

    function pripremi() {
      var stavke = radovi.map(function (rad) {
        var b = M.bodoviRadaTocno(rad, rezim);
        return { oznaka: rad.oznaka, skupina: rad.skupina, kategorija: M.kategorija(rad), bodovi: b, priznato: b, rad: rad, odbijeno: [], iskljuceno: null, svezak: M.svezakRada(rad).kljuc };
      });
      stavke.forEach(function (s) { s.kljuc = kljucStavke(s); });
      var kanon = stavke.slice().sort(function (a, b) { return usporedi(a.kljuc, b.kljuc); });
      kanon.forEach(function (s, i) { s.red = i; });
      return { stavke: stavke, kanon: kanon };
    }

    /* Što se uopće može birati: prihvaćeni radovi i skupine radova iz istog sveska. Redoslijed je kanonski. */
    var uzorak = pripremi();
    var neobjavljeni = uzorak.kanon.filter(function (s) { return s.bodovi > EPS && s.rad.status_objave === "prihvacen" && M.moraBitiObjavljen(s.rad, rezim); }).map(function (s) { return s.red; });
    var prihv = pr.prihvaceni_najvise == null ? [] : uzorak.kanon.filter(function (s) { return s.rad.status_objave === "prihvacen" && s.bodovi > EPS && neobjavljeni.indexOf(s.red) < 0; }).sort(poVrijednosti).map(function (s) { return s.red; });
    var poSvesku = {};
    uzorak.kanon.forEach(function (s) { if (s.svezak && s.bodovi > EPS && neobjavljeni.indexOf(s.red) < 0) (poSvesku[s.svezak] = poSvesku[s.svezak] || []).push(s); });
    var svesci = Object.keys(poSvesku).sort().filter(function (k) { return poSvesku[k].length > 1; }).map(function (k) { return { kljuc: k, redovi: poSvesku[k].slice().sort(poVrijednosti).map(function (s) { return s.red; }) }; });
    function oznakaReda(red) { return uzorak.kanon[red].oznaka; }
    /* Dva rada istog profila terete ista ograničenja i broje se u istim uvjetima, pa se razlikuju samo po bodovima. */
    uzorak.kanon.forEach(function (s) {
      s.profil = [s.skupina || "", skupCasopisa(s), imaUrednik && s.rad.urednik ? "u" : "", imaZbornike && s.rad.zbornik ? "z" : "", noviji && noviji.has(s.oznaka) ? "n" : ""]
        .concat(ciljZbrojevi.map(function (t) { return t.sadrzi(s.rad) ? "1" : "0"; }), ciljBroj.map(function (t) { return t.sadrzi(s.rad) ? "1" : "0"; })).join("\u0001");
    });

    /* Mogući izbori prihvaćenih radova. Prvi je onaj po punoj vrijednosti. */
    var izboriPrihvacenih = [null];
    if (pr.prihvaceni_najvise != null && prihv.length > pr.prihvaceni_najvise) {
      var zadaniP = (zadano.prihvaceni || []).map(function (oz) { return prihv.filter(function (red) { return oznakaReda(red) === oz; })[0]; }).filter(function (x) { return x != null; }).slice(0, pr.prihvaceni_najvise);
      var ostaliP = prihv.filter(function (red) { return zadaniP.indexOf(red) < 0; });
      izboriPrihvacenih = kombinacije(ostaliP.length, Math.min(ostaliP.length, pr.prihvaceni_najvise - zadaniP.length)).map(function (k) { return zadaniP.concat(k.map(function (i) { return ostaliP[i]; })); });
    }
    /* Mogući izbori po svesku uz zadani izbor prihvaćenih radova. Prvi je onaj po punoj vrijednosti. */
    function izboriSvezaka(ip) {
      return svesci.map(function (sv) {
        if (zadano.svezak && zadano.svezak[sv.kljuc] != null) {
          var zadan = sv.redovi.filter(function (red) { return oznakaReda(red) === zadano.svezak[sv.kljuc]; });
          if (zadan.length) return zadan.slice(0, 1);
        }
        /* Prihvaćeni rad koji nije među priznatima isključen je i prije pravila o svesku, pa ga nema smisla birati. */
        var zivi = ip ? sv.redovi.filter(function (red) { return prihv.indexOf(red) < 0 || ip.indexOf(red) >= 0; }) : sv.redovi;
        if (!zivi.length) return sv.redovi.slice(0, 1);
        var vidjeno = {}, out = [];
        zivi.forEach(function (red) { var p = uzorak.kanon[red].profil; if (!vidjeno[p]) { vidjeno[p] = 1; out.push(red); } });
        return out;
      });
    }

    function obracun(priznatiPrihvaceni, odabraniPoSvesku) {
      var pp = pripremi(), stavke = pp.stavke, kanon = pp.kanon;
      var z = { a1: 0, a2: 0, a3: 0, ukupno: 0, po_radu: [], ogranicenja: [], odabir: { prihvaceni: [], svezak: {} } };
      function iskljuci(s, vrsta) { if (s.iskljuceno) return 0; var b = s.priznato; s.iskljuceno = vrsta; if (b > EPS) s.odbijeno.push({ vrsta: vrsta, bodovi: b }); s.priznato = 0; return b; }

      // 0. Knjiga koja je tek prihvaćena za objavu
      if (neobjavljeni.length) {
        var odbN = 0, listaN = neobjavljeni.map(function (red) { return kanon[red]; });
        listaN.forEach(function (s) { odbN += iskljuci(s, "nije_objavljeno"); });
        z.ogranicenja.push({ vrsta: "nije_objavljeno", odbijeno: zaokruzi(odbN), radovi: listaN.map(function (s) { return s.oznaka; }), izvor: pr.objava_obvezna_izvor || "" });
      }

      // 1. Radovi prihvaćeni za objavu, priznati na temelju potvrde uredništva
      if (priznatiPrihvaceni) {
        var visakP = prihv.filter(function (red) { return priznatiPrihvaceni.indexOf(red) < 0; }).map(function (red) { return kanon[red]; }), odbP = 0;
        visakP.forEach(function (s) { odbP += iskljuci(s, "prihvaceni"); });
        z.odabir.prihvaceni = priznatiPrihvaceni.map(oznakaReda);
        z.ogranicenja.push({ vrsta: "prihvaceni", granica: pr.prihvaceni_najvise, odbijeno: zaokruzi(odbP), radovi: visakP.map(function (s) { return s.oznaka; }), priznati: z.odabir.prihvaceni, izvor: pr.prihvaceni_izvor });
      } else z.odabir.prihvaceni = prihv.map(oznakaReda);

      // 2. Jedan rad po svesku zbornika, jedno poglavlje po knjizi
      svesci.forEach(function (sv, i) {
        var ostaje = odabraniPoSvesku[i], odb = 0;
        var ostali = sv.redovi.filter(function (red) { return red !== ostaje; }).map(function (red) { return kanon[red]; }).filter(function (s) { return !s.iskljuceno; });
        ostali.forEach(function (s) { odb += iskljuci(s, "isti_svezak"); });
        z.odabir.svezak[sv.kljuc] = oznakaReda(ostaje);
        if (odb > EPS) z.ogranicenja.push({ vrsta: "isti_svezak", svezak: kanon[ostaje].rad.casopis || kanon[ostaje].rad.svezak_kljuc || sv.kljuc, odbijeno: zaokruzi(odb), radovi: ostali.map(function (s) { return s.oznaka; }), priznati: [oznakaReda(ostaje)], izvor: pr.jedan_po_svesku_izvor || "" });
      });

      // 3. do 5. Granice na priznate bodove: isti časopis, urednička uloga, zbornici
      var granice = [];
      if (og.isti_casopis && osnovice && osnovice.skupina) {
        var poKljucu = {};
        kanon.forEach(function (s) { var k = skupCasopisa(s); if (k) (poKljucu[k] = poKljucu[k] || []).push(s); });
        Object.keys(poKljucu).sort().forEach(function (k) {
          var lista = poKljucu[k], skupina = lista[0].skupina;
          granice.push({ vrsta: "isti_casopis", clanovi: lista, granica: og.isti_casopis.udio * (osnovice.skupina[skupina] || 0), casopis: lista[0].rad.casopis, skupina: skupina, izvor: og.isti_casopis.izvor });
        });
      }
      if (imaUrednik) granice.push({ vrsta: "urednik", clanovi: kanon.filter(function (s) { return s.rad.urednik; }), granica: og.urednik.udio * osnovice.urednik_osnovica, izvor: og.urednik.izvor });
      if (imaZbornike) granice.push({ vrsta: "zbornici", clanovi: kanon.filter(function (s) { return s.rad.zbornik; }), granica: og.zbornici.udio * osnovice.zbornici_osnovica, izvor: og.zbornici.izvor });
      var prijedjene = granice.filter(function (g) { return suma(g.clanovi) > g.granica + EPS; });

      /* Priznati bodovi radova pod prijeđenim granicama. Ostali radovi zadržavaju punu vrijednost, jer im nijedna granica ne smeta. */
      function rasporedi() {
        var L = kanon.filter(function (s) { return !s.iskljuceno && s.bodovi > EPS && prijedjene.some(function (g) { return g.clanovi.indexOf(s) >= 0; }); });
        var nL = L.length, zahtjevi = [], stalno = { a1: 0, a2: 0, a3: 0 };
        kanon.forEach(function (s) { if (!s.iskljuceno && L.indexOf(s) < 0 && stalno[s.skupina] != null) stalno[s.skupina] += s.bodovi; });
        /* Uvjet po skupinama uz prijenos viška naniže ispunjen je kad a1, a1 + a2 i a1 + a2 + a3 dosežu svoje pragove.
           Varijabla v mjeri koliko je još do toga: C - v je manjak. Sve je pomaknuto za C, da desne strane ne budu negativne. */
        ciljBodovi.forEach(function (t) {
          var pol = t.polaziste || {}, kumO = [], kumP = [], zo = 0, zp = 0;
          SKUPINE.forEach(function (g) { zo += stalno[g] + (+pol[g] || 0); zp += +t.potrebno[g] || 0; kumO.push(zo); kumP.push(zp); });
          var C = Math.max(0, kumP[0] - kumO[0], kumP[1] - kumO[1], kumP[2] - kumO[2]);
          if (C <= EPS) return;
          zahtjevi.push({ C: C, razine: [0, 1, 2].map(function (k) { return { rhs: Math.max(0, kumO[k] - kumP[k] + C), sadrzi: function (s) { var i = SKUPINE.indexOf(s.skupina); return i >= 0 && i <= k; } }; }) });
        });
        ciljZbrojevi.forEach(function (t) {
          var st = 0;
          kanon.forEach(function (s) { if (!s.iskljuceno && L.indexOf(s) < 0 && t.sadrzi(s.rad)) st += s.bodovi; });
          var C = Math.max(0, t.potrebno - st);
          if (C <= EPS) return;
          zahtjevi.push({ C: C, razine: [{ rhs: 0, sadrzi: function (s) { return !!t.sadrzi(s.rad); } }] });
        });
        var nV = nL + zahtjevi.length, A = [], b = [];
        function nule() { var r = []; for (var j = 0; j < nV; j++) r.push(0); return r; }
        prijedjene.forEach(function (g) { var r = nule(); L.forEach(function (s, i) { if (g.clanovi.indexOf(s) >= 0) r[i] = 1; }); A.push(r); b.push(g.granica); });
        L.forEach(function (s, i) { var r = nule(); r[i] = 1; A.push(r); b.push(s.bodovi); });
        zahtjevi.forEach(function (zh, t) {
          zh.razine.forEach(function (raz) { var r = nule(); r[nL + t] = 1; L.forEach(function (s, i) { if (raz.sadrzi(s)) r[i] = -1; }); A.push(r); b.push(raz.rhs); });
          var gore = nule(); gore[nL + t] = 1; A.push(gore); b.push(zh.C);
        });
        var ciljevi = zahtjevi.map(function (zh, t) { var c = nule(); c[nL + t] = 1; return c; });
        /* Nakon uvjeta redom: najveći zbroj, najviše u a1, najviše u a2. Uz sve to jednako, odbitak pada na rad koji
           tereti više prijeđenih granica (cK), a zatim na rad koji je kasniji po oznaci (cR). */
        var cU = nule(), c1 = nule(), c2 = nule(), cK = nule(), cR = nule();
        L.forEach(function (s, i) {
          cU[i] = 1; if (s.skupina === "a1") c1[i] = 1; if (s.skupina === "a2") c2[i] = 1;
          cK[i] = -prijedjene.filter(function (g) { return g.clanovi.indexOf(s) >= 0; }).length;
          cR[i] = nL - i;
        });
        ciljevi.push(cU, c1, c2, cK, cR);
        var x = linearno(ciljevi, A, b);
        if (!x) return false;
        L.forEach(function (s, i) {
          var v = Math.min(s.bodovi, Math.max(0, x[i]));
          if (s.bodovi - v < 1e-12) v = s.bodovi;
          s.priznato = v < 1e-12 ? 0 : v;
        });
        return true;
      }
      /* Pričuvni postupak ako se linearni program ne završi: granice redom, odbitak najprije od niže skupine.
         Rezultat poštuje sve granice, ali ne mora biti najpovoljniji, pa nosi oznaku. */
      function redom() {
        prijedjene.forEach(function (g) {
          var visak = suma(g.clanovi) - g.granica;
          var lista = g.clanovi.slice().sort(function (a, b) { return (SKUPINE.indexOf(b.skupina) - SKUPINE.indexOf(a.skupina)) || (b.red - a.red); });
          for (var i = 0; i < lista.length && visak > EPS; i++) { var rez = Math.min(lista[i].priznato, visak); lista[i].priznato -= rez; visak -= rez; }
        });
      }
      if (prijedjene.length && !rasporedi()) { redom(); z.odabir.odbici_priblizno = true; }

      /* Svaki odbitak pripisuje se jednoj granici, redom kojim su navedene, da zbroj odbitaka po granicama
         bude jednak razlici između pune i priznate vrijednosti. Odbitak koji je namirio raniju granicu ne računa se dvaput. */
      var pripisano = {};
      function vec(s) { return pripisano[s.red] || 0; }
      granice.forEach(function (g) {
        g.prije = g.clanovi.reduce(function (a, s) { return a + (s.iskljuceno ? 0 : s.bodovi - vec(s)); }, 0);
        g.odbijeno = 0;
        var visak = g.prije - g.granica;
        if (visak <= EPS) return;
        g.clanovi.slice().reverse().forEach(function (s) {
          if (s.iskljuceno || visak - g.odbijeno <= EPS) return;
          var slobodno = (s.bodovi - s.priznato) - vec(s);
          if (slobodno <= EPS) return;
          var dio = Math.min(slobodno, visak - g.odbijeno);
          s.odbijeno.push({ vrsta: g.vrsta, bodovi: dio }); pripisano[s.red] = vec(s) + dio; g.odbijeno += dio;
        });
      });
      kanon.forEach(function (s) {
        var ostatak = s.iskljuceno ? 0 : (s.bodovi - s.priznato) - vec(s);
        if (ostatak <= EPS) return;
        var g = prijedjene.filter(function (x) { return x.clanovi.indexOf(s) >= 0; })[0];
        s.odbijeno.push({ vrsta: g ? g.vrsta : "ogranicenje", bodovi: ostatak }); if (g) g.odbijeno += ostatak;
      });
      granice.forEach(function (g) {
        var clanovi = g.clanovi.filter(function (s) { return !s.iskljuceno; }).map(function (s) { return s.oznaka; });
        if (g.vrsta === "urednik") {
          z.urednik = { bodovi: zaokruzi(g.prije), granica: zaokruzi(g.granica), radovi: stavke.filter(function (s) { return s.rad.urednik; }).map(function (s) { return s.oznaka; }), izvor: g.izvor };
          if (g.odbijeno > EPS) z.ogranicenja.push({ vrsta: "urednik", granica: zaokruzi(g.granica), odbijeno: zaokruzi(g.odbijeno), radovi: z.urednik.radovi, izvor: g.izvor });
        }
        else if (g.odbijeno > EPS && g.vrsta === "isti_casopis") z.ogranicenja.push({ vrsta: "isti_casopis", casopis: g.casopis, skupina: g.skupina, granica: zaokruzi(g.granica), odbijeno: zaokruzi(g.odbijeno), radovi: clanovi, izvor: g.izvor });
        else if (g.odbijeno > EPS) z.ogranicenja.push({ vrsta: g.vrsta, granica: zaokruzi(g.granica), odbijeno: zaokruzi(g.odbijeno), radovi: g.clanovi.map(function (s) { return s.oznaka; }), izvor: g.izvor });
      });

      var t = { a1: 0, a2: 0, a3: 0 };
      kanon.forEach(function (s) { if (s.skupina && SKUPINE.indexOf(s.skupina) >= 0) t[s.skupina] += s.priznato; });
      z.iskljuceni = {};
      stavke.forEach(function (s) {
        if (s.iskljuceno) z.iskljuceni[s.oznaka] = s.iskljuceno;
        z.po_radu.push({
          oznaka: s.oznaka, skupina: s.skupina, kategorija: s.kategorija, bodovi: zaokruzi(s.bodovi), priznato: zaokruzi(s.priznato),
          bodovi_tocno: cisto(s.bodovi), priznato_tocno: cisto(s.priznato), iskljuceno: s.iskljuceno,
          odbijeno: s.odbijeno.map(function (o) { return { vrsta: o.vrsta, bodovi: zaokruzi(o.bodovi) }; })
        });
      });
      z.tocno = { a1: cisto(t.a1), a2: cisto(t.a2), a3: cisto(t.a3) };
      z.tocno.ukupno = cisto(t.a1 + t.a2 + t.a3);
      SKUPINE.forEach(function (g) { z[g] = zaokruzi(z.tocno[g]); });
      z.ukupno = zaokruzi(z.tocno.ukupno);

      /* Koliko ovaj izbor ostavlja neispunjeno od uvjeta koji ovise o radovima. */
      var mjera = { neispunjeno: 0, manjak_bodova: 0, manjak_broja: 0 };
      ciljBodovi.forEach(function (c) {
        var pol = c.polaziste || {};
        var pv = M.prijenosViska({ a1: (+pol.a1 || 0) + z.tocno.a1, a2: (+pol.a2 || 0) + z.tocno.a2, a3: (+pol.a3 || 0) + z.tocno.a3 }, c.potrebno);
        if (!pv.ispunjeno) { mjera.neispunjeno++; mjera.manjak_bodova += pv.manjak_ukupno; }
      });
      ciljZbrojevi.forEach(function (c) {
        var zb = 0;
        kanon.forEach(function (s) { if (!s.iskljuceno && c.sadrzi(s.rad)) zb += s.priznato; });
        if (zb < c.potrebno - EPS) { mjera.neispunjeno++; mjera.manjak_bodova += c.potrebno - zb; }
      });
      ciljBroj.forEach(function (c) {
        var n = +c.polaziste || 0;
        kanon.forEach(function (s) { if (!s.iskljuceno && c.sadrzi(s.rad)) n++; });
        if (n < c.potrebno) { mjera.neispunjeno++; mjera.manjak_broja += c.potrebno - n; }
      });
      mjera.manjak_bodova = cisto(mjera.manjak_bodova);
      z.mjera = mjera;
      return z;
    }

    /* Isti rad ostaje priznat ili isključen u oba razdoblja. Granice bodova na užem
       skupu primjenjuju se ponovno, bez starijih radova koji su opteretili karijerni zbroj. */
    function izdvojiNakon(karijera) {
      var ostaju = nakon.filter(function (r) { return !karijera.iskljuceni[r.oznaka]; });
      var z = M.zbroj(ostaju, rezim, osnovice, { cilj: opcije.ciljNakon });
      var redovi = Object.create(null);
      z.po_radu.forEach(function (r) { redovi[r.oznaka] = r; });
      karijera.po_radu.forEach(function (r) {
        if (noviji.has(r.oznaka) && r.iskljuceno) {
          redovi[r.oznaka] = r;
          z.iskljuceni[r.oznaka] = r.iskljuceno;
        }
      });
      z.po_radu = nakon.map(function (r) { return redovi[r.oznaka]; });
      karijera.ogranicenja.forEach(function (g) {
        if (g.vrsta !== "isti_svezak" && g.vrsta !== "prihvaceni") return;
        var van = g.radovi.filter(function (o) { return noviji.has(o); });
        if (!van.length) return;
        var odbijeno = van.reduce(function (a, o) { return a + redovi[o].bodovi_tocno; }, 0);
        z.ogranicenja.push(Object.assign({}, g, { radovi: van, odbijeno: zaokruzi(odbijeno) }));
      });
      z.odabir.svezak = karijera.odabir.svezak;
      z.mjera.neispunjeno += karijera.mjera.neispunjeno;
      z.mjera.manjak_bodova = cisto(z.mjera.manjak_bodova + karijera.mjera.manjak_bodova);
      z.mjera.manjak_broja += karijera.mjera.manjak_broja;
      z.karijera = karijera;
      return z;
    }

    function veciZbroj(a, b) {
      if (Math.abs(a.tocno.ukupno - b.tocno.ukupno) > EPS) return a.tocno.ukupno > b.tocno.ukupno;
      if (Math.abs(a.tocno.a1 - b.tocno.a1) > EPS) return a.tocno.a1 > b.tocno.a1;
      if (Math.abs(a.tocno.a2 - b.tocno.a2) > EPS) return a.tocno.a2 > b.tocno.a2;
      return false;
    }
    function bolji(a, b) {
      if (a.mjera.neispunjeno !== b.mjera.neispunjeno) return a.mjera.neispunjeno < b.mjera.neispunjeno;
      if (Math.abs(a.mjera.manjak_bodova - b.mjera.manjak_bodova) > EPS) return a.mjera.manjak_bodova < b.mjera.manjak_bodova;
      if (a.mjera.manjak_broja !== b.mjera.manjak_broja) return a.mjera.manjak_broja < b.mjera.manjak_broja;
      if (a.karijera && b.karijera && !veciZbroj(a, b) && !veciZbroj(b, a)) return veciZbroj(a.karijera, b.karijera);
      return veciZbroj(a, b);
    }

    /* Pretraga dopuštenih izbora. Prvi isprobani je izbor po punoj vrijednosti i on ostaje dok drugi nije stvarno bolji. */
    var planovi = izboriPrihvacenih.map(function (ip) { var sv = izboriSvezaka(ip); return { ip: ip, svesci: sv, broj: sv.reduce(function (a, l) { return a * l.length; }, 1) }; });
    var kombinacija = planovi.reduce(function (a, p) { return a + p.broj; }, 0);
    var najbolji = null, prvi = null, najveci = null, isprobano = 0, priblizno = false;
    function isprobaj(ip, odabrano) {
      var z = obracun(ip, odabrano);
      if (nakon) z = izdvojiNakon(z);
      isprobano++;
      if (!prvi) prvi = z;
      if (!najbolji || bolji(z, najbolji)) najbolji = z;
      if (!najveci || veciZbroj(z, najveci)) najveci = z;
      return z;
    }
    if (kombinacija <= NAJVISE_KOMBINACIJA) {
      planovi.forEach(function (pl) {
        (function dalje(i, odabrano) {
          if (i === pl.svesci.length) { isprobaj(pl.ip, odabrano.slice()); return; }
          pl.svesci[i].forEach(function (red) { odabrano.push(red); dalje(i + 1, odabrano); odabrano.pop(); });
        })(0, []);
      });
    } else {
      priblizno = true;
      var plan = planovi[0], izbor = plan.svesci.map(function (l) { return l[0]; });
      var sada = isprobaj(plan.ip, izbor.slice()), napredak = true;
      while (napredak && isprobano < NAJVISE_KOMBINACIJA) {
        napredak = false;
        for (var i = 0; i < plan.svesci.length && isprobano < NAJVISE_KOMBINACIJA; i++) {
          for (var j = 0; j < plan.svesci[i].length && isprobano < NAJVISE_KOMBINACIJA; j++) {
            if (plan.svesci[i][j] === izbor[i]) continue;
            var proba = izbor.slice(); proba[i] = plan.svesci[i][j];
            var zp = isprobaj(plan.ip, proba);
            if (bolji(zp, sada)) { sada = zp; izbor = proba; napredak = true; }
          }
        }
        for (var q = 0; q < planovi.length && isprobano < NAJVISE_KOMBINACIJA; q++) {
          if (planovi[q] === plan) continue;
          var drugi = planovi[q];
          var izborD = drugi.svesci.map(function (l, n) { return l.indexOf(izbor[n]) >= 0 ? izbor[n] : l[0]; });
          var zd = isprobaj(drugi.ip, izborD);
          if (bolji(zd, sada)) { sada = zd; plan = drugi; izbor = izborD; napredak = true; }
        }
      }
    }

    /* Kad priznati rad nije onaj najveće pune vrijednosti, kaže se zašto. */
    var f = function (x) { return zaokruzi(x).toFixed(2).replace(".", ","); };
    if (najbolji !== prvi) {
      var uvjetiOdlucili = najbolji.mjera.neispunjeno < prvi.mjera.neispunjeno || najbolji.mjera.manjak_bodova < prvi.mjera.manjak_bodova - EPS || najbolji.mjera.manjak_broja < prvi.mjera.manjak_broja;
      if (uvjetiOdlucili) najbolji.odabir.razlog = "Priznati rad nije izabran po punoj vrijednosti, nego tako da uvjeti koji ovise o radovima budu ispunjeni. Uz izbor najvrjednijeg rada zbroj bi bio " + f(prvi.tocno.ukupno) + ", ali bi " + (prvi.mjera.manjak_bodova > EPS ? "bodovnim uvjetima nedostajalo " + f(prvi.mjera.manjak_bodova) : "nedostajao rad koji se broji u uvjetima") + ". Ovako je zbroj " + f(najbolji.tocno.ukupno) + (najbolji.mjera.neispunjeno ? ", a i dalje nedostaje " + (najbolji.mjera.manjak_bodova > EPS ? f(najbolji.mjera.manjak_bodova) + " boda." : "rad koji se broji u uvjetima.") : ", a ti su uvjeti ispunjeni.");
      else if (najbolji.tocno.ukupno > prvi.tocno.ukupno + EPS) najbolji.odabir.razlog = "Priznati rad nije izabran po punoj vrijednosti, nego po konačnom zbroju. Uz izbor najvrjednijeg rada zbroj bi nakon ostalih ograničenja bio " + f(prvi.tocno.ukupno) + ", a ovako je " + f(najbolji.tocno.ukupno) + ".";
      else if (nakon && !veciZbroj(najbolji, prvi)) najbolji.odabir.razlog = "Uz iste bodove nakon izbora odabrani radovi daju povoljniji karijerni obračun.";
      else najbolji.odabir.razlog = "Priznati rad nije izabran po punoj vrijednosti. Zbroj je isti, " + f(najbolji.tocno.ukupno) + ", ali ovako više bodova ostaje u višoj skupini, iz koje se višak može prenijeti u nižu.";
      najbolji.ogranicenja.forEach(function (g) { if (g.vrsta === "prihvaceni" || g.vrsta === "isti_svezak") g.obrazlozenje = najbolji.odabir.razlog; });
    }
    /* Dva cilja se razilaze: postoji dopušten izbor s većim zbrojem, ali on ostavlja više neispunjenih uvjeta. */
    if (najveci !== najbolji && najveci.tocno.ukupno > najbolji.tocno.ukupno + EPS) {
      najbolji.odabir.najveci_zbroj = { ukupno: najveci.ukupno, a1: najveci.a1, a2: najveci.a2, a3: najveci.a3, prihvaceni: najveci.odabir.prihvaceni, svezak: najveci.odabir.svezak, neispunjeno: najveci.mjera.neispunjeno, manjak_bodova: zaokruzi(najveci.mjera.manjak_bodova) };
    }
    najbolji.odabir.isprobano = isprobano;
    najbolji.odabir.kombinacija = kombinacija;
    if (priblizno) {
      najbolji.odabir.priblizno = true;
      najbolji.odabir.napomena = "Mogućih izbora priznatih radova ima " + kombinacija + ", više nego što se može isprobati (" + NAJVISE_KOMBINACIJA + "). Prikazan je najbolji nađeni izbor, koji nije lošiji od izbora po punoj vrijednosti. Stvarno dopušten zbroj može biti i veći.";
    }
    if (najbolji.odabir.odbici_priblizno) najbolji.odabir.napomena = (najbolji.odabir.napomena ? najbolji.odabir.napomena + " " : "") + "Raspored odbitaka nije se mogao izračunati do kraja, pa su granice primijenjene redom. Sve su granice poštovane, ali zbroj može biti manji od najpovoljnijeg.";
    return najbolji;
  };

  /* ---------- Prijenos viška iz više skupine u nižu ---------- */
  /* Računa na točnim vrijednostima (zbroj.tocno ako postoji), s tolerancijom 1e-9. */
  M.prijenosViska = function (zbroj, potrebno) {
    var izv = zbroj.tocno || zbroj;
    var s = { a1: +izv.a1 || 0, a2: +izv.a2 || 0, a3: +izv.a3 || 0 }, prijenosi = [];
    var ostvareno = s.a1 + s.a2 + s.a3;
    function prenesi(iz, u) {
      var manjak = potrebno[u] - s[u], visak = s[iz] - potrebno[iz];
      if (manjak > EPS && visak > EPS) {
        var k = Math.min(manjak, visak); s[iz] -= k; s[u] += k;
        prijenosi.push({ iz: iz, u: u, bodovi: zaokruzi(k) });
      }
    }
    prenesi("a1", "a2");
    prenesi("a2", "a3");
    prenesi("a1", "a3");
    var manjak = {}, ispunjeno = true, ukupnoManjak = 0;
    SKUPINE.forEach(function (g) {
      var m = potrebno[g] - s[g];
      manjak[g] = m > EPS ? cisto(m) : 0;
      if (manjak[g] > 0) ispunjeno = false;
      ukupnoManjak += manjak[g];
    });
    return {
      raspodjela: { a1: cisto(s.a1), a2: cisto(s.a2), a3: cisto(s.a3) }, prijenosi: prijenosi, ispunjeno: ispunjeno, manjak: manjak, manjak_ukupno: cisto(ukupnoManjak),
      potrebno: potrebno, potrebno_ukupno: cisto(potrebno.a1 + potrebno.a2 + potrebno.a3), ostvareno_ukupno: zaokruzi(ostvareno)
    };
  };

  /* ---------- Stanja ---------- */
  var RANG = { dokumentirano: 0, nije_primjenjivo: 0, za_potvrdu: 1, otvoreno: 2 };
  M.najgore = function (stanja) {
    var s = "dokumentirano";
    stanja.forEach(function (x) { if (RANG[x] == null || RANG[x] > RANG[s]) s = RANG[x] == null ? "otvoreno" : x; });
    return s;
  };
  /* Uvjet je dokumentiran ako ga ispunjavaju same dokumentirane tvrdnje,
     za potvrdu ako ga ispunjavaju tek radne tvrdnje, inače otvoren. */
  /* Radni i dokumentirani zbroj imaju svaki svoj izbor priznatih radova. Uvjet je ispunjen samo ako ga ispunjava radni izbor,
     onaj koji se prikazuje. Dokumentiran je ako ga uz to ispunjavaju i same dokumentirane tvrdnje. Inače bi se pojedini uvjeti
     mogli prikazati ispunjenima uz dva izbora koji se međusobno isključuju, a uz uvjet bi stajalo dokumentirano i broj ispod praga. */
  function stanjePoSkupovima(ispunjenoDok, ispunjenoRadno) {
    return !ispunjenoRadno ? "otvoreno" : (ispunjenoDok ? "dokumentirano" : "za_potvrdu");
  }
  function jeStanje(s) { return s === "dokumentirano" || s === "za_potvrdu" || s === "otvoreno"; }

  function tot(o) { return cisto(o.a1 + o.a2 + o.a3); }
  function broj(x) { return String(zaokruzi(x)).replace(".", ","); }
  function fmt2(x) { return zaokruzi(x).toFixed(2).replace(".", ","); }
  /* Manjak se zaokružuje naviše, da stvaran manjak nikad ne bude prikazan kao 0,00. */
  function fmtManjak(x) { return (Math.ceil(cisto(x) * 100 - 1e-6) / 100).toFixed(2).replace(".", ","); }
  M.fmt = fmt2; M.broj = broj; M.fmtManjak = fmtManjak;
  function tri(o) { return broj(o.a1) + " / " + broj(o.a2) + " / " + broj(o.a3); }
  function nenegativan(x) { return x != null && x !== "" && !isNaN(+x) && +x >= 0; }
  function razliciti(lista) { var v = {}, out = []; lista.forEach(function (d) { if (!v[d.oznaka]) { v[d.oznaka] = 1; out.push(d); } }); return out; }

  function doiRada(r) {
    var doi = String(r && r.doi || "").trim().toLowerCase().replace(/^doi:\s*/, "")
      .replace(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\//, "").replace(/[.,;:]+$/, "");
    if (doi.endsWith(")") && doi.split(")").length > doi.split("(").length) doi = doi.slice(0, -1);
    return /^10\.\d+\/\S+$/.test(doi) ? doi : "";
  }
  /* Potvrđena skupina može biti bez pojedinačnih bodova. Tada nema zbroja za
     prijenos ili usporedbu s iznosom iz odluke, ni djelomičnog zbroja. */
  M.bodoviRanijihRadova = function (radovi) {
    if (!Array.isArray(radovi) || !radovi.some(function (r) { return r && typeof r.ubrojen === "boolean"; })) return null;
    var z = { a1: 0, a2: 0, a3: 0, ukupno: 0, broj: 0 }, vidjeni = new Set();
    for (var i = 0; i < radovi.length; i++) {
      var r = radovi[i];
      if (!r || (r.ubrojen != null && typeof r.ubrojen !== "boolean")) return null;
      if (!r.ubrojen) continue;
      var doi = doiRada(r);
      if (doi && vidjeni.has(doi)) return null;
      if (doi) vidjeni.add(doi);
      if (SKUPINE.indexOf(r.skupina) < 0 || typeof r.bodovi !== "number" || !isFinite(r.bodovi) || r.bodovi < 0) return null;
      z[r.skupina] = cisto(z[r.skupina] + Number(r.bodovi));
      z.ukupno = cisto(z.ukupno + Number(r.bodovi));
      z.broj++;
    }
    return z;
  };
  /* ---------- Ocjena jednog puta ---------- */
  M.ocijeniPut = function (put, predmet, pravila, danas) {
    var rezim = pravila.rezimi[put.rezim];
    var p = predmet.postupak;
    var razinaCiljna = (pravila.razine[p.ciljno] || {}).razina || 0;
    var razinaSadasnja = (pravila.razine[p.sadasnje] || {}).razina || 0;
    var reizbor = put.vrsta === "reizbor";
    var razina = reizbor ? razinaSadasnja : razinaCiljna;
    var bezPrethodnog = razinaSadasnja === 0 || !M.djelatniIzbor(p);
    var uvjeti = [];
    var osnovno = { oznaka: put.oznaka, redni: put.redni, naziv: put.naziv, izvor: put.izvor, rezim: put.rezim, vrsta: put.vrsta, razina: razina };
    var izborRadova = M.izborZaRadove(p, put.oznaka);
    osnovno.razdoblje_radova = { od: izborRadova, do: M.jeDatum(p.datum_pokretanja) ? p.datum_pokretanja : null };
    function prazno(sazetak) {
      osnovno.uvjeti = [{ kljuc: "pravila", podrucje: "opci", naziv: "Pravila za ovu razinu", izvor: put.izvor, potrebno: "unesena pravila", ostvareno: "nisu unesena", stanje: "otvoreno", napomena: sazetak, neocijenjeno: true }];
      osnovno.stanje = "otvoreno"; osnovno.stanje_uvjeta = "otvoreno"; osnovno.stanje_podrucja = { radovi: "otvoreno", doprinosi: "otvoreno", opci: "otvoreno" };
      osnovno.bodovi = { radno: M.zbroj([], rezim, null), dokumentirano: M.zbroj([], rezim, null) }; osnovno.bodovi.kumulativno = osnovno.bodovi.radno; osnovno.bodovi.kumulativno_dokumentirano = osnovno.bodovi.dokumentirano;
      osnovno.radovi = {}; osnovno.provjereno = false; osnovno.sazetak = sazetak;
      osnovno.izvan_zbroja = []; osnovno.samo_kumulativno = []; osnovno.nepotvrdjeno_razdoblje = []; osnovno.neocijenjeno = ["Pravila za ovu razinu"]; osnovno.bez_prethodnog = bezPrethodnog; osnovno.bez_natjecaja = false;
      osnovno.povijest_vrijedi = !(bezPrethodnog && !M.aktivniIzbori(p).length); osnovno.doprinosi = {}; osnovno.razdoblje = { od: null, do: null }; osnovno.broj_radova = { oznaceno: 0, ispunjava: 0, priznato: 0 };
      osnovno.uvjet = function (k) { return osnovno.uvjeti.filter(function (u) { return u.kljuc === k; })[0] || null; };
      return osnovno;
    }
    var prag = reizbor ? (rezim.reizbor && rezim.reizbor[razina]) : (rezim.izbor && rezim.izbor[razina]);
    /* Reizbor bez vlastite tablice: prag je propisani udio uvjeta za prvo više mjesto (pravila, reizbor_razlika). */
    var udioReizbora = 1, visePolje = razina;
    if (reizbor && !prag && rezim.reizbor_razlika && rezim.izbor && rezim.izbor[razina + 1] && rezim.izbor[razina + 1].nakon) {
      var vise = rezim.izbor[razina + 1].nakon;
      udioReizbora = rezim.reizbor_razlika.udio; visePolje = razina + 1;
      prag = { kumulativno: null, nakon: { a1: cisto(vise.a1 * udioReizbora), a2: cisto(vise.a2 * udioReizbora), a3: cisto(vise.a3 * udioReizbora) }, izvedeno: true, osnovica_ogranicenja: vise };
      osnovno.tumacenje = rezim.reizbor_razlika.tumacenje || "";
    }
    if (!prag) return prazno(reizbor ? "Pravila za reizbor na ovoj razini nisu unesena." : "Pravila za izbor na ovu razinu nisu unesena.");

    /* Radovi: svaki dobiva jednu ocjenu koju dalje koriste i zaslon i izvješće. */
    var imaKumulativno = !!prag.kumulativno;
    var opis = predmet.radovi.map(function (r) {
      var razd = M.razdobljeRada(r, p, put.oznaka, danas);
      /* Do presjeka samo prihvaćena knjiga još ne zadovoljava uvjet objave. */
      var zaZbroj = razd.status !== (r.status_objave || "objavljen") ? Object.assign({}, r, { status_objave: razd.status }) : r;
      var prihv = M.prihvatljivost(r.status_objave === "u_postupku" ? r : zaZbroj, rezim);
      var uRazdoblju = bezPrethodnog ? razd.razdoblje !== "poslije_presjeka" : razd.razdoblje === "nakon";
      /* Stariji rad koji dosad nije bodovan ne ulazi u bodove nakon izbora, ali ulazi u karijerni zbroj.
         Traži se izričita oznaka da ranije nije bodovan, da se isti rad ne zbroji dvaput s ranijim bodovima. */
      var stariji = !bezPrethodnog && imaKumulativno && razd.razdoblje === "prije" && r.ranije_bodovan === false;
      var razlog = M.izvanVrednovanja(r) ? prihv.razlog : null;
      if (r.ubrojen) {
        if (!prihv.moze) razlog = prihv.razlog;
        else if (!uRazdoblju) razlog = stariji ? "Objavljen do izbora mjerodavnog za radove, " + M.hrDatum(izborRadova) + " Ne ulazi u bodove nakon izbora. Ranije nije bodovan, pa ulazi u karijerni zbroj." : razd.napomena + (razd.razdoblje === "prije" && imaKumulativno && !bezPrethodnog && r.ranije_bodovan == null ? " U karijerni zbroj ulazi tek kad se utvrdi da ranije nije bodovan." : "");
        else if (r.stanje === "otvoreno") razlog = "Razvrstavanje je u stanju otvoreno, pa rad ne ulazi u zbroj dok nema dokaza.";
      }
      var moze = !!r.ubrojen && prihv.moze;
      return { rad: r, za_zbroj: zaZbroj, razd: razd, prihv: prihv, u_razdoblju: uRazdoblju, razlog: razlog, stariji: stariji,
        ulazi: moze && uRazdoblju && r.stanje !== "otvoreno", u_scenariju: moze && uRazdoblju,
        ulazi_kum: moze && stariji && r.stanje !== "otvoreno" };
    });
    /* Duplikati mogu doći ručnim unosom i iz starijih sigurnosnih kopija.
       Prednost ima već priznati rad, zatim dokumentiran zapis u razdoblju.
       Ostali zapisi ostaju vidljivi za ispravak, bez drugog bodovanja. */
    var poDoi = new Map(), ranijiDuplikat = false;
    if (!bezPrethodnog) (predmet.raniji_radovi || []).forEach(function (r) {
      var doi = doiRada(r);
      if (!doi || r.ubrojen !== true) return;
      if (poDoi.has(doi)) ranijiDuplikat = true;
      poDoi.set(doi, r.oznaka);
    });
    function prednost(x) {
      return (x.ulazi ? 4 : x.ulazi_kum ? 2 : 0) + (x.rad.stanje === "dokumentirano" && x.razd.pouzdano ? 1 : 0);
    }
    opis.filter(x => x.u_scenariju || x.ulazi_kum).sort((a,b) => prednost(b) - prednost(a)).forEach(function (x) {
      var doi = doiRada(x.rad);
      if (!doi) return;
      if (!poDoi.has(doi)) { poDoi.set(doi, x.rad.oznaka); return; }
      x.razlog = "Isti DOI ima rad " + poDoi.get(doi) + ". Za obračun se koristi samo jedan zapis. Provjerite DOI i odabir radova.";
      x.prihv = { moze: false, razlog: x.razlog };
      x.ulazi = x.ulazi_kum = x.u_scenariju = false;
    });
    var poOznaci = {}; opis.forEach(function (x) { poOznaci[x.rad.oznaka] = x; });
    function zaZbroj(lista) { return lista.map(function (x) { return x.za_zbroj; }); }
    var uRadnom = opis.filter(function (x) { return x.ulazi; });
    var radno = uRadnom.map(function (x) { return x.rad; });
    /* Dokumentiran je samo rad kojem su potvrđeni i razvrstavanje i razdoblje. */
    var uRadnomDok = uRadnom.filter(function (x) { return x.rad.stanje === "dokumentirano" && x.razd.pouzdano; });
    var uScenariju = opis.filter(function (x) { return x.u_scenariju; });
    var stariji = opis.filter(function (x) { return x.ulazi_kum; });
    var starijiDok = stariji.filter(function (x) { return x.rad.stanje === "dokumentirano" && x.razd.pouzdano; });
    var nepotvrdjenoRazdoblje = uRadnom.filter(function (x) { return !x.razd.pouzdano; });

    var potrebnoNakonUkupno = prag.nakon ? tot(prag.nakon) : 0;
    var potrebnoKumUkupno = prag.kumulativno ? tot(prag.kumulativno) : 0;
    var og = rezim.ogranicenja || {};
    /* U izvedenom reizboru ograničenja se računaju od punog praga za više mjesto, koji je propisan tablicom. */
    var osnNakon = prag.osnovica_ogranicenja || prag.nakon, osnNakonUkupno = prag.osnovica_ogranicenja ? tot(prag.osnovica_ogranicenja) : potrebnoNakonUkupno;
    var osnovice = {
      skupina: (og.isti_casopis && og.isti_casopis.osnovica === "nakon_skupina") ? osnNakon : (prag.kumulativno || osnNakon),
      urednik_osnovica: (og.urednik && og.urednik.osnovica === "nakon_ukupno") ? osnNakonUkupno : (potrebnoKumUkupno || osnNakonUkupno),
      zbornici_osnovica: og.zbornici ? (potrebnoNakonUkupno || potrebnoKumUkupno) : null
    };

    /* Zapisi o ranijim izborima i bodovi preuzeti iz njih dijele jedno stanje. Uz odgovor bez prethodnog izbora
       ni jedni ni drugi se ne primjenjuju, makar su ostali upisani u predmetu. */
    var rbC = predmet.raniji_bodovi || {};
    var povijestVrijedi = !(bezPrethodnog && !M.aktivniIzbori(p).length);
    /* Bodovi do izbora u zvanje ne pokrivaju dodatno razdoblje do izbora na radno mjesto.
       Na drugom putu ili uz novi datum čuvamo unos bez miješanja različitih razdoblja. */
    var doIzbora = rbC.datum_izbora || p.datum_znanstvenog_izbora;
    var drugiPresjek = povijestVrijedi && M.jeDatum(doIzbora) && doIzbora !== izborRadova;
    var ranijiPotpuni = povijestVrijedi && !drugiPresjek && SKUPINE.every(function (g) { return nenegativan(rbC[g]); });
    var ranijiC = ranijiPotpuni ? { a1: +rbC.a1, a2: +rbC.a2, a3: +rbC.a3 } : { a1: 0, a2: 0, a3: 0 };
    var raniGAC = povijestVrijedi && !drugiPresjek && nenegativan(rbC.glavni_autor) ? Math.floor(+rbC.glavni_autor) : 0;
    function jeGA(r) { return M.jeSamostalni(r) || !!r.glavni_autor; }
    // Prilog I., čl. 18. st. 2. obuhvaća samo časopise. I rad u zborniku može biti članak a1.
    function jeWS(r) { return !!r.wos_scopus && r.vrsta === "clanak" && !r.zbornik && r.skupina === "a1"; }
    /* Posebni uvjeti polja (prijelazni kriteriji). U reizboru vrijede u propisanom udjelu, a broj radova zaokružuje se naviše. */
    var poljeVrijedi = !!(rezim.polje && (!reizbor || prag.izvedeno));
    var potW = poljeVrijedi ? cisto(rezim.polje.wos_scopus_bodovi_nakon * udioReizbora) : 0;
    var potS = poljeVrijedi ? Math.ceil(rezim.polje.samostalni_radovi_nakon[visePolje] * udioReizbora - EPS) : 0;
    var potH = poljeVrijedi ? Math.ceil(rezim.hrvatski_rad_nakon * udioReizbora - EPS) : 0;
    /* Uvjeti puta koji ovise o tome koji se radovi priznaju i kamo padaju odbici. Zbroj ih dobiva kao cilj,
       pa među dopuštenim izborima ne bira onaj s najvećim zbrojem ako taj ruši uvjet koji drugi izbor ispunjava.
       Kad nema starijih radova koji se prvi put vrednuju, oba se cilja provjeravaju u istom zbroju. */
    function ciljNakon(zasebno) {
      var c = zasebno ? { bodovi: [], zbrojevi: [], broj: [] } : ciljKumulativno();
      if (prag.nakon) c.bodovi.push({ potrebno: prag.nakon, polaziste: null });
      if (poljeVrijedi) {
        c.zbrojevi.push({ potrebno: potW, sadrzi: jeWS });
        c.broj.push({ potrebno: potS, polaziste: 0, sadrzi: function (r) { return M.jeSamostalni(r); } });
        c.broj.push({ potrebno: potH, polaziste: 0, sadrzi: function (r) { return !!r.hrvatski; } });
      }
      return c;
    }
    function ciljKumulativno() {
      var c = { bodovi: [], zbrojevi: [], broj: [] };
      if (prag.kumulativno && (ranijiPotpuni || !povijestVrijedi)) c.bodovi.push({ potrebno: prag.kumulativno, polaziste: ranijiC });
      if (!reizbor && prag.glavni_autor) c.broj.push({ potrebno: prag.glavni_autor, polaziste: raniGAC, sadrzi: jeGA });
      return c;
    }

    function obaRazdoblja(novi, stari) {
      if (!stari.length) {
        var isti = M.zbroj(zaZbroj(novi), rezim, osnovice, { cilj: ciljNakon(false) });
        return { nakon: isti, karijera: isti };
      }
      var z = M.zbroj(zaZbroj(stari.concat(novi)), rezim, osnovice, {
        cilj: ciljKumulativno(), nakon: zaZbroj(novi), ciljNakon: ciljNakon(true)
      });
      var karijera = z.karijera;
      delete z.karijera;
      return { nakon: z, karijera: karijera };
    }
    var radni = obaRazdoblja(uRadnom, stariji), potvrdjeni = obaRazdoblja(uRadnomDok, starijiDok);
    var zRadno = radni.nakon, zDok = potvrdjeni.nakon, zKum = radni.karijera, zKumDok = potvrdjeni.karijera;
    var zScen = uScenariju.length > uRadnom.length ? obaRazdoblja(uScenariju, stariji).nakon : zRadno;
    var bodovi = { radno: zRadno, dokumentirano: zDok, kumulativno: zKum, kumulativno_dokumentirano: zKumDok };
    var priznatoPoRadu = {}; zRadno.po_radu.forEach(function (x) { priznatoPoRadu[x.oznaka] = x; });
    var kumPoRadu = {}; zKum.po_radu.forEach(function (x) { kumPoRadu[x.oznaka] = x; });
    /* Jedan zajednički izbor radova za bodove i za uvjete koji broje radove.
       Rad isključen pravilom o prihvaćenim radovima ili o istom svesku ne broji se ni tamo. */
    function broji(z, oznaka) { return z.po_radu.some(function (x) { return x.oznaka === oznaka && !x.iskljuceno; }); }
    var radovi = {};
    opis.forEach(function (x) {
      var pr = x.ulazi ? priznatoPoRadu[x.rad.oznaka] : null, puni = M.bodoviRadaTocno(x.rad, rezim);
      var prK = x.ulazi_kum ? kumPoRadu[x.rad.oznaka] : null;
      radovi[x.rad.oznaka] = {
        izvan_vrednovanja: M.izvanVrednovanja(x.rad),
        razdoblje: x.razd.razdoblje, razdoblje_napomena: x.razd.napomena, razdoblje_pouzdano: x.razd.pouzdano, status_na_presjek: x.razd.status,
        prihvatljiv: x.prihv.moze, razlog_neprihvatljivosti: x.prihv.razlog, izvor_neprihvatljivosti: x.prihv.izvor, ceka_podatak: !!x.prihv.ceka_podatak,
        ulazi: x.ulazi, priznat: !!(pr && !pr.iskljuceno), razlog_izvan: x.razlog, bodovi: zaokruzi(puni), priznato: pr ? pr.priznato : 0, odbijeno: pr ? pr.odbijeno : [],
        iskljuceno: pr ? pr.iskljuceno : (prK ? prK.iskljuceno : null),
        ulazi_kumulativno: x.ulazi_kum, priznato_kumulativno: prK ? prK.priznato : (pr ? (kumPoRadu[x.rad.oznaka] || pr).priznato : 0), odbijeno_kumulativno: prK ? prK.odbijeno : [],
        kategorija: M.kategorija(x.rad), provjere: M.izvanVrednovanja(x.rad) ? [] : M.provjereRada(x.rad)
      };
    });
    var izvanZbroja = opis.filter(function (x) { return uVrednovanju(x.rad) && x.rad.ubrojen && !x.ulazi && !x.ulazi_kum; }).map(function (x) { return { oznaka: x.rad.oznaka, razlog: x.razlog }; });
    var samoKumulativno = stariji.map(function (x) { return { oznaka: x.rad.oznaka, priznato: kumPoRadu[x.rad.oznaka] ? kumPoRadu[x.rad.oznaka].priznato : 0 }; });
    var izvor = reizbor ? rezim.reizbor_izvor : rezim.izbor_izvor;

    // Bodovi nakon prethodnog izbora. Na prvom izboru (razina 1) to je ukupan traženi zbroj.
    if (prag.nakon) {
      var tR = M.prijenosViska(zRadno, prag.nakon), tD = M.prijenosViska(zDok, prag.nakon), tS = zScen === zRadno ? tR : M.prijenosViska(zScen, prag.nakon);
      var uNakon = {
        kljuc: "bodovi_nakon", podrucje: "radovi", naziv: bezPrethodnog ? "Bodovi za izbor" : "Bodovi nakon prethodnog izbora", izvor: izvor,
        potrebno: broj(potrebnoNakonUkupno) + " (" + tri(prag.nakon) + ")",
        ostvareno: fmt2(zRadno.ukupno) + " (" + tri(tR.raspodjela) + ")",
        potrebno_broj: potrebnoNakonUkupno, ostvareno_broj: zRadno.ukupno,
        stanje: stanjePoSkupovima(tD.ispunjeno, tR.ispunjeno),
        napomena: tR.ispunjeno ? (tD.ispunjeno ? "" : "Ispunjeno na radnim razvrstavanjima.") : "Nedostaje " + fmtManjak(tR.manjak_ukupno) + " boda.",
        prijenos: tR, zbroj: zRadno, dokumentirano_broj: zDok.ukupno
      };
      if (zScen !== zRadno) uNakon.scenarij = { ukupno: zScen.ukupno, ispunjeno: tS.ispunjeno, radovi: opis.filter(function (x) { return x.u_scenariju && !x.ulazi; }).map(function (x) { return x.rad.oznaka; }) };
      if (nepotvrdjenoRazdoblje.length) {
        uNakon.nepotvrdjeno_razdoblje = nepotvrdjenoRazdoblje.map(function (x) { return x.rad.oznaka; });
        if (tR.ispunjeno && !tD.ispunjeno) uNakon.napomena += " Razdoblje nije potvrđeno datumom za " + uNakon.nepotvrdjeno_razdoblje.join(", ") + ", pa ti radovi ne ulaze u dokumentirani zbroj.";
      }
      if (izborRadova && izborRadova !== M.djelatniIzbor(p)) {
        uNakon.naziv = "Bodovi nakon izbora u znanstveno zvanje " + M.hrDatum(izborRadova);
        uNakon.napomena = "Radovi se prema prijedlogu računaju od " + M.hrDatum(izborRadova) + " Za nastavu i doprinose vrijedi " + M.hrDatum(M.djelatniIzbor(p)) + " " + uNakon.napomena;
      }
      if (bezPrethodnog && razina > 1) { uNakon.neocijenjeno = true; uNakon.stanje = "otvoreno"; uNakon.napomena = "Pristupnik nema prethodni izbor, pa razdoblje za ove bodove utvrđuje povjerenstvo. Zbroj je prikazan za sve ubrojene radove."; }
      uvjeti.push(uNakon);
    }

    // Kumulativni bodovi (redovni kriteriji)
    if (prag.kumulativno) {
      var rb = predmet.raniji_bodovi || {};
      var unos = { a1: rb.a1, a2: rb.a2, a3: rb.a3 };
      var neispravno = SKUPINE.filter(function (g) { return unos[g] != null && unos[g] !== "" && !nenegativan(unos[g]); });
      var uneseno = SKUPINE.filter(function (g) { return nenegativan(unos[g]); });
      /* Bez prethodnog izbora nema ni bodova iz ranijih izbora. Upisani brojevi ostaju u predmetu, ali se ne zbrajaju. */
      var nemaRanijih = !povijestVrijedi;
      var ranijiSacuvani = nemaRanijih && (uneseno.some(function (g) { return +unos[g] > 0; }) || (nenegativan(rb.glavni_autor) && +rb.glavni_autor > 0));
      var dodajeStarije = stariji.length ? " Od toga " + fmt2(zKum.ukupno - zRadno.ukupno) + " nose stariji radovi koji ranije nisu bodovani (" + stariji.map(function (x) { return x.rad.oznaka; }).join(", ") + ")." : "";
      var uKum = {
        kljuc: "bodovi_kumulativno", podrucje: "radovi", naziv: "Bodovi kumulativno", izvor: izvor,
        potrebno: broj(potrebnoKumUkupno) + " (" + tri(prag.kumulativno) + ")", potrebno_broj: potrebnoKumUkupno,
        raniji_uneseno: nemaRanijih ? { a1: null, a2: null, a3: null } : { a1: nenegativan(unos.a1) ? +unos.a1 : null, a2: nenegativan(unos.a2) ? +unos.a2 : null, a3: nenegativan(unos.a3) ? +unos.a3 : null },
        raniji_primjenjuju_se: !nemaRanijih,
        raniji_sacuvani: ranijiSacuvani ? { a1: nenegativan(unos.a1) ? +unos.a1 : null, a2: nenegativan(unos.a2) ? +unos.a2 : null, a3: nenegativan(unos.a3) ? +unos.a3 : null, glavni_autor: nenegativan(rb.glavni_autor) ? Math.floor(+rb.glavni_autor) : null } : null
      };
      if (drugiPresjek) {
        uKum.neuskladjeno_razdoblje = true;
        uKum.raniji_primjenjuju_se = false;
        uKum.ostvareno = "potrebna provjera razdoblja";
        uKum.ostvareno_broj = null;
        uKum.stanje = "otvoreno";
        uKum.dopuna = rb.dopuna || null;
        uKum.napomena = "Upisani raniji bodovi odnose se na izbor " + M.hrDatum(doIzbora) + " Za ovaj obračun potrebno je provjeriti ranije radove i bodove" +
          (izborRadova ? " do " + M.hrDatum(izborRadova) : " te datum prethodnog izbora.") + " Kumulativni zbroj ostaje otvoren.";
      } else if (!nemaRanijih && (uneseno.length < 3 || neispravno.length)) {
        uKum.ostvareno = neispravno.length ? "raniji bodovi nisu ispravni" : (uneseno.length ? "raniji bodovi uneseni djelomično" : "čeka ranije bodove");
        uKum.ostvareno_broj = null; uKum.stanje = "otvoreno"; uKum.dopuna = rb.dopuna || null; uKum.djelomicno = uneseno.length > 0;
        var imaPopis = (predmet.raniji_radovi || []).some(function (r) { return r && r.ubrojen === true; });
        var nedostaje = SKUPINE.filter(function (g) { return uneseno.indexOf(g) < 0; });
        uKum.napomena = imaPopis ? "Oznaka ranijeg vrednovanja sprječava dvostruko bodovanje. " : "";
        if (neispravno.length) uKum.napomena += "Provjerite ranije iznose za " + neispravno.join(", ") + ". Bodovi ne mogu biti negativni. ";
        else if (imaPopis && !uneseno.length) uKum.napomena += "Za karijerni zbroj provjerite i prenesite bodove s potpunog popisa ili upišite priznate iznose za a1, a2 i a3. ";
        else uKum.napomena += "Za karijerni zbroj upišite ranije priznate bodove za " + nedostaje.join(", ") + ". ";
        uKum.napomena += "Radovi koji se sada vrednuju donose " + fmt2(zKum.ukupno) + "." + dodajeStarije;
      } else {
        var raniji = nemaRanijih ? { a1: 0, a2: 0, a3: 0 } : { a1: +unos.a1, a2: +unos.a2, a3: +unos.a3 };
        /* Tri izvora karijernog zbroja: bodovi priznati u ranijim izborima, stariji radovi koji se sada
           prvi put ocjenjuju i radovi nakon posljednjeg izbora. Svaki rad ulazi samo jednom. */
        var zbrojR = { a1: raniji.a1 + zKum.tocno.a1, a2: raniji.a2 + zKum.tocno.a2, a3: raniji.a3 + zKum.tocno.a3 };
        var zbrojD = { a1: raniji.a1 + zKumDok.tocno.a1, a2: raniji.a2 + zKumDok.tocno.a2, a3: raniji.a3 + zKumDok.tocno.a3 };
        var kR = M.prijenosViska(zbrojR, prag.kumulativno), kD = M.prijenosViska(zbrojD, prag.kumulativno);
        var ranijiDok = nemaRanijih || rb.stanje === "dokumentirano";
        uKum.ostvareno = fmt2(kR.ostvareno_ukupno) + " (" + tri(kR.raspodjela) + ")";
        uKum.ostvareno_broj = kR.ostvareno_ukupno;
        uKum.stanje = stanjePoSkupovima(kD.ispunjeno && ranijiDok, kR.ispunjeno);
        uKum.napomena = kR.ispunjeno ? (kD.ispunjeno && ranijiDok ? "" : (ranijiDok ? "Ispunjeno na radnim razvrstavanjima." : "Raniji bodovi još nisu potvrđeni usvojenim izvješćima.")) : "Nedostaje " + fmtManjak(kR.manjak_ukupno) + " boda.";
        uKum.prijenos = kR; uKum.dopuna = ranijiDok ? null : (rb.dopuna || null);
        uKum.sastav = { raniji: cisto(raniji.a1 + raniji.a2 + raniji.a3), stariji_radovi: cisto(zKum.tocno.ukupno - zRadno.tocno.ukupno), nakon_izbora: zRadno.tocno.ukupno };
        var popisRanijih = M.bodoviRanijihRadova(predmet.raniji_radovi);
        if (ranijiDuplikat) {
          uKum.neuskladjeni_raniji = true;
          uKum.napomena += " Na popisu ranijih radova ponavlja se isti DOI. U radnom zbroju je ručni unos. Provjerite ranije radove i iznose.";
          if (uKum.stanje === "dokumentirano") uKum.stanje = "za_potvrdu";
        } else if (!nemaRanijih && popisRanijih && SKUPINE.some(function (g) { return Math.abs(popisRanijih[g] - raniji[g]) > EPS; })) {
          uKum.neuskladjeni_raniji = true;
          uKum.napomena += " Ručno upisani raniji bodovi razlikuju se od popisa radova (" + tri(popisRanijih) + "). U zbroju je ručni unos. Prije potvrde uskladite popis i unos.";
          if (uKum.stanje === "dokumentirano") uKum.stanje = "za_potvrdu";
        }
        uKum.dokumentirano_broj = ranijiDok && !uKum.neuskladjeni_raniji ? kD.ostvareno_ukupno : zKumDok.ukupno;
        if (stariji.length) uKum.napomena = (uKum.napomena ? uKum.napomena + " " : "") + "Uključeni su stariji radovi koji ranije nisu bodovani: " + stariji.map(function (x) { return x.rad.oznaka; }).join(", ") + ".";
        if (ranijiSacuvani) uKum.napomena = (uKum.napomena ? uKum.napomena + " " : "") + "U predmetu su upisani bodovi iz ranijih izbora. Uz odgovor bez prethodnog izbora ne zbrajaju se, kao ni zapisi o ranijim izborima.";
      }
      uKum.stariji_radovi = stariji.map(function (x) { return x.rad.oznaka; });
      uvjeti.push(uKum);
    }

    // Glavni ili samostalni autor, kumulativno (redovni izbor)
    if (!reizbor && prag.glavni_autor) {
      /* Broje se radovi iz istog skupa koji nosi bodove: nakon izbora i stariji nebodovani, bez isključenih. */
      var gaSvi = opis.filter(function (x) { return (x.ulazi || x.ulazi_kum) && (M.jeSamostalni(x.rad) || x.rad.glavni_autor); });
      var gaOpis = gaSvi.filter(function (x) { return broji(zKum, x.rad.oznaka); });
      var gaIskljuceni = gaSvi.filter(function (x) { return gaOpis.indexOf(x) < 0; }).map(function (x) { return x.rad.oznaka; });
      var ga = gaOpis.map(function (x) { return x.rad; });
      var rbg = predmet.raniji_bodovi || {};
      var raniGA = raniGAC;
      var raniGADok = rbg.stanje === "dokumentirano" ? raniGA : 0;
      var nGA = ga.length + raniGA;
      /* Dokumentiran je rad kojem su potvrđeni razvrstavanje, razdoblje i autorstvo i koji je priznat u dokumentiranom zbroju.
         Rad u stanju za potvrdu ne može nositi dokumentiran uvjet, makar je autorstvo iz njega vidljivo (pravilo 2).
         Broji se u dokumentiranom zbroju, koji ima vlastiti izbor priznatih radova, neovisan o radnom. */
      var nGADok = gaSvi.filter(function (x) { return x.rad.stanje === "dokumentirano" && x.rad.autorstvo_dokumentirano && x.razd.pouzdano && broji(zKumDok, x.rad.oznaka); }).length + raniGADok;
      uvjeti.push({
        kljuc: "glavni_autor", podrucje: "radovi", naziv: "Radovi glavnog ili samostalnog autora",
        izvor: rezim.izbor_izvor, potrebno: String(prag.glavni_autor), ostvareno: String(nGA),
        potrebno_broj: prag.glavni_autor, ostvareno_broj: nGA, dokumentirano_broj: nGADok,
        stanje: stanjePoSkupovima(nGADok >= prag.glavni_autor, nGA >= prag.glavni_autor),
        napomena: ga.map(function (r) { return r.oznaka; }).concat(raniGA ? [raniGA + " iz ranijih izbora" + (raniGADok ? "" : ", nepotvrđeno")] : []).join(", ") + (gaIskljuceni.length ? (ga.length || raniGA ? ". " : "") + "Ne broje se " + gaIskljuceni.join(", ") + ", jer su cijeli izvan zbroja zbog ograničenja broja prihvaćenih radova ili radova iz istog sveska. To je radno tumačenje: isto ograničenje primjenjuje se na bodove i na broj radova" : ""),
        iskljuceni: gaIskljuceni
      });
    }

    // Posebni uvjeti polja (prijelazni kriteriji). Pragovi su izračunati gore, jer o njima ovisi i izbor priznatih radova.
    if (poljeVrijedi) {
      var polovica = prag.izvedeno ? " Udio " + broj(udioReizbora) + " uvjeta za prvo više mjesto, " + rezim.reizbor_razlika.izvor : "";
      function priznato(r) { return priznatoPoRadu[r.oznaka] ? priznatoPoRadu[r.oznaka].priznato_tocno : 0; }
      var pouzdan = {}; uRadnom.forEach(function (x) { pouzdan[x.rad.oznaka] = x.razd.pouzdano; });
      var brojeni = radno.filter(function (r) { return broji(zRadno, r.oznaka); });
      var ws = radno.filter(jeWS);
      var wsB = ws.reduce(function (a, r) { return a + priznato(r); }, 0);
      var dokPoRadu = {}; zDok.po_radu.forEach(function (x) { dokPoRadu[x.oznaka] = x.priznato_tocno; });
      var wsD = ws.filter(function (r) { return r.stanje === "dokumentirano" && pouzdan[r.oznaka]; }).reduce(function (a, r) { return a + (dokPoRadu[r.oznaka] || 0); }, 0);
      uvjeti.push({
        kljuc: "wos_scopus", podrucje: "radovi", naziv: "Bodovi iz časopisa u WoSCC-u ili Scopusu" + (bezPrethodnog ? "" : ", nakon izbora"),
        izvor: rezim.polje.izvor, potrebno: broj(potW), ostvareno: fmt2(wsB),
        potrebno_broj: potW, ostvareno_broj: zaokruzi(wsB),
        stanje: stanjePoSkupovima(wsD >= potW - EPS, wsB >= potW - EPS),
        napomena: (ws.length ? ws.map(function (r) { return r.oznaka; }).join(", ") + ". " : "") + "Zbrajaju se samo priznati bodovi članaka a1 u tim časopisima nakon primjene ograničenja. Radovi u zbornicima ne ulaze u ovaj uvjet." + polovica
      });
      function dokumentiranRad(r) { return r.stanje === "dokumentirano" && r.autorstvo_dokumentirano && pouzdan[r.oznaka] && broji(zDok, r.oznaka); }
      var sam = brojeni.filter(function (r) { return M.jeSamostalni(r); });
      var samDok = radno.filter(function (r) { return M.jeSamostalni(r) && dokumentiranRad(r); });
      var hrDok = radno.filter(function (r) { return r.hrvatski && dokumentiranRad(r); });
      uvjeti.push({
        kljuc: "samostalni", podrucje: "radovi", naziv: "Samostalni radovi" + (bezPrethodnog ? "" : " nakon izbora"),
        izvor: rezim.polje.izvor, potrebno: String(potS), ostvareno: String(sam.length),
        potrebno_broj: potS, ostvareno_broj: sam.length, dokumentirano_broj: samDok.length,
        stanje: stanjePoSkupovima(samDok.length >= potS, sam.length >= potS),
        napomena: sam.map(function (r) { return r.oznaka; }).join(", ") + (polovica ? (sam.length ? "." : "") + polovica : "")
      });
      var hr = brojeni.filter(function (r) { return r.hrvatski; });
      uvjeti.push({
        kljuc: "hrvatski", podrucje: "radovi", naziv: "Rad na hrvatskom standardnom jeziku" + (bezPrethodnog ? "" : ", nakon izbora"),
        izvor: rezim.hrvatski_rad_izvor, potrebno: String(potH), ostvareno: String(hr.length),
        potrebno_broj: potH, ostvareno_broj: hr.length, dokumentirano_broj: hrDok.length,
        stanje: stanjePoSkupovima(hrDok.length >= potH, hr.length >= potH),
        napomena: hr.map(function (r) { return r.oznaka; }).join(", ") + (polovica ? (hr.length ? "." : "") + polovica : "")
      });
    }

    // Horizontalni kriteriji (redovni izbor redovitog profesora i trajni izbor)
    var ph = !reizbor && rezim.horizontalni && rezim.horizontalni[razina];
    if (ph) {
      var hSvi = (predmet.horizontalni || []).filter(function (h) { return h.ubrojen; });
      var hRadno = razliciti(hSvi.filter(function (h) { return h.stanje !== "otvoreno"; }));
      var hDok = razliciti(hSvi.filter(function (h) { return h.stanje === "dokumentirano"; }));
      var imaPopis = Array.isArray(predmet.horizontalni) && predmet.horizontalni.length > 0;
      uvjeti.push({
        kljuc: "horizontalni", podrucje: "opci", naziv: "Horizontalni kriteriji", izvor: ph.izvor,
        potrebno: ph.potrebno + " od " + ph.od, ostvareno: imaPopis ? String(hRadno.length) : "nije uneseno",
        potrebno_broj: ph.potrebno, ostvareno_broj: imaPopis ? hRadno.length : null, dokumentirano_broj: hDok.length,
        stanje: imaPopis ? stanjePoSkupovima(hDok.length >= ph.potrebno, hRadno.length >= ph.potrebno) : "otvoreno",
        neocijenjeno: !imaPopis,
        otvoreno_broj: hSvi.filter(function (h) { return h.stanje === "otvoreno"; }).length,
        napomena: imaPopis ? (hRadno.map(function (h) { return h.oznaka; }).join(", ") || "Nijedan kriterij nije ubrojen") : "Horizontalni kriteriji nisu uneseni. Upišite ih na zaslonu Nastava i opći uvjeti. Bez njih se ovaj put ne može ocijeniti."
      });
    }

    // Posebni kriteriji (doprinosi A, B, C). Broje se različite oznake kriterija, a otvorene tvrdnje ne ulaze.
    /* Tvrdnja koja ovisi o razdoblju nakon izbora, a može se prebrojati iz popisa s datumima (pravila, doprinosi.iz_popisa),
       ne oslanja se na upisano stanje. Ako popis za sadašnje razdoblje ne daje traženi broj, tvrdnja se ne broji,
       makar je uz prijašnji datum izbora bila dokumentirana. Tako promjena datuma izbora ne ostavlja potvrdu koja više ne vrijedi. */
    var izPopisa = (rezim.doprinosi && rezim.doprinosi.iz_popisa) || {};
    var izborD = bezPrethodnog ? null : M.djelatniIzbor(p), presjekD = M.datumPresjeka(p, danas);
    osnovno.presjek = presjekD;
    if (izPopisa.A1?.popis === "mentorstva") osnovno.obrane_a1 = M.pregledObranaA1(predmet.mentorstva || [],p,razina,danas);
    var sviDoprinosi = predmet.doprinosi || [], ocjenaDoprinosa = {};
    if (rezim.doprinosi.recenzije) osnovno.recenzije=recenzije.pregled(predmet,rezim.doprinosi.recenzije,razina,M,danas);
    sviDoprinosi.forEach(function (d, i) {
      if (!d || d.rezim !== put.rezim) return;
      var def = izPopisa[d.oznaka], popis = def ? predmet[def.popis] : null;
      var oc = { stanje: jeStanje(d.stanje) ? d.stanje : "otvoreno", prebrojano: null, neispunjeno: false, razlog: "" };
      var vrijedi = M.primjenjivostDoprinosa(d.oznaka, osnovno, p);
      if (osnovno.recenzije?.aktivno && d.oznaka===osnovno.recenzije.oznaka) {
        var pregledRec=oc.prebrojano={...osnovno.recenzije,popis:"recenzije"};
        if (pregledRec.broj<pregledRec.najmanje) {
          oc.stanje="otvoreno"; oc.neispunjeno=true;
          oc.razlog=pregledRec.sazetak+". Za uključivanje kriterija provjerite dovršene recenzije, datume i potvrde.";
        }
      }
      if (def && Array.isArray(popis)) {
        var najmanje = def.najmanje && def.najmanje[razina] != null ? def.najmanje[razina] : null;
        var pregled = d.oznaka === "A1" && osnovno.obrane_a1 || { ukupno: popis.length,
          broj: popis.filter(m=>M.razdobljeZapisa(m?.datum,p,danas)==="nakon").length };
        oc.prebrojano = Object.assign({popis:def.popis, najmanje:najmanje, od:izborD, do:presjekD, izvor:def.izvor || ""}, pregled);
        if (najmanje != null && pregled.broj < najmanje) {
          oc.stanje = "otvoreno"; oc.neispunjeno = true;
          oc.razlog = "U popisu " + (def.naziv_popisa || def.popis) + (izborD ? " nakon posljednjeg izbora, " + M.hrDatum(izborD) : ".") +
            (presjekD ? " Do " + M.hrDatum(presjekD) : "") + (oc.prebrojano.druga_vrsta ? " Izvan A1 zbog vrste rada · "+oc.prebrojano.druga_vrsta+". Provjerite vrstu u popisu obrana." : "") +
            (pregled.izvan_a1 ? " Izdvojeno iz A1 po odabiru korisnika · "+pregled.izvan_a1+"." : "") +
            (pregled.ponovljeno ? " Ponovljene obrane · "+pregled.ponovljeno+"." : "") + (pregled.nejasno ? " Provjerite podatke o radu i ulozi mentora ili komentora · "+pregled.nejasno+"." : "") +
            (oc.prebrojano.nakon_presjeka ? " Nakon presjeka · "+oc.prebrojano.nakon_presjeka+"." : "") +
            " Ubrojeno " + pregled.broj + ", traži se najmanje " + najmanje + (def.izvor ? " (" + String(def.izvor).replace(/\.$/, "") + ")" : "") + ". Tvrdnja se zato ne broji, bez obzira na upisano stanje.";
        }
      }
      /* Za popise mjerodavni su zapisi, a za ručne tvrdnje izričita oznaka razdoblja. */
      if (!vrijedi.primjenjivo || (vrijedi.nakon_izbora && (!izborD || (!oc.prebrojano && d.nakon_izbora !== true)))) {
        oc.stanje = "otvoreno"; oc.neispunjeno = true;
        oc.razlog = vrijedi.razlog || (!izborD ? "Nedostaje datum prethodnog izbora za ovaj kriterij." :
          "Ovaj kriterij vrijedi samo nakon prethodnog izbora. Provjerite razdoblje pa označite odgovarajuću kućicu.");
      }
      ocjenaDoprinosa[i] = oc;
    });
    function stanjeD(d) { var oc = ocjenaDoprinosa[sviDoprinosi.indexOf(d)]; return oc ? oc.stanje : d.stanje; }
    function neispunjenD(d) { var oc = ocjenaDoprinosa[sviDoprinosi.indexOf(d)]; return !!(oc && oc.neispunjeno); }
    var dopSvi = sviDoprinosi.filter(function (d) { return d.rezim === put.rezim && d.ubrojen; });
    var dop = razliciti(dopSvi.filter(function (d) { return stanjeD(d) !== "otvoreno"; }));
    sviDoprinosi.forEach(function (d,i) {
      if (ocjenaDoprinosa[i]) ocjenaDoprinosa[i].ubrojen = dop.includes(d);
    });
    var dopDok = razliciti(dopSvi.filter(function (d) { return stanjeD(d) === "dokumentirano"; }));
    /* Scenarij "kad bi se dokazalo" ne uključuje tvrdnje koje popis s datumima opovrgava: njih dokaz ne može vratiti. */
    var dopScen = razliciti(dopSvi.filter(function (d) { return !neispunjenD(d); }));
    var dopNeispunjeni = razliciti(dopSvi.filter(d => neispunjenD(d) && !dop.some(x => x.oznaka === d.oznaka)));
    function brojDop(lista, skupina) { return lista.filter(function (d) { return !skupina || d.skupina === skupina; }).length; }
    var pd = reizbor ? rezim.doprinosi.reizbor : rezim.doprinosi.izbor[razina];
    function dopIspunjeno(lista) {
      if (reizbor) return brojDop(lista) >= pd.ukupno;
      return brojDop(lista) >= pd.ukupno && brojDop(lista, "A") >= pd.A && brojDop(lista, "B") >= pd.B && brojDop(lista, "C") >= (pd.C || 0);
    }
    var ponovljeni = dopSvi.length - razliciti(dopSvi).length;
    var otvoreniDop = dopScen.filter(function (d) { return dop.indexOf(d) < 0 && !dop.some(function (x) { return x.oznaka === d.oznaka; }); });
    var uDop = {
      kljuc: "doprinosi", podrucje: "doprinosi", naziv: reizbor ? "Posebni kriterij nakon prethodnog izbora" : "Posebni kriteriji A, B i C",
      izvor: reizbor ? rezim.doprinosi.reizbor_izvor : rezim.doprinosi.izvor,
      potrebno: reizbor ? String(pd.ukupno) : (pd.ukupno + " ukupno, A " + pd.A + ", B " + pd.B + (pd.C ? ", C " + pd.C : "")),
      ostvareno: brojDop(dop) + " ukupno, A " + brojDop(dop, "A") + ", B " + brojDop(dop, "B") + ", C " + brojDop(dop, "C"),
      potrebno_broj: pd.ukupno, ostvareno_broj: brojDop(dop),
      stanje: stanjePoSkupovima(dopIspunjeno(dopDok), dopIspunjeno(dop)),
      napomena: dop.map(function (d) { return d.oznaka; }).join(", "),
      dokumentirano_broj: brojDop(dopDok), otvoreno_broj: otvoreniDop.length, ponovljeno_broj: ponovljeni,
      otvoreni: otvoreniDop.map(function (d) { return d.oznaka; }),
      prebrojano_neispunjeno: dopNeispunjeni.map(function (d) { return d.oznaka; })
    };
    if (dopNeispunjeni.length) uDop.napomena = (uDop.napomena ? uDop.napomena + ". " : "") + "Ne broji se " + dopNeispunjeni.map(function (d) { return d.oznaka; }).join(", ") + ". Provjerite primjenjivost, razdoblje i podatke uz pojedini kriterij.";
    if (otvoreniDop.length) uDop.scenarij = { broj: brojDop(dopScen), ispunjeno: dopIspunjeno(dopScen), oznake: uDop.otvoreni };
    if (!reizbor && rezim.doprinosi.tumacenje) uDop.tumacenje = rezim.doprinosi.tumacenje;
    uvjeti.push(uDop);

    // Opći kriteriji i zakonski uvjeti
    var o = predmet.opci_uvjeti || {}, po = rezim.opci;
    function stavka(k) { return o[k] || { stanje: "otvoreno", vrijednost: "", napomena: "Nije uneseno u predmet.", nedostaje: true }; }
    function opci(kljuc, k, naziv, izvorU, potrebno) {
      var s = stavka(k);
      uvjeti.push({ kljuc: kljuc, podrucje: "opci", naziv: naziv, izvor: izvorU, potrebno: potrebno, ostvareno: s.vrijednost || "", stanje: jeStanje(s.stanje) ? s.stanje : "otvoreno", napomena: s.napomena || "", dopuna: s.dopuna || null });
    }
    opci("doktorat", "doktorat", "Doktorat znanosti", po.doktorat_izvor || "Zakon, čl. 39. st. 3.", "da");
    opci("upisnik", "upisnik", "Upis u Upisnik znanstvenika i umjetnika", po.upisnik_izvor || "Zakon, čl. 39. st. 3.", "da");
    if (razinaSadasnja === 0 && !reizbor) opci("nastupno", "nastupno_predavanje", "Pozitivno ocijenjeno nastupno predavanje", po.nastupno_izvor || "čl. 4. st. 2.", "pozitivno");
    var udio = p.udio_radnog_vremena != null && +p.udio_radnog_vremena > 0 ? Math.min(1, +p.udio_radnog_vremena) : 1;
    var potNormi = reizbor ? po.nastava_normi_reizbor : po.nastava_normi[razina];
    if (potNormi) {
      potNormi = cisto(potNormi * udio);
      var nas = stavka("nastava");
      var ostN = reizbor ? nas.normi_nakon_izbora : nas.normi_kumulativno;
      var imaN = nenegativan(ostN);
      var losN = ostN != null && ostN !== "" && !imaN;
      uvjeti.push({
        kljuc: "nastava", podrucje: "opci", naziv: reizbor ? "Nastava nakon prethodnog izbora, godišnje norme" : "Nastava kumulativno, godišnje norme",
        izvor: reizbor ? po.nastava_reizbor_izvor : po.nastava_izvor,
        potrebno: broj(potNormi), ostvareno: imaN ? broj(+ostN) : (losN ? "neispravan unos" : "čeka potvrde"), potrebno_broj: potNormi, ostvareno_broj: imaN ? +ostN : null,
        stanje: !imaN ? "otvoreno" : (+ostN >= potNormi - EPS ? (nas.stanje === "dokumentirano" ? "dokumentirano" : (nas.stanje === "za_potvrdu" ? "za_potvrdu" : "otvoreno")) : "otvoreno"),
        napomena: !imaN ? "Unesite broj normi iz potvrda ustanova." : (+ostN >= potNormi - EPS ? (nas.stanje === "otvoreno" ? "Broj je upisan, a stanje dokaza je otvoreno." : "") : "Nedostaje " + broj(potNormi - ostN) + " norme."),
        dopuna: nas.dopuna || null
      });
    }
    /* Anketa i CroRIS obvezni su u izboru na više mjesto i u reizboru (čl. 4. st. 9. i 10.),
       a na natječaju za više mjesto jer se kumulativno ispunjavaju svi kriteriji (čl. 4. st. 11.). */
    if (put.vrsta !== "natjecaj" || razina >= 2) {
      opci("anketa", "anketa", "Pozitivno vrednovanje nastave nakon izbora", po.anketa_izvor, "pozitivno");
      opci("croris", "croris", "Uređen i ažuran CroRIS profil", po.croris_izvor, "da");
    }
    opci("dodatni", "dodatni_uvjeti", "Dodatni kriteriji ustanove", po.dodatni_izvor || "Zakon, čl. 39. st. 1.", "prema aktu ustanove");

    var stanjePodrucja = {};
    ["radovi", "doprinosi", "opci"].forEach(function (pod) {
      stanjePodrucja[pod] = M.najgore(uvjeti.filter(function (u) { return u.podrucje === pod; }).map(function (u) { return u.stanje; }));
    });
    var stanjeUvjeta = M.najgore(uvjeti.map(function (u) { return u.stanje; }));
    var bezNatjecaja = put.vrsta === "natjecaj" && !p.natjecaj_otvoren;
    var provjereno = (pravila.provjereno || []).some(function (x) { return x.put === put.oznaka && (!x.sadasnje || x.sadasnje === p.sadasnje) && (!x.ciljno || x.ciljno === p.ciljno); });

    osnovno.uvjeti = uvjeti;
    osnovno.stanje = bezNatjecaja ? "nije_primjenjivo" : stanjeUvjeta;
    osnovno.stanje_uvjeta = stanjeUvjeta;
    osnovno.bez_natjecaja = bezNatjecaja;
    osnovno.stanje_podrucja = stanjePodrucja;
    osnovno.bodovi = bodovi;
    osnovno.radovi = radovi;
    osnovno.izvan_zbroja = izvanZbroja;
    osnovno.samo_kumulativno = samoKumulativno;
    osnovno.nepotvrdjeno_razdoblje = nepotvrdjenoRazdoblje.map(function (x) { return x.rad.oznaka; });
    osnovno.bez_prethodnog = bezPrethodnog;
    osnovno.povijest_vrijedi = povijestVrijedi;
    osnovno.doprinosi = ocjenaDoprinosa;
    osnovno.razdoblje = { od: izborD, do: presjekD };
    /* Tri različita broja radova: označeni kvačicom, oni koji ispunjavaju uvjete za bodovanje, i oni koji su stvarno priznati. */
    osnovno.broj_radova = { oznaceno: opis.filter(function (x) { return uVrednovanju(x.rad) && x.rad.ubrojen; }).length, ispunjava: uRadnom.length, priznato: uRadnom.filter(function (x) { return broji(zRadno, x.rad.oznaka); }).length };
    osnovno.provjereno = provjereno;
    osnovno.neocijenjeno = uvjeti.filter(function (u) { return u.neocijenjeno; }).map(function (u) { return u.naziv; });
    osnovno.uvjet = function (k) { return uvjeti.filter(function (u) { return u.kljuc === k; })[0] || null; };
    /* Radna tumačenja koja su u ovoj ocjeni stvarno primijenjena. Ispisuju se na zaslonu i u izvješću, uz izvor,
       da povjerenstvo vidi gdje aplikacija čita propis na jedan od mogućih načina. */
    var tumacenja = [];
    if (osnovno.tumacenje) tumacenja.push({ naziv: "Reizbor uz prijelazne kriterije", tekst: osnovno.tumacenje, izvor: rezim.reizbor_izvor || "" });
    if (og.urednik && og.urednik.tumacenje && radno.some(function (r) { return r.urednik; })) tumacenja.push({ naziv: "Urednička uloga", tekst: og.urednik.tumacenje, izvor: og.urednik.izvor || "" });
    if (og.zbornici && og.zbornici.tumacenje && radno.some(function (r) { return r.zbornik; })) tumacenja.push({ naziv: "Zbornici radova", tekst: og.zbornici.tumacenje, izvor: og.zbornici.izvor || "" });
    if (uDop.tumacenje) tumacenja.push({ naziv: "Posebni kriteriji", tekst: uDop.tumacenje, izvor: rezim.doprinosi.izvor || "" });
    osnovno.tumacenja = tumacenja;
    return osnovno;
  };

  /* Kojem razdoblju pripada zapis s datumom (npr. obrana rada pod mentorstvom): nakon posljednjeg izbora,
     do njega, nakon pokretanja postupka, ili bez datuma. Bez prethodnog izbora svi su zapisi u razdoblju. */
  M.razdobljeZapisa = function (datum, postupak, danas) {
    if (!M.jeDatum(datum)) return "bez_datuma";
    var izbor = M.djelatniIzbor(postupak), presjek = M.datumPresjeka(postupak, danas);
    if (izbor && datum <= izbor) return "prije";
    if (presjek && datum > presjek) return "poslije_presjeka";
    return "nakon";
  };

  /* ---------- Koji su putovi otvoreni ---------- */
  /* Prazno mjesto još nije odgovor „bez prethodnog izbora”. U područjima bez
     popisa polja dovoljan je odabir područja. */
  function samoPodrucje(sifra, pravila) {
    return pravila?.katalog_podrucja?.some(x => x.sifra === sifra && !x.polja?.length);
  }
  function nepotpunOdabir(od, pravila) {
    return !od.vrsta_mjesta || !od.sadasnje || !od.ciljno || !od.podrucje ||
      (!od.polje && !samoPodrucje(od.podrucje, pravila));
  }
  M.nepotpunPostupak = function (postupak, pravila) {
    return nepotpunOdabir(M.odgovoriIzPredmeta({ postupak }), pravila);
  };
  /* datum je dan prema kojem se provjerava prijelazno razdoblje: dan pokretanja postupka
     ako je upisan, inače dan uvida. Prije stupanja kriterija na snagu i nakon isteka 60 mjeseci
     prijelaznog puta nema. */
  M.pronadjiPutove = function (odgovori, pravila, datum) {
    var red = ["nema", "docent", "izvanredni", "redoviti", "trajni"];
    var iS = red.indexOf(odgovori.sadasnje), iC = red.indexOf(odgovori.ciljno);
    const nepotpun = nepotpunOdabir(odgovori, pravila);
    var putovi = [], napomene = [];
    var prijelaznoVrijedi = !datum || ((!pravila.vrijedi_od || datum >= pravila.vrijedi_od) && datum <= pravila.prijelazno_do);
    if (!nepotpun && odgovori.zaposlenik && iS >= 1 && iC === iS + 1) {
      putovi.push("visi_redovni");
      if (prijelaznoVrijedi) putovi.push("visi_prijelazni");
    }
    if (!nepotpun && odgovori.zaposlenik && iS >= 1 && iS <= 3) {
      putovi.push("reizbor");
      if (prijelaznoVrijedi && pravila.putovi.reizbor_prijelazni) putovi.push("reizbor_prijelazni");
    }
    if (!nepotpun && iC >= 1) {
      putovi.push("natjecaj");
      var np = pravila.putovi.natjecaj_prijelazni;
      if (np && prijelaznoVrijedi && (np.samo_ciljno || []).indexOf(odgovori.ciljno) >= 0) putovi.push("natjecaj_prijelazni");
    }
    /* vrijedi_za je oznaka puta ili popis oznaka. Bez nje stavka vrijedi uz svaki otvoreni put.
       Stavka bez oznake uvijek prikazuje se samo dok vrijede prijelazni kriteriji. */
    (pravila.nije_uneseno || []).forEach(function (n) {
      var za = n.vrijedi_za == null ? null : [].concat(n.vrijedi_za);
      var uzPut = za ? za.some(function (k) { return putovi.indexOf(k) >= 0; }) : putovi.length > 0;
      if (uzPut && (n.uvijek || prijelaznoVrijedi)) napomene.push(n);
    });
    var podrucje = pravila.katalog_podrucja.filter(function (x) { return x.sifra === odgovori.podrucje; })[0];
    var polje = podrucje && podrucje.polja ? podrucje.polja.filter(function (x) { return x.sifra === odgovori.polje; })[0] : null;
    var uneseno = !nepotpun && odgovori.vrsta_mjesta === "znanstveno-nastavno" && !!(podrucje && podrucje.uneseno && polje && polje.uneseno);
    return { putovi: putovi, pravila_unesena: uneseno, nepotpun, podrucje: podrucje || null, polje: polje || null, prijelazno_vrijedi: prijelaznoVrijedi, datum: datum || null, nije_uneseno: napomene };
  };
  M.odgovoriIzPredmeta = function (predmet) {
    var p = predmet.postupak;
    return { vrsta_mjesta: p.vrsta_mjesta, sadasnje: p.sadasnje, ciljno: p.ciljno, podrucje: p.podrucje_sifra, polje: p.polje_sifra, zaposlenik: !!p.zaposlenik };
  };

  /* ---------- Cijeli predmet ---------- */
  /* Jedan put je odabran (postupak.odabrani_put). Njega koriste svi zasloni, dopisi i izvješće.
     Ako odabrani put nije među otvorenima, ocjena to kaže i ništa ne zamjenjuje potiho. */
  M.ocijeniPredmet = function (predmet, pravila, danas) {
    var p = predmet.postupak;
    var referentni = M.jeDatum(p.datum_pokretanja) ? p.datum_pokretanja : (danas || null);
    var nadjeno = M.pronadjiPutove(M.odgovoriIzPredmeta(predmet), pravila, referentni);
    nadjeno.temelj_datuma = M.jeDatum(p.datum_pokretanja) ? "pokretanje" : "uvid";
    var putovi = nadjeno.pravila_unesena ? nadjeno.putovi.map(function (k) { return M.ocijeniPut(pravila.putovi[k], predmet, pravila, danas); }) : [];
    function put(k) { return putovi.filter(function (x) { return x.oznaka === k; })[0] || null; }
    var odabrani = put(p.odabrani_put);
    return { rokovi: M.rokovi(predmet, pravila, danas), putovi: putovi, nadjeno: nadjeno, put: put, odabrani: odabrani, odabrani_dostupan: !!odabrani, pravila_unesena: nadjeno.pravila_unesena };
  };

  /* ---------- Brza provjera ---------- */
  /* Tri odgovora (sadašnje mjesto, polje i datum posljednjeg izbora) daju putove, rokove i uvjete za sljedeće mjesto.
     Računa se na praznom predmetu, istim motorom kao i sve ostalo, pa su brojevi isti kao na zaslonima. */
  var SLJEDECE_MJESTO = { nema: "docent", docent: "izvanredni", izvanredni: "redoviti", redoviti: "trajni" };
  M.sljedeceMjesto = function (sadasnje) { return SLJEDECE_MJESTO[sadasnje] || null; };
  /* Postupak koji slijedi iz odgovora brze provjere. Pristupnik bez prethodnog izbora javlja se na natječaj,
     pa se natječaj uzima kao raspisan, da ocjena pokaže uvjete, a ne napomenu da natječaja nema. */
  M.postupakIzOdgovora = function (od) {
    const sad = Object.hasOwn(SLJEDECE_MJESTO, od.sadasnje) || od.sadasnje === "trajni" ? od.sadasnje : "";
    const prvi = sad === "nema", imaMjesto = !!sad && !prvi;
    return {
      vrsta_mjesta: od.vrsta_mjesta ?? (sad ? "znanstveno-nastavno" : ""), sadasnje: sad, ciljno: SLJEDECE_MJESTO[sad] || "",
      podrucje_sifra: od.podrucje == null ? "" : String(od.podrucje), polje_sifra: od.polje == null ? "" : String(od.polje),
      zaposlenik: imaMjesto, natjecaj_otvoren: prvi, udio_radnog_vremena: 1, odabrani_put: null,
      datum_posljednjeg_izbora: imaMjesto && M.jeDatum(od.datum_posljednjeg_izbora) ? od.datum_posljednjeg_izbora : null, datum_pokretanja: null, prethodni_izbori: []
    };
  };
  M.brzaProvjera = function (od, pravila, danas) {
    var predmet = {
      verzija: 2, id: "brza-provjera", revizija: 1, stanje_na_dan: danas || null, pristupnik: {}, postupak: M.postupakIzOdgovora(od || {}),
      raniji_bodovi: { a1: null, a2: null, a3: null, glavni_autor: null, stanje: "otvoreno", dopuna: null, napomena: "" },
      radovi: [], raniji_radovi: [], doprinosi: [], mentorstva: [], opci_uvjeti: {}, dopune: []
    };
    var o = M.ocijeniPredmet(predmet, pravila, danas || null);
    return {
      postupak: predmet.postupak, pravila_unesena: o.pravila_unesena, podrucje: o.nadjeno.podrucje, polje: o.nadjeno.polje,
      prijelazno_vrijedi: o.nadjeno.prijelazno_vrijedi, nije_uneseno: o.nadjeno.nije_uneseno, rokovi: o.rokovi,
      putovi: o.putovi.map(function (p) {
        return {
          oznaka: p.oznaka, redni: p.redni, naziv: p.naziv, izvor: p.izvor, rezim: p.rezim, vrsta: p.vrsta, provjereno: p.provjereno, neocijenjeno: p.neocijenjeno,
          uvjeti: p.uvjeti.map(function (u) { return { kljuc: u.kljuc, podrucje: u.podrucje, naziv: u.naziv, potrebno: u.potrebno, izvor: u.izvor }; })
        };
      })
    };
  };

  /* ---------- Što još nedostaje ---------- */
  /* Uvjeti jednog puta razvrstani po stanju. Otvoreni su oni koji nisu ispunjeni ili nemaju dokaz,
     za potvrdu su oni koji su ispunjeni na radnim tvrdnjama. Ništa se ne računa iznova. */
  M.stoNedostaje = function (put) {
    var uvjeti = (put && put.uvjeti) || [];
    function opis(u) { return { kljuc: u.kljuc, podrucje: u.podrucje, naziv: u.naziv, potrebno: u.potrebno, ostvareno: u.ostvareno, napomena: u.napomena || "", izvor: u.izvor || "", dopuna: u.dopuna || null, neocijenjeno: !!u.neocijenjeno }; }
    function sa(stanje) { return uvjeti.filter(function (u) { return u.stanje === stanje; }).map(opis); }
    var otvoreno = sa("otvoreno"), zaPotvrdu = sa("za_potvrdu");
    return { otvoreno: otvoreno, za_potvrdu: zaPotvrdu, dokumentirano: sa("dokumentirano").length, ukupno: uvjeti.length, ispunjeno: uvjeti.length > 0 && !otvoreno.length };
  };

  /* ---------- Rokovi za kalendar ---------- */
  /* Datoteka u obliku iCalendar (RFC 5545) s rokovima koje motor već računa. Uvozi se u bilo koji kalendar,
     pa podsjetnik ne traži ni poslužitelj ni račun. Ulaze samo dani koji tek dolaze. Isti ulaz daje isti tekst. */
  function icsTekst(t) { return String(t == null ? "" : t).replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
  function icsDan(iso) { return iso.replace(/-/g, ""); }
  /* Redak smije imati najviše 75 okteta. Dulji se prelama, a nastavak počinje razmakom. */
  function icsRedak(redak) {
    var out = [], dio = "", okteta = 0;
    for (var i = 0; i < redak.length; i++) {
      var kod = redak.codePointAt(i), znak = String.fromCodePoint(kod), n = kod < 0x80 ? 1 : (kod < 0x800 ? 2 : (kod < 0x10000 ? 3 : 4));
      if (kod > 0xFFFF) i += 1;
      if (okteta + n > 73) { out.push(dio); dio = " "; okteta = 1; }
      dio += znak; okteta += n;
    }
    out.push(dio);
    return out.join("\r\n");
  }
  M.kalendar = function (predmet, pravila, danas) {
    var r = M.rokovi(predmet, pravila, danas), po = predmet.postupak || {}, dogadjaji = [];
    var mjesto = (pravila.razine[po.sadasnje] || {}).naziv_genitiv || "";
    function dodaj(kljuc, datum, naslov, opis, podsjetnikDana) {
      if (!M.jeDatum(datum) || (M.jeDatum(danas) && datum < danas)) return;
      dogadjaji.push({ kljuc: kljuc, datum: datum, naslov: naslov, opis: opis, podsjetnik_dana: podsjetnikDana });
    }
    dodaj("najranije-pokretanje", r.najranije_pokretanje, "Najraniji dan za pokretanje postupka izbora", "Od ovog dana može se pokrenuti postupak izbora na više radno mjesto ili reizbora. Zakon, čl. 43. st. 2.", 14);
    dodaj("istek-izbora", r.istek, "Istek izbora na radno mjesto " + mjesto, "Postupak izbora na više radno mjesto pokreće se najkasnije do ovog dana. Datum potvrdite u kadrovskoj službi. Zakon, čl. 41. st. 1. i čl. 43. st. 2.", 90);
    dodaj("rok-za-dokaze", r.rok_za_dokaze, "Rok za dokaze i za izbor kriterija", "Rok teče od pokretanja postupka i traje " + pravila.rokovi.rok_za_dokaze_dana + " dana. Zakon, čl. 43. st. 5.", 3);
    dodaj("kraj-prijelaznih", r.prijelazno_do, "Posljednji dan za prijelazne kriterije", "Postupak pokrenut do ovog dana može se na zahtjev pristupnika voditi prema prijelaznim kriterijima. Kriteriji, čl. 98. st. 1.", 180);
    dodaj("rok-ugovor", predmet.zaposlenje?.rok, "Rok iz ugovora o radu", "Datum prema unosu korisnika. Provjerite ugovor i dodatke.", 14);
    dogadjaji.sort(function (a, b) { return a.datum < b.datum ? -1 : (a.datum > b.datum ? 1 : 0); });
    var zig = (M.jeDatum(danas) ? icsDan(danas) : "20260101") + "T000000Z";
    var redci = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Zvanje//Rokovi izbora//HR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:" + icsTekst("Zvanje, rokovi izbora")];
    dogadjaji.forEach(function (d) {
      redci.push("BEGIN:VEVENT", "UID:zvanje-" + d.kljuc + "-" + icsDan(d.datum) + "@zvanje", "DTSTAMP:" + zig,
        "DTSTART;VALUE=DATE:" + icsDan(d.datum), "DTEND;VALUE=DATE:" + icsDan(M.dodajDane(d.datum, 1)),
        "SUMMARY:" + icsTekst("Zvanje · " + d.naslov), "DESCRIPTION:" + icsTekst(d.opis + " Izračunato u aplikaciji Zvanje. Datum provjerite prema odluci o izboru."), "TRANSP:TRANSPARENT",
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsTekst(d.naslov), "TRIGGER:-P" + d.podsjetnik_dana + "D", "END:VALARM", "END:VEVENT");
    });
    redci.push("END:VCALENDAR");
    return { dogadjaji: dogadjaji, tekst: redci.map(icsRedak).join("\r\n") + "\r\n" };
  };

  /* ---------- Veze između dopuna i tvrdnji ---------- */
  /* Koje tvrdnje čekaju na pojedinu dopunu. Primitak isprave ne mijenja stanje tvrdnji,
     nego ih samo popisuje za pregled. */
  M.pogodjeneTvrdnje = function (predmet, oznaka) {
    var out = [];
    M.radoviZaVrednovanje(predmet).forEach(function (r) { if ((r.dopune || []).indexOf(oznaka) >= 0) out.push({ vrsta: "rad", oznaka: r.oznaka, naziv: r.kratki_naslov || r.naslov || "", stanje: r.stanje, zaslon: "radovi" }); });
    var rb = predmet.raniji_bodovi || {};
    if (rb.dopuna === oznaka) out.push({ vrsta: "raniji_bodovi", oznaka: "Raniji bodovi", naziv: "Bodovi priznati u prethodnim izborima", stanje: rb.stanje, zaslon: "radovi" });
    var o = predmet.opci_uvjeti || {}, nazivi = { doktorat: "Doktorat", upisnik: "Upisnik znanstvenika", nastava: "Nastava", anketa: "Vrednovanje nastave", croris: "CroRIS profil", dodatni_uvjeti: "Dodatni kriteriji ustanove", nastupno_predavanje: "Nastupno predavanje" };
    Object.keys(o).forEach(function (k) { if (o[k] && o[k].dopuna === oznaka) out.push({ vrsta: "opci", oznaka: nazivi[k] || k, naziv: nazivi[k] || k, stanje: o[k].stanje, zaslon: "opci" }); });
    (predmet.doprinosi || []).forEach(function (d) { if ((d.dopune || []).indexOf(oznaka) >= 0) out.push({ vrsta: "doprinos", oznaka: d.oznaka, naziv: d.naziv, stanje: d.stanje, zaslon: "doprinosi" }); });
    return out;
  };

  /* ---------- Je li predmet čitljiv ---------- */
  /* Vraća popis nedostataka. Prazan popis znači da ga motor može ocijeniti.
     Provjeravaju se i ugniježđeni zapisi: svaki rad, doprinos i dopuna mora biti zapis,
     stanja i skupine moraju biti iz poznatog popisa, brojevi konačni, a datumi ispravni.
     Ako su zadana i pravila, predmet se uz to probno ocijeni, pa se i greška u ocjeni vraća kao nedostatak. */
  var STANJA = ["dokumentirano", "za_potvrdu", "otvoreno"];
  var STATUSI_OBJAVE = ["objavljen", "prihvacen", "u_postupku"];
  M.provjeriPredmet = function (predmet, pravila, danas) {
    var n = [];
    function jeZapis(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
    function prazno(x) { return x == null || x === ""; }
    function broj(x) { return typeof x === "number" && isFinite(x); }
    function tekst(x) { return typeof x === "string"; }
    if (!jeZapis(predmet)) return ["Predmet nije čitljiv."];
    ["pristupnik", "postupak", "opci_uvjeti"].forEach(function (k) { if (!jeZapis(predmet[k])) n.push("Nedostaje dio " + k + "."); });
    ["radovi", "doprinosi", "dopune", "mentorstva", "raniji_radovi"].forEach(function (k) { if (!Array.isArray(predmet[k])) n.push("Nedostaje popis " + k + "."); });
    if (!jeZapis(predmet.raniji_bodovi)) n.push("Nedostaje dio raniji_bodovi.");
    const greskaRecenzija=recenzije.provjeri(predmet,M);
    if(greskaRecenzija)n.push(greskaRecenzija);
    if (n.length) return n;
    var p = predmet.postupak;
    /* I nedovršeni osobni predmet ima sva polja zapisa. Samo za njega su
       dopušteni izričito prazni odgovori, bez odabranog puta. */
    const uUnosu = predmet.vlastiti === true && p.nepotpun === true && prazno(p.odabrani_put);
    ["vrsta_mjesta", "sadasnje", "ciljno", "podrucje_sifra", "polje_sifra"].forEach(function (k) {
      if (p[k] === "" && (uUnosu || (k === "polje_sifra" && samoPodrucje(p.podrucje_sifra, pravila)))) return;
      if (!p[k] || !tekst(p[k])) n.push("U postupku nedostaje " + k + ".");
    });
    if (!prazno(p.datum_posljednjeg_izbora) && !M.jeDatum(p.datum_posljednjeg_izbora)) n.push("Datum posljednjeg izbora nije ispravan.");
    if (!prazno(p.datum_znanstvenog_izbora) && !M.jeDatum(p.datum_znanstvenog_izbora)) n.push("Datum izbora u znanstveno zvanje nije ispravan.");
    if (!prazno(p.datum_pokretanja) && !M.jeDatum(p.datum_pokretanja)) n.push("Datum pokretanja postupka nije ispravan.");
    if (!prazno(p.sacuvani_datum_izbora) && !M.jeDatum(p.sacuvani_datum_izbora)) n.push("Sačuvani datum posljednjeg izbora nije ispravan.");
    if (!prazno(p.udio_radnog_vremena) && !(broj(p.udio_radnog_vremena) && p.udio_radnog_vremena > 0 && p.udio_radnog_vremena <= 1)) n.push("Udio radnog vremena mora biti broj veći od 0, a najviše 1.");
    if (!prazno(p.odabrani_put) && !tekst(p.odabrani_put)) n.push("Odabrani put nije ispravno zapisan.");
    if (!Array.isArray(p.prethodni_izbori)) n.push("U postupku nedostaje popis prethodnih izbora.");
    else p.prethodni_izbori.forEach(function (x, i) {
      if (!jeZapis(x)) n.push("Prethodni izbor na mjestu " + (i + 1) + " nije zapis.");
      else if (!prazno(x.datum) && !M.jeDatum(x.datum)) n.push("Prethodni izbor na mjestu " + (i + 1) + " nema ispravan datum.");
    });
    if (!predmet.pristupnik.ime || !tekst(predmet.pristupnik.ime)) n.push("Nedostaje ime pristupnika.");
    ["titula", "ustanova", "ustanova_genitiv", "jedinica", "podrucje", "polje", "mjesto", "croris"].forEach(function (k) { if (predmet.pristupnik[k] != null && !tekst(predmet.pristupnik[k])) n.push("Podatak o pristupniku " + k + " mora biti tekst."); });
    if (!prazno(predmet.stanje_na_dan) && !M.jeDatum(predmet.stanje_na_dan)) n.push("Datum stanja predmeta nije ispravan.");
    if (predmet.id != null && !tekst(predmet.id)) n.push("Oznaka predmeta mora biti tekst.");
    if (predmet.revizija != null && !tekst(predmet.revizija) && !broj(predmet.revizija)) n.push("Revizija predmeta mora biti broj ili tekst.");
    if (predmet.revizija_opis != null && !tekst(predmet.revizija_opis)) n.push("Opis revizije mora biti tekst.");

    function popisZapisa(lista, naziv, provjeri) {
      lista.forEach(function (x, i) {
        if (!jeZapis(x)) { n.push(naziv + " na mjestu " + (i + 1) + " nije zapis."); return; }
        if (provjeri) provjeri(x, i, naziv + " " + (tekst(x.oznaka) && x.oznaka ? x.oznaka : "na mjestu " + (i + 1)));
      });
    }
    /* Stanje smije izostati, ali upisano mora biti jedno od tri poznata. */
    function stanjeIli(x, tko) { if (!prazno(x.stanje) && STANJA.indexOf(x.stanje) < 0) n.push(tko + " nema ispravno stanje."); }
    function popisTeksta(v, tko, sto) { if (v != null && !(Array.isArray(v) && v.every(tekst))) n.push(tko + ": " + sto + " mora biti popis tekstova."); }
    /* Isti par izvora i potvrde mora ostati uz isti uvjet i nakon povrata arhive.
       Prve potvrde doprinosa nisu imale polje podrucje. Izvor koji je korisnik
       priložio prije potvrđivanja nema povratnu vezu i ostaje samostalan prilog. */
    var otisciPriloga = new Map();
    function valjanPrilog(a) {
      if (!tekst(a.prilog) || !/^[\w-]{1,100}$/.test(a.prilog) || !tekst(a.sha256) || !/^[a-f0-9]{64}$/.test(a.sha256)) return false;
      if (otisciPriloga.has(a.prilog) && otisciPriloga.get(a.prilog) !== a.sha256) return false;
      otisciPriloga.set(a.prilog, a.sha256);
      return true;
    }
    function popisDokaza(v, tko, podrucje, oznaka, rezim) {
      if (v == null) return;
      if (!(Array.isArray(v) && v.every(jeZapis))) { n.push(tko + ": dokazi moraju biti popis zapisa."); return; }
      var poId = new Map();
      v.forEach(function (d) {
        ["id", "naziv", "url", "datoteka"].forEach(function (k) { if (d[k] != null && !tekst(d[k])) n.push(tko + ": polje " + k + " u dokazu mora biti tekst."); });
        if (tekst(d.id) && d.id) {
          if (poId.has(d.id)) n.push(tko + ": dva dokaza imaju isti identifikator.");
          poId.set(d.id, d);
        }
      });
      v.forEach(function (a) {
        var z = a.potvrda;
        if (a.izvor_potvrde != null && (!a.id || z != null || poId.get(a.izvor_potvrde)?.potvrda?.izvor_id !== a.id))
          n.push(tko + " nema odgovarajuću potvrdu autora za spremljeni izvor.");
        if (z == null) return;
        var x = poId.get(z.izvor_id);
        if (!jeZapis(z) || z.verzija !== 1 || z.potvrdjeno !== true || (z.podrucje ?? "doprinos") !== podrucje ||
            z.oznaka !== oznaka || !["redovni", "prijelazni"].includes(z.rezim) || (rezim && z.rezim !== rezim) ||
            typeof z.potpun !== "boolean" || !tekst(z.isjecak) || !z.isjecak.trim() || !tekst(z.obrazlozenje) || !z.obrazlozenje.trim() ||
            !["web", "pdf", "datoteka", "tekst"].includes(z.vrsta) || !tekst(z.naslov) || !tekst(z.url) ||
            !tekst(z.dohvaceno) || !tekst(z.potvrdjeno_u) || !a.id || !valjanPrilog(a) ||
            a.vrsta !== "application/pdf" || !tekst(a.naziv) || !/\.pdf$/i.test(a.naziv) ||
            !x || x.potvrda != null || !valjanPrilog(x) || x.prilog === a.prilog || x.sha256 !== z.sha256 ||
            (x.izvor_potvrde != null && x.izvor_potvrde !== a.id)) {
          n.push(tko + " nema valjanu vezu između izvora i potvrde autora.");
        }
      });
    }
    /* Oznaka da tvrdnju treba ponovno provjeriti jer je potvrđena za drugo razdoblje (sučelje je upisuje pri promjeni datuma izbora). */
    function provjeraRazdoblja(x, tko) {
      var z = x.razdoblje_provjera;
      if (z == null) return;
      if (!jeZapis(z)) { n.push(tko + ": oznaka provjere razdoblja mora biti zapis."); return; }
      if (!prazno(z.potvrdjeno_za) && !M.jeDatum(z.potvrdjeno_za)) n.push(tko + ": datum u oznaci provjere razdoblja nije ispravan.");
      if (!prazno(z.stanje_prije) && STANJA.indexOf(z.stanje_prije) < 0) n.push(tko + ": stanje u oznaci provjere razdoblja nije ispravno.");
    }

    var oznake = {};
    popisZapisa(predmet.radovi, "Rad", function (r, i, tko) {
      if (!r.oznaka || !tekst(r.oznaka)) n.push("Rad na mjestu " + (i + 1) + " nema oznaku.");
      else if (oznake[r.oznaka]) n.push("Oznaka rada " + r.oznaka + " pojavljuje se dvaput.");
      else oznake[r.oznaka] = 1;
      if ("izvan_vrednovanja" in r && typeof r.izvan_vrednovanja !== "boolean") n.push(tko + " ima neispravnu oznaku izdvajanja iz vrednovanja.");
      if (!prazno(r.skupina) && SKUPINE.indexOf(r.skupina) < 0) n.push(tko + " ima nepoznatu skupinu.");
      if (!prazno(r.kvartil) && ["Q1", "Q2", "Q3", "Q4"].indexOf(r.kvartil) < 0) n.push(tko + " ima nepoznat kvartil.");
      if (!prazno(r.objava_ne_prije) && !M.jeDatum(r.objava_ne_prije)) n.push(tko + ": donja granica datuma objave nije ispravna.");
      if (r.bodovni_limit != null && !(broj(r.bodovni_limit) && r.bodovni_limit >= 0)) n.push(tko + ": ograničenje bodova mora biti nenegativan broj.");
      if (r.bodovni_limit_razlog != null && !tekst(r.bodovni_limit_razlog)) n.push(tko + ": razlog ograničenja bodova mora biti tekst.");
      stanjeIli(r, tko);
      if (!prazno(r.status_objave) && STATUSI_OBJAVE.indexOf(r.status_objave) < 0) n.push(tko + " ima nepoznat status objave.");
      if (!prazno(r.vrsta) && !tekst(r.vrsta)) n.push(tko + " ima neispravnu vrstu rada.");
      if (!prazno(r.broj_autora) && !(broj(+r.broj_autora) && +r.broj_autora >= 1)) n.push(tko + ": broj autora mora biti broj od 1 naviše.");
      if (!prazno(r.godina) && !(broj(+r.godina) && +r.godina >= 1900 && +r.godina <= 2100)) n.push(tko + ": godina nije ispravna.");
      ["datum_objave", "datum_prihvata"].forEach(function (k) { if (!prazno(r[k]) && !M.jeDatum(r[k])) n.push(tko + ": " + (k === "datum_objave" ? "datum objave" : "datum prihvata") + " nije ispravan."); });
      ["naslov", "kratki_naslov", "casopis", "izdanje"].forEach(function (k) { if (r[k] != null && !tekst(r[k])) n.push(tko + ": polje " + k + " mora biti tekst."); });
      popisTeksta(r.autori, tko, "autori"); popisTeksta(r.dopune, tko, "dopune"); popisDokaza(r.dokazi, tko);
      if (r.pitanja != null && !(Array.isArray(r.pitanja) && r.pitanja.every(jeZapis))) n.push(tko + ": pitanja moraju biti popis zapisa.");
      if (r.prikaz != null && !jeZapis(r.prikaz)) n.push(tko + ": prikaz mora biti zapis.");
      if (r.tekst_rada != null) {
        const valjanOtisak=v=>tekst(v) && /^[a-f0-9]{16}:\d{1,10}$/.test(v);
        if(!jeZapis(r.tekst_rada) || Object.entries(r.tekst_rada).some(([k,x])=>
          !["obrazlozenje","doprinos_polju"].includes(k) || !jeZapis(x) ||
          (x.potvrda!==undefined && !valjanOtisak(x.potvrda)) ||
          (x.nacrt!==undefined && (!tekst(x.nacrt) || x.nacrt.length>16000 || !valjanOtisak(x.za)))))
          n.push(tko + ": provjerite nacrt i potvrdu teksta o radu.");
      }
    });
    popisZapisa(predmet.doprinosi, "Doprinos", function (d, i, tko) {
      if (!d.oznaka || !tekst(d.oznaka)) n.push("Doprinos na mjestu " + (i + 1) + " nema oznaku.");
      if (!d.rezim || !tekst(d.rezim)) n.push(tko + " nema upisane kriterije (rezim).");
      if (d.nakon_izbora != null && typeof d.nakon_izbora !== "boolean") n.push(tko + " nema ispravnu oznaku razdoblja nakon izbora.");
      if (!prazno(d.skupina) && !tekst(d.skupina)) n.push(tko + " ima neispravnu skupinu.");
      stanjeIli(d, tko, true); popisTeksta(d.dopune, tko, "dopune"); provjeraRazdoblja(d, tko);
      popisDokaza(d.dokazi, tko, "doprinos", d.oznaka, d.rezim);
    });
    popisZapisa(predmet.dopune, "Dopuna", function (d, i, tko) {
      if (!d.oznaka || !tekst(d.oznaka)) n.push("Dopuna na mjestu " + (i + 1) + " nema oznaku.");
      stanjeIli(d, tko, true);
    });
    popisZapisa(predmet.mentorstva, "Mentorstvo", function (m, i, tko) {
      if (m.izvan_a1 != null && typeof m.izvan_a1 !== "boolean") n.push(tko + " nema ispravnu oznaku izdvajanja iz A1.");
      if (!prazno(m.datum) && !M.jeDatum(m.datum)) n.push("Mentorstvo na mjestu " + (i + 1) + " nema ispravan datum obrane.");
      popisDokaza(m.dokazi, tko, "mentorstvo", "mentorstvo");
    });
    popisZapisa(predmet.raniji_radovi, "Raniji rad", function (r, i, tko) {
      if (r.ubrojen != null && typeof r.ubrojen !== "boolean") n.push(tko + ": oznaka uključivanja u zbroj mora biti logička vrijednost.");
      if (r.ubrojen !== true) return;
      if (!tekst(r.oznaka) || !r.oznaka.trim()) n.push(tko + ": za preuzeti rad treba navesti oznaku.");
      if (SKUPINE.indexOf(r.skupina) < 0) n.push(tko + ": za preuzeti rad treba navesti skupinu.");
      if (r.bodovi !== null && (!broj(r.bodovi) || r.bodovi < 0))
        n.push(tko + ": upišite nenegativan broj bodova ili ostavite polje prazno.");
      if (r.oznaka && oznake[r.oznaka]) n.push(tko + ": oznaka već postoji u obračunu.");
      if (r.oznaka) oznake[r.oznaka] = 1;
    });
    if (predmet.horizontalni != null) {
      if (!Array.isArray(predmet.horizontalni)) n.push("Horizontalni kriteriji moraju biti popis.");
      else popisZapisa(predmet.horizontalni, "Horizontalni kriterij", function (h, i, tko) {
        if (!h.oznaka || !tekst(h.oznaka)) n.push("Horizontalni kriterij na mjestu " + (i + 1) + " nema oznaku.");
        stanjeIli(h, tko, true);
        popisDokaza(h.dokazi, tko, "horizontalni", h.oznaka, "redovni");
      });
    }
    var rb = predmet.raniji_bodovi;
    if (!prazno(rb.datum_izbora) && !M.jeDatum(rb.datum_izbora)) n.push("Datum ranijeg obračuna nije ispravan.");
    ["a1", "a2", "a3", "glavni_autor"].forEach(function (k) { if (!prazno(rb[k]) && !broj(rb[k])) n.push("Raniji bodovi: " + k + " mora biti broj."); });
    stanjeIli(rb, "Zapis ranijih bodova", false);
    Object.keys(predmet.opci_uvjeti).forEach(function (k) {
      var u = predmet.opci_uvjeti[k];
      if (u == null) return;
      if (!jeZapis(u)) { n.push("Opći uvjet " + k + " nije zapis."); return; }
      stanjeIli(u, "Opći uvjet " + k, false); popisDokaza(u.dokazi, "Opći uvjet " + k, "opci", k); provjeraRazdoblja(u, "Opći uvjet " + k);
      ["normi_kumulativno", "normi_nakon_izbora"].forEach(function (b) { if (!prazno(u[b]) && !broj(u[b])) n.push("Opći uvjet " + k + ": " + b + " mora biti broj."); });
    });
    if (n.length || !pravila) return n;
    try { M.ocijeniPredmet(predmet, pravila, danas || null); }
    catch (err) { n.push("Predmet se ne može ocijeniti. " + (err && err.message ? err.message : "")); }
    return n;
  };

  if (typeof module !== "undefined" && module.exports) { module.exports = M; }
  else { root.ZVANJE = root.ZVANJE || {}; root.ZVANJE.motor = M; }
})(typeof window !== "undefined" ? window : globalThis);
