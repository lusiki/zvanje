/*
  IZVJEŠĆE · slaže nacrt izvješća stručnog povjerenstva u Wordu (.docx)
  ----------------------------------------------------------------------------
  Sve što piše u izvješću dolazi iz predmeta i iz ocjene motora. Polja koja
  pripadaju nadležnim tijelima (mišljenje, odluke, potpisi) ostaju prazna.
  Pisma: Century Gothic za naslove i oznake, Cambria za tekst. Oba dolaze s Wordom.
*/
(function (root) {
  var uCvoru = typeof module !== "undefined" && module.exports;
  /* U pregledniku knjižnicu učita Zvanje.html. U provjerama se čita ista priložena datoteka. */
  function ucitajDocx() { return new Function(require("fs").readFileSync(require("path").join(__dirname, "docx.min.js"), "utf8") + "\nreturn docx;")(); }
  var docx = uCvoru ? ucitajDocx() : root.docx;
  if (!docx) return;                                   // knjižnica se nije učitala, sučelje to javlja korisniku
  var M = uCvoru ? require("./motor.js") : root.ZVANJE.motor;
  var tekstRada = uCvoru ? require("./tekst-rada.js") : root.ZVANJE.tekstRada;
  var propisi = uCvoru ? require("./propisi.js") : root.ZVANJE.propisi;
  var dokazIzvoz = uCvoru ? require("./dokaz-izvoz.js") : root.ZVANJE.dokazIzvoz;
  var U = uCvoru ? require("./uputnice.js") : root.ZVANJE.uputnice;
  var D = docx;

  var SANS = "Century Gothic", SERIF = "Cambria";
  var TINTA = "151515", SIVA = "4B4B48", LINIJA = "BEBDB6";
  var SIRINA = 9070;                                   // A4 s marginama 2,5 cm, u twipovima
  var MJESECI = ["siječanj", "veljača", "ožujak", "travanj", "svibanj", "lipanj", "srpanj", "kolovoz", "rujan", "listopad", "studeni", "prosinac"];
  var STANJE = { dokumentirano: "dokumentirano", za_potvrdu: "za potvrdu", otvoreno: "otvoreno", nije_primjenjivo: "nije primjenjivo" };

  /* ---------- Gradivni elementi ---------- */
  function R(tekst, o) {
    o = o || {};
    return new D.TextRun({ text: String(tekst == null ? "" : tekst), font: o.font || SERIF, size: o.size || 22, bold: !!o.bold, italics: !!o.italics, color: o.color || TINTA, allCaps: !!o.caps, characterSpacing: o.razmak || undefined, underline: o.podcrtano ? {} : undefined });
  }
  function P(sadrzaj, o) {
    o = o || {};
    var djeca = (Array.isArray(sadrzaj) ? sadrzaj : [sadrzaj]).map(function (x) { return typeof x === "string" ? R(x, o) : x; });
    return new D.Paragraph({ children: djeca, heading: o.heading, alignment: o.poravnanje, keepNext: !!o.keepNext, pageBreakBefore: !!o.novaStranica,
      spacing: { before: o.prije == null ? 0 : o.prije, after: o.poslije == null ? 120 : o.poslije, line: o.prored || 288, lineRule: D.LineRuleType.AUTO }, border: o.border, tabStops: o.tabStops });
  }
  function oznaka(tekst, o) { o = o || {}; return P([R(tekst, { font: SANS, size: 16, caps: true, razmak: 24, color: SIVA })], { poslije: o.poslije == null ? 80 : o.poslije, prije: o.prije || 0, keepNext: true }); }
  /* Dok se slaže pregled nacrta, ovdje se skupljaju naslovi odjeljaka. Inače je prazno i ništa se ne bilježi. */
  var kazalo = null;
  function H1(tekst, nova) { if (kazalo) kazalo.push({ razina: 1, naslov: tekst }); return P([R(tekst, { font: SANS, size: 36 })], { heading: D.HeadingLevel.HEADING_1, prije: nova ? 0 : 480, poslije: 240, keepNext: true, novaStranica: !!nova, prored: 264 }); }
  function H2(tekst, nova) { if (kazalo) kazalo.push({ razina: 2, naslov: tekst }); return P([R(tekst, { font: SANS, size: 26 })], { heading: D.HeadingLevel.HEADING_2, prije: nova ? 0 : 360, poslije: 160, keepNext: true, novaStranica: !!nova }); }
  function H3(tekst, nova, mapa, rad) {
    const run=R(tekst, { font: SANS, size: 22, bold: true });
    return P([rad?U.cilj(D,mapa,rad,run):run], { heading: D.HeadingLevel.HEADING_3, prije: nova ? 0 : 280, poslije: 120, keepNext: true, novaStranica: !!nova });
  }
  function kraj(t) { return String(t || "").replace(/[.\s]+$/, "") + "."; }
  function prazno(visina) { return new D.Paragraph({ children: [], spacing: { before: 0, after: visina || 0 } }); }
  function rezervirano(tekst) { return P([R("[" + tekst + "]", { italics: true, color: SIVA })]); }
  function veza(tekst, url) { return new D.ExternalHyperlink({ link: url, children: [new D.TextRun({ text: tekst, font: SERIF, size: 20, color: "1D4E9E", underline: {} })] }); }

  var BEZ = { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" };
  function obrubi(jaka) {
    return { top: { style: D.BorderStyle.SINGLE, size: jaka === false ? 4 : 12, color: jaka === false ? LINIJA : TINTA }, bottom: { style: D.BorderStyle.SINGLE, size: jaka === false ? 4 : 12, color: jaka === false ? LINIJA : TINTA },
      left: BEZ, right: BEZ, insideHorizontal: { style: D.BorderStyle.SINGLE, size: 4, color: LINIJA }, insideVertical: BEZ };
  }
  function celija(sadrzaj, sirina, o) {
    o = o || {};
    var djeca = (Array.isArray(sadrzaj) ? sadrzaj : [sadrzaj]).map(function (x) {
      if (typeof x !== "string") return x;
      return P([R(x, { font: o.sans ? SANS : SERIF, size: o.size || (o.sans ? 18 : 20), bold: !!o.bold, color: o.color })], { poslije: 0, prored: 264, poravnanje: o.desno ? D.AlignmentType.RIGHT : undefined });
    });
    return new D.TableCell({ width: { size: sirina, type: D.WidthType.DXA }, margins: { top: 70, bottom: 70, left: 0, right: 140 }, children: djeca, verticalAlign: D.VerticalAlign.TOP,
      borders: o.gornjaCrta ? { top: { style: D.BorderStyle.SINGLE, size: 8, color: TINTA } } : undefined });
  }
  function tablica(sirine, redovi, o) {
    o = o || {};
    return new D.Table({ width: { size: SIRINA, type: D.WidthType.DXA }, columnWidths: sirine, layout: D.TableLayoutType.FIXED, borders: obrubi(o.jaka), rows: redovi });
  }
  function zaglavljeReda(nazivi, sirine, desni) {
    return new D.TableRow({ tableHeader: true, children: nazivi.map(function (n, i) {
      return new D.TableCell({ width: { size: sirine[i], type: D.WidthType.DXA }, margins: { top: 80, bottom: 80, left: 0, right: 140 },
        borders: { bottom: { style: D.BorderStyle.SINGLE, size: 8, color: TINTA } },
        children: [P([R(n, { font: SANS, size: 15, caps: true, razmak: 20, color: SIVA })], { poslije: 0, poravnanje: desni && desni.indexOf(i) >= 0 ? D.AlignmentType.RIGHT : undefined })] });
    }) });
  }
  function red(vrijednosti, sirine, o) {
    o = o || {};
    return new D.TableRow({ cantSplit: true, children: vrijednosti.map(function (v, i) {
      return celija(v, sirine[i], { sans: o.sans && o.sans.indexOf(i) >= 0, desno: o.desno && o.desno.indexOf(i) >= 0, bold: o.bold, gornjaCrta: o.gornjaCrta });
    }) });
  }
  /* Tablica polje i vrijednost, kakvu traže smjernice matičnog odbora za svaki rad. */
  function poljaTablica(parovi) {
    var s = [2500, SIRINA - 2500];
    return tablica(s, parovi.map(function (p) {
      return new D.TableRow({ cantSplit: true, children: [celija(p[0], s[0], { sans: true, bold: true }), celija(p[1], s[1])] });
    }));
  }
  function tekstStanja(u) { return STANJE[u.stanje] || u.stanje; }

  /* ---------- Dijelovi izvješća ---------- */
  /* Izvješće ne računa ništa. Put, bodove po radu i stanja uzima iz ocjene motora (p),
     pa se tekst, tablice i prilozi ne mogu razići sa zaslonom. */
  var POSTUPAK = {
    izbor: { naslov: "Izbor na", opis: "Izbor zaposlenog nastavnika na više radno mjesto" },
    reizbor: { naslov: "Reizbor na", opis: "Reizbor zaposlenog nastavnika na postojeće radno mjesto" },
    natjecaj: { naslov: "Izbor na", opis: "Izbor na slobodno radno mjesto na temelju javnog natječaja" }
  };
  var NAZIV_OGRANICENJA = { isti_casopis: "isti časopis", urednik: "urednička uloga", zbornici: "zbornici radova", prihvaceni: "radovi prihvaćeni za objavu", isti_svezak: "isti svezak", nije_objavljeno: "knjiga nije objavljena" };
  var VRSTA_RADA = { clanak: "Znanstveni rad", poglavlje: "Poglavlje u knjizi", knjiga: "Knjiga", radni_rad: "Radna inačica" };
  var STATUS_OBJAVE = { objavljen: "Objavljen", prihvacen: "Prihvaćen za objavu, priznaje se na temelju potvrde uredništva", u_postupku: "U postupku objave, još nije prihvaćen" };
  /* Oblik oslovljavanja iz podataka o pristupniku. Bez odabira ostaje opći oblik. Postavlja se na ulazu u izradu dokumenta. */
  function oblik(pr) {
    var z = ["ž", "z", "f", "female", "ženski"].indexOf(String(pr && pr.spol || "").trim().toLowerCase()) >= 0;
    return { gen: z ? "pristupnice" : "pristupnika", nom: z ? "pristupnica" : "pristupnik", Nom: z ? "Pristupnica" : "Pristupnik",
      urednik: z ? "bila urednica ili članica" : "bio urednik ili član", clan: z ? "članica" : "član" };
  }
  var OBLIK = oblik(null);
  function mjesto(predmet, pravila, p) { return pravila.razine[p.vrsta === "reizbor" ? predmet.postupak.sadasnje : predmet.postupak.ciljno]; }
  function bezTocke(t) { return String(t || "").replace(/\.$/, ""); }
  function razvrstavanje(r) { return (r.skupina || "") + "|" + (r.skupina === "a1" ? (r.kvartil || "Q4") : ""); }
  function citljivo(kljuc) { var d = String(kljuc || "|").split("|"); return d[0] ? d[0] + (d[1] ? " " + d[1] : "") : "bez skupine"; }
  function hrSad() { var d = new Date(); return d.getDate() + ". " + (d.getMonth() + 1) + ". " + d.getFullYear() + "."; }

  function naslovnica(predmet, pravila, p) {
    var pr = predmet.pristupnik, m = mjesto(predmet, pravila, p), rezim = pravila.rezimi[p.rezim];
    var d = new Date();
    return [
      P([R(pr.ustanova, { font: SANS, size: 18, caps: true, razmak: 30 }), new D.TextRun({ text: "\tNacrt", font: SANS, size: 18, allCaps: true, characterSpacing: 30, color: SIVA })],
        { tabStops: [{ type: D.TabStopType.RIGHT, position: SIRINA }], poslije: 0, border: { bottom: { style: D.BorderStyle.SINGLE, size: 12, color: TINTA, space: 8 } } }),
      prazno(2600),
      oznaka("Izvješće stručnog povjerenstva", { poslije: 240 }),
      P([R(POSTUPAK[p.vrsta].naslov + " " + predmet.postupak.vrsta_mjesta + " radno mjesto " + m.naziv_genitiv, { font: SANS, size: 56 })], { poslije: 400, prored: 252 }),
      new D.Table({ width: { size: 1440, type: D.WidthType.DXA }, columnWidths: [1440], layout: D.TableLayoutType.FIXED, borders: { top: BEZ, bottom: BEZ, left: BEZ, right: BEZ, insideHorizontal: BEZ, insideVertical: BEZ },
        rows: [new D.TableRow({ height: { value: 120, rule: D.HeightRule.EXACT }, children: [new D.TableCell({ width: { size: 1440, type: D.WidthType.DXA }, shading: { type: D.ShadingType.CLEAR, fill: TINTA, color: "auto" }, children: [new D.Paragraph({ children: [], spacing: { after: 0, line: 120, lineRule: D.LineRuleType.EXACT } })] })] })] }),
      prazno(400),
      oznaka(OBLIK.Nom, { poslije: 120 }),
      P([R([pr.titula, pr.ime].filter(Boolean).join(" "), { size: 44 })], { poslije: 120, prored: 264 }),
      P([R("Znanstveno područje " + pr.podrucje.replace("društvene znanosti", "društvenih znanosti") + ", polje " + pr.polje, { size: 26, color: SIVA })], { poslije: 320 }),
      oznaka("Postupak i kriteriji", { poslije: 100 }),
      P([R(POSTUPAK[p.vrsta].opis + ". " + rezim.naziv + ".", { size: 24 })], { poslije: 0 }),
      prazno(1700),
      P([new D.TextRun({ text: "● ", font: "Segoe UI Symbol", size: 48, color: "1D4E9E" }), new D.TextRun({ text: "■ ", font: "Segoe UI Symbol", size: 48, color: "C4331C" }), new D.TextRun({ text: "▲", font: "Segoe UI Symbol", size: 48, color: "E2A400" })],
        { poslije: 160, border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: TINTA, space: 12 } } }),
      P([R("Nacrt za pripremu postupka. Polja za odluke, datume i potpise ispunjavaju nadležna tijela.", { size: 20, color: SIVA })], { prije: 140, poslije: 60 }),
      P([new D.TextRun({ text: (pr.mjesto ? pr.mjesto + ", " : "") + MJESECI[d.getMonth()] + " " + d.getFullYear() + ".", font: SANS, size: 20 })], { poslije: 0 })
    ];
  }

  // Datum unesen na Početku vrijedi i kad korisnik još nije dodao zapis odluke.
  function izboriZaPrikaz(po) {
    if (po.sadasnje === "nema") return ["U predmetu je označen prvi izbor na radno mjesto."];
    var izbori = M.aktivniIzbori(po), datum = M.djelatniIzbor(po);
    var retci = izbori.map(function (x) { return kraj([M.hrDatum(x.datum), x.opis].filter(Boolean).join(" ")); });
    if (!datum) retci.push("Datum posljednjeg izbora na radno mjesto još nije upisan.");
    else if (!izbori.some(function (x) { return x.datum === datum; }))
      retci.push("Posljednji izbor na radno mjesto prema unosu · " + M.hrDatum(datum));
    return retci;
  }

  /* Retci tablice Podaci o predmetu, kao parovi naziva i vrijednosti. Isti parovi idu u Word i u pregled nacrta na zaslonu. */
  function podaciRedovi(predmet, ocjena, pravila, p, meta) {
    var pr = predmet.pristupnik, po = predmet.postupak, m = mjesto(predmet, pravila, p), rok = ocjena.rokovi;
    var prijelazni = p.rezim === "prijelazni";
    var odbor = predmet.odbor || {};
    var redovi = [
      ["Ime i prezime " + OBLIK.gen, pr.ime],
      ["Postupak koji se provodi", POSTUPAK[p.vrsta].opis + ". " + bezTocke(p.izvor) + "."],
      ["Vrsta i razina radnog mjesta", "Znanstveno-nastavno radno mjesto " + m.naziv_genitiv],
      ["Znanstveno područje i polje", pr.podrucje + ", polje " + pr.polje],
      ["Ustanova koja provodi izbor", [pr.ustanova, pr.jedinica].filter(Boolean).join(", ") || "[Ustanova]"],
      ["Kriteriji koji se primjenjuju", prijelazni ? "Nacionalni sveučilišni, znanstveni i umjetnički kriteriji (NN 42/26), na zahtjev " + OBLIK.gen + " prema čl. 98. st. 1. primjenjuju se Prilog I. i Prilog II." : "Nacionalni sveučilišni, znanstveni i umjetnički kriteriji (NN 42/26), redovne odredbe dijela drugog."]
    ];
    if (p.vrsta === "izbor") redovi.push(["Datum zahtjeva", odbor.datumZahtjeva || "Provjeriti datum i dokaz zaprimanja zahtjeva."]);
    if (p.vrsta === "natjecaj") redovi.push(["Javni natječaj", po.natjecaj_otvoren ? "Podaci o objavi natječaja upisuju se prema Narodnim novinama i mrežnim stranicama ustanove." : "U predmetu nije zabilježen raspisan natječaj. Izvješće prikazuje ispunjavanje kriterija za slučaj da se natječaj raspiše."]);
    redovi.push(["Datum pokretanja postupka i imenovanja povjerenstva", rok.pokretanje
      ? M.hrDatum(rok.pokretanje) + " Postignuća se utvrđuju do tog dana, a rok za dokaze istječe " + M.hrDatum(rok.rok_za_dokaze) + (rok.upozorenja.length ? " Upozorenje: " + rok.upozorenja.join(" ") : "")
      : "Upisuje se prema odluci nadležnog tijela." + (p.vrsta !== "natjecaj" && rok.najranije_pokretanje ? " Najraniji mogući datum je " + M.hrDatum(rok.najranije_pokretanje) : "")]);
    redovi.push(["Prethodni izbori", izboriZaPrikaz(po).join(" ")]);
    if(odbor.pocetakRada)redovi.push(["Početak rada",odbor.pocetakRada]);
    if(predmet.zaposlenje)redovi.push(...(uCvoru?require("./zaposlenje.js"):root.ZVANJE.zaposlenje).opis(predmet));
    if (rok.istek && !p.bez_prethodnog) redovi.push(["Istek sadašnjeg izbora", M.hrDatum(rok.istek) + " Datum potvrđuje kadrovska služba."]);
    redovi.push(["Stručno povjerenstvo", [1, 2, 3].map(function (i) {
      return [odbor["clan" + i] || "[Ime i zvanje]", odbor["ustanova" + i]].filter(Boolean).join(", ");
    }).join(" · ")]);
    redovi.push(["Inačica predmeta", "Revizija " + (predmet.revizija == null ? "bez oznake" : predmet.revizija) + ", stanje na dan " + M.hrDatum(predmet.stanje_na_dan) + (meta && meta.izmjena ? " Uključeno je " + meta.izmjena + " izmjena unesenih u aplikaciji, koje još nisu u datoteci predmeta." : "") + " Nacrt izrađen " + hrSad() + (meta && meta.otisak ? " Otisak datoteke predmeta: " + meta.otisak + "." : "")]);
    /* Revizija govori o podacima, a ovaj redak o kodu i tablicama kojima je nacrt izračunat. */
    redovi.push(["Inačica aplikacije i pravila", M.gradnja(pravila).tekst]);
    if (!p.provjereno) redovi.push(["Napomena o pravilima", "Tablice za ovaj postupak i razinu prepisane su iz propisa, ali nisu provjerene na stvarnom predmetu. Svaki broj treba usporediti s propisom."]);
    /* Sva radna tumačenja primijenjena u ovoj ocjeni (motor, tumacenja). Starija ocjena nosi samo jedno, uz reizbor. */
    (p.tumacenja && p.tumacenja.length ? p.tumacenja : (p.tumacenje ? [{ naziv: "", tekst: p.tumacenje, izvor: "" }] : [])).forEach(function (t) {
      redovi.push(["Tumačenje primijenjeno u izračunu" + (t.naziv ? ": " + t.naziv.charAt(0).toLowerCase() + t.naziv.slice(1) : ""), t.tekst + (t.izvor ? " Izvor: " + String(t.izvor).replace(/\.$/, "") + "." : "")]);
    });
    if (p.neocijenjeno && p.neocijenjeno.length) redovi.push(["Nije ocijenjeno", p.neocijenjeno.join("; ") + ". Aplikacija te uvjete ne ocjenjuje, pa ih povjerenstvo utvrđuje samo."]);
    return redovi;
  }
  function podaci(predmet, ocjena, pravila, p, meta) {
    return [H1("Podaci o predmetu", true), poljaTablica(podaciRedovi(predmet, ocjena, pravila, p, meta))];
  }

  function tekstBodova(r, rezim, info) {
    var puni = M.fmt(info ? info.bodovi : M.bodoviRada(r, rezim));
    if (!r.skupina) return "Rad nije razvrstan u skupinu i ne boduje se.";
    var nepotvrdjeno = info && info.razdoblje_pouzdano === false ? " Razdoblje nije potvrđeno datumom, pa rad ne ulazi u dokumentirani zbroj." : "";
    if (info && info.ulazi && info.iskljuceno) return "Ne priznaje se. " + (info.iskljuceno === "prihvaceni" ? "Priznat je drugi rad prihvaćen za objavu, a priznaje se najviše " + ((rezim.rad || {}).prihvaceni_najvise || 1) + " (" + bezTocke((rezim.rad || {}).prihvaceni_izvor) + ")." : (info.iskljuceno === "isti_svezak" ? "Iz istog sveska priznat je drugi rad (" + bezTocke((rezim.rad || {}).jedan_po_svesku_izvor) + ")." : "Knjiga još nije objavljena.")) + " Puna vrijednost bila bi " + puni + ".";
    if (info && !info.ulazi && info.ulazi_kumulativno) return "Ne ulazi u bodove nakon izbora. U karijerni zbroj ulazi s " + M.fmt(info.priznato_kumulativno) + ", jer je objavljen do posljednjeg izbora, a ranije nije bodovan.";
    if (info && info.ulazi) {
      if (!info.odbijeno.length) return M.fmt(info.priznato) + (nepotvrdjeno ? "." + nepotvrdjeno : "");
      return "Priznato " + M.fmt(info.priznato) + " od " + puni + ". " + info.odbijeno.map(function (o) { return "Odbijeno " + M.fmt(o.bodovi) + " zbog ograničenja " + (NAZIV_OGRANICENJA[o.vrsta] || o.vrsta) + (rezim.ogranicenja[o.vrsta] ? " (" + bezTocke(rezim.ogranicenja[o.vrsta].izvor) + ")" : (o.vrsta === "prihvaceni" && rezim.rad ? " (" + bezTocke(rezim.rad.prihvaceni_izvor) + ")" : (o.vrsta === "isti_svezak" && rezim.rad ? " (" + bezTocke(rezim.rad.jedan_po_svesku_izvor) + ")" : ""))); }).join(". ") + "." + nepotvrdjeno;
    }
    if (r.ubrojen) return "Ne ulazi u zbroj. " + kraj(info && info.razlog_izvan ? info.razlog_izvan : "") + (info && info.izvor_neprihvatljivosti && !info.prihvatljiv ? " " + kraj(info.izvor_neprihvatljivosti) : "");
    if (info && !info.prihvatljiv) return "Ne boduje se. " + kraj(info.razlog_neprihvatljivosti) + (info.izvor_neprihvatljivosti ? " " + kraj(info.izvor_neprihvatljivosti) : "");
    return "Nije ubrojen u radni zbroj. Uz navedenu skupinu vrijedio bi " + puni + "." + (r.razlog_iskljucenja ? " " + kraj(r.razlog_iskljucenja) : "");
  }

  /* Bibliografski podaci ispisuju se iz sadašnjih podataka o radu. Spremljeni opis (prikaz) koristi se samo
     dok se podudara sa svime o čemu ovisi. O čemu ovisi koji dio opisa, kaže tablica u motoru (OVISNOSTI_PRIKAZA):
     zapis rada o naslovu, autorima, publikaciji, godini, izdanju i statusu objave, svezak i stranice o publikaciji,
     godini, izdanju i statusu, vrsta rada o vrsti i publikaciji, jezik o jeziku. Slobodni tekst ostaje kako je napisan,
     ali se uz njega kaže ako je napisan prije izmjene podataka na koje se odnosi, da ga povjerenstvo ne preuzme neprovjeren. */
  function prikazRada(r, rezim, nova, info, mapa) {
    var x = r.prikaz || {}, u = M.uskladjenostPrikaza(r);
    function promijenjeno(k) { return u.razlike.indexOf(k) >= 0; }
    function zastarjeloZa(dio) { return M.promijenjeneZa(u.razlike, dio); }
    var vrsta = zastarjeloZa("vrsta_rada").length || !x.vrsta_rada ? (VRSTA_RADA[r.vrsta] || "Znanstveni rad") : x.vrsta_rada;
    var kat = vrsta + ", skupina " + r.skupina + (r.skupina === "a1" && r.vrsta !== "knjiga" && r.vrsta !== "poglavlje" ? " (" + (r.kvartil || "Q4") + ")" : "") + (r.stanje === "dokumentirano" ? ". Razvrstavanje je dokumentirano." : (r.stanje === "otvoreno" ? ". Razvrstavanje nema dokaza." : ". Radna ocjena."));
    kat = [kat,propisi.opisBaze(rezim,r)].filter(Boolean).join(" ");
    function daNe(v) { return v == null ? "—" : v ? "DA" : "NE"; }
    /* Poveznica smije voditi samo na http ili https. Druga adresa ispisuje se kao tekst. */
    var url = String(r.url == null ? "" : r.url).trim();
    var adresa = r.doi ? "https://doi.org/" + String(r.doi).trim() : (/^https?:\/\/\S+$/i.test(url) ? url : "");
    var poveznica = adresa ? new D.Paragraph({ children: [veza(adresa, adresa)], spacing: { after: 0 } }) : (url || "Bibliografski zapis u spisu.");
    var kriteriji = [["Rad je samostalni rad " + OBLIK.gen, M.jeSamostalni(r)], ["Rad je objavljen na hrvatskom standardnom jeziku", r.hrvatski], ["Časopis je zastupljen u bazama WoSCC ili Scopus", propisi.casopisWS(r)], [OBLIK.Nom + " je " + OBLIK.urednik + " uredništva pri objavi", r.urednik]].map(function (k) {
      return P([R(k[0], { size: 20 }), new D.TextRun({ text: "\t" + daNe(k[1]), font: SANS, size: 18, bold: true })], { poslije: 0, prored: 264, tabStops: [{ type: D.TabStopType.RIGHT, position: SIRINA - 2500 - 200 }] });
    });
    /* Obrazloženje je napisano za određeno razvrstavanje. Ako se razvrstavanje promijenilo, to se kaže u tekstu. */
    var zastarjelo = x.vrijedi_za && x.vrijedi_za !== razvrstavanje(r);
    function uskladiti(tekst, dio) {
      if (r.tekst_rada?.[dio]?.potvrda) return tekst || "";
      var sto = zastarjeloZa(dio);
      if (!tekst || !sto.length) return tekst || "";
      return "[Uskladiti. Tekst je napisan prije izmjene podataka o radu (" + M.nazivRazlika(sto) + ").] " + tekst;
    }
    function zaPublikaciju(v) { return promijenjeno("casopis") ? (v ? "[Upisati za sadašnju publikaciju. Spremljeni podatak odnosio se na prijašnju.]" : "") : (v || ""); }
    /* Svezak, broj, godina i stranice iz opisa vrijede samo dok se publikacija, godina, izdanje i status objave nisu promijenili.
       Inače se ispisuje sadašnje izdanje, onako kako je upisano uz rad. */
    var brojGodina = (x.broj_godina || "") + (x.stranice ? " str. " + x.stranice : "");
    if (promijenjeno("casopis")) brojGodina = M.izdanjeRada(r) + (x.broj_godina || x.stranice ? " [Svezak, broj i stranice upisati za sadašnju publikaciju.]" : "");
    else if (promijenjeno("izdanje") || promijenjeno("status")) {
      var upisano = String(r.izdanje == null ? "" : r.izdanje).trim();
      var imaIzdanje = !!upisano && !((r.status_objave || "objavljen") === "objavljen" && M.spominjePrihvat(upisano));
      brojGodina = M.izdanjeRada(r) + (imaIzdanje ? "" : " [Upisati svezak, broj, godinu i stranice.]");
    }
    else if (promijenjeno("godina")) brojGodina = "[Uskladiti. Upisana godina rada je " + r.godina + ".] " + brojGodina;
    var jezik = x.jezik || (r.hrvatski ? "Hrvatski" : "");
    if (promijenjeno("jezik")) jezik = r.hrvatski ? "Hrvatski" : "[Upisati jezik. Opis navodi " + String(x.jezik).toLowerCase() + ", a rad više nije označen kao rad na hrvatskom jeziku.]";
    else if (promijenjeno("naslov") && x.jezik) jezik = "[Uskladiti.] " + x.jezik;
    var obrazlozenje = (zastarjelo && !r.tekst_rada?.obrazlozenje?.potvrda ? "[Uskladiti. Obrazloženje i dokaz napisani su za razvrstavanje " + citljivo(x.vrijedi_za) + ", a rad je sada razvrstan u " + citljivo(razvrstavanje(r)) + ".] " : "") + uskladiti(x.obrazlozenje, "obrazlozenje");
    var parovi = [
      ["Referenca rada", u.referenca || r.naslov || r.kratki_naslov || ""],
      ["Poveznica na rad", poveznica],
      ["Časopis ili publikacija", zastarjeloZa("casopis").length ? (r.casopis || "") : (x.casopis || r.casopis || "")],
      ["ISSN i e-ISSN", zaPublikaciju(x.issn)],
      ["Izdavač", zaPublikaciju(x.izdavac)],
      ["Broj, godina i stranice", brojGodina],
      ["Jezik", jezik]
    ];
    if (r.status_objave && r.status_objave !== "objavljen") parovi.push(["Status objave", (STATUS_OBJAVE[r.status_objave] || r.status_objave) + (M.jeDatum(r.datum_prihvata) ? ", " + M.hrDatum(r.datum_prihvata) : ". Datum prihvata nije upisan.")]);
    else if (info && info.status_na_presjek === "prihvacen") parovi.push(["Status objave", "Na dan pokretanja postupka rad je bio prihvaćen za objavu, " + M.hrDatum(r.datum_prihvata) + " Objavljen je poslije, pa se boduje kao prihvaćeni rad."]);
    else if (promijenjeno("status")) parovi.push(["Status objave", "Objavljen" + (M.jeDatum(r.datum_objave) ? ", " + M.hrDatum(r.datum_objave) : ". Datum objave nije upisan.") + " Opis rada u ovoj tablici napisan je dok je rad bio prihvaćen za objavu."]);
    var provjere = M.provjereRada(r).filter(function (c) { return c.kljuc !== "prikaz"; });
    parovi.push(["Kategorizacija rada", kat], ["Broj bodova", tekstBodova(r, rezim, info)], ["Obrazloženje kategorizacije", obrazlozenje], ["Dokaz o kategorizaciji", uskladiti(x.dokaz || (r.dokazi || []).map(function (d) { return d.naziv; }).filter(Boolean).join("; "), "dokaz")], ["Opis rada", uskladiti(x.opis || (r.sazetak ? "Sažetak rada. " + String(r.sazetak).trim() : ""), "opis")], ["Znanstveni doprinos polju ekonomije", uskladiti(x.doprinos_polju, "doprinos_polju")], ["Doprinos " + OBLIK.gen + " izradi rada", uskladiti(x.doprinos_pristupnika, "doprinos_pristupnika")], ["Zasebno navedeni kriteriji", kriteriji]);
    if (provjere.length) parovi.push(["Podaci koje treba uskladiti", provjere.map(function (c) { return c.tekst; }).join(" ")]);
    return [H3(r.oznaka + "  " + (r.kratki_naslov || r.naslov || ""), nova, mapa, r), poljaTablica(parovi), prazno(120)];
  }

  function uvjetiTablica(uvjeti) {
    var s = [2900, 1500, 1800, 1500, 1370];
    return tablica(s, [zaglavljeReda(["Uvjet", "Potrebno", "Ostvareno", "Stanje", "Izvor"], s)].concat(uvjeti.map(function (u) {
      return red([u.naziv, u.potrebno, u.ostvareno + (u.dopuna ? " [" + u.dopuna + "]" : ""), tekstStanja(u) + (u.neocijenjeno ? ", nije ocijenjeno" : ""), u.izvor], s, { sans: [3] });
    })));
  }

  function tekstRanijihBodova(predmet, p) {
    var k = p.uvjet("bodovi_kumulativno"), rb = predmet.raniji_bodovi || {};
    if (!k) return "";
    if (k.neuskladjeno_razdoblje) return k.napomena;
    /* Bez prethodnog izbora raniji bodovi se ne preuzimaju. Ako su ostali upisani u predmetu, to se kaže, da se vidi da nisu zbrojeni. */
    if (k.raniji_primjenjuju_se === false) {
      var s = k.raniji_sacuvani;
      if (!s) return "";
      return "U predmetu su ostali upisani bodovi iz ranijih izbora (" + ["a1", "a2", "a3"].map(function (g) { return g + " " + (s[g] == null ? "nije uneseno" : M.broj(s[g])); }).join(", ") + (s.glavni_autor ? ", radova glavnog ili samostalnog autora " + s.glavni_autor : "") + "). Uz odgovor bez prethodnog izbora ne primjenjuju se, pa nisu zbrojeni ni u bodove ni u broj radova.";
    }
    var u = k.raniji_uneseno, oznakaDopune = rb.dopuna ? " [" + rb.dopuna + "]" : "";
    var uneseno = ["a1", "a2", "a3"].filter(function (g) { return u[g] != null; });
    if (!uneseno.length && (predmet.raniji_radovi || []).some(function (r) { return r.ubrojen && r.procjena_bodova && r.bodovi != null; }))
      return "Radne procjene iz priloga 4 nisu prenesene u karijerni zbroj." + oznakaDopune;
    if (!uneseno.length && predmet.raniji_radovi?.some(r=>r.ubrojen)) return "Ranije vrednovani radovi izdvojeni su iz novog obračuna. Za karijerni zbroj provjerite i prenesite ranije iznose po skupinama." + oznakaDopune;
    if (!uneseno.length) return "Raniji bodovi još nisu uneseni u karijerni zbroj." + oznakaDopune;
    var popis = ["a1", "a2", "a3"].map(function (g) { return g + " " + (u[g] == null ? "nije uneseno" : M.broj(u[g])); }).join(", ");
    if (rb.izracun_iz_popisa === true) return "Radna procjena ranijih bodova prema popisu radova (" + popis + "). Iznose provjerite u usvojenom izvješću prethodnog izbora." + oznakaDopune;
    if (uneseno.length < 3) return "Raniji bodovi uneseni su djelomično (" + popis + "), pa karijerni zbroj nije izračunat." + oznakaDopune;
    return "Preuzeti bodovi: " + popis + "." + (rb.stanje === "dokumentirano" ? "" : " Brojevi još nisu potvrđeni usvojenim izvješćima." + oznakaDopune);
  }

  function znanstvena(predmet, ocjena, pravila, p, mapa) {
    var rezim = pravila.rezimi[p.rezim], po = predmet.postupak;
    var bodovani = predmet.radovi.filter(function (r) { return r.skupina; }), ostali = predmet.radovi.filter(function (r) { return !r.skupina; });
    var n = p.uvjet("bodovi_nakon"), k = p.uvjet("bodovi_kumulativno"), z = p.bodovi.radno, out = [];
    out.push(H1("2. Analiza i ocjena znanstvene djelatnosti " + OBLIK.gen, true));
    out.push(H2("2.1. Prethodni izbori"));
    izboriZaPrikaz(po).forEach(function (s) { out.push(P(s)); });
    out.push(H2("2.2. Ranija vrednovanja"));
    var opis = po.sadasnje === "nema" ? "Za prvi izbor vrednuju se svi ubrojeni radovi." :
      p.bez_prethodnog ? "Za provjeru razdoblja treba upisati datum prethodnog izbora." :
        "Radovi se razmatraju nakon " + M.hrDatum(M.izborZaRadove(po, p.oznaka)) + " Ranije bodovani radovi ne boduju se ponovno (" +
        bezTocke((rezim.rad && rezim.rad.ranije_bodovan_izvor) || "čl. 30. st. 18.") + ").";
    out.push(P([opis, tekstRanijihBodova(predmet, p)].filter(Boolean).join(" ")));
    out.push(H2(p.bez_prethodnog ? "2.3. Analiza objavljenih radova" : "2.3. Analiza objavljenih radova nakon prethodnog izbora", true));
    out.push(P("Za svaki rad navodi se tablica vrednovanja. Bodovi su izračunati prema: " + kraj(rezim.bodovi_izvor) + " Udio autora: " + kraj(rezim.udio_autora_izvor)));
    bodovani.forEach(function (r, i) { out.push.apply(out, prikazRada(r, rezim, i > 0, p.radovi[r.oznaka], mapa)); });
    ostali.forEach(function (r) {
      var stanje = r.ranije_bodovan ? "Ranije vrednovan. Ne boduje se ponovno." :
        r.crosbi?.ceka ? "Uvezeni nacrt čeka provjeru i ne ulazi u zbroj." : "Bez skupine, izvan zbroja.";
      out.push(P([U.cilj(D,mapa,r,R(r.oznaka + "  " + (r.kratki_naslov || r.naslov || "") + ". ", { bold: true })),
        R([M.izdanjeRada(r), stanje].filter(Boolean).join(" · ") + " " + (r.pitanja || []).map(function (q) { return q.tekst; }).join(" "))]));
      for (const k of tekstRada.kljucevi) {
        if(r.tekst_rada?.[k]?.potvrda && r.prikaz?.[k])out.push(P([R(tekstRada.polja[k]+"   ",{bold:true}),R(r.prikaz[k])]));
      }
    });

    out.push(H2("2.4. Ukupna ocjena znanstvene djelatnosti", true));
    /* Tri broja se ne smiju miješati: radovi označeni za ubrajanje, radovi koji ispunjavaju uvjete za bodovanje
       i radovi koji su stvarno priznati. U zbroj ulaze samo priznati. */
    var nepriznati = predmet.radovi.filter(function (r) { var i = p.radovi[r.oznaka]; return i && i.ulazi && i.iskljuceno; }).map(function (r) { return r.oznaka; });
    var brojUbrojenih = Object.keys(p.radovi).filter(function (o) { return p.radovi[o].ulazi && !p.radovi[o].iskljuceno; }).length;
    var tekst = "U zbroj ulazi " + brojUbrojenih + " radova." + (nepriznati.length ? " Uvjete za bodovanje ispunjava i " + nepriznati.join(", ") + ", ali se ne priznaje zbog ograničenja broja prihvaćenih radova ili radova iz istog sveska, pa ne nosi bodove i ne broji se ni u uvjetima koji broje radove." : "") + " Priznato je " + M.fmt(z.a1) + " boda u skupini a1, " + M.fmt(z.a2) + " u skupini a2 i " + M.fmt(z.a3) + " u skupini a3, ukupno " + M.fmt(z.ukupno) + ".";
    if (n && n.prijenos.prijenosi.length) tekst += " Višak iz više skupine pokriva nižu (" + bezTocke(rezim.prijenos_viska_izvor) + "): " + n.prijenos.prijenosi.map(function (t) { return M.fmt(t.bodovi) + " iz " + t.iz + " u " + t.u; }).join(", ") + ".";
    if (z.urednik && z.urednik.radovi.length) tekst += " Rad " + z.urednik.radovi.join(", ") + " objavljen je u publikaciji u kojoj je " + OBLIK.nom + " " + OBLIK.clan + " uredništva. Takvi radovi smiju nositi najviše " + M.fmt(z.urednik.granica) + " boda, a nose " + M.fmt(z.urednik.bodovi) + " (" + bezTocke(rezim.ogranicenja.urednik.izvor) + ").";
    z.ogranicenja.forEach(function (g) {
      tekst += " Ograničenje " + (NAZIV_OGRANICENJA[g.vrsta] || g.vrsta) + (g.casopis ? ", " + g.casopis : "") + ": odbijeno " + M.fmt(g.odbijeno) + (g.radovi && g.radovi.length ? " na radovima " + g.radovi.join(", ") : "") + (g.izvor ? " (" + bezTocke(g.izvor) + ")" : "") + ".";
    });
    if (z.odabir && z.odabir.razlog) tekst += " " + z.odabir.razlog;
    if (z.odabir && z.odabir.najveci_zbroj) tekst += " Postoji i dopušten izbor s većim zbrojem, " + M.fmt(z.odabir.najveci_zbroj.ukupno) + (z.odabir.najveci_zbroj.prihvaceni && z.odabir.najveci_zbroj.prihvaceni.length ? ", uz priznati prihvaćeni rad " + z.odabir.najveci_zbroj.prihvaceni.join(", ") : "") + ", ali on ostavlja neispunjen uvjet koji ovaj izbor ispunjava. Koji će se rad priznati, odlučuje povjerenstvo.";
    if (z.odabir && z.odabir.napomena) tekst += " " + z.odabir.napomena;
    if (p.samo_kumulativno && p.samo_kumulativno.length) tekst += " U karijerni zbroj ulaze i radovi objavljeni do posljednjeg izbora koji ranije nisu bodovani: " + p.samo_kumulativno.map(function (x) { return x.oznaka + " (" + M.fmt(x.priznato) + ")"; }).join(", ") + ". U bodove nakon izbora ne ulaze.";
    if (p.nepotvrdjeno_razdoblje && p.nepotvrdjeno_razdoblje.length) tekst += " Za radove " + p.nepotvrdjeno_razdoblje.join(", ") + " razdoblje nije potvrđeno datumom, pa ulaze samo u radni zbroj.";
    out.push(P(tekst));
    if (p.izvan_zbroja.length) out.push(P([R("Označeno za ubrajanje, a ne ulazi u zbroj. ", { bold: true }), R(p.izvan_zbroja.map(function (x) { return x.oznaka + ": " + bezTocke(x.razlog); }).join("; ") + ".")]));
    out.push(uvjetiTablica(p.uvjeti.filter(function (u) { return u.podrucje === "radovi"; })));
    out.push(prazno(160));
    out.push(H3("Mišljenje i zaključak"));
    out.push(rezervirano("Ocjenu znanstvene djelatnosti donosi stručno povjerenstvo."));
    return out;
  }

  function doprinosDio(predmet, ocjena, pravila, p, mapa) {
    var out = [], rezim = pravila.rezimi[p.rezim], ou = predmet.opci_uvjeti || {};
    var dop = (predmet.doprinosi || []).filter(function (d) { return d.rezim === p.rezim; });
    out.push(H1("3. Analiza i ocjena nastavnog, znanstveno-stručnog i institucijskog doprinosa", true));
    out.push(H2("3.1. Opći uvjeti"));
    if (ou.nastava && ou.nastava.napomena) out.push(P(ou.nastava.napomena));
    var nastava = uCvoru ? require("./nastava.js") : root.ZVANJE.nastava;
    for (const redak of nastava.izvjesce(predmet,p.rezim==="redovni",true)) out.push(P(redak));
    if (ou.anketa && ou.anketa.napomena && p.uvjet("anketa")) out.push(P(ou.anketa.napomena));
    out.push(uvjetiTablica(p.uvjeti.filter(function (u) { return u.podrucje === "opci"; })));
    if (dokazIzvoz) out.push(...dokazIzvoz.opci(ou,p,D,SERIF));
    var hor = p.uvjet("horizontalni");
    if (hor) {
      out.push(H3("Horizontalni kriteriji"));
      var ubrojeniH = (predmet.horizontalni || []).filter(function (h) { return h.ubrojen; });
      out.push(P("Potrebno: " + hor.potrebno + " (" + bezTocke(hor.izvor) + "). Ubrojeno: " + (hor.ostvareno_broj == null ? "nije uneseno" : hor.ostvareno_broj + ", od toga dokumentirano " + hor.dokumentirano_broj) + "."));
      if (ubrojeniH.length) {
        var sh = [900, 2700, 3970, 1500], popisH = rezim.horizontalni ? rezim.horizontalni.popis : [];
        out.push(tablica(sh, [zaglavljeReda(["Oznaka", "Kriterij", "Ostvareno i dokaz", "Stanje"], sh)].concat(ubrojeniH.map(function (h) {
          var defH = popisH.filter(function (x) { return x.oznaka === h.oznaka; })[0] || {};
          return red([h.oznaka, [P([R(h.naziv || defH.naziv || "", { size: 20, bold: true })], { poslije: 40, prored: 264 }), P([R((defH.trazi && defH.trazi[p.razina]) || "", { size: 18, color: SIVA })], { poslije: 0, prored: 250 })], h.ostvareno || "Nije upisano.", (STANJE[h.stanje] || h.stanje) + (h.stanje === "otvoreno" ? ", ne ulazi u zbroj" : "")], sh, { sans: [0, 3] });
        }))));
      }
      if (dokazIzvoz) out.push(...dokazIzvoz.horizontalni(predmet.horizontalni,p,D,SERIF));
    }
    out.push(H2("3.2. Posebni kriteriji"));
    var ud = p.uvjet("doprinosi");
    var neispunjeniD = ud.prebrojano_neispunjeno || [];
    out.push(P("Potrebno: " + ud.potrebno + " (" + bezTocke(p.vrsta === "reizbor" ? rezim.doprinosi.reizbor_izvor : rezim.doprinosi.izvor) + "). Ubrojeno: " + ud.ostvareno + ", od toga označeno kao dokumentirano " + ud.dokumentirano_broj + "." +
      (ud.otvoreno_broj ? " Tvrdnje bez dokaza ne ulaze u zbroj: " + ud.otvoreni.join(", ") + "." : "") +
      (neispunjeniD.length ? " Ne broji se " + neispunjeniD.join(", ") + ". Razlozi su navedeni uz kriterije." : "") + (ud.ponovljeno_broj ? " Isti kriterij naveden više puta broji se jednom." : "")));
    var s = [900, 2700, 3970, 1500];
    var ubrojeni = dop.filter(function (d) { return d.ubrojen; });
    /* Stanje tvrdnje je ono koje je motor primijenio. Može biti strože od upisanog, kad popis s datumima ne potvrđuje tvrdnju
       za sadašnje razdoblje. Tvrdnja potvrđena za drugo razdoblje nosi oznaku da je treba uskladiti. */
    var sviD = predmet.doprinosi || [], ocjeneD = p.doprinosi || {};
    function ocjenaD(d) { return ocjeneD[sviD.indexOf(d)] || { stanje: d.stanje, neispunjeno: false, razlog: "" }; }
    function oznakaRazdoblja(z) {
      if (!z) return "";
      var sada = M.djelatniIzbor(predmet.postupak);
      return "[Uskladiti. Tvrdnja je potvrđena " + (M.jeDatum(z.potvrdjeno_za) ? "za razdoblje nakon " + M.hrDatum(z.potvrdjeno_za) : "uz prijašnje odgovore o izboru.") + (sada ? " Posljednji izbor sada je " + M.hrDatum(sada) : " Sada se ocjenjuje bez prethodnog izbora.") + "] ";
    }
    out.push(tablica(s, [zaglavljeReda(["Oznaka", "Kriterij", "Ostvareno i dokaz", "Stanje"], s)].concat(ubrojeni.map(function (d) {
      var oc = ocjenaD(d);
      var ostvareno = [P([R(oznakaRazdoblja(d.razdoblje_provjera) + (d.ostvareno || ""), { size: 20 })], { poslije: 40, prored: 264 })];
      if (oc.neispunjeno) ostvareno.push(P([R(oc.razlog, { size: 20, bold: true })], { poslije: 40, prored: 264 }));
      ostvareno.push(P([R(kraj("Dokaz: " + (d.dokazi || []).map(function (x) { return x.naziv; }).join("; ")), { size: 18, color: SIVA })], { poslije: 0, prored: 250 }));
      return red([d.oznaka, [P([R(d.naziv, { size: 20, bold: true })], { poslije: 40, prored: 264 }), P([R(kraj(d.izvor) + " " + d.trazi_se, { size: 18, color: SIVA })], { poslije: 0, prored: 250 })],
        ostvareno, (STANJE[oc.stanje] || oc.stanje) + (oc.neispunjeno || oc.ubrojen===false ? ", ne broji se" : (oc.stanje === "otvoreno" ? ", ne ulazi u zbroj" : ""))], s, { sans: [0, 3] });
    }))));
    var neubrojeni = dop.filter(function (d) { return ubrojeni.indexOf(d) < 0; });
    if (neubrojeni.length) {
      out.push(prazno(160));
      out.push(P([R("Razmotreno, a nije ubrojeno. ", { bold: true }), R(neubrojeni.map(function (d) { return d.oznaka + " " + d.naziv + " (" + bezTocke(d.napomena || STANJE[d.stanje]) + ")"; }).join("; ") + ".")]));
    }
    if (dokazIzvoz) dop.forEach(function (d) { out.push(...dokazIzvoz.odlomci(d,D,SERIF)); });
    if (p.recenzije && (p.recenzije.ukupno || p.recenzije.aktivno)) {
      out.push(P(p.recenzije.sazetak+(p.recenzije.aktivno?".":" · popis za provjeru, vrijedi ručno uneseno stanje.")));
      const sr=[1100,2450,1600,3890];
      if(p.recenzije.ukupno)out.push(tablica(sr,[zaglavljeReda(["Rad","Časopis ili zbornik","Dovršeno","Provjera i izvor"],sr)].concat(
        p.recenzije.redovi.map(x=>red([x.oznaka,x.casopis||"—",x.datum_tekst||M.hrDatum(x.datum)||"—",[x.opis,...x.izvori].join(" · ")],sr,{sans:[0]})))));
    }
    /* Naslov tablice kaže na koje se razdoblje odnosi, pa u nju ulaze samo obrane iz tog razdoblja.
       Ostale se navode zasebno, da se ne pripišu razdoblju nakon izbora. */
    var mentorstva = predmet.mentorstva || [];
    if (mentorstva.length) {
      var sm = [1400, 4970, 1400, 1300];
      var redMentorstva = function (m) {
        var a1=p.obrane_a1?.redovi[mentorstva.indexOf(m)];
        var status=a1 && !a1.ubrojen?" Izvan A1 · "+a1.razlog+".":"";
        return red([M.hrDatum(m.datum) || "bez datuma", m.student + ". " + m.naslov + ", " + m.vrsta + "." + status, m.ustanova, m.uloga], sm, { sans: [0] });
      };
      var uRazdoblju = mentorstva.filter(function (m) { return M.razdobljeZapisa(m.datum, predmet.postupak, p.presjek) === "nakon"; });
      var izvanRazdoblja = mentorstva.filter(function (m) { return uRazdoblju.indexOf(m) < 0; });
      out.push(H2(p.bez_prethodnog ? "3.3. Obranjeni radovi pod mentorstvom" : "3.3. Obranjeni radovi pod mentorstvom nakon prethodnog izbora"));
      if (p.obrane_a1) out.push(P("Za A1 se prema popisu broji " + p.obrane_a1.broj + " od " + p.obrane_a1.ukupno + " obrana."));
      if (uRazdoblju.length) out.push(tablica(sm, [zaglavljeReda(["Obrana", "Student i naslov rada", "Ustanova", "Uloga"], sm)].concat(uRazdoblju.map(redMentorstva))));
      else out.push(P(p.bez_prethodnog ? "U predmetu nema obrana s upisanim datumom." : "Nakon posljednjeg izbora, " + M.hrDatum(M.djelatniIzbor(predmet.postupak)) + " U predmetu nema upisanih obrana iz tog razdoblja."));
      if (izvanRazdoblja.length) {
        out.push(prazno(160));
        out.push(P([R("Obrane izvan tog razdoblja. ", { bold: true }), R("Do posljednjeg izbora, nakon presjeka ili bez upisanog datuma. Ne broje se u kriterije koji traže razdoblje nakon prethodnog izbora.")]));
        out.push(tablica(sm, [zaglavljeReda(["Obrana", "Student i naslov rada", "Ustanova", "Uloga"], sm)].concat(izvanRazdoblja.map(redMentorstva))));
      }
      if (dokazIzvoz) out.push(...dokazIzvoz.mentorstva(mentorstva,D,SERIF));
    }
    if (dokazIzvoz) out.push(...dokazIzvoz.formulacije(predmet,p,D,SERIF,mapa));
    out.push(H3("Mišljenje i zaključak"));
    out.push(rezervirano("Ocjenu nastavnog i znanstveno-stručnog doprinosa donosi stručno povjerenstvo."));
    return out;
  }

  function zakljucak() {
    var out = [H1("4. Zaključak, mišljenje i prijedlog stručnog povjerenstva", true),
      rezervirano("Obrazloženo mišljenje i prijedlog Senatu donosi stručno povjerenstvo nakon uvida u dokaze."), prazno(600), oznaka("Stručno povjerenstvo", { poslije: 400 })];
    ["Predsjednik povjerenstva", "Član povjerenstva", "Član povjerenstva"].forEach(function (t) {
      out.push(P([R("", {})], { poslije: 0, border: { bottom: { style: D.BorderStyle.SINGLE, size: 4, color: TINTA, space: 1 } } }));
      out.push(P([R(t + ", zvanje i ustanova", { font: SANS, size: 16, color: SIVA })], { poslije: 520, prije: 60 }));
    });
    return out;
  }

  function prilozi(predmet, ocjena, pravila, p, meta) {
    var rezim = pravila.rezimi[p.rezim], out = [], m = mjesto(predmet, pravila, p), z = p.bodovi.radno;
    out.push(H1("Prilog 1. Ispunjavanje kriterija", true));
    out.push(P(m.naziv.charAt(0).toUpperCase() + m.naziv.slice(1) + ", radno mjesto razine " + p.razina + ". " + kraj(p.naziv) + " " + kraj(rezim.naziv + ", " + rezim.izvor)));
    out.push(uvjetiTablica(p.uvjeti));
    out.push(prazno(120));
    out.push(P([R("Stanje dokumentirano znači da je isprava u spisu, za potvrdu da je ocjena radna i čeka ispravu ili odluku, a otvoreno da dokaz nedostaje ili uvjet nije ispunjen. Tvrdnje u stanju otvoreno ne ulaze ni u jedan zbroj. Oznake u uglatim zagradama upućuju na popis dopuna.", { size: 18, color: SIVA })]));

    /* Prilog 2 zbraja iste priznate bodove koje prikazuje zaslon Radovi i odjeljak 2.4. */
    out.push(H1("Prilog 2. Bodovanje radova prema kategorijama", true));
    var ubrojeni = predmet.radovi.filter(function (r) { return p.radovi[r.oznaka] && p.radovi[r.oznaka].ulazi && !p.radovi[r.oznaka].iskljuceno; });
    var nepriznati = predmet.radovi.filter(function (r) { return p.radovi[r.oznaka] && p.radovi[r.oznaka].ulazi && p.radovi[r.oznaka].iskljuceno; });
    var poKat = {};
    ubrojeni.forEach(function (r) { var k = M.kategorija(r); (poKat[k] = poKat[k] || []).push(r); });
    var nazivKat = { a1_Q1: "a1, znanstveni časopis Q1", a1_Q2: "a1, znanstveni časopis Q2", a1_Q3: "a1, znanstveni časopis Q3", a1_Q4: "a1, znanstveni časopis Q4", a1_poglavlje: "a1, poglavlje u knjizi", a1_knjiga: "a1, knjiga", a2: "a2, članak ili poglavlje", a2_knjiga: "a2, knjiga", a3: "a3, članak ili poglavlje", a3_knjiga: "a3, knjiga" };
    var s2 = [3700, 1500, 1200, 1270, 1400], puno = 0;
    var redovi2 = [zaglavljeReda(["Kategorija rada", "Bodovi po radu", "Broj radova", "Priznato", "Radovi"], s2, [1, 2, 3])];
    Object.keys(nazivKat).forEach(function (k) {
      if (!poKat[k]) return;
      var priznato = 0;
      poKat[k].forEach(function (r) { var po = z.po_radu.filter(function (x) { return x.oznaka === r.oznaka; })[0]; priznato += po ? po.priznato_tocno : 0; puno += po ? po.bodovi_tocno : 0; });
      redovi2.push(red([nazivKat[k], M.fmt(rezim.bodovi[k]), String(poKat[k].length), M.fmt(priznato), poKat[k].map(function (r) { return r.oznaka; }).join(", ")], s2, { desno: [1, 2, 3], sans: [4] }));
    });
    redovi2.push(red(["Sveukupno", "", String(ubrojeni.length), M.fmt(z.ukupno), ""], s2, { desno: [1, 2, 3], bold: true, gornjaCrta: true }));
    out.push(tablica(s2, redovi2));
    out.push(prazno(100));
    if (z.ogranicenja.length) {
      out.push(P([R("Puna vrijednost ubrojenih radova je " + M.fmt(puno) + ". " + z.ogranicenja.map(function (g) { return "Zbog ograničenja " + (NAZIV_OGRANICENJA[g.vrsta] || g.vrsta) + (g.casopis ? " (" + g.casopis + ")" : "") + " odbijeno je " + M.fmt(g.odbijeno) + (g.izvor ? ", " + bezTocke(g.izvor) : ""); }).join(". ") + ". Priznato je " + M.fmt(z.ukupno) + ", kao u odjeljku 2.4.", { size: 18, color: SIVA })]));
    } else {
      out.push(P([R("Nijedno ograničenje nije umanjilo bodove. Stupac Bodovi po radu prikazuje vrijednost prije primjene udjela autora.", { size: 18, color: SIVA })]));
    }

    out.push(H1("Prilog 3. Pregled radova i njihova uvrštenja u obračun", true));
    var s3 = [3270, 1000, 1100, 900, 700, 700, 700, 700];
    function dn(v) { return v == null ? "—" : v ? "DA" : "NE"; }
    out.push(tablica(s3, [zaglavljeReda(["Rad", "Skupina", "U zbroju", "Priznato", "Sam.¹", "Hrv.²", "Baze³", "Ur.⁴"], s3, [3])].concat(predmet.radovi.map(function (r) {
      var info = p.radovi[r.oznaka] || {};
      var uZbroju = !!(info.ulazi && !info.iskljuceno);
      var oznaka = r.ranije_bodovan ? " · Ranije vrednovan" : r.crosbi?.ceka ? " · Za provjeru" :
        info.ulazi_kumulativno && !info.ulazi ? " · Samo kumulativno" : "";
      var zasebni = r.crosbi?.ceka ? ["—", "—", "—", "—"] : [M.jeSamostalni(r), r.hrvatski, propisi.casopisWS(r), r.urednik].map(dn);
      return red([r.oznaka + ". " + (r.kratki_naslov || r.naslov || "") + ". " + M.izdanjeRada(r) + oznaka,
        r.skupina ? M.oznakaKategorije(r) : "bez", dn(uZbroju), uZbroju ? M.fmt(info.priznato) : "—"].concat(zasebni), s3, { sans: [1, 2, 4, 5, 6, 7], desno: [3] });
    }))));
    out.push(prazno(100));
    if (nepriznati.length) out.push(P([R("U stupcu U zbroju DA nosi samo rad koji je priznat. " + nepriznati.map(function (r) { return r.oznaka; }).join(", ") + " ispunjava uvjete za bodovanje, ali se ne priznaje zbog ograničenja broja prihvaćenih radova ili radova iz istog sveska.", { size: 17, color: SIVA })]));
    out.push(P([R("Stupac Priznato prikazuje bodove nakon udjela autora i svih ograničenja.  ¹ Rad je samostalni rad " + OBLIK.gen + ".  ² Rad je objavljen na hrvatskom jeziku.  ³ Časopis je u bazama WoSCC ili Scopus.  ⁴ " + OBLIK.Nom + " je " + OBLIK.urednik + " uredništva pri objavi.", { size: 17, color: SIVA })]));

    out.push(H1("Prilog 4. Radovi iz prethodnih vrednovanja", true));
    var s4 = [1000, 900, 4070, 3100];
    if ((predmet.raniji_radovi || []).length) {
      out.push(tablica(s4, [zaglavljeReda(["Oznaka", "Godina", "Rad i autori", "Izvor"], s4)].concat(predmet.raniji_radovi.map(function (r) {
        var procjena = r.procjena_bodova;
        var vrsta = !procjena ? "priznati bodovi" : procjena.prilagodjeno ? "prilagođena procjena" : procjena.donja ? "donja procjena" : "procjena";
        var detalj = procjena && (procjena.donja ? "kvartil za provjeru" : procjena.kvartil);
        var ranije = r.ubrojen === true ? "Ranija skupina " + r.skupina + " · " +
          (r.bodovi == null ? "bodovi nisu navedeni" : vrsta + " " + M.fmt(r.bodovi) + (detalj ? " · " + detalj : "")) : "";
        return red([r.oznaka, String(r.godina || ""), [r.naslov,r.autori,ranije].filter(Boolean).join(". "), r.izvor || ""], s4, { sans: [0, 1] });
      }))));
    } else out.push(P("Pojedinačni zapisi ranijih radova nisu uneseni."));

    out.push(H1("Popis dopuna", true));
    if(Array.isArray(meta?.otvoreno)){
      out.push(P("Otvorene stavke · "+meta.otvoreno.length));
      var stupci=[3100,1670,4300];
      if(meta.otvoreno.length)out.push(tablica(stupci,[zaglavljeReda(["Stavka i izdavatelj","Stanje isprave","Što još provjeriti"],stupci)]
        .concat(meta.otvoreno.map(d=>red([[d.mjesto,d.naziv,d.izdaje].join(" · "),d.stanje,d.razlog],stupci)))));
      return out;
    }
    out.push(P("Isprave koje se još pribavljaju i odluke koje donose nadležna tijela. Oznake odgovaraju onima u tekstu izvješća."));
    var s5 = [1000, 2900, 3670, 1500];
    out.push(tablica(s5, [zaglavljeReda(["Oznaka", "Dopuna i tko je izdaje", "Što rješava", "Stanje"], s5)].concat((predmet.dopune || []).map(function (d) {
      return red([d.oznaka, [P([R(d.naziv, { size: 20, bold: true })], { poslije: 40, prored: 264 }), P([R(d.izdaje, { size: 18, color: SIVA })], { poslije: 0, prored: 250 })], d.rjesava, STANJE[d.stanje] || d.stanje], s5, { sans: [0, 3] });
    }))));
    return out;
  }

  /* ---------- Cijeli dokument ---------- */
  /* Izvješće se slaže samo za odabrani put (postupak.odabrani_put). Ako taj put nije otvoren,
     izvješće se ne izrađuje, da u Wordu nikad ne piše drugi postupak od onoga na zaslonu. */
  function dokument(predmet, ocjena, pravila, meta) {
    var mapa=U.kazalo(predmet);
    OBLIK = oblik(predmet && predmet.pristupnik);
    predmet = Object.assign({}, predmet, { radovi: M.radoviZaVrednovanje(predmet).map(r=>tekstRada.zaIzvjesce(r,predmet,pravila.rezimi[ocjena.odabrani?.rezim])) });
    var p = ocjena.odabrani;
    if (!p) throw new Error("Odabrani put nije otvoren za ovaj predmet. Odaberite put na zaslonu Izvješće.");
    var pr = predmet.pristupnik;
    var djeca = [].concat(
      naslovnica(predmet, pravila, p),
      podaci(predmet, ocjena, pravila, p, meta),
      [H1("1. Životopis " + OBLIK.gen), rezervirano("Životopis se unosi iz priloženog životopisa " + OBLIK.gen + ".")],
      znanstvena(predmet, ocjena, pravila, p, mapa),
      doprinosDio(predmet, ocjena, pravila, p, mapa),
      zakljucak(),
      prilozi(predmet, ocjena, pravila, p, meta)
    );
    var tab = [{ type: D.TabStopType.RIGHT, position: SIRINA }];
    return new D.Document({
      creator: "Zvanje " + M.INACICA.oznaka, title: "Izvješće stručnog povjerenstva · " + pr.ime, description: "Nacrt izrađen iz predmeta, revizija " + (predmet.revizija == null ? "bez oznake" : predmet.revizija) + ", put " + p.oznaka + ". " + M.gradnja(pravila).tekst,
      styles: { default: { document: { run: { font: SERIF, size: 22, color: TINTA, language: { value: "hr-HR" } }, paragraph: { spacing: { after: 120, line: 288 } } } } },
      sections: [{
        properties: { titlePage: true, page: { size: { width: 11906, height: 16838 }, margin: { top: 1418, bottom: 1418, left: 1418, right: 1418, header: 700, footer: 700 } } },
        headers: {
          default: new D.Header({ children: [P([R("Izvješće stručnog povjerenstva · " + pr.ime, { font: SANS, size: 15, caps: true, razmak: 20, color: SIVA }), new D.TextRun({ text: "\tNacrt · " + pravila.rezimi[p.rezim].naziv, font: SANS, size: 15, allCaps: true, characterSpacing: 20, color: SIVA })], { tabStops: tab, poslije: 0, border: { bottom: { style: D.BorderStyle.SINGLE, size: 4, color: TINTA, space: 6 } } })] }),
          first: new D.Header({ children: [prazno(0)] })
        },
        footers: {
          default: new D.Footer({ children: [new D.Paragraph({ alignment: D.AlignmentType.RIGHT, children: [new D.TextRun({ children: [D.PageNumber.CURRENT], font: SANS, size: 18, color: TINTA })] })] }),
          first: new D.Footer({ children: [prazno(0)] })
        },
        children: djeca
      }]
    });
  }

  /* Obje funkcije vraćaju obećanje. Greška u slaganju postaje odbijeno obećanje, a ne iznimka,
     pa sučelje uvijek može vratiti gumb u upotrebu. */
  function sigurno(f) { return new Promise(function (ok) { ok(f()); }); }
  /* Pregled nacrta za zaslon: naslov, pristupnik, tablica podataka o predmetu i popis odjeljaka.
     Popis odjeljaka nastaje pri slaganju istog dokumenta, pa pregled ne može pokazati odjeljak kojeg u Wordu nema. */
  function pregled(predmet, ocjena, pravila, meta) {
    OBLIK = oblik(predmet && predmet.pristupnik);
    var p = ocjena.odabrani;
    if (!p) throw new Error("Odabrani put nije otvoren za ovaj predmet. Odaberite put na zaslonu Izvješće.");
    var pr = predmet.pristupnik, m = mjesto(predmet, pravila, p), naslovi = [];
    kazalo = naslovi;
    try { dokument(predmet, ocjena, pravila, meta); } finally { kazalo = null; }
    return {
      naslov: POSTUPAK[p.vrsta].naslov + " " + predmet.postupak.vrsta_mjesta + " radno mjesto " + m.naziv_genitiv,
      pristupnik: (pr.titula ? pr.titula + " " : "") + pr.ime, kriteriji: pravila.rezimi[p.rezim].naziv, put: p.oznaka,
      podaci: podaciRedovi(predmet, ocjena, pravila, p, meta), kazalo: naslovi
    };
  }

  var Izvjesce = {
    dokument: dokument,
    pregled: pregled,
    izradi: function (predmet, ocjena, pravila, meta) { return sigurno(function () { return D.Packer.toBlob(dokument(predmet, ocjena, pravila, meta)); }); },
    izradiMedjuspremnik: function (predmet, ocjena, pravila, meta) { return sigurno(function () { return D.Packer.toBuffer(dokument(predmet, ocjena, pravila, meta)); }); }
  };

  if (uCvoru) { module.exports = Izvjesce; }
  else { root.ZVANJE = root.ZVANJE || {}; root.ZVANJE.izvjesce = Izvjesce; }
})(typeof window !== "undefined" ? window : globalThis);
