/*
  SUČELJE · crta zaslone i sprema izmjene
  ----------------------------------------------------------------------------
  Sučelje ne računa ništa samo. Pri svakoj izmjeni zove motor i ponovno crta zaslon.
  Jedan put je odabran (postupak.odabrani_put) i njega koriste svi zasloni, dopisi i izvješće.
  Izmjene se pamte u pregledniku na ovom računalu, uz spajanje s drugim karticama (sustav/pohrana.js).
  Datoteka predmet/predmet.js ostaje netaknuta dok je sami ne zamijenite preuzetom inačicom.
*/
(function () {
  var Z = window.ZVANJE, M = Z.motor, P = Z.pohrana;
  /* Pravila se biraju prema polju iz predmeta (sustav/registar.js). Za polje bez unesenih pravila ostaju zadana,
     a motor tada ne otvara nijedan put. Dok je uneseno jedno polje, to su uvijek ista pravila. */
  var REG = Z.registar.izradi(Z.sva_pravila && Z.sva_pravila.length ? Z.sva_pravila : [Z.pravila]);
  function pravilaZa(p) { return REG.zaPolje(p && p.postupak ? p.postupak.polje_sifra : null) || REG.zadana; }
  var pravila = pravilaZa(Z.predmet);
  /* Zapisi se čitaju i pišu kroz spremište (sustav/spremiste.js), a ne izravno u pohranu preglednika. */
  var SP = Z.spremiste.trenutno, POSTAVKE = Z.postavke || {}, U = Z.uvoz;
  var izvorniTekst = JSON.stringify(Z.predmet);
  var ID = Z.predmet.id || "predmet";
  var KLJUC = P.kljuc(ID), KLJUC_KOPIJA = P.kljucKopija(ID), STARI_KLJUC = "zvanje_predmet_v1";
  var OTISAK = P.otisak(izvorniTekst);
  /* Inačica koda i pravila. Upisuje se u zapis u pohrani, u sigurnosnu kopiju i u izvješće, a vidi se i u izborniku. */
  var GRADNJA = M.gradnja(pravila);
  /* Aplikacija radi na dva mjesta. Otvorena iz mape na disku sama otvara isprave i sprema datoteke.
     Kao objavljena stranica ne vidi mapu, pa isprave ispisuje kao tekst, a datoteku nudi preko domaćina stranice. */
  var IZ_MAPE = location.protocol === "file:";
  var BEZ_MAPE = "Isprava se otvara u inačici iz mape Aplikacija";
  function dvije(n) { return ("0" + n).slice(-2); }
  function danasnji() { var d = new Date(); return d.getFullYear() + "-" + dvije(d.getMonth() + 1) + "-" + dvije(d.getDate()); }
  var danas = danasnji();

  var pohrana = { radi: true, redni: 0, spremljeno: null, poruka: "" };
  var obavijesti = [];
  /* Zapis koji je ostao u pohrani jer se nije mogao sačuvati kao kopija. Dok postoji, ništa ga ne briše i ne prepisuje. */
  var nesacuvano = null;
  var pogled = { dopis: "D06", odgovori: null, uredi_rad: null, greske: {}, napomene: {} };
  var cekaOsvjezenje = false;
  /* Predmet je čitljiv tek kad prođe provjeru zapisa i kad ga motor može ocijeniti. */
  function provjeri(p) { return M.provjeriPredmet(p, pravilaZa(p), danas); }
  var ucitano = ucitaj();
  /* baza je stanje kakvo je u pohrani. Popravci naslijeđenih zapisa su izmjena ove kartice, pa se spremaju kao i svaka druga. */
  var baza = P.kopija(ucitano);
  var predmet = ucitano;
  var popravljeno = uskladiNaslijedjeno(predmet);

  /* ---------- Pohrana ---------- */
  /* Izvorni predmet kakav je u datoteci, uz identifikatore dokaza koji se izvode iz sadržaja (pohrana.js). */
  function izvorniPredmet() { var p = JSON.parse(izvorniTekst); P.dopuniIdentitete(p); return p; }
  function izvorniSirovi() { return JSON.parse(izvorniTekst); }
  function citajPohranu(k) { return SP.citaj(k); }
  function pisiPohranu(k, v) { return SP.pisi(k, v); }
  function brisiPohranu(k) { return SP.brisi(k); }
  function pohranaDostupna() { return SP.dostupno(KLJUC); }
  /* Čita zapis predmeta iz pohrane. Dokazi u pročitanom predmetu dobivaju identifikatore kao i u izvornom. */
  function procitajPohranu() {
    var sirovo = citajPohranu(KLJUC), r = P.procitaj(sirovo, ID, OTISAK, provjeri);
    r.sirovo = sirovo;
    try { if (r.omotnica && r.omotnica.predmet && typeof r.omotnica.predmet === "object") P.dopuniIdentitete(r.omotnica.predmet); } catch (err) { /* nečitljiv zapis ostaje kakav jest */ }
    return r;
  }
  function kopije() { try { var k = JSON.parse(citajPohranu(KLJUC_KOPIJA) || "[]"); return Array.isArray(k) ? k : []; } catch (err) { return []; } }
  /* Upis popisa kopija vrijedi tek kad se isti popis može i pročitati. Bez te potvrde kopija se ne smatra sačuvanom. */
  function pisiKopije(popis) {
    var tekst = JSON.stringify(popis);
    return pisiPohranu(KLJUC_KOPIJA, tekst) && citajPohranu(KLJUC_KOPIJA) === tekst;
  }
  function zapisKopije(razlog, stanjePredmeta, izvorOtisak, sirovo) {
    return { vrijeme: new Date().toISOString(), razlog: razlog, izvor_otisak: izvorOtisak || null, predmet: stanjePredmeta || null, sirovo: sirovo || null };
  }
  /* Vraća true samo ako je kopija stvarno upisana. Tko zove, ne smije brisati ni zamijeniti podatke dok to ne provjeri. */
  function sacuvajKopiju(razlog, stanjePredmeta, izvorOtisak, sirovo) {
    return pisiKopije(P.dodajKopiju(kopije(), zapisKopije(razlog, stanjePredmeta, izvorOtisak, sirovo)));
  }
  /* radnja: { hash, tekst } za poveznicu ili { gumbi: [{ a, tekst }] } za gumbe. trajno: obavijest se ne može zatvoriti dok vrijedi. */
  function dodajObavijest(id, vrsta, tekst, radnja, trajno) {
    obavijesti = obavijesti.filter(function (o) { return o.id !== id; });
    obavijesti.push({ id: id, vrsta: vrsta, tekst: tekst, radnja: radnja || null, trajno: !!trajno });
  }
  function makniObavijest(id) { obavijesti = obavijesti.filter(function (o) { return o.id !== id; }); }
  /* Zapis u pohrani ne može se primijeniti, a nije se mogao ni sačuvati kao kopija. Ostaje gdje jest:
     ne briše se i ne prepisuje, a nove izmjene se ne spremaju dok ga korisnik ne preuzme ili ne odluči nastaviti bez njega. */
  function zadrziZapis(razlog, predmetZapisa, izvorOtisak, sirovo, uvod) {
    nesacuvano = { razlog: razlog, predmet: predmetZapisa || null, izvor_otisak: izvorOtisak || null, sirovo: sirovo || null };
    dodajObavijest("nesacuvano", "upozorenje", uvod + " Nisu se mogle sačuvati ni kao kopija, jer je pohrana preglednika puna ili nedostupna. Zato su ostale netaknute u pregledniku. Nove izmjene ne spremaju se dok ranije ne preuzmete ili ne odlučite nastaviti bez njih.",
      { gumbi: [{ a: "preuzmi-nesacuvano", tekst: "Preuzmi ranije izmjene" }, { a: "odbaci-nesacuvano", tekst: "Nastavi bez njih" }] }, true);
  }
  function sat(iso) { var d = iso ? new Date(iso) : new Date(); return dvije(d.getHours()) + ":" + dvije(d.getMinutes()); }

  function ucitaj() {
    pohrana.radi = pohranaDostupna();
    if (!pohrana.radi) {
      dodajObavijest("pohrana", "upozorenje", "Ovaj preglednik ne dopušta spremanje. Izmjene vrijede samo dok je kartica otvorena. Prije zatvaranja preuzmite predmet ili sigurnosnu kopiju na zaslonu Izvješće.");
      return izvorniPredmet();
    }
    /* Izmjene spremljene prvom inačicom aplikacije ne mogu se pouzdano prenijeti, ali se ne bacaju. */
    var staro = citajPohranu(STARI_KLJUC);
    if (staro && !citajPohranu(KLJUC + ":v1")) {
      /* Stari zapis se ne briše. Oznaka da je obrađen upisuje se tek kad je kopija stvarno sačuvana, inače se pokušava pri idućem otvaranju. */
      var obradjeno = true;
      try { var s = JSON.parse(staro); if (s && s.predmet) { obradjeno = sacuvajKopiju("Izmjene iz prve inačice aplikacije", s.predmet, "v1"); if (obradjeno) dodajObavijest("v1", "info", "U pregledniku su nađene izmjene iz prve inačice aplikacije. Nisu primijenjene, a sačuvane su među kopijama na zaslonu Izvješće.", { hash: "#izvjesce", tekst: "Otvori kopije" }); } } catch (err) { /* nečitljivo, nema se što sačuvati */ }
      if (obradjeno) pisiPohranu(KLJUC + ":v1", "1");
    }
    var r = procitajPohranu();
    if (r.stanje === "u_redu") { pohrana.redni = r.omotnica.redni || 0; pohrana.spremljeno = r.omotnica.spremljeno || null; return r.omotnica.predmet; }
    /* Zapis koji se ne može primijeniti briše se tek kad je sačuvan kao kopija. Ako kopija ne uspije, zapis ostaje u pohrani. */
    if (r.stanje === "drugi_izvor") {
      if (sacuvajKopiju("Izmjene uz prethodnu inačicu predmeta", r.omotnica.predmet, r.omotnica.izvor_otisak)) {
        brisiPohranu(KLJUC);
        dodajObavijest("izvor", "upozorenje", "Datoteka predmeta promijenila se otkad ste zadnji put radili u aplikaciji. Vaše ranije izmjene nisu primijenjene na novu inačicu, ali su sačuvane i možete ih prenijeti.", { hash: "#izvjesce", tekst: "Otvori kopije" });
      } else zadrziZapis("Izmjene uz prethodnu inačicu predmeta", r.omotnica.predmet, r.omotnica.izvor_otisak, null, "Datoteka predmeta promijenila se otkad ste zadnji put radili u aplikaciji, pa vaše ranije izmjene nisu primijenjene na novu inačicu.");
    } else if (r.stanje === "neispravno") {
      if (sacuvajKopiju("Nečitljiv zapis iz preglednika", r.omotnica ? r.omotnica.predmet : null, null, r.omotnica ? null : r.sirovo)) {
        brisiPohranu(KLJUC);
        dodajObavijest("zapis", "upozorenje", "Izmjene spremljene u pregledniku nisu se mogle učitati. " + r.razlog + " Učitan je izvorni predmet, a zapis je sačuvan među kopijama.", { hash: "#izvjesce", tekst: "Otvori kopije" });
      } else zadrziZapis("Nečitljiv zapis iz preglednika", r.omotnica ? r.omotnica.predmet : null, null, r.sirovo, "Izmjene spremljene u pregledniku nisu se mogle učitati. " + r.razlog + " Učitan je izvorni predmet.");
    }
    return izvorniPredmet();
  }

  /* Prije svakog spremanja čita se što je u pohrani. Ako je u međuvremenu spremala druga kartica,
     njezine se izmjene spajaju s mojima polje po polje, pa nijedna kartica ne gazi drugu. */
  function spremi() {
    if (!pohrana.radi) { pohrana.poruka = "Izmjena nije spremljena. Vrijedi dok je kartica otvorena."; return false; }
    if (nesacuvano) {
      /* Prije prepisivanja još jednom se pokuša sačuvati raniji zapis. Dok to ne uspije, u pohranu se ne piše. */
      if (!sacuvajKopiju(nesacuvano.razlog, nesacuvano.predmet, nesacuvano.izvor_otisak, nesacuvano.sirovo)) {
        pohrana.poruka = "Izmjena nije spremljena, da ne prebriše ranije izmjene koje još nisu sačuvane. Vrijedi dok je kartica otvorena.";
        return false;
      }
      nesacuvano = null; makniObavijest("nesacuvano");
      dodajObavijest("izvor", "info", "Ranije izmjene sada su sačuvane među kopijama na zaslonu Izvješće.", { hash: "#izvjesce", tekst: "Otvori kopije" });
    }
    var izvor = izvorniPredmet();
    var r = procitajPohranu();
    var njihovo = r.stanje === "u_redu" ? r.omotnica.predmet : (r.stanje === "nema" ? izvor : null);
    pohrana.poruka = "";
    if (njihovo && !P.jednako(njihovo, baza)) {
      var s = P.spoji(baza, predmet, njihovo);
      primijeniSpajanje(s, njihovo);
      pohrana.poruka = s.sukobi.length ? "Druga kartica promijenila je isto polje. Zadržana je vrijednost iz ove kartice." : "Spojeno s izmjenama iz druge kartice." + (s.zadrzano.length ? " Zadržan je zapis koji je druga kartica uklonila, a ova mijenjala." : "");
    }
    var redni = Math.max(pohrana.redni, r.stanje === "u_redu" ? (r.omotnica.redni || 0) : 0) + 1;
    var ok;
    if (P.jednako(predmet, izvor)) ok = brisiPohranu(KLJUC);
    else {
      ok = pisiPohranu(KLJUC, JSON.stringify(P.omotnica(ID, OTISAK, predmet.revizija, redni, predmet, null, GRADNJA)));
      if (ok && !citajPohranu(KLJUC + ":izvor:" + OTISAK)) pisiPohranu(KLJUC + ":izvor:" + OTISAK, izvorniTekst);
    }
    if (!ok) { pohrana.poruka = "Izmjena nije spremljena, pohrana preglednika je puna ili nedostupna. Preuzmite predmet na zaslonu Izvješće."; return false; }
    pohrana.redni = redni; pohrana.spremljeno = new Date().toISOString();
    baza = P.kopija(predmet);
    cekaOsvjezenje = false;
    return true;
  }
  /* Preuzima spojeno stanje i kaže što se pri spajanju dogodilo, tako da se može pregledati.
     Ništa se ne odbacuje potiho: uz sukob se stanje druge kartice sačuva među kopijama. */
  function opisPutanje(putanja) {
    var m = /^radovi\[(.+?)\](?:\.dokazi\[(.+?)\])?(?:\.(.+))?$/.exec(putanja);
    if (!m) return putanja;
    var r = predmet.radovi.filter(function (x) { return P.kljucZapisa(x) === m[1]; })[0];
    var tekst = "rad " + (r ? r.oznaka : m[1]);
    if (m[2]) { var dk = r ? (r.dokazi || []).filter(function (x) { return P.kljucZapisa(x) === m[2]; })[0] : null; tekst += ", dokaz " + (dk && dk.naziv ? dk.naziv : "bez naziva"); }
    return tekst + (m[3] ? ", polje " + m[3].replace(/_/g, " ") : "");
  }
  function kratko(v) { var t = v == null || v === "" ? "prazno" : (typeof v === "object" ? JSON.stringify(v) : String(v)); return t.length > 60 ? t.slice(0, 57) + "…" : t; }
  function primijeniSpajanje(s, njihovo) {
    var uredjivani = pogled.uredi_rad ? rad(pogled.uredi_rad) : null, uid = uredjivani ? uredjivani.uid : null;
    predmet = s.rezultat;
    if (uid) { var isti = predmet.radovi.filter(function (x) { return x.uid === uid; })[0]; if (isti) pogled.uredi_rad = isti.oznaka; }
    if (s.preimenovano && s.preimenovano.length) {
      dodajObavijest("spajanje-novi", "info", s.preimenovano.map(function (x) { return "Druga kartica u isto je vrijeme dodala rad s oznakom " + x.stara + ". Zadržana su oba rada, a rad dodan u ovoj kartici sada nosi oznaku " + x.nova + "."; }).join(" "), { hash: "#radovi", tekst: "Otvori radove" });
    }
    if (s.zadrzano && s.zadrzano.length) {
      dodajObavijest("spajanje-zadrzano", "upozorenje", "Jedna je kartica uklonila zapis koji je druga u isto vrijeme mijenjala. Izmijenjeni zapis je zadržan cijel, da izmjena ne nestane: " + s.zadrzano.map(opisPutanje).join("; ") + ". Ako ga ipak treba ukloniti, uklonite ga ponovno.", { hash: "#radovi", tekst: "Otvori radove" });
    }
    if (s.sukobi.length) {
      var sacuvanoDrugo = sacuvajKopiju("Stanje druge kartice prije spajanja", P.kopija(njihovo), OTISAK);
      dodajObavijest("spajanje-sukob", "upozorenje", "Obje su kartice promijenile isto polje. Zadržana je vrijednost iz ove kartice. " + s.detalji.slice(0, 4).map(function (x) { return opisPutanje(x.put).replace(/^r/, "R") + ": ovdje " + kratko(x.moje) + ", u drugoj kartici " + kratko(x.njihovo) + "."; }).join(" ") + (s.detalji.length > 4 ? " I još " + (s.detalji.length - 4) + "." : "") + (sacuvanoDrugo ? " Stanje druge kartice sačuvano je među kopijama." : " Stanje druge kartice nije se moglo sačuvati među kopijama, jer je pohrana preglednika puna ili nedostupna. Vrijednosti iz druge kartice ispisane su samo ovdje."), sacuvanoDrugo ? { hash: "#izvjesce", tekst: "Otvori kopije" } : null);
    }
  }
  /* Izmjene spremljene ranijom inačicom aplikacije mogu nositi oznaku časopisa koja više ne odgovara nazivu.
     Uspoređuje se s datotekom predmeta: ako je naziv publikacije promijenjen, a oznaka nije, oznaka se određuje iznova. */
  function uskladiNaslijedjeno(p) {
    var izvor = izvorniPredmet(), promjena = false;
    p.radovi.forEach(function (r) {
      var izv = izvor.radovi.filter(function (x) { return x.oznaka === r.oznaka; })[0];
      if (!izv || r.uid || !izv.casopis_kljuc || r.casopis_kljuc !== izv.casopis_kljuc) return;
      if (M.normNaziv(r.casopis) === M.normNaziv(izv.casopis) || !M.normNaziv(r.casopis)) return;
      r.casopis_kljuc = kljucCasopisaU(p, r.casopis, r); promjena = true;
    });
    return promjena;
  }
  function tipkaSe() {
    var el = document.activeElement;
    if (!el || !el.tagName) return false;
    if (el.tagName === "TEXTAREA") return true;
    return el.tagName === "INPUT" && ["text", "number", "date", "url", "search"].indexOf(el.type) >= 0;
  }
  function preuzmiIzPohrane() {
    cekaOsvjezenje = false;
    var r = procitajPohranu();
    var njihovo = r.stanje === "u_redu" ? r.omotnica.predmet : (r.stanje === "nema" ? izvorniPredmet() : null);
    if (!njihovo || P.jednako(njihovo, predmet)) { if (njihovo) baza = P.kopija(njihovo); return; }
    var s = P.spoji(baza, predmet, njihovo);
    primijeniSpajanje(s, njihovo); baza = P.kopija(njihovo);
    if (r.stanje === "u_redu") { pohrana.redni = r.omotnica.redni || pohrana.redni; pohrana.spremljeno = r.omotnica.spremljeno || pohrana.spremljeno; }
    if (!P.jednako(predmet, njihovo)) spremi();
    pohrana.poruka = "Preuzete su izmjene iz druge kartice.";
    pogled.odgovori = null;
    crtaj(true);
  }
  window.addEventListener("storage", function (ev) {
    if (ev.key !== null && ev.key !== KLJUC) return;
    if (tipkaSe()) { cekaOsvjezenje = true; return; }
    preuzmiIzPohrane();
  });
  window.addEventListener("focus", function () { if (cekaOsvjezenje && !tipkaSe()) preuzmiIzPohrane(); });
  function brojIzmjena() { return P.brojRazlika(izvorniPredmet(), predmet); }

  /* ---------- Pomoćne funkcije ---------- */
  var POLJA_PRISTUPNIKA = ["ime", "titula", "ustanova", "ustanova_genitiv", "jedinica", "mjesto"];
  function poljePristupnika(k, naziv) { return '<label class="polje">' + e(naziv) + '<input type="text" data-a="pristupnik" data-k="' + k + '" value="' + e(predmet.pristupnik[k] || "") + '" autocomplete="off"></label>'; }
  /* Prazan predmet za vlastiti unos: isti oblik zapisa, bez radova, doprinosa i potvrda. Odgovori o postupku ostaju,
     jer ih pristupnik ionako mijenja na zaslonu Putovi. Datum izbora se briše, jer pripada prijašnjem predmetu. */
  function prazanPredmet(od) {
    var po = predmet.postupak, pr = predmet.pristupnik;
    /* Uz odgovore brze provjere postupak i polje dolaze iz njih. Natječaj se ne bilježi kao raspisan, jer to nitko nije potvrdio. */
    if (od) {
      var izOd = M.postupakIzOdgovora(od), zp = zapisPolja(izOd.podrucje_sifra, izOd.polje_sifra);
      po = { vrsta_mjesta: izOd.vrsta_mjesta, sadasnje: izOd.sadasnje, ciljno: izOd.ciljno, podrucje_sifra: izOd.podrucje_sifra, polje_sifra: izOd.polje_sifra, zaposlenik: izOd.zaposlenik, odabrani_put: null, datum_posljednjeg_izbora: izOd.datum_posljednjeg_izbora };
      pr = { podrucje: zp ? zp.podrucje_naziv.toLowerCase() : "", polje: zp ? zp.naziv.toLowerCase() : "" };
    }
    function otvoreno(dopuna) { var st = { stanje: "otvoreno", vrijednost: "", napomena: "", dokazi: [] }; if (dopuna) st.dopuna = dopuna; return st; }
    function imaDopunu(oz) { return (predmet.dopune || []).some(function (x) { return x.oznaka === oz; }) ? oz : null; }
    var novi = {
      verzija: predmet.verzija, id: predmet.id, vlastiti: true, revizija: 1, stanje_na_dan: danas, revizija_opis: "Vlastiti predmet, unesen u aplikaciji.",
      pristupnik: { ime: "Ime i prezime", titula: "dr. sc.", ustanova: "", ustanova_genitiv: "", ustanova_kratko: "", jedinica: "", mjesto: "", podrucje: pr.podrucje || "", polje: pr.polje || "", croris: "", mbz: "" },
      postupak: { vrsta_mjesta: po.vrsta_mjesta, sadasnje: po.sadasnje, ciljno: po.ciljno, podrucje_sifra: po.podrucje_sifra, polje_sifra: po.polje_sifra, zaposlenik: !!po.zaposlenik, datum_posljednjeg_izbora: od ? po.datum_posljednjeg_izbora : null, datum_pokretanja: null, natjecaj_otvoren: false, udio_radnog_vremena: 1, odabrani_put: po.odabrani_put || null, prethodni_izbori: [] },
      raniji_bodovi: { a1: null, a2: null, a3: null, glavni_autor: null, stanje: "otvoreno", dopuna: imaDopunu("D01"), napomena: "" },
      radovi: [], raniji_radovi: [], doprinosi: [], mentorstva: [],
      opci_uvjeti: { doktorat: otvoreno(), upisnik: otvoreno(), nastava: { normi_kumulativno: null, normi_nakon_izbora: null, stanje: "otvoreno", dopuna: imaDopunu("D03"), napomena: "", dokazi: [] }, anketa: otvoreno(), croris: otvoreno(), dodatni_uvjeti: otvoreno(imaDopunu("D04")) },
      dopune: (predmet.dopune || []).map(function (x) { return { oznaka: x.oznaka, naziv: x.naziv, izdaje: x.izdaje, rjesava: x.rjesava, stanje: "otvoreno", radnja: null }; })
    };
    /* Uz odgovore brze provjere odmah se bira prvi otvoreni put, da predmet ne započne s putom koji za njega ne postoji. */
    if (od) { var prviPut = M.ocijeniPredmet(novi, pravilaZa(novi), danas).putovi[0]; if (prviPut) novi.postupak.odabrani_put = prviPut.oznaka; }
    return novi;
  }
  /* Mogućnosti koje propis poznaje, a aplikacija ih ne računa (pravila, nije_uneseno). Svaka stavka nosi svoj izvor. */
  function popisNeunesenog(lista, uvod) {
    if (!lista || !lista.length) return "";
    return '<div class="neuneseno"><p class="tekst">' + e(uvod) + '</p><ul>' + lista.map(function (n) { return '<li class="tekst">' + e(n.naziv) + ' <span class="sitno">' + e(n.izvor) + "</span></li>"; }).join("") + "</ul></div>";
  }
  function e(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function put(datoteka) { return encodeURI(datoteka).replace(/#/g, "%23"); }
  /* Podaci iz predmeta mogu doći i iz uvezene kopije, pa se nikad ne umeću kao HTML ni kao proizvoljna adresa.
     Poveznica smije voditi samo na http ili https. Putanja u mapi smije biti relativna ili s oznakom diska.
     Sve drugo (npr. javascript: ili data:) ispisuje se kao običan tekst, bez poveznice. Obje funkcije vraćaju vrijednost spremnu za atribut href. */
  function sigurnaAdresa(u) { u = String(u == null ? "" : u).trim(); return /^https?:\/\/[^\s]+$/i.test(u) ? e(u) : ""; }
  function sigurnaPutanja(d) {
    d = String(d == null ? "" : d).trim();
    if (!d) return "";
    var k; try { k = put(d); } catch (err) { return ""; }
    if (/^[a-z][a-z0-9+.\-]*:/i.test(k) && !/^[a-z]:(%5C|\/)/i.test(k)) return "";
    return e(k);
  }
  function sigurniDoi(doi) { doi = String(doi == null ? "" : doi).trim(); if (!doi) return ""; try { return e("https://doi.org/" + put(doi)); } catch (err) { return ""; } }
  var NAZIV_STANJA = { dokumentirano: "Dokumentirano", za_potvrdu: "Za potvrdu", otvoreno: "Otvoreno", nije_primjenjivo: "Nije primjenjivo" };
  /* Znak nosi i tekst za čitače zaslona. opis === false ga izostavlja kad isto piše odmah do znaka. */
  function znak(stanje, v, opis) {
    v = v || 12;
    var tekst = opis === false ? "" : '<span class="vh">' + e(opis || NAZIV_STANJA[stanje] || "Nije primjenjivo") + ". </span>";
    if (stanje === "dokumentirano") return '<svg aria-hidden="true" width="' + v + '" height="' + v + '" viewBox="0 0 12 12"><circle cx="6" cy="6" r="6" fill="#1D4E9E"/></svg>' + tekst;
    if (stanje === "za_potvrdu") return '<svg aria-hidden="true" width="' + (v + 1) + '" height="' + v + '" viewBox="0 0 13 12"><path d="M6.5 0.5 L12.5 11.5 L0.5 11.5 Z" fill="#E2A400" stroke="#151515" stroke-width="1"/></svg>' + tekst;
    if (stanje === "otvoreno") return '<svg aria-hidden="true" width="' + v + '" height="' + v + '" viewBox="0 0 12 12"><rect width="12" height="12" fill="#C4331C"/></svg>' + tekst;
    return '<svg aria-hidden="true" width="' + v + '" height="' + v + '" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5" fill="none" stroke="#6B6B66" stroke-width="1.5"/></svg>' + tekst;
  }
  function stanje(s, tekst) { return '<span class="stanje">' + znak(s, 12, false) + e(tekst || NAZIV_STANJA[s]) + "</span>"; }
  function dopunaTag(oz) { return oz ? '<a class="dopuna" href="#dopune-' + e(oz) + '" title="Otvara dopunu ' + e(oz) + '">' + e(oz) + "</a>" : ""; }
  function dokazi(lista) {
    if (!lista || !lista.length) return "";
    return '<span class="dokazi">' + lista.map(function (d) {
      if (d.prilog) return vezaPriloga(d);
      if (d.datoteka && !IZ_MAPE) return '<span class="bez-veze" title="' + BEZ_MAPE + '">' + e(d.naziv) + "</span>";
      var adresa = d.datoteka ? sigurnaPutanja(d.datoteka) : sigurnaAdresa(d.url);
      if (!adresa) return '<span class="bez-veze"' + (d.datoteka || d.url ? ' title="Adresa nije poveznica koja se smije otvoriti"' : "") + ">" + e(d.naziv) + "</span>";
      return '<a href="' + adresa + '" target="_blank" rel="noopener">' + e(d.naziv) + "</a>";
    }).join("") + "</span>";
  }
  function naslovRada(r) {
    var naslov = r.kratki_naslov || r.naslov || "Rad bez naslova", adresa;
    if (IZ_MAPE && r.datoteka && (adresa = sigurnaPutanja(r.datoteka))) return '<a class="naslov-rada" href="' + adresa + '" target="_blank" rel="noopener">' + e(naslov) + "</a>";
    if (r.doi && (adresa = sigurniDoi(r.doi))) return '<a class="naslov-rada" href="' + adresa + '" target="_blank" rel="noopener" title="Otvara rad kod izdavača">' + e(naslov) + "</a>";
    if (r.url && (adresa = sigurnaAdresa(r.url))) return '<a class="naslov-rada" href="' + adresa + '" target="_blank" rel="noopener" title="Otvara javnu inačicu rada">' + e(naslov) + "</a>";
    return '<span class="naslov-rada"' + (r.datoteka ? ' title="' + BEZ_MAPE + '"' : "") + ">" + e(naslov) + "</span>";
  }
  function izbornik(akcija, vrijednost, opcije, dodatno) {
    return '<select class="mali" data-a="' + akcija + '" ' + (dodatno || "") + ">" + opcije.map(function (o) {
      return '<option value="' + e(o[0]) + '"' + (o[0] === vrijednost ? " selected" : "") + ">" + e(o[1]) + "</option>";
    }).join("") + "</select>";
  }
  var OPCIJE_STANJA = [["dokumentirano", "Dokumentirano"], ["za_potvrdu", "Za potvrdu"], ["otvoreno", "Otvoreno"]];
  /* Pravila prate polje iz predmeta. Kad se predmet zamijeni ili se polje promijeni, biraju se iznova, zajedno s oznakom inačice. */
  function odaberiPravila() { var nova = pravilaZa(predmet); if (nova !== pravila) { pravila = nova; GRADNJA = M.gradnja(pravila); } }
  function ocjena() { odaberiPravila(); return M.ocijeniPredmet(predmet, pravila, danas); }
  function razina(k) { return pravila.razine[k] || pravila.razine.nema; }
  function rad(oznaka) { return predmet.radovi.filter(function (r) { return r.oznaka === oznaka; })[0] || null; }
  function naslovPostupka(p) {
    if (p && p.vrsta === "reizbor") return "Reizbor na radno mjesto " + razina(predmet.postupak.sadasnje).naziv_genitiv;
    return "Izbor na radno mjesto " + razina(predmet.postupak.ciljno).naziv_genitiv;
  }
  function greska(k) { return pogled.greske[k] ? '<span class="greska" role="alert">' + e(pogled.greske[k]) + "</span>" : ""; }
  function napomenaPolja(k) { return pogled.napomene[k] ? '<span class="napomena-polja" role="status">' + e(pogled.napomene[k]) + "</span>" : ""; }
  function hrBroj(n, jedan, dva, pet) { var m = Math.abs(n) % 100, j = m % 10; return n + " " + (m > 10 && m < 20 ? pet : (j === 1 ? jedan : (j >= 2 && j <= 4 ? dva : pet))); }

  /* Ako odabrani put nije otvoren za predmet, bira se prvi otvoreni i to se jasno kaže. Ništa se ne zamjenjuje potiho. */
  function osigurajPut() {
    var o = ocjena();
    if (!o.putovi.length || o.odabrani) return false;
    var stari = predmet.postupak.odabrani_put, novi = o.putovi[0];
    predmet.postupak.odabrani_put = novi.oznaka;
    dodajObavijest("put", "upozorenje", "Put " + (pravila.putovi[stari] ? pravila.putovi[stari].naziv : String(stari)) + " nije otvoren za ovaj predmet. Odabran je put " + novi.naziv + ". Možete ga promijeniti u izborniku Put.");
    return true;
  }
  /* Par istog postupka uz druge kriterije, npr. izbor na više mjesto uz redovne i uz prijelazne. */
  function parPuta(o, p, rezim) {
    return o.putovi.filter(function (x) { return x.vrsta === p.vrsta && x.rezim === rezim; })[0] || null;
  }

  /* ---------- Navigacija ---------- */
  var ZASLONI = [["pocetak", "Početak"], ["pregled", "Pregled"], ["putovi", "Putovi"], ["radovi", "Radovi"], ["doprinosi", "Doprinosi"], ["opci", "Nastava i opći uvjeti"], ["dopune", "Dopune"], ["izvjesce", "Izvješće"], ["kako", "Kako radi"]];
  /* Adresa je oblika #zaslon ili #zaslon-oznaka, npr. #dopune-D04. Samo slova, znamenke i crtica,
     jer objavljena inačica drugačiji oblik ne prenosi. Bez adrese se vlastiti predmet otvara na Pregledu,
     gdje piše što još nedostaje, a posjetitelj bez predmeta na Početku, gdje je brza provjera. */
  function dijeloviAdrese() { var h; try { h = decodeURIComponent((location.hash || (vlastitiPredmet() ? "#pregled" : "#pocetak")).slice(1)); } catch (err) { h = "pregled"; } var i = h.indexOf("-"); return i < 0 ? [h] : [h.slice(0, i), h.slice(i + 1)]; }
  function trenutni() { var h = dijeloviAdrese()[0]; return ZASLONI.some(function (z) { return z[0] === h; }) ? h : "pregled"; }
  function statusPohrane() {
    if (!pohrana.radi) return "Spremanje nije dostupno. Izmjene vrijede dok je kartica otvorena.";
    var n = brojIzmjena();
    if (nesacuvano) return "Ranije izmjene čekaju u pregledniku i nisu sačuvane kao kopija. Nove izmjene ne spremaju se dok ih ne preuzmete." + (n ? " U ovoj kartici: " + hrBroj(n, "izmjena", "izmjene", "izmjena") + "." : "");
    if (!n) return "Predmet je jednak datoteci predmet.js." + (pohrana.poruka ? " " + pohrana.poruka : "");
    return hrBroj(n, "izmjena", "izmjene", "izmjena") + " u pregledniku, spremljeno u " + sat(pohrana.spremljeno) + "." + (pohrana.poruka ? " " + pohrana.poruka : "");
  }
  function nav(t, o) {
    var p = predmet.pristupnik, po = predmet.postupak;
    var izbor = o.putovi.length ? '<label class="polje nav-put">Put<select data-a="put">' + o.putovi.map(function (x) { return '<option value="' + x.oznaka + '"' + (x.oznaka === po.odabrani_put ? " selected" : "") + ">" + e(x.naziv) + "</option>"; }).join("") + "</select></label>" : "";
    var zadnja = kopije().filter(function (k) { return k.razlog === "Prije vraćanja izvornog predmeta"; })[0];
    return '<nav class="nav" aria-label="Glavna navigacija">' +
      '<a class="znak-rijec" href="#pregled"><svg aria-hidden="true" width="46" height="14" viewBox="0 0 46 14"><circle cx="7" cy="7" r="7" fill="#1D4E9E"/><rect x="16" y="0" width="14" height="14" fill="#C4331C"/><path d="M39 0 L46 14 L32 14 Z" fill="#E2A400"/></svg>zvanje</a>' +
      '<div class="nav-predmet"><span class="oznaka">Predmet</span><b>' + e(p.ime) + '</b><span class="tekst">' + e(razina(po.sadasnje).naziv) + " → " + e(razina(po.ciljno).naziv) + '</span><span class="sitno">Revizija ' + e(predmet.revizija == null ? "bez oznake" : predmet.revizija) + " · " + M.hrDatum(predmet.stanje_na_dan) + "</span>" + izbor + "</div>" +
      '<div class="nav-veze">' + ZASLONI.map(function (z) { return '<a href="#' + z[0] + '"' + (z[0] === t ? ' aria-current="page"' : "") + ">" + z[1] + "</a>"; }).join("") + "</div>" +
      '<div class="nav-dno"><span class="nav-status" role="status">' + e(statusPohrane()) + "</span>" +
      (brojIzmjena() ? '<button type="button" class="gumb mali" data-a="vrati-izvorno">Vrati izvorni predmet</button>' : (zadnja ? '<button type="button" class="gumb mali" data-a="ponisti-vracanje">Poništi vraćanje</button>' : "")) +
      '<span class="nav-gradnja" title="Inačica aplikacije i pravila kojima je izrađen prikaz">' + e(GRADNJA.kratko) + "</span>" +
      '<span class="nav-pravila">Pravila na snazi<br>Zakon NN 119/22 i 110/26<br>Kriteriji NN 42/26<br>Stanje propisa ' + M.hrDatum(pravila.stanje_propisa) +
      (IZ_MAPE ? "" : "<br><br>Objavljena inačica<br>Učitane isprave ostaju u ovom pregledniku") + "</span></div></nav>";
  }
  function zaglavlje(oznaka, naslov, uvod, desno) {
    return '<header class="red-izmedju"><div class="stupac g16" style="min-width:0"><span class="oznaka">' + e(oznaka) + '</span><h1 id="naslov" tabindex="-1">' + e(naslov) + "</h1>" + (uvod ? '<p class="uvod">' + uvod + "</p>" : "") + "</div>" + (desno || "") + "</header>";
  }
  /* Prekidač kriterija mijenja odabrani put. Oba gumba uvijek postoje, a nedostupni je isključen uz objašnjenje. */
  function prekidacRezima(o, p) {
    return '<div class="prekidac" role="group" aria-label="Kriteriji">' + ["redovni", "prijelazni"].map(function (r) {
      var par = parPuta(o, p, r), aktivan = p.rezim === r;
      var zasto = par ? "" : (r === "prijelazni" ? (o.nadjeno.prijelazno_vrijedi ? "Za ovaj postupak prijelazni kriteriji nisu uneseni" : "Prijelazni kriteriji ne vrijede na dan " + M.hrDatum(o.nadjeno.datum)) : "Za ovaj postupak redovni kriteriji nisu dostupni");
      return '<button type="button" data-a="rezim" data-v="' + r + '" aria-pressed="' + aktivan + '"' + (par ? "" : ' disabled title="' + e(zasto) + '"') + ">" + pravila.rezimi[r].naziv + "</button>";
    }).join("") + "</div>";
  }
  var LEGENDA = '<div class="legenda" aria-label="Legenda">' + stanje("dokumentirano") + stanje("za_potvrdu") + stanje("otvoreno") + "</div>";
  function obavijestiHtml() {
    if (!obavijesti.length) return "";
    return '<div class="poruke">' + obavijesti.map(function (o) {
      var veza = o.radnja && o.radnja.hash ? ' <a href="' + e(o.radnja.hash) + '">' + e(o.radnja.tekst) + "</a>" : "";
      var gumbi = o.radnja && o.radnja.gumbi ? o.radnja.gumbi.map(function (g) { return '<button type="button" class="gumb mali" data-a="' + e(g.a) + '">' + e(g.tekst) + "</button>"; }).join("") : "";
      return '<div class="poruka ' + (o.vrsta === "upozorenje" ? "upozorenje" : "info") + '" role="' + (o.vrsta === "upozorenje" ? "alert" : "status") + '">' + znak(o.vrsta === "upozorenje" ? "otvoreno" : "dokumentirano", 12, o.vrsta === "upozorenje" ? "Upozorenje" : "Obavijest") + '<p class="tekst16">' + e(o.tekst) + veza + "</p>" + gumbi + (o.trajno ? "" : '<button type="button" class="gumb mali" data-a="zatvori-obavijest" data-v="' + e(o.id) + '">Zatvori</button>') + "</div>";
    }).join("") + "</div>";
  }
  function bezPuta(o, oznaka) {
    var tekst = !o.pravila_unesena
      ? "Za vrstu radnog mjesta, područje i polje upisane u predmetu pravila nisu unesena. Aplikacija zasad računa znanstveno-nastavna mjesta u ovim poljima: " + (REG.unesena().map(function (x) { return x.naziv.toLowerCase(); }).join(", ") || "nijedno") + ". Zato ovom predmetu ne dodjeljuje bodove."
      : "Za sadašnje i ciljno radno mjesto upisano u predmetu nema otvorenog puta.";
    return zaglavlje(oznaka, "Nema puta za ocjenu", e(tekst)) + '<p class="tekst16">Odgovore možete promijeniti na zaslonu <a href="#putovi">Putovi</a>.</p>' + (o.pravila_unesena ? "" : '<div class="gumbi">' + vezaObavijesti() + "</div>");
  }
  function biljeskePuta(p) {
    var b = [];
    if (!p.provjereno) b.push("Tablice za ovaj postupak i razinu prepisane su iz propisa i nisu provjerene na stvarnom predmetu.");
    if (p.neocijenjeno.length) b.push("Aplikacija ne ocjenjuje: " + p.neocijenjeno.join(", ") + ". Zato put ne može biti dokumentiran.");
    if (p.bez_natjecaja) b.push("Put postoji po Zakonu, ali u predmetu nije zabilježen raspisan natječaj.");
    if (p.tumacenje) b.push(p.tumacenje);
    return b.length ? '<div class="obavijest biljeska">' + znak("za_potvrdu", 14, "Napomena") + '<p class="tekst16">' + e(b.join(" ")) + "</p></div>" : "";
  }

  /* ---------- 1. Pregled ---------- */
  function sazetakPuta(p) {
    var n = p.uvjet("bodovi_nakon"), k = p.uvjet("bodovi_kumulativno"), t;
    if (p.neocijenjeno.length) t = "Dio uvjeta aplikacija ne ocjenjuje: " + p.neocijenjeno.join(", ") + ".";
    else if (n && n.stanje === "otvoreno") t = "Nedostaje " + M.fmtManjak(n.prijenos.manjak_ukupno) + " boda " + (p.bez_prethodnog ? "" : "nakon izbora ") + "na ubrojenim radovima.";
    else if (k && k.stanje === "otvoreno") t = k.ostvareno_broj == null ? (n ? "Bodovi nakon izbora dovoljni su. " : "") + "Karijerni zbroj čeka ranija izvješća." : "Karijernom zbroju nedostaje " + M.fmtManjak(k.prijenos.manjak_ukupno) + " boda.";
    else if (p.stanje_uvjeta === "dokumentirano") t = "Svi uvjeti su dokumentirani.";
    else if (p.stanje_uvjeta === "za_potvrdu") t = "Uvjeti su ispunjeni na radnim tvrdnjama. Preostaje ih potvrditi ispravama.";
    else { var otv = p.uvjeti.filter(function (u) { return u.stanje === "otvoreno"; }).map(function (u) { return u.naziv; }); t = "Bodovi su dovoljni. Otvoreno: " + otv.slice(0, 3).join(", ") + (otv.length > 3 ? " i još " + (otv.length - 3) : "") + "."; }
    if (p.vrsta === "reizbor") t = "Pričuvni put ako zahtjev za viši izbor izostane ili ne uspije. " + t;
    if (p.bez_natjecaja) t = "U predmetu nije zabilježen raspisan natječaj. Ocjena pokazuje stanje za slučaj da se raspiše. " + t;
    if (!p.provjereno) t += " Tablice za ovu razinu nisu provjerene na stvarnom predmetu.";
    return t;
  }
  function celijaRadovi(p) {
    var n = p.uvjet("bodovi_nakon"), k = p.uvjet("bodovi_kumulativno"), d = "", ds = "dokumentirano", glavni = n || k;
    if (!glavni) return "";
    var glavno = n ? M.fmt(n.ostvareno_broj) + " od " + M.broj(n.potrebno_broj) + (p.bez_prethodnog ? " za izbor" : " nakon izbora") : (k.ostvareno_broj == null ? "Karijerni zbroj čeka podatke" : M.fmt(k.ostvareno_broj) + " od " + M.broj(k.potrebno_broj) + " kumulativno");
    if (n && k) { d = "Kumulativno " + (k.ostvareno_broj == null ? "čeka ranija izvješća" : M.fmt(k.ostvareno_broj) + " od " + M.broj(k.potrebno_broj)) + "."; ds = k.stanje; }
    if (p.uvjet("samostalni")) {
      d = "Samostalni radovi " + p.uvjet("samostalni").ostvareno + " od " + p.uvjet("samostalni").potrebno + ", rad na hrvatskom " + p.uvjet("hrvatski").ostvareno + " od " + p.uvjet("hrvatski").potrebno + ", časopisi u WoSCC-u ili Scopusu " + p.uvjet("wos_scopus").ostvareno + " od " + p.uvjet("wos_scopus").potrebno + ".";
      ds = M.najgore([p.uvjet("samostalni").stanje, p.uvjet("hrvatski").stanje, p.uvjet("wos_scopus").stanje]);
    } else if (p.uvjet("glavni_autor") && !d) { d = "Glavni ili samostalni autor " + p.uvjet("glavni_autor").ostvareno + " od " + p.uvjet("glavni_autor").potrebno + "."; ds = p.uvjet("glavni_autor").stanje; }
    return '<div class="celija"><span class="oznaka">Radovi</span><span class="glavno">' + znak(glavni.stanje) + e(glavno) + "</span>" + (d ? '<span class="tekst" style="display:flex;gap:8px"><span style="margin-top:5px;display:inline-flex">' + znak(ds) + "</span><span>" + e(d) + "</span></span>" : "") + "</div>";
  }
  function celijaDoprinosi(p) {
    var u = p.uvjet("doprinosi");
    return '<div class="celija"><span class="oznaka">Doprinosi</span><span class="glavno">' + znak(u.stanje) + u.ostvareno_broj + " ubrojeno za " + u.potrebno_broj + '</span><span class="tekst">' + e(u.napomena || "Nema ubrojenih doprinosa") + ". Dokumentirano " + u.dokumentirano_broj + "." + (u.otvoreno_broj ? " Bez dokaza i izvan zbroja " + e(u.otvoreni.join(", ")) + "." : "") + "</span></div>";
  }
  function celijaOpci(p) {
    var opci = p.uvjeti.filter(function (u) { return u.podrucje === "opci"; });
    var otv = opci.filter(function (u) { return u.stanje === "otvoreno"; }), zp = opci.filter(function (u) { return u.stanje === "za_potvrdu"; });
    var glavno = otv.length ? hrBroj(otv.length, "uvjet otvoren", "uvjeta otvorena", "uvjeta otvoreno") : (zp.length ? "Za potvrdu" : "Dokumentirano");
    var d = otv.length ? "Otvoreno: " + otv.map(function (u) { return u.naziv; }).join(", ") + "." : (zp.length ? "Za potvrdu: " + zp.map(function (u) { return u.naziv; }).join(", ") + "." : "Svi opći uvjeti imaju ispravu u spisu.");
    return '<div class="celija"><span class="oznaka">Opći uvjeti</span><span class="glavno">' + znak(p.stanje_podrucja.opci) + e(glavno) + '</span><span class="tekst">' + e(d) + "</span></div>";
  }
  function pregled() {
    var o = ocjena(), r = o.rokovi, p = predmet.pristupnik, po = predmet.postupak;
    if (!o.putovi.length) return bezPuta(o, "Pregled predmeta");
    var putovi = o.putovi.map(function (x) {
      var odabran = x.oznaka === po.odabrani_put;
      return '<article class="put' + (x.bez_natjecaja ? " mirno" : "") + (odabran ? " odabran" : "") + '"><span class="redni">' + x.redni + '</span><div class="naslov"><h3 style="font-size:20px">' + e(x.vrsta === "reizbor" ? "Reizbor na radno mjesto " + razina(po.sadasnje).naziv_genitiv + ", " + pravila.rezimi[x.rezim].naziv.toLowerCase() : x.naziv) + '</h3><span class="sitno">' + e(x.izvor) + '</span><p class="tekst16" style="margin-top:4px">' + e(sazetakPuta(x)) + "</p>" +
        (odabran ? '<span class="oznaka odabrano">Odabrani put, vrijedi za dopise i izvješće</span>' : '<button type="button" class="gumb mali" style="align-self:flex-start" data-a="odaberi-put" data-v="' + x.oznaka + '">Odaberi ovaj put</button>') + "</div>" +
        celijaRadovi(x) + celijaDoprinosi(x) + celijaOpci(x) + "</article>";
    }).join("");
    var nijeUneseno = popisNeunesenog(o.nadjeno.nije_uneseno, "Propis poznaje i mogućnosti koje aplikacija ne računa. Provjerite odnosi li se koja na vaš predmet.");
    var kljucne = predmet.dopune.filter(function (d) { return d.stanje === "otvoreno" && d.radnja === "dopis"; }).slice(0, 3).map(function (d) {
      return '<div class="stupac g8"><a href="#dopune-' + e(d.oznaka) + '" style="font-size:13px;font-weight:500;letter-spacing:.06em">' + e(d.oznaka) + "</a><h3>" + e(d.naziv) + '</h3><span class="tekst">' + e(d.rjesava) + " Izdaje: " + e(d.izdaje) + ".</span></div>";
    }).join("");
    var imaRokova = M.kalendar(predmet, pravila, danas).dogadjaji.length > 0;
    var rokovi = '<div class="stupac g16"><section class="rokovi" aria-label="Rokovi">' +
      (r.izbor ? "<div><b>" + M.hrDatum(r.izbor) + '</b><span class="tekst">Posljednji izbor, ' + e(razina(po.sadasnje).naziv) + "</span></div>" +
        "<div><b>" + M.hrDatum(r.najranije_pokretanje) + '</b><span class="tekst">Najraniji datum pokretanja postupka</span></div>' : '<div><b>Prvi izbor</b><span class="tekst">Pristupnik nema prethodni izbor na znanstveno-nastavno mjesto' + (r.sacuvano.zapisa || r.sacuvano.datum ? ". Raniji zapisi o izborima sačuvani su u predmetu, ali se ne primjenjuju" : "") + "</span></div>") +
      "<div><b>" + (r.rok_za_dokaze ? M.hrDatum(r.rok_za_dokaze) : "+ " + pravila.rokovi.rok_za_dokaze_dana + " dana") + '</b><span class="tekst">Rok za dokaze i za izbor kriterija' + (r.rok_za_dokaze ? ", pokretanje " + M.hrDatum(r.pokretanje) : ", od pokretanja") + "</span></div>" +
      (r.istek ? '<div style="padding-right:0"><b>' + M.hrDatum(r.istek) + '</b><span class="tekst">Istek izbora, potvrditi u kadrovskoj službi</span></div>' : "") + "</section>" +
      (r.upozorenja.length ? '<div class="obavijest biljeska">' + znak("otvoreno", 14, "Upozorenje") + '<p class="tekst16">' + e(r.upozorenja.join(" ")) + "</p></div>" : "") +
      '<div class="gumbi">' + (imaRokova ? '<button type="button" class="gumb mali" data-a="kalendar">Preuzmi rokove za kalendar</button>' : "") + vezaKriterija(zapisPolja(po.podrucje_sifra, po.polje_sifra), "Svi kriteriji za polje " + p.polje) + '</div><p class="tekst" role="status" id="kalendar-poruka">' + e(pogled.napomene.kalendar || "") + "</p></div>";
    return zaglavlje("Pregled predmeta · revizija " + (predmet.revizija == null ? "bez oznake" : predmet.revizija) + " od " + M.hrDatum(predmet.stanje_na_dan), naslovPostupka(o.odabrani), e(p.titula + " " + p.ime + ", " + p.ustanova + ". Znanstveno područje " + p.podrucje + ", polje " + p.polje + " (" + po.polje_sifra + ").") + (predmet.revizija_opis ? '<br><span class="tekst">' + e(predmet.revizija_opis) + "</span>" : "")) +
      rokovi + nedostajeHtml(o.odabrani) +
      '<section class="stupac g8"><div class="red-izmedju" style="padding-bottom:16px;align-items:baseline"><h2>Otvoreni putovi</h2>' + LEGENDA + "</div>" + putovi + nijeUneseno + "</section>" +
      (kljucne ? '<section class="stupac g24"><div class="red-izmedju" style="align-items:baseline"><h2>Što još odlučuje</h2><a href="#dopune" style="font-size:15px">Sve dopune</a></div><div class="tri">' + kljucne + "</div></section>" : "") +
      (vlastitiPredmet() ? "" : '<section class="stupac g8"><h2>Vaš predmet</h2><p class="tekst16" style="max-width:720px">Ovo je izmišljeni predmet. Svoj predmet započinjete na zaslonu <a href="#pocetak">Početak</a>.</p></section>');
  }

  /* ---------- 2. Putovi ---------- */
  function odgovoriIzPredmeta() {
    var po = predmet.postupak;
    return { vrsta_mjesta: po.vrsta_mjesta, sadasnje: po.sadasnje, ciljno: po.ciljno, podrucje: po.podrucje_sifra, polje: po.polje_sifra, zaposlenik: !!po.zaposlenik, datum_posljednjeg_izbora: po.datum_posljednjeg_izbora || "", natjecaj_otvoren: !!po.natjecaj_otvoren };
  }
  function putovi() {
    var po = predmet.postupak;
    var od = pogled.odgovori || (pogled.odgovori = odgovoriIzPredmeta());
    var referentni = M.jeDatum(po.datum_pokretanja) ? po.datum_pokretanja : danas;
    var n = M.pronadjiPutove(od, pravila, referentni);
    var razlicito = !P.jednako(od, odgovoriIzPredmeta());
    var podrucje = REG.katalog.filter(function (x) { return x.sifra === od.podrucje; })[0];
    function radio(v, naziv) { return '<label class="kvacica"><input type="radio" name="vrsta" data-a="odgovor" data-k="vrsta_mjesta" value="' + v + '"' + (od.vrsta_mjesta === v ? " checked" : "") + ">" + naziv + "</label>"; }
    function sel(k, opcije) { return '<select data-a="odgovor" data-k="' + k + '">' + opcije.map(function (o) { return '<option value="' + o[0] + '"' + (od[k] === o[0] ? " selected" : "") + ">" + e(o[1]) + "</option>"; }).join("") + "</select>"; }
    var mjesta = [["docent", "Docent"], ["izvanredni", "Izvanredni profesor"], ["redoviti", "Redoviti profesor"], ["trajni", "Redoviti profesor u trajnom izboru"]];
    function pitanje(br, naslov, sadrzaj, prvo) {
      return '<fieldset class="pitanje' + (prvo ? " prvo" : "") + '"><legend>' + br + '</legend><div class="stupac g12" style="flex:1 1 240px;min-width:0"><span style="font-size:18px;line-height:32px;font-weight:500">' + naslov + "</span>" + sadrzaj + "</div></fieldset>";
    }
    var dvaStupca = 'style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:16px 24px"';
    var bezIzbora = od.sadasnje === "nema";
    var povijest = bezIzbora ? { zapisa: (po.prethodni_izbori || []).length, datum: M.jeDatum(po.datum_posljednjeg_izbora) ? po.datum_posljednjeg_izbora : (po.sacuvani_datum_izbora || null) } : { zapisa: 0, datum: null };
    var povijestHtml = bezIzbora && (povijest.zapisa || povijest.datum) ? '<span class="tekst" role="status">U predmetu ' + (povijest.zapisa ? (povijest.zapisa === 1 ? "je zabilježen 1 raniji izbor" : "su zabilježena " + povijest.zapisa + " ranija izbora") : "") + (povijest.zapisa && povijest.datum ? " i " : "") + (povijest.datum ? "datum posljednjeg izbora" : "") + ". Uz odgovor bez prethodnog izbora ti se zapisi čuvaju, ali se ne primjenjuju: nema rokova koji teku od izbora, broje se svi radovi, a bodovi i radovi upisani iz ranijih izbora ne zbrajaju se. Sve se vraća kad ponovno odaberete sadašnje mjesto.</span>" : "";
    var obrazac = '<form style="flex:3 1 460px;min-width:0;display:flex;flex-direction:column" onsubmit="return false">' +
      pitanje("01", "Vrsta radnog mjesta", "<div " + dvaStupca.replace("16px 24px", "0 24px") + ">" + radio("znanstveno-nastavno", "Znanstveno-nastavno") + radio("znanstveno", "Znanstveno") + radio("umjetnicko-nastavno", "Umjetničko-nastavno") + radio("nastavno", "Nastavno") + "</div>", true) +
      pitanje("02", "Sadašnje i ciljno mjesto", "<div " + dvaStupca + '><label class="polje">Sadašnje' + sel("sadasnje", [["nema", "Bez prethodnog izbora"]].concat(mjesta)) + '</label><label class="polje">Ciljno' + sel("ciljno", mjesta) + "</label></div>") +
      pitanje("03", "Područje i polje", "<div " + dvaStupca + '><label class="polje">Područje' + sel("podrucje", REG.katalog.map(function (x) { return [x.sifra, (/^\d$/.test(x.sifra) ? x.sifra + ". " : "") + x.naziv]; })) + "</label>" +
        (podrucje && podrucje.polja ? '<label class="polje">Polje' + sel("polje", podrucje.polja.map(function (x) { return [x.sifra, x.sifra + ". " + x.naziv]; })) + "</label>" : '<span class="tekst" style="align-self:end;padding-bottom:10px">Polja ovog područja još nisu unesena.</span>') + "</div>") +
      pitanje("04", "Ustanova, zaposlenje i natječaj", '<label class="polje">Ustanova koja provodi izbor<input type="text" value="' + e(predmet.pristupnik.ustanova) + '" readonly></label><label class="kvacica"><input type="checkbox" data-a="odgovor" data-k="zaposlenik"' + (od.zaposlenik ? " checked" : "") + '>Pristupnik je zaposlen na ovoj ustanovi</label><label class="kvacica"><input type="checkbox" data-a="odgovor" data-k="natjecaj_otvoren"' + (od.natjecaj_otvoren ? " checked" : "") + ">Raspisan je natječaj za ciljno mjesto</label>") +
      pitanje("05", "Posljednji izbor i profil", "<div " + dvaStupca + '><label class="polje">Datum posljednjeg izbora<input type="date" data-a="odgovor" data-k="datum_posljednjeg_izbora" max="' + danas + '" value="' + e(bezIzbora ? "" : od.datum_posljednjeg_izbora) + '"' + (bezIzbora ? " disabled" : "") + ">" + greska("odgovor:datum_posljednjeg_izbora") + '</label><label class="polje">CroRIS profil<input type="text" value="' + e(predmet.pristupnik.croris) + '" readonly></label></div><span class="tekst">Kad se datum izbora promijeni, radovi se iznova razvrstavaju na one do izbora i one nakon njega. Obrane pod mentorstvom broje se iznova iz popisa s datumima. Ako se izbor pomakne na kasniji datum, ostale tvrdnje vezane uz razdoblje nakon izbora vraćaju se na potvrdu.</span>' + povijestHtml) + "</form>";

    var rijeci = ["Nema otvorenog puta", "Otvoren je jedan put", "Otvorena su dva puta", "Otvorena su tri puta", "Otvorena su četiri puta", "Otvoreno je pet putova", "Otvoreno je šest putova", "Otvoreno je sedam putova"];
    var red = pravila.rezimi.redovni;
    var ploca = '<aside class="ploca" style="flex:2 1 320px;min-width:0" aria-label="Rezultat"><div style="display:flex;align-items:center;gap:14px">' + znak(n.putovi.length ? "dokumentirano" : "otvoreno", 28, n.putovi.length ? "Ima otvorenih putova" : "Nema otvorenog puta") + "<h2>" + rijeci[n.putovi.length] + '</h2></div><dl class="popis">' +
      n.putovi.map(function (k) { return '<div><dt class="oznaka">' + pravila.putovi[k].redni + "</dt><dd>" + e(pravila.putovi[k].naziv) + '</dd><dd class="sitno">' + e(pravila.putovi[k].izvor) + "</dd></div>"; }).join("") + "</dl>" +
      '<p class="tekst">Prijelazni kriteriji provjeravaju se prema ' + (M.jeDatum(po.datum_pokretanja) ? "danu pokretanja postupka, " + M.hrDatum(referentni) : "današnjem danu, " + M.hrDatum(referentni) + ", jer datum pokretanja još nije upisan") + ". Vrijede za postupke od " + M.hrDatum(pravila.vrijedi_od) + " do " + M.hrDatum(pravila.prijelazno_do) + (od.natjecaj_otvoren ? "" : " Natječaj je put koji Zakon otvara, a u odgovorima nije označeno da je raspisan.") + "</p>" +
      popisNeunesenog(n.nije_uneseno, "Aplikacija ne računa:") +
      (n.pravila_unesena
        ? '<dl class="popis"><div><dt class="oznaka">Radovi</dt><dd>' + e(red.izvor) + ", bodovi u skupinama a1, a2 i a3</dd></div><div><dt class=\"oznaka\">Doprinosi</dt><dd>" + e(red.doprinosi.izvor) + '</dd></div><div><dt class="oznaka">Prijelazno, na zahtjev</dt><dd>Prilozi I. i II., do ' + M.hrDatum(pravila.prijelazno_do) + "</dd></div></dl>" +
          '<p class="tekst" role="status">' + (razlicito ? "Odgovori se razlikuju od predmeta. Primjenjuju se svi zajedno, tek pritiskom na gumb." : "Odgovori odgovaraju predmetu.") + "</p>" + greska("odgovori") +
          '<div class="gumbi"><button type="button" class="gumb puni" data-a="primijeni-odgovore"' + (razlicito && n.putovi.length ? "" : " disabled") + '>Primijeni na predmet</button>' + (razlicito ? '<button type="button" class="gumb" data-a="odbaci-odgovore">Odbaci</button>' : "") + "</div>"
        : '<div class="obavijest">' + znak("otvoreno") + '<p class="tekst16">Pravila za ovaj odabir još nisu unesena. Postupak i rokovi isti su za sva područja.</p></div><div class="gumbi">' + vezaObavijesti() + "</div>") + "</aside>";

    var tablica = '<section class="stupac g16"><h2>Isti model, druga mjera u svakom području</h2><div class="klizi" tabindex="0" role="region" aria-label="Područja i njihove mjere"><table class="tablica" style="min-width:640px"><thead><tr><th scope="col">Područje</th><th scope="col">Što se broji</th><th scope="col">Izvor u kriterijima</th><th scope="col">Pravila</th></tr></thead><tbody>' +
      REG.katalog.map(function (x) {
        var unesenaPolja = REG.unesena().filter(function (u) { return u.podrucje === x.sifra; }).map(function (u) { return u.naziv; });
        return "<tr" + (x.sifra === od.podrucje ? ' style="background:var(--list)"' : "") + '><td style="white-space:nowrap' + (x.sifra === od.podrucje ? ";font-weight:500" : "") + '">' + e(x.naziv) + '</td><td class="serif">' + e(x.mjera) + '</td><td class="serif">' + e(x.izvor) + "</td><td>" + stanje(unesenaPolja.length ? "dokumentirano" : "nije_primjenjivo", unesenaPolja.length ? "Unesena: " + unesenaPolja.join(", ").toLowerCase() : "Nisu unesena") + "</td></tr>";
      }).join("") + "</tbody></table></div></section>";
    /* Tko je provjerio pravila svakog unesenog polja. Podatak stoji u samoj datoteci pravila. */
    var provjere = '<section class="stupac g16"><h2>Tko je provjerio pravila</h2><dl class="popis" style="max-width:860px">' + REG.unesena().map(function (x) {
      var pv = REG.provjera(x.sifra);
      return '<div><dt class="oznaka">' + e(x.sifra + " " + x.naziv) + "</dt><dd>" + e("Provjerio " + (pv.tko || "nije navedeno") + (pv.datum ? ", " + M.hrDatum(pv.datum) : "") + " " + pv.opis) + '</dd><dd class="sitno">' + e(pv.strucnjak_polja ? "Pravila je potvrdio stručnjak iz polja: " + pv.strucnjak_polja + "." : "Stručnjak iz polja još nije potvrdio pravila.") + "</dd>" + "<dd>" + vezaKriterija(x, "Svi kriteriji za polje " + x.naziv.toLowerCase()) + "</dd></div>";
    }).join("") + '</dl><div class="gumbi">' + vezaObavijesti() + "</div></section>";

    return zaglavlje("Pronalazak puta", "Pet odgovora određuje put", "Iz odgovora se biraju postupak, tablice i rokovi. Rezultat se odmah mijenja, a predmet tek kad odgovore primijenite.") +
      '<div style="display:flex;flex-wrap:wrap;gap:56px 72px;align-items:flex-start">' + obrazac + ploca + "</div>" + tablica + provjere;
  }

  /* ---------- 3. Radovi ---------- */
  var OPCIJE_SKUPINE = [["a1|Q1", "a1, Q1"], ["a1|Q2", "a1, Q2"], ["a1|Q3", "a1, Q3"], ["a1|Q4", "a1, Q4"], ["a2|", "a2"], ["a3|", "a3"], ["|", "ne boduje se"]];
  var NAZIV_OGRANICENJA = { isti_casopis: "isti časopis", urednik: "urednička uloga", zbornici: "zbornici", prihvaceni: "prihvaćeni radovi", isti_svezak: "isti svezak", nije_objavljeno: "knjiga nije objavljena" };
  var NAZIV_RAZDOBLJA = { nakon: "nakon posljednjeg izbora", prije: "do posljednjeg izbora", nejasno: "godina izbora, čeka datum", poslije_presjeka: "nakon pokretanja postupka" };
  var OPCIJE_OBJAVE = [["objavljen", "Objavljen"], ["prihvacen", "Prihvaćen za objavu"], ["u_postupku", "U postupku, nije prihvaćen"]];
  var OPCIJE_VRSTE = [["clanak", "Članak"], ["poglavlje", "Poglavlje u knjizi"], ["knjiga", "Knjiga"], ["radni_rad", "Radna inačica"]];
  function razvrstavanje(r) { return (r.skupina || "") + "|" + (r.skupina === "a1" ? (r.kvartil || "Q4") : ""); }
  function mjera(naziv, potrebnoTekst, vrijednostTekst, udio, tiho) {
    var sirina = Math.max(0, Math.min(1, udio || 0)) * 100;
    return '<div class="mjera"><div class="gore"><span class="oznaka">' + e(naziv) + '</span><span class="sitno">' + e(potrebnoTekst) + '</span></div><span class="veliko' + (tiho ? " tiho" : "") + '">' + e(vrijednostTekst) + '</span><div class="traka" aria-hidden="true"><i style="width:' + sirina.toFixed(1) + '%"></i><u style="left:66.6%"></u></div></div>';
  }
  /* Što bi bilo da se ubroji još jedan rad. Računa motor na kopiji predmeta. */
  function stoAko(p) {
    return predmet.radovi.filter(function (r) { var i = p.radovi[r.oznaka]; return !r.ubrojen && i && i.prihvatljiv && r.stanje !== "otvoreno" && (i.razdoblje === "nakon" || p.bez_prethodnog); }).map(function (r) {
      var k = P.kopija(predmet);
      k.radovi.filter(function (x) { return x.oznaka === r.oznaka; })[0].ubrojen = true;
      var q = M.ocijeniPredmet(k, pravila, danas).put(p.oznaka);
      return { rad: r, ukupno: q.bodovi.radno.ukupno, dodaje: q.bodovi.radno.ukupno - p.bodovi.radno.ukupno };
    });
  }
  function uredjivacRada(r, p) {
    var info = p.radovi[r.oznaka] || {};
    function polje(naziv, k, tip, dodatno) {
      var v = r[k] == null ? "" : (k === "autori" ? (r.autori || []).join(", ") : r[k]);
      return '<label class="polje">' + naziv + '<input type="' + (tip || "text") + '" data-a="rad-polje" data-o="' + e(r.oznaka) + '" data-k="' + k + '" value="' + e(v) + '" ' + (dodatno || "") + ">" + greska("rad:" + r.oznaka + ":" + k) + napomenaPolja("rad:" + r.oznaka + ":" + k) + (k === "casopis" ? casopisStatus : "") + "</label>";
    }
    /* Uz publikaciju se odmah vidi s kojim radovima dijeli ograničenje istog časopisa. */
    var isti = istiCasopis(r), slican = isti.length ? null : slicanCasopis(r);
    var casopisStatus = !M.normNaziv(r.casopis) ? "" : '<span class="napomena-polja">' + (isti.length ? "Ista publikacija kao " + e(isti.map(function (x) { return x.oznaka; }).join(", ")) + ". Na te radove zajedno primjenjuje se ograničenje istog časopisa." : "Jedini rad iz ove publikacije.") + "</span>";
    var slicanHtml = slican ? '<div class="obavijest biljeska">' + znak("za_potvrdu", 14, "Napomena") + '<p class="tekst16">Naziv publikacije sličan je onome uz rad ' + e(slican.oznaka) + " (" + e(slican.casopis) + '). Ako je to ista publikacija, radovi moraju nositi isti naziv, jer se inače ograničenje istog časopisa ne primjenjuje na oba. <button type="button" class="gumb mali" data-a="isti-casopis" data-o="' + e(r.oznaka) + '" data-v="' + e(slican.oznaka) + '">Ista publikacija kao ' + e(slican.oznaka) + "</button></p></div>" : "";
    var sv = M.svezakRada(r);
    /* Sažetak odluka o ovom radu, da se učinak izmjene vidi uz polja, a ne tek u tablici iznad. */
    var bodoviSazetak = !r.skupina ? "bez skupine, ne boduje se" : (info.ulazi ? "priznato " + M.fmt(info.priznato) + " od " + M.fmt(info.bodovi) : (info.ulazi_kumulativno ? "samo u karijernom zbroju, " + M.fmt(info.priznato_kumulativno) : (r.ubrojen ? "označen, a ne ulazi u zbroj" : "nije ubrojen, vrijedio bi " + M.fmt(info.bodovi))));
    var sazetak = '<dl class="sazetak-rada"><div><dt class="oznaka">Bodovi</dt><dd>' + e(bodoviSazetak) + '</dd></div><div><dt class="oznaka">Razdoblje</dt><dd>' + e((p.bez_prethodnog && info.razdoblje === "nakon" ? "prvi izbor, broje se svi radovi" : (NAZIV_RAZDOBLJA[info.razdoblje] || "")) + (info.razdoblje_pouzdano === false ? ", nije potvrđeno datumom" : "")) + '</dd></div><div><dt class="oznaka">Razvrstavanje</dt><dd>' + (r.skupina ? stanje(r.stanje) : "bez skupine") + '</dd></div><div><dt class="oznaka">Autorstvo</dt><dd>' + stanje(r.autorstvo_dokumentirano ? "dokumentirano" : "za_potvrdu", r.autorstvo_dokumentirano ? "Dokumentirano" : "Nije potvrđeno") + "</dd></div></dl>";
    var provjere = (info.provjere || []).concat(info.razdoblje_pouzdano === false && info.razdoblje_napomena ? [{ kljuc: "razdoblje", tekst: info.razdoblje_napomena }] : []);
    var provjereHtml = provjere.length ? '<ul class="provjere" aria-label="Što treba uskladiti">' + provjere.map(function (x) { return "<li>" + znak("za_potvrdu", 12, "Provjeriti") + "<span>" + e(x.tekst) + "</span></li>"; }).join("") + "</ul>" : "";
    function odabir(naziv, k, vrijednost, opcije) { return '<label class="polje">' + naziv + izbornik("rad-polje", vrijednost, opcije, 'data-o="' + e(r.oznaka) + '" data-k="' + k + '"').replace('class="mali"', "") + "</label>"; }
    function kvacica(naziv, k) { return '<label class="kvacica"><input type="checkbox" data-a="rad-kvacica" data-o="' + e(r.oznaka) + '" data-k="' + k + '"' + (r[k] ? " checked" : "") + ">" + naziv + "</label>"; }
    /* Polja dokaza nose i identifikator dokaza. Po njemu se izmjena upisuje u pravi dokaz i kad se popis u međuvremenu promijenio. */
    var dok = (r.dokazi || []).map(function (d, i) {
      var cilj = 'data-o="' + e(r.oznaka) + '" data-i="' + i + '" data-id="' + e(d.id || "") + '"';
      if (d.prilog) return '<div class="red-dokaza"><label class="polje">Naziv dokaza<input type="text" data-a="rad-dokaz" ' + cilj + ' data-k="naziv" value="' + e(d.naziv) + '"></label><span class="polje">Učitana datoteka<span class="red-priloga">' + vezaPriloga({ prilog: d.prilog, naziv: "Otvori" }) + '<span class="sitno">' + e(D ? D.velicinaTekst(d.velicina) : "") + '</span></span></span><button type="button" class="gumb mali" data-a="ukloni-dokaz" ' + cilj + ">Ukloni</button></div>";
      return '<div class="red-dokaza"><label class="polje">Naziv dokaza<input type="text" data-a="rad-dokaz" ' + cilj + ' data-k="naziv" value="' + e(d.naziv) + '"></label><label class="polje">Poveznica ili putanja u mapi<input type="text" data-a="rad-dokaz" ' + cilj + ' data-k="adresa" value="' + e(d.url || d.datoteka || "") + '"></label><button type="button" class="gumb mali" data-a="ukloni-dokaz" ' + cilj + ">Ukloni</button></div>";
    }).join("");
    return '<section class="ploca uredjivac" id="uredjivac" aria-label="Podaci o radu ' + e(r.oznaka) + '"><div class="red-izmedju" style="align-items:center"><h2>Podaci o radu ' + e(r.oznaka) + '</h2><button type="button" class="gumb mali" data-a="zatvori-uredjivanje">Zatvori</button></div>' +
      '<p class="tekst">Ova polja odlučuju smije li se rad bodovati i u koje razdoblje pripada. Posjedovanje dokumenta, pravo na bodove, skupina i potvrda razvrstavanja vode se odvojeno.' + (info.razlog_izvan ? " Sada: " + e(info.razlog_izvan) : (!info.prihvatljiv && r.skupina ? " Sada: " + e(info.razlog_neprihvatljivosti) : "")) + "</p>" +
      sazetak + provjereHtml + slicanHtml +
      '<div class="cetiri">' + polje("Kratki naslov", "kratki_naslov") + polje("Puni naslov", "naslov") + polje("Autori, odvojeni zarezom", "autori") + polje("Broj autora", "broj_autora", "number", 'min="1" step="1"') + "</div>" +
      '<div class="cetiri">' + polje("Časopis ili publikacija", "casopis") + polje("Izdanje, kako se ispisuje", "izdanje") + odabir("Vrsta rada", "vrsta", r.vrsta || "clanak", OPCIJE_VRSTE) + polje("DOI", "doi") + "</div>" +
      (U ? '<div class="uvoz-doi"><button type="button" class="gumb mali" data-a="dohvati-doi" data-o="' + e(r.oznaka) + '">Dohvati podatke po DOI-ju</button><span class="sitno">Javnom registru ' + e(U.NAZIV_REGISTRA) + ' šalje se samo DOI. Skupinu i kvartil i dalje određujete sami.</span>' + napomenaPolja("rad:" + r.oznaka + ":uvoz") + "</div>" : "") +
      '<label class="polje">Sažetak rada<textarea rows="4" data-a="rad-polje" data-o="' + e(r.oznaka) + '" data-k="sazetak" placeholder="nije uneseno">' + e(r.sazetak || "") + "</textarea></label>" +
      (sv.potreban || r.svezak_kljuc ? '<div style="display:flex;flex-wrap:wrap;gap:16px 40px;align-items:flex-end"><div style="flex:1 1 220px;min-width:0;display:flex;flex-direction:column">' + polje("ISBN ili oznaka sveska", "svezak_kljuc") + '</div><p class="tekst" style="flex:3 1 280px;min-width:0;margin:0">' + (sv.kljuc ? (sv.temelj === "oznaka" ? "Svezak se prepoznaje po upisanoj oznaci." : "Svezak se prepoznaje po publikaciji i izdanju. Dva rada s istom publikacijom i izdanjem smatraju se radovima iz istog sveska.") + " Iz istog sveska priznaje se jedan rad." : "Za poglavlje i rad u zborniku obvezno je upisati publikaciju i izdanje, ili ISBN. Dotad se rad ne boduje.") + "</p></div>" : "") +
      '<div class="cetiri">' + odabir("Status objave", "status_objave", r.status_objave || "objavljen", OPCIJE_OBJAVE) + polje("Godina", "godina", "number", 'min="1950" max="2100" step="1"') + polje("Datum objave", "datum_objave", "date") + polje("Datum prihvata", "datum_prihvata", "date") + "</div>" + napomenaPolja("rad:" + r.oznaka + ":status_objave") +
      '<div class="cetiri">' + odabir("Recenziran", "recenziran", r.recenziran === false ? "ne" : "da", [["da", "Da"], ["ne", "Ne, ne boduje se"]]) + odabir("Bodovan u ranijem izboru", "ranije_bodovan", r.ranije_bodovan === true ? "da" : (r.ranije_bodovan === false ? "ne" : "nepoznato"), [["nepoznato", "Nije utvrđeno"], ["ne", "Nije bodovan"], ["da", "Bodovan, ne boduje se ponovno"]]) + polje("Javna poveznica", "url") + polje("Zašto nije u zbroju", "razlog_iskljucenja") + "</div>" +
      '<div class="kvacice">' + kvacica("Samostalni rad", "samostalni") + napomenaPolja("rad:" + r.oznaka + ":samostalni") + napomenaPolja("rad:" + r.oznaka + ":vrsta") + kvacica("Glavni autor", "glavni_autor") + kvacica("Autorstvo dokumentirano", "autorstvo_dokumentirano") + kvacica("Na hrvatskom jeziku", "hrvatski") + kvacica("Časopis u WoSCC-u ili Scopusu", "wos_scopus") + kvacica("Urednička uloga pri objavi", "urednik") + kvacica("Zbornik radova", "zbornik") + "</div>" +
      '<div class="stupac g12"><h3>Dokazi</h3>' + (dok || '<span class="tekst">Uz ovaj rad nema posebno navedenih dokaza.</span>') + '<div class="gumbi">' + ucitajGumb("rad", r.oznaka, "Učitaj rad ili potvrdu") + '<button type="button" class="gumb mali" data-a="dodaj-dokaz" data-o="' + e(r.oznaka) + '">Dodaj poveznicu</button>' + (r.dodan_u_aplikaciji ? '<button type="button" class="gumb mali" data-a="ukloni-rad" data-o="' + e(r.oznaka) + '">Ukloni ovaj rad</button>' : "") + "</div>" + napomenaPriloga("rad", r.oznaka) + "</div></section>";
  }
  function radovi() {
    var o = ocjena(), p = o.odabrani;
    if (!p) return bezPuta(o, "Radovi i bodovanje");
    var rezim = pravila.rezimi[p.rezim], n = p.uvjet("bodovi_nakon"), k = p.uvjet("bodovi_kumulativno"), z = p.bodovi.radno;
    var pr = n ? n.prijenos : (k && k.prijenos ? k.prijenos : null);

    var mjere = ["a1", "a2", "a3"].map(function (g) {
      return pr ? mjera("Skupina " + g, "potrebno " + M.broj(pr.potrebno[g]), M.fmt(pr.raspodjela[g]), pr.potrebno[g] ? pr.raspodjela[g] / (1.5 * pr.potrebno[g]) : 1) : mjera("Skupina " + g, "", M.fmt(z[g]), 0);
    }).join("");
    if (n && k) mjere += mjera("Karijerni zbroj", "potrebno " + M.broj(k.potrebno_broj), k.ostvareno_broj == null ? "čeka " + (k.dopuna || "podatke") : M.fmt(k.ostvareno_broj), k.ostvareno_broj == null ? 0 : k.ostvareno_broj / (1.5 * k.potrebno_broj), k.ostvareno_broj == null);
    else if (p.uvjet("wos_scopus")) { var w = p.uvjet("wos_scopus"); mjere += mjera("WoSCC i Scopus", "potrebno " + w.potrebno, w.ostvareno, w.ostvareno_broj / (1.5 * w.potrebno_broj)); }
    else if (!n && k) mjere += mjera("Ukupno", "potrebno " + M.broj(k.potrebno_broj), k.ostvareno_broj == null ? "čeka podatke" : M.fmt(k.ostvareno_broj), k.ostvareno_broj == null ? 0 : k.ostvareno_broj / (1.5 * k.potrebno_broj), k.ostvareno_broj == null);

    function redak(r) {
      var info = p.radovi[r.oznaka] || { bodovi: 0, priznato: 0, odbijeno: [], prihvatljiv: false };
      var najteze = M.najgore((r.pitanja || []).map(function (q) { return q.tezina; }).concat([r.skupina ? r.stanje : "dokumentirano"]).concat(info.razlog_izvan && !info.ulazi_kumulativno ? ["otvoreno"] : []).concat((info.provjere || []).length || (info.ulazi && info.razdoblje_pouzdano === false) ? ["za_potvrdu"] : []));
      /* Kvačica ostaje dostupna i kad rad čeka podatak koji se upisuje u uređivaču, pa ulazi u zbroj čim se upiše. */
      var smije = !!r.skupina && (info.prihvatljiv || info.ceka_podatak);
      var bodovi;
      if (!r.skupina) bodovi = "0";
      else if (info.ulazi) bodovi = M.fmt(info.priznato) + (info.odbijeno.length ? '<span class="sitno" style="display:block">od ' + M.fmt(info.bodovi) + ", " + e(info.odbijeno.map(function (x) { return NAZIV_OGRANICENJA[x.vrsta] || x.vrsta; }).join(", ")) + "</span>" : "");
      else if (info.ulazi_kumulativno) bodovi = M.fmt(info.priznato_kumulativno) + '<span class="sitno" style="display:block">samo u karijernom zbroju</span>';
      else if (r.ubrojen) bodovi = '<span title="Puna vrijednost ' + M.fmt(info.bodovi) + '">ne ulazi</span>';
      else bodovi = '<span title="Vrijedio bi ' + M.fmt(info.bodovi) + '">nije ubrojen</span>';
      var zastarjelo = r.prikaz && r.prikaz.vrijedi_za && r.prikaz.vrijedi_za !== razvrstavanje(r);
      var biljeske = [];
      if (info.razlog_izvan) biljeske.push("<b>" + e(info.razlog_izvan) + (info.izvor_neprihvatljivosti && !info.prihvatljiv ? " " + e(info.izvor_neprihvatljivosti) : "") + "</b>");
      else if (!info.prihvatljiv && r.skupina) biljeske.push("<b>" + e(info.razlog_neprihvatljivosti + " " + (info.izvor_neprihvatljivosti || "")) + "</b>");
      else if (!r.ubrojen && info.razdoblje_napomena) biljeske.push(e(info.razdoblje_napomena));
      if (r.status_objave === "prihvacen") biljeske.push("Prihvaćen za objavu.");
      else if (info.status_na_presjek === "prihvacen") biljeske.push("Na dan pokretanja postupka bio je prihvaćen, a još neobjavljen, pa se boduje kao prihvaćeni rad.");
      if (info.iskljuceno === "prihvaceni") biljeske.push("<b>Ne priznaje se, jer je priznat drugi prihvaćeni rad.</b>");
      else if (info.iskljuceno === "isti_svezak") biljeske.push("<b>Ne priznaje se, jer je iz istog sveska priznat drugi rad.</b>");
      if (!r.ubrojen && r.razlog_iskljucenja) biljeske.push(e(r.razlog_iskljucenja));
      (r.pitanja || []).forEach(function (q) { biljeske.push(e(q.tekst)); });
      if (zastarjelo) biljeske.push("Obrazloženje u izvješću napisano je za drugo razvrstavanje i treba ga uskladiti.");
      if (info.ulazi && info.razdoblje_pouzdano === false) biljeske.push(e(info.razdoblje_napomena) + " Dotad rad ostaje u radnom zbroju, a u dokumentirani ne ulazi.");
      (info.provjere || []).forEach(function (x) { biljeske.push(e(x.tekst)); });
      return '<tr class="' + (info.ulazi && !info.iskljuceno ? "" : "izvan") + '"><td><label class="kvacica" style="min-height:0;gap:8px"><input type="checkbox" data-a="ubroji-rad" data-o="' + e(r.oznaka) + '"' + (r.ubrojen ? " checked" : "") + (smije ? "" : " disabled") + ' aria-label="Ubroji ' + e(r.oznaka) + '"><span class="oz">' + e(r.oznaka) + "</span></label></td>" +
        "<td>" + naslovRada(r) + '<span class="sitno" style="display:block">' + e(M.izdanjeRada(r) || r.casopis || "") + " · " + (+r.broj_autora === 1 ? "samostalni rad" : (r.broj_autora || 1) + " autora") + (r.hrvatski ? " · hrvatski" : "") + (r.urednik ? " · urednička uloga" : "") + "</span>" + dokazi(r.dokazi) + "</td>" +
        "<td>" + izbornik("skupina-rada", razvrstavanje(r), OPCIJE_SKUPINE, 'data-o="' + e(r.oznaka) + '" aria-label="Skupina rada ' + e(r.oznaka) + '"') + "</td>" +
        '<td class="desno">' + bodovi + "</td>" +
        "<td>" + (r.skupina ? '<span class="stanje">' + znak(r.stanje, 12, false) + izbornik("stanje-rada", r.stanje, OPCIJE_STANJA, 'data-o="' + e(r.oznaka) + '" aria-label="Stanje razvrstavanja ' + e(r.oznaka) + '"') + "</span>" : '<span class="sitno">bez skupine</span>') + "</td>" +
        '<td><span class="stanje" style="align-items:flex-start"><span style="margin-top:5px;display:inline-flex">' + znak(najteze) + '</span><span class="stupac g6"><span>' + biljeske.join(" ") + " " + (r.dopune || []).map(dopunaTag).join(" ") + '</span><button type="button" class="gumb mali" style="align-self:flex-start" data-a="uredi-rad" data-o="' + e(r.oznaka) + '" aria-label="Uredi podatke rada ' + e(r.oznaka) + '">Uredi</button></span></span></td></tr>';
    }
    /* U zbroju su samo priznati radovi. Rad koji ispunjava uvjete, a isključen je zbog broja prihvaćenih radova ili istog sveska, nije u zbroju. */
    var uZbroju = predmet.radovi.filter(function (r) { return p.radovi[r.oznaka] && p.radovi[r.oznaka].ulazi && !p.radovi[r.oznaka].iskljuceno; });
    var ostali = predmet.radovi.filter(function (r) { return uZbroju.indexOf(r) < 0; });
    var tablica = '<p class="sitno pomak-napomena">Tablica je šira od zaslona. Bodovi, stanje i gumb Uredi dostupni su pomicanjem udesno.</p><div class="klizi siroka" tabindex="0" role="region" aria-label="Tablica radova"><table class="tablica" style="min-width:880px"><caption>Radna razvrstavanja prema: ' + e(rezim.bodovi_izvor) + ". Konačnu ocjenu daju stručno povjerenstvo i matični odbor. Kvačicom birate što ulazi u zbroj, a stanjem bilježite je li razvrstavanje potvrđeno ispravom. Rad u stanju otvoreno ne ulazi u zbroj.</caption><thead><tr><th scope=\"col\">Rad</th><th scope=\"col\">Naslov i časopis</th><th scope=\"col\">Skupina</th><th scope=\"col\" style=\"text-align:right\">Bodovi</th><th scope=\"col\">Stanje</th><th scope=\"col\">Što je otvoreno</th></tr></thead><tbody>" +
      uZbroju.map(redak).join("") +
      '<tr class="zbroj"><td></td><td>U zbroju, ' + hrBroj(uZbroju.length, "rad", "rada", "radova") + '</td><td></td><td class="desno" style="font-size:18px">' + M.fmt(z.ukupno) + '</td><td></td><td style="font-weight:400" class="tekst">' + M.fmt(z.a1) + " a1, " + M.fmt(z.a2) + " a2 i " + M.fmt(z.a3) + " a3 prije prijenosa viška. Isti broj stoji u izvješću, odjeljak 2.4. i prilog 2.</td></tr>" +
      ostali.map(redak).join("") + "</tbody></table></div>";

    var uredi = pogled.uredi_rad ? rad(pogled.uredi_rad) : null;
    var uredjivac = (uredi ? uredjivacRada(uredi, p) : "") + '<div class="gumbi"><button type="button" class="gumb" data-a="dodaj-rad">Dodaj rad</button></div>';

    var scen = stoAko(p);
    var scenarij = scen.length ? '<section class="stupac g16"><h2>Što ako se ubroji još jedan rad</h2><p class="tekst16" style="max-width:720px">Sada je u zbroju ' + M.fmt(z.ukupno) + ". Svaki redak pokazuje zbroj kad bi se ubrojio samo taj rad, uz sva ograničenja. Predmet se pritom ne mijenja.</p><div class=\"klizi\" tabindex=\"0\" role=\"region\" aria-label=\"Scenariji\"><table class=\"tablica\" style=\"min-width:560px\"><thead><tr><th scope=\"col\">Rad</th><th scope=\"col\" style=\"text-align:right\">Zbroj s njim</th><th scope=\"col\">Zašto sada nije u zbroju</th></tr></thead><tbody>" +
      scen.map(function (s) { return '<tr><td style="font-weight:500;white-space:nowrap">' + e(s.rad.oznaka) + '</td><td class="desno">' + M.fmt(s.ukupno) + '</td><td class="serif">' + e(s.rad.razlog_iskljucenja || "Kvačica nije postavljena.") + "</td></tr>"; }).join("") + "</tbody></table></div></section>" : "";

    var rb = predmet.raniji_bodovi;
    function unos(kljuc, naziv, korak) { return '<label class="polje">' + naziv + '<input type="number" step="' + korak + '" min="0" data-a="raniji" data-k="' + kljuc + '" value="' + (rb[kljuc] == null ? "" : rb[kljuc]) + '" placeholder="nije uneseno">' + greska("raniji:" + kljuc) + "</label>"; }
    var raniji = k ? '<section class="stupac g24"><div class="stupac g8"><h2>Bodovi priznati u prethodnim izborima</h2><p class="tekst16" style="max-width:720px">' + e(rb.napomena || "") + " Kad stignu usvojena izvješća, upišite brojeve i karijerni zbroj se računa sam. Zbroj se računa tek kad su upisane sve tri skupine. Ako neka skupina nema bodova, upišite 0. " + dopunaTag(rb.dopuna) + "</p>" + (k.raniji_primjenjuju_se === false ? '<div class="obavijest biljeska">' + znak("za_potvrdu", 14, "Napomena") + '<p class="tekst16">Uz odgovor bez prethodnog izbora ovi se bodovi i radovi ne primjenjuju i nisu zbrojeni, kao ni zapisi o ranijim izborima. Ostaju upisani i ponovno vrijede kad na zaslonu Putovi odaberete sadašnje mjesto.</p></div>' : "") + '</div><div class="cetiri">' + unos("a1", "Bodovi a1", "0.25") + unos("a2", "Bodovi a2", "0.25") + unos("a3", "Bodovi a3", "0.25") + unos("glavni_autor", "Radovi glavnog ili samostalnog autora", "1") + '</div><label class="polje" style="max-width:260px">Stanje' + izbornik("raniji-stanje", rb.stanje, OPCIJE_STANJA, 'aria-label="Stanje ranijih bodova"').replace('class="mali"', "") + "</label>" + popisPriloga(rb.dokazi, "raniji", "") + '<div class="gumbi">' + ucitajGumb("raniji", "", "Učitaj usvojeno izvješće") + "</div>" + napomenaPriloga("raniji", "") + (k.napomena ? '<p class="tekst">' + e(k.napomena) + "</p>" : "") + "</section>" : "";

    function pravilo(st, naslov, tekst) { return '<div class="pravilo">' + znak(st) + '<div class="stupac" style="gap:2px"><span style="font-weight:500">' + e(naslov) + '</span><span class="tekst">' + e(tekst) + "</span></div></div>"; }
    var pr1 = pr && pr.prijenosi.length ? pr.prijenosi.map(function (t) { return M.fmt(t.bodovi) + " iz " + t.iz + " u " + t.u; }).join(", ") + ". " : "Nije potreban. ";
    var maxAut = Math.max.apply(null, uZbroju.map(function (r) { return +r.broj_autora || 1; }).concat([1]));
    var prag = rezim.udio_autora[0].do_autora;
    var ur = z.urednik || { bodovi: 0, granica: 0, radovi: [] };
    function ogr(vrsta) { return z.ogranicenja.filter(function (x) { return x.vrsta === vrsta; }); }
    function uzPravilo(t) { return t ? " " + t : ""; }
    var zadnjiIzbor = M.djelatniIzbor(predmet.postupak);
    var ranijeUpitni = predmet.radovi.filter(function (r) { return r.skupina && r.ranije_bodovan == null && M.jeDatum(r.datum_prihvata) && zadnjiIzbor && r.datum_prihvata <= zadnjiIzbor; });
    var ranijeBodovani = predmet.radovi.filter(function (r) { return r.ranije_bodovan === true; });
    var prihvaceni = uZbroju.filter(function (r) { return p.radovi[r.oznaka].status_na_presjek === "prihvacen"; });
    var prihvaceniPriznati = prihvaceni.filter(function (r) { return !p.radovi[r.oznaka].iskljuceno; });
    var pravilaHtml = '<section class="stupac g24"><h2>Pravila primijenjena na ubrojene radove</h2><div class="dva">' +
      pravilo("dokumentirano", "Prijenos viška u nižu skupinu", pr1 + rezim.prijenos_viska_izvor) +
      pravilo(maxAut <= prag ? "dokumentirano" : "za_potvrdu", "Udio autora", "Do " + prag + " autora puni bodovi. " + (maxAut <= prag ? "Nijedan ubrojeni rad nema više." : "Neki radovi nose umanjene bodove.") + " " + rezim.udio_autora_izvor) +
      pravilo(ur.radovi.length ? (ogr("urednik").length ? "otvoreno" : "za_potvrdu") : "dokumentirano", "Urednička uloga", ur.radovi.length ? ur.radovi.join(", ") + " objavljen je u publikaciji u kojoj je pristupnik urednik ili član uredništva. Granica je " + M.fmt(ur.granica) + ", prije odbitka " + M.fmt(ur.bodovi) + (ogr("urednik").length ? ", odbijeno " + M.fmt(ogr("urednik")[0].odbijeno) : "") + ". " + rezim.ogranicenja.urednik.izvor + uzPravilo(rezim.ogranicenja.urednik.tumacenje) : "Nema radova iz publikacija u kojima je pristupnik urednik ili član uredništva. " + rezim.ogranicenja.urednik.izvor + uzPravilo(rezim.ogranicenja.urednik.tumacenje)) +
      pravilo(ogr("isti_casopis").length ? "otvoreno" : "dokumentirano", "Isti časopis", ogr("isti_casopis").length ? ogr("isti_casopis").map(function (x) { return x.casopis + ", granica " + M.fmt(x.granica) + ", odbijeno " + M.fmt(x.odbijeno); }).join("; ") + ". " + rezim.ogranicenja.isti_casopis.izvor + uzPravilo(rezim.ogranicenja.isti_casopis.opseg) : "Najviše polovina minimuma skupine iz istog časopisa. Granica nije prijeđena. " + rezim.ogranicenja.isti_casopis.izvor + uzPravilo(rezim.ogranicenja.isti_casopis.opseg)) +
      (rezim.ogranicenja.zbornici ? pravilo(ogr("zbornici").length ? "otvoreno" : "dokumentirano", "Zbornici radova", ogr("zbornici").length ? "Odbijeno " + M.fmt(ogr("zbornici")[0].odbijeno) + ", granica " + M.fmt(ogr("zbornici")[0].granica) + ". " + rezim.ogranicenja.zbornici.izvor + uzPravilo(rezim.ogranicenja.zbornici.tumacenje) : "Najviše trećina minimuma iz zbornika radova. Granica nije prijeđena. " + rezim.ogranicenja.zbornici.izvor + uzPravilo(rezim.ogranicenja.zbornici.tumacenje)) : "") +
      pravilo(prihvaceni.length || ogr("prihvaceni").length ? "za_potvrdu" : "dokumentirano", "Radovi prihvaćeni za objavu", (prihvaceniPriznati.length ? prihvaceniPriznati.map(function (r) { return r.oznaka; }).join(", ") + " se priznaje na temelju potvrde uredništva. " : "U zbroju nema prihvaćenih, a neobjavljenih radova. ") + (ogr("prihvaceni").length ? "Preko granice su i ne priznaju se: " + ogr("prihvaceni")[0].radovi.join(", ") + ". Ne broje se ni u uvjetima koji broje radove. " + (ogr("prihvaceni")[0].obrazlozenje ? ogr("prihvaceni")[0].obrazlozenje + " " : "Priznaje se onaj uz koji je konačni zbroj najveći. ") : "") + "Najviše " + rezim.rad.prihvaceni_najvise + " takav rad. " + rezim.rad.prihvaceni_izvor) +
      (ogr("isti_svezak").length ? pravilo("za_potvrdu", "Radovi iz istog sveska", ogr("isti_svezak").map(function (x) { return x.svezak + ": priznaje se " + x.priznati.join(", ") + ", ne priznaje se " + x.radovi.join(", "); }).join("; ") + ". Iz istog zbornika ili knjige priznaje se jedan rad. " + (rezim.rad.jedan_po_svesku_izvor || "")) : "") +
      (p.samo_kumulativno.length ? pravilo("za_potvrdu", "Stariji radovi koji ranije nisu bodovani", p.samo_kumulativno.map(function (x) { return x.oznaka + " (" + M.fmt(x.priznato) + ")"; }).join(", ") + ". Objavljeni su do posljednjeg izbora, pa ne ulaze u bodove nakon izbora. U karijerni zbroj ulaze jer je uz njih izričito upisano da ranije nisu bodovani. " + rezim.rad.ranije_bodovan_izvor) : "") +
      (p.nepotvrdjeno_razdoblje.length ? pravilo("za_potvrdu", "Razdoblje bez potvrde datumom", p.nepotvrdjeno_razdoblje.join(", ") + ". Iz upisanih podataka ne vidi se pouzdano da je rad nastao u razdoblju koje se boduje. Ostaje u radnom zbroju, a u dokumentirani ulazi tek kad se upiše datum objave ili prihvata.") : "") +
      pravilo(ranijeUpitni.length ? "otvoreno" : (ranijeBodovani.length ? "za_potvrdu" : "dokumentirano"), "Ranije bodovani radovi", "Ne boduju se ponovno. " + (ranijeUpitni.length ? ranijeUpitni.map(function (r) { return r.oznaka; }).join(", ") + " je prihvaćen prije posljednjeg izbora, pa usvojeno izvješće pokazuje je li već bodovan. " : "") + (ranijeBodovani.length ? "Označeni kao ranije bodovani: " + ranijeBodovani.map(function (r) { return r.oznaka; }).join(", ") + ". " : "") + rezim.rad.ranije_bodovan_izvor) +
      pravilo("dokumentirano", "Recenzija", "Boduju se samo recenzirani radovi. " + (predmet.radovi.filter(function (r) { return r.recenziran === false; }).map(function (r) { return r.oznaka; }).join(", ") || "Nijedan rad") + " " + (predmet.radovi.some(function (r) { return r.recenziran === false; }) ? "nije recenziran i ne može u zbroj. " : "nije označen kao nerecenziran. ") + rezim.rad.recenzija_izvor) +
      (p.uvjet("glavni_autor") ? pravilo(p.uvjet("glavni_autor").stanje, "Glavni ili samostalni autor", "Potrebno " + p.uvjet("glavni_autor").potrebno + " kumulativno, ostvareno " + p.uvjet("glavni_autor").ostvareno + " (" + (p.uvjet("glavni_autor").napomena || "nijedan") + "), od toga dokumentirano " + p.uvjet("glavni_autor").dokumentirano_broj + ". " + rezim.izbor_izvor) : "") +
      (p.uvjet("samostalni") ? pravilo(M.najgore([p.uvjet("samostalni").stanje, p.uvjet("hrvatski").stanje]), "Samostalni radovi i jezik", "Samostalni " + p.uvjet("samostalni").ostvareno + " od " + p.uvjet("samostalni").potrebno + " (" + (p.uvjet("samostalni").napomena || "nijedan") + "), na hrvatskom " + p.uvjet("hrvatski").ostvareno + " od " + p.uvjet("hrvatski").potrebno + ". " + rezim.polje.izvor) : "") +
      (p.uvjet("wos_scopus") ? pravilo(p.uvjet("wos_scopus").stanje, "Časopisi u WoSCC-u ili Scopusu", "Potrebno " + p.uvjet("wos_scopus").potrebno + ", ostvareno " + p.uvjet("wos_scopus").ostvareno + ". " + p.uvjet("wos_scopus").napomena + " Zato ovaj broj može biti manji od zbroja punih vrijednosti tih radova. " + rezim.polje.izvor) : "") +
      (z.odabir && z.odabir.najveci_zbroj ? pravilo("za_potvrdu", "Izbor priznatih radova", "Priznati su radovi uz koje su ispunjeni uvjeti koji ovise o radovima. Postoji i dopušten izbor s većim zbrojem, " + M.fmt(z.odabir.najveci_zbroj.ukupno) + (z.odabir.najveci_zbroj.prihvaceni && z.odabir.najveci_zbroj.prihvaceni.length ? ", uz priznati prihvaćeni rad " + z.odabir.najveci_zbroj.prihvaceni.join(", ") : "") + ", ali on ostavlja neispunjen uvjet koji ovaj izbor ispunjava. Koji će se rad priznati, odlučuje povjerenstvo.") : "") +
      (z.odabir && z.odabir.napomena ? pravilo("za_potvrdu", "Pretraga izbora radova", z.odabir.napomena) : "") +
      (p.izvan_zbroja.length ? pravilo("otvoreno", "Označeno, a izvan zbroja", p.izvan_zbroja.map(function (x) { return x.oznaka + ": " + x.razlog; }).join(" ")) : "") +
      "</div></section>";

    var glavni = n || k, poruka;
    if (!glavni) poruka = "Za ovaj put nema bodovnog praga.";
    else if (n && n.neocijenjeno) poruka = n.napomena;
    else if (n) poruka = n.stanje === "otvoreno" ? "Na ubrojenim radovima nedostaje " + M.fmtManjak(pr.manjak_ukupno) + " boda do potrebnih " + M.broj(n.potrebno_broj) + "." : (p.bez_prethodnog ? "Bodovi za izbor: " : "Bodovi nakon izbora: ") + M.fmt(n.ostvareno_broj) + " od potrebnih " + M.broj(n.potrebno_broj) + (n.stanje === "za_potvrdu" ? ", na radnim razvrstavanjima. Dokumentirano je " + M.fmt(n.dokumentirano_broj) + "." : ", dokumentirano.");
    else poruka = k.ostvareno_broj == null ? "Kumulativni zbroj još se ne može izračunati. " + k.napomena : "Kumulativno " + M.fmt(k.ostvareno_broj) + " od potrebnih " + M.broj(k.potrebno_broj) + ". " + k.napomena;
    if (n && n.scenarij) poruka += " Kad bi se ubrojili i radovi bez dokaza (" + n.scenarij.radovi.join(", ") + "), zbroj bi bio " + M.fmt(n.scenarij.ukupno) + ".";

    return zaglavlje("Radovi i bodovanje · " + p.naziv, p.bez_prethodnog ? "Radovi pristupnika" : "Radovi nakon izbora u " + razina(predmet.postupak.sadasnje).naziv_genitiv, null, prekidacRezima(o, p)) +
      biljeskePuta(p) +
      '<section class="stupac g16"><div class="obavijest" style="border-top:0;padding:0">' + znak(glavni ? glavni.stanje : "nije_primjenjivo", 14) + '<p class="tekst16">' + e(poruka) + '</p></div><div class="cetiri" aria-label="Bodovi">' + mjere + "</div></section>" +
      '<section class="stupac g16">' + tablica + uredjivac + "</section>" + scenarij + raniji + pravilaHtml;
  }

  /* Tvrdnja koja ovisi o razdoblju nakon izbora potvrđena je uz određeni datum izbora. Kad se datum promijeni,
     vraća se na potvrdu i nosi ovu oznaku dok joj se stanje ponovno ne odabere. */
  function provjeraRazdobljaHtml(z) {
    if (!z) return "";
    var sada = M.djelatniIzbor(predmet.postupak);
    return '<span class="tekst"><b>' + e("Potvrđeno " + (M.jeDatum(z.potvrdjeno_za) ? "za razdoblje nakon " + M.hrDatum(z.potvrdjeno_za) : "uz prijašnje odgovore o izboru.") + (sada ? " Posljednji izbor sada je " + M.hrDatum(sada) : " Sada se ocjenjuje bez prethodnog izbora.") + " Zato je tvrdnja vraćena na potvrdu. Provjerite vrijedi li i za novo razdoblje, pa joj ponovno odaberite stanje.") + "</b></span>";
  }
  /* Tvrdnje potvrđene za razdoblje nakon izbora vrijede uz datum izbora uz koji su potvrđene. Kad se izbor pomakne na kasniji datum,
     razdoblje se suzilo, pa se takve tvrdnje vraćaju na potvrdu i pamte uz koji su datum i s kojim stanjem bile potvrđene.
     Kad se izbor pomakne na raniji datum ili se ocjenjuje bez prethodnog izbora, razdoblje se samo proširilo: što je vrijedilo
     nakon kasnijeg datuma, vrijedi i nakon ranijeg, pa potvrde ostaju, a tvrdnje koje su čekale provjeru dobivaju prijašnje stanje.
     Tvrdnje koje motor sam prebrojava iz popisa s datumima (pravila, doprinosi.iz_popisa) ne trebaju oznaku: one se računaju iznova. */
  function razdobljeNaProvjeru(stari, novi) {
    function izPopisa(d) { var rz = pravila.rezimi[d.rezim], def = rz && rz.doprinosi && rz.doprinosi.iz_popisa ? rz.doprinosi.iz_popisa[d.oznaka] : null; return !!(def && (predmet[def.popis] || []).length); }
    var tvrdnje = (predmet.doprinosi || []).filter(function (d) { return d && d.nakon_izbora && !izPopisa(d); });
    var ou = predmet.opci_uvjeti || {};
    if (ou.nastava && ou.nastava.normi_nakon_izbora != null) tvrdnje.push(ou.nastava);
    if (ou.anketa) tvrdnje.push(ou.anketa);
    /* Početak razdoblja kao tekst za usporedbu. Bez prethodnog izbora razdoblje nema početak, što je ranije od svakog datuma. */
    var odPrije = stari || "", odSada = novi || "", oznaceno = 0, vraceno = 0;
    tvrdnje.forEach(function (t) {
      var z = t.razdoblje_provjera;
      if (z) {
        if (odSada <= (z.potvrdjeno_za || "")) { if (z.stanje_prije) t.stanje = z.stanje_prije; delete t.razdoblje_provjera; vraceno++; }
        return;
      }
      if (odSada <= odPrije) return;
      if (t.stanje !== "dokumentirano" && t.stanje !== "za_potvrdu") return;
      t.razdoblje_provjera = { potvrdjeno_za: stari || null, stanje_prije: t.stanje };
      if (t.stanje === "dokumentirano") t.stanje = "za_potvrdu";
      oznaceno++;
    });
    if (oznaceno) dodajObavijest("razdoblje", "upozorenje", "Posljednji izbor pomaknut je na kasniji datum, pa je razdoblje nakon izbora kraće. Tvrdnje koje ovise o tom razdoblju bile su potvrđene uz prijašnji datum i vraćene su na potvrdu: " + oznaceno + ". Pregledajte ih na zaslonima Doprinosi i Nastava i opći uvjeti i svakoj ponovno odaberite stanje. Radovi i tvrdnje s popisom datuma preračunati su sami.", { hash: "#doprinosi", tekst: "Otvori doprinose" });
    else if (vraceno) dodajObavijest("razdoblje", "info", "Razdoblje nakon izbora ponovno obuhvaća datum uz koji su tvrdnje bile potvrđene, pa su dobile stanje koje su imale: " + vraceno + ".");
    else makniObavijest("razdoblje");
  }

  /* ---------- 4. Doprinosi ---------- */
  function doprinosi() {
    var o = ocjena(), p = o.odabrani;
    if (!p) return bezPuta(o, "Posebni kriteriji");
    var rezim = pravila.rezimi[p.rezim], u = p.uvjet("doprinosi");
    var lista = predmet.doprinosi.filter(function (d) { return d.rezim === p.rezim; });
    var nazivSkupine = p.rezim === "redovni" ? { A: "A · Nastavni doprinos", B: "B · Znanstveno-stručni doprinos", C: "C · Doprinos društvenoj misiji i prepoznatljivosti" } : { A: "A · Nastavni doprinos", B: "B · Znanstveno-stručni doprinos", C: "C · Institucijski doprinos" };
    var skupine = ["A", "B", "C"].map(function (s) {
      var st = lista.filter(function (d) { return d.skupina === s; });
      if (!st.length) return "";
      return '<section class="stupac g16"><h2>' + nazivSkupine[s] + '</h2><div class="stavke">' + st.map(function (d) {
        var i = predmet.doprinosi.indexOf(d);
        /* Stanje koje je motor primijenio može biti strože od upisanog: kad popis s datumima ne potvrđuje tvrdnju za sadašnje razdoblje. */
        var oc = (p.doprinosi || {})[i] || { stanje: d.stanje, neispunjeno: false, razlog: "", prebrojano: null };
        var izvan = oc.neispunjeno ? oc.razlog : (d.ubrojen && d.stanje === "otvoreno" ? "Označeno, ali bez dokaza. Ne ulazi u zbroj dok je stanje otvoreno." : (p.vrsta === "reizbor" && d.ubrojen && !d.nakon_izbora ? "Ostvareno prije posljednjeg izbora, pa za reizbor ne vrijedi." : ""));
        var pb = oc.prebrojano, prebrojano = pb && !oc.neispunjeno ? "Prebrojano iz popisa u predmetu: " + pb.broj + (pb.od ? " nakon posljednjeg izbora, " + M.hrDatum(pb.od) : ".") + (pb.najmanje != null ? " Traži se najmanje " + pb.najmanje + "." : "") + (pb.bez_datuma ? " Bez datuma i izvan broja: " + pb.bez_datuma + "." : "") : "";
        return '<article class="stavka"><span class="sifra">' + e(d.oznaka) + '</span><div class="opis"><h3>' + e(d.naziv) + '</h3><span class="sitno">' + e(d.izvor) + " · " + e(d.trazi_se) + "</span>" + (d.dodan_u_aplikaciji ? "" : '<span class="tekst16" style="color:var(--tinta)">' + e(d.ostvareno) + "</span>") + (d.napomena ? '<span class="tekst">' + e(d.napomena) + "</span>" : "") + (prebrojano ? '<span class="tekst">' + e(prebrojano) + "</span>" : "") + (izvan ? '<span class="tekst"><b>' + e(izvan) + "</b></span>" : "") + provjeraRazdobljaHtml(d.razdoblje_provjera) + dokaziDoprinosa(d, i, rezim) + '</div><div class="radnje"><label class="kvacica" style="min-height:36px"><input type="checkbox" data-a="ubroji-doprinos" data-i="' + i + '"' + (d.ubrojen ? " checked" : "") + ' aria-label="Ubroji doprinos ' + e(d.oznaka) + '">Ubroji</label><span class="stanje">' + znak(oc.neispunjeno ? "otvoreno" : d.stanje, 12, oc.neispunjeno ? "Ne broji se" : false) + izbornik("stanje-doprinosa", d.stanje, OPCIJE_STANJA, 'data-i="' + i + '" aria-label="Stanje doprinosa ' + e(d.oznaka) + '"') + "</span></div></article>";
      }).join("") + "</div></section>";
    }).join("");
    var tekst = u.stanje === "dokumentirano" ? "Uvjet je ispunjen dokumentiranim doprinosima." : u.stanje === "za_potvrdu" ? "Uvjet je ispunjen kad se ubroje i doprinosi koji čekaju potvrdu. Dokumentirano ih je " + u.dokumentirano_broj + "." : "Uvjet još nije ispunjen.";
    if (u.otvoreno_broj) tekst += " Označeno, a bez dokaza: " + u.otvoreni.join(", ") + ". Te tvrdnje ne ulaze u zbroj." + (u.scenarij ? " Kad bi se dokazale, bilo bi ih " + u.scenarij.broj + (u.scenarij.ispunjeno ? ", što bi ispunilo uvjet." : ", što još ne bi ispunilo uvjet.") : "");
    if (u.prebrojano_neispunjeno && u.prebrojano_neispunjeno.length) tekst += " Ne broji se " + u.prebrojano_neispunjeno.join(", ") + ", jer popis s datumima u predmetu za sadašnje razdoblje ne daje traženi broj.";
    if (u.ponovljeno_broj) tekst += " Isti kriterij naveden je više puta i broji se jednom.";
    return zaglavlje("Posebni kriteriji · " + p.naziv, "Doprinosi u nastavi, struci i zajednici", e("Potrebno " + u.potrebno + ". Ubrojeno " + u.ostvareno + ". " + (p.vrsta === "reizbor" ? rezim.doprinosi.reizbor_izvor : rezim.doprinosi.izvor) + "."), prekidacRezima(o, p)) +
      '<div class="obavijest" style="border-top:0;padding:0">' + znak(u.stanje, 14) + '<p class="tekst16">' + e(tekst) + " Ostale kriterije dodajte iz popisa niže na zaslonu.</p></div>" + (lista.length ? "" : '<p class="tekst16">Još nije odabran nijedan kriterij za ovaj put.</p>') + skupine + katalogKriterija(p, rezim, nazivSkupine);
  }

  /* ---------- 5. Nastava i opći uvjeti ---------- */
  function opci() {
    var o = ocjena(), p = o.odabrani;
    if (!p) return bezPuta(o, "Opći kriteriji");
    var ou = predmet.opci_uvjeti, po = predmet.postupak, n = p.uvjet("nastava");
    var nas = ou.nastava || {};
    function stavka(naslov, tekst, st, dodatno, radnje) {
      return '<article class="stavka"><span class="sifra" style="flex-basis:28px">' + znak(st, 14) + '</span><div class="opis"><h3>' + e(naslov) + '</h3><span class="tekst16">' + tekst + "</span>" + (dodatno || "") + '</div><div class="radnje">' + (radnje || "") + "</div></article>";
    }
    function opciStavka(kljucUvjeta, kljuc) {
      var u = p.uvjet(kljucUvjeta), s = ou[kljuc] || {};
      if (!u) return "";
      var tekst = e((s.vrijednost ? s.vrijednost + ". " : "") + (s.napomena || (ou[kljuc] ? "" : "Nije uneseno u predmet.")));
      return stavka(u.naziv, tekst + ' <span class="sitno">' + e(u.izvor) + "</span> " + dopunaTag(s.dopuna), u.stanje, provjeraRazdobljaHtml(s.razdoblje_provjera) + opciUnos(kljuc, s), izbornik("opci-stanje", u.stanje, OPCIJE_STANJA, 'data-k="' + kljuc + '" aria-label="Stanje, ' + e(u.naziv) + '"'));
    }
    var nastava = '<section class="stupac g24"><div class="stupac g8"><h2>Nastava</h2><p class="tekst16" style="max-width:720px">' + e(nas.napomena || "") + " " + dopunaTag(nas.dopuna) + '</p></div><div class="cetiri">' +
      '<label class="polje">Norme kumulativno<input type="number" step="0.1" min="0" data-a="nastava" data-k="normi_kumulativno" value="' + (nas.normi_kumulativno == null ? "" : nas.normi_kumulativno) + '" placeholder="nije uneseno">' + greska("nastava:normi_kumulativno") + "</label>" +
      '<label class="polje">Norme nakon posljednjeg izbora<input type="number" step="0.1" min="0" data-a="nastava" data-k="normi_nakon_izbora" value="' + (nas.normi_nakon_izbora == null ? "" : nas.normi_nakon_izbora) + '" placeholder="nije uneseno">' + greska("nastava:normi_nakon_izbora") + "</label>" +
      '<label class="polje">Udio radnog vremena, postotak<input type="number" step="5" min="5" max="100" data-a="postupak-udio" value="' + Math.round((po.udio_radnog_vremena || 1) * 100) + '">' + greska("postupak:udio") + "</label>" +
      '<label class="polje">Stanje' + izbornik("nastava-stanje", nas.stanje, OPCIJE_STANJA, 'aria-label="Stanje, nastava"').replace('class="mali"', "") + "</label></div>" +
      popisPriloga(nas.dokazi, "opci", "nastava") + '<div class="gumbi">' + ucitajGumb("opci", "nastava", "Učitaj potvrdu o nastavi") + "</div>" + napomenaPriloga("opci", "nastava") +
      '<div class="obavijest" style="border-top:0;padding:0">' + znak(n ? n.stanje : "nije_primjenjivo", 14) + '<p class="tekst16">' + (n ? "Za " + (p.vrsta === "reizbor" ? "reizbor je potrebno " + e(n.potrebno) + " standardne godišnje norme nakon posljednjeg izbora" : "izbor je potrebno " + e(n.potrebno) + " standardne godišnje norme kumulativno") + " (" + e(n.izvor) + "), razmjerno udjelu radnog vremena. Ostvareno: " + e(n.ostvareno) + ". " + e(n.napomena) : "Na ovom putu nastavna norma nije uvjet. Ostvareno: " + e(nas.normi_kumulativno == null ? "nije uneseno" : M.broj(+nas.normi_kumulativno)) + ".") + dokazi(nas.dokazi) + "</p></div>" + provjeraRazdobljaHtml(nas.razdoblje_provjera) + "</section>";
    var hor = p.uvjet("horizontalni"), horHtml = "";
    if (hor) {
      var ph = pravila.rezimi[p.rezim].horizontalni, upisani = predmet.horizontalni || [];
      horHtml = '<section class="stupac g16" id="horizontalni"><h2>Horizontalni kriteriji</h2><div class="obavijest" style="border-top:0;padding:0">' + znak(hor.stanje, 14) + '<p class="tekst16">' + e("Potrebno " + hor.potrebno + " (" + hor.izvor + "). Ubrojeno " + (hor.ostvareno_broj || 0) + ", od toga dokumentirano " + hor.dokumentirano_broj + ". " + (hor.otvoreno_broj ? "Označeno, a bez dokaza i izvan zbroja: " + hor.otvoreno_broj + ". " : "") + "Kriteriji se ispunjavaju kumulativno i ne vrednuju se u reizboru ni uz prijelazne kriterije.") + '</p></div><div class="stavke">' + ph.popis.map(function (k) {
        var h = upisani.filter(function (x) { return x.oznaka === k.oznaka; })[0] || { ubrojen: false, stanje: "otvoreno", ostvareno: "" };
        return '<article class="stavka"><span class="sifra">' + e(k.oznaka) + '</span><div class="opis"><h3>' + e(k.naziv) + '</h3><span class="sitno">' + e((k.trazi && k.trazi[p.razina]) || "") + '</span><label class="polje">Što je ostvareno i koji je dokaz<input type="text" data-a="hor-opis" data-o="' + e(k.oznaka) + '" value="' + e(h.ostvareno || "") + '" placeholder="nije uneseno"></label>' + (h.ubrojen && h.stanje === "otvoreno" ? '<span class="tekst"><b>Označeno, ali bez dokaza. Ne ulazi u zbroj dok je stanje otvoreno.</b></span>' : "") + '</div><div class="radnje"><label class="kvacica" style="min-height:36px"><input type="checkbox" data-a="hor-ubroji" data-o="' + e(k.oznaka) + '"' + (h.ubrojen ? " checked" : "") + ' aria-label="Ubroji kriterij ' + e(k.oznaka) + '">Ubroji</label><span class="stanje">' + znak(h.stanje, 12, false) + izbornik("hor-stanje", h.stanje, OPCIJE_STANJA, 'data-o="' + e(k.oznaka) + '" aria-label="Stanje kriterija ' + e(k.oznaka) + '"') + "</span></div></article>";
      }).join("") + "</div></section>";
    }
    var ostalo = '<section class="stupac g16"><h2>Ostali opći i zakonski uvjeti</h2><div class="stavke">' +
      opciStavka("doktorat", "doktorat") + opciStavka("upisnik", "upisnik") + opciStavka("nastupno", "nastupno_predavanje") + opciStavka("anketa", "anketa") + opciStavka("croris", "croris") + opciStavka("dodatni", "dodatni_uvjeti") +
      "</div>" + (po.prethodni_izbori.length ? '<p class="tekst">Prethodni izbori: ' + po.prethodni_izbori.map(function (x) { return e(M.hrDatum(x.datum) + " " + x.opis); }).join(". ") + ". " + dokazi(po.prethodni_izbori.filter(function (x) { return x.datoteka; }).map(function (x) { return { naziv: "Odluka od " + M.hrDatum(x.datum), datoteka: x.datoteka }; })) + "</p>" : "") + "</section>";
    var rok = '<section class="stupac g16"><h2>Datum pokretanja postupka</h2><p class="tekst16" style="max-width:720px">Kad nadležno tijelo donese odluku, upišite datum. Od njega teče rok od ' + pravila.rokovi.rok_za_dokaze_dana + " dana za dokaze, a postignuća se utvrđuju do tog dana." + (o.rokovi.najranije_pokretanje ? " Najraniji mogući datum za izbor na više mjesto je " + M.hrDatum(o.rokovi.najranije_pokretanje) : "") + '</p><label class="polje" style="max-width:260px">Datum odluke o pokretanju<input type="date" data-a="postupak" data-k="datum_pokretanja" value="' + e(po.datum_pokretanja || "") + '"' + (o.rokovi.izbor ? ' min="' + M.dodajDane(o.rokovi.izbor, 1) + '"' : "") + ">" + greska("postupak:datum_pokretanja") + "</label>" +
      (o.rokovi.rok_za_dokaze ? '<p class="tekst16">Rok za dokaze istječe ' + M.hrDatum(o.rokovi.rok_za_dokaze) + "</p>" : "") +
      (o.rokovi.upozorenja.length ? '<div class="obavijest biljeska">' + znak("otvoreno", 14, "Upozorenje") + '<p class="tekst16">' + e(o.rokovi.upozorenja.join(" ")) + "</p></div>" : "") + "</section>";
    /* Uz svaku obranu piše pripada li razdoblju nakon posljednjeg izbora, jer se samo te broje u kriterije koji to razdoblje traže. */
    var NAZIV_RAZDOBLJA_ZAPISA = { nakon: o.rokovi.izbor ? "nakon posljednjeg izbora" : "broji se", prije: "do posljednjeg izbora", poslije_presjeka: "nakon pokretanja postupka", bez_datuma: "bez datuma" };
    var brojNakon = (predmet.mentorstva || []).filter(function (m) { return M.razdobljeZapisa(m.datum, po) === "nakon"; }).length;
    var ment = (predmet.mentorstva || []).length ? '<section class="stupac g16"><h2>Obranjeni radovi pod mentorstvom</h2>' + (o.rokovi.izbor ? '<p class="tekst16" style="max-width:720px">Nakon posljednjeg izbora, ' + M.hrDatum(o.rokovi.izbor) + " Obrana u tom razdoblju: " + brojNakon + " od " + predmet.mentorstva.length + ". Kriterij mentorstva broji se iz ovog popisa, pa se mijenja čim se promijeni datum izbora.</p>" : "") + '<div class="klizi" tabindex="0" role="region" aria-label="Mentorstva"><table class="tablica" style="min-width:720px"><thead><tr><th scope="col">Obrana</th><th scope="col">Student i rad</th><th scope="col">Ustanova</th><th scope="col">Uloga</th><th scope="col">Razdoblje</th></tr></thead><tbody>' +
      predmet.mentorstva.map(function (m) { var rz = M.razdobljeZapisa(m.datum, po); return '<tr' + (rz === "nakon" ? "" : ' class="izvan"') + '><td class="broj" style="white-space:nowrap">' + (M.hrDatum(m.datum) || "bez datuma") + "</td><td><span style=\"font-weight:500\">" + e(m.student) + '</span><span class="tekst" style="display:block">' + e(m.naslov) + ", " + e(m.vrsta) + "</span></td><td>" + e(m.ustanova) + "</td><td>" + e(m.uloga) + "</td><td>" + e(NAZIV_RAZDOBLJA_ZAPISA[rz]) + "</td></tr>"; }).join("") + "</tbody></table></div></section>" : "";
    return zaglavlje("Opći kriteriji · " + p.naziv, "Nastava i opći uvjeti", "Ovdje su uvjeti koji ne ovise o bodovima. Koji od njih vrijede, ovisi o odabranom putu.") + nastava + ostalo + horHtml + rok + ment + urediMentorstva();
  }

  /* ---------- 6. Dopune i dopisi ---------- */
  /* Dopis je običan tekst: primatelj i potpis su popisi redaka, a odlomak je tekst ili popis stavki ({ popis: [...] }).
     U njemu nema HTML-a. Oblikovanje dodaje tek dopisHtml, koji svaki podatak iz predmeta ispisuje kao tekst,
     pa sadržaj predmeta ili uvezene kopije ne može postati dio stranice. */
  function tekstDopisa(d, p) {
    var pr = predmet.pristupnik, po = predmet.postupak, cilj = razina(po.ciljno).naziv_genitiv, potpis = ["S poštovanjem,", pr.titula + " " + pr.ime];
    var radoviPopis = predmet.radovi.filter(function (r) { return r.skupina; }).map(function (r) { return r.oznaka + ". " + (r.kratki_naslov || r.naslov) + ", " + (M.izdanjeRada(r) || r.casopis || "") + (r.doi ? " DOI " + r.doi : ""); });
    var uvod = p && p.vrsta === "reizbor" ? "u postupku reizbora na radno mjesto " + razina(po.sadasnje).naziv_genitiv + " u polju " + pr.polje : "u postupku izbora na radno mjesto " + cilj + " u polju " + pr.polje;
    var izbori = M.aktivniIzbori(po);
    if (d.oznaka === "D06") return { primatelj: ["Sveučilišna knjižnica", pr.ustanova_genitiv], predmet: "Potvrda o indeksiranosti i kvartilima časopisa", odlomci: ["Poštovani,", uvod + " molim potvrdu za radove iz popisa. Za svaki rad molim podatak o zastupljenosti časopisa u bazama WoSCC, Scopus i EconLit u godini predaje i u godini objave, predmetnu kategoriju te najpovoljniji kvartil prema izvješćima JCR ili SJR.", "Potvrda se izdaje na temelju članka 9. Nacionalnih sveučilišnih, znanstvenih i umjetničkih kriterija (NN 42/26).", { popis: radoviPopis }], potpis: potpis };
    if (d.oznaka === "D04") return { primatelj: ["Tajništvo", pr.ustanova_genitiv], predmet: "Usvojena izvješća stručnih povjerenstava iz prethodnih izbora", odlomci: ["Poštovani,", uvod + " molim presliku usvojenih izvješća stručnih povjerenstava iz mojih prethodnih izbora, s popisom vrednovanih radova i njihovim razvrstavanjem u skupine a1, a2 i a3." + (izbori.length ? " Riječ je o ovim izborima: " + izbori.map(function (x) { return M.hrDatum(x.datum) + " " + x.opis; }).join("; ") + "." : ""), "Izvješća se prilažu na temelju članka 30. stavka 18. Nacionalnih kriterija (NN 42/26), prema kojem se ranije vrednovani radovi ne boduju ponovno, nego se preuzima njihova kategorizacija."], potpis: potpis };
    if (d.oznaka === "D09") { var un = p ? p.uvjet("nastava") : null; return { primatelj: ["Služba za nastavu", pr.ustanova_genitiv], predmet: "Potvrda o održanoj nastavi i nastavnom opterećenju", odlomci: ["Poštovani,", uvod + " molim potvrdu o nastavi koju sam stvarno održao. Molim tablicu po akademskim godinama s nazivom kolegija, vrstom nastave i brojem održanih sati te preračun u standardne godišnje norme prema kolektivnom ugovoru i udjelu radnog vremena.", "Podatak je potreban za opći kriterij " + (un ? "od " + un.potrebno + " standardne godišnje norme (" + un.izvor.replace(/\.$/, "") + " Nacionalnih kriterija, NN 42/26)." : "održane nastave iz članka 4. Nacionalnih kriterija (NN 42/26).") + " Jednak zahtjev upućujem i drugim ustanovama na kojima sam održavao nastavu."], potpis: potpis }; }
    if (d.oznaka === "D03") return { primatelj: ["Kadrovska i pravna služba", pr.ustanova_genitiv], predmet: "Trajanje izbora i dodatni kriteriji za izbor", odlomci: ["Poštovani,", uvod + " molim potvrdu o datumu stupanja na sadašnje radno mjesto, udjelu radnog vremena po razdobljima, datumu isteka izbora te o eventualnom mirovanju rokova.", "Molim i važeći akt o dodatnim kriterijima za izbor na ovo radno mjesto ili potvrdu da dodatni kriteriji nisu propisani, u skladu s člankom 39. stavkom 1. Zakona o visokom obrazovanju i znanstvenoj djelatnosti."], potpis: potpis };
    if (d.oznaka === "D11") {
      var r10 = predmet.radovi.filter(function (r) { return r.status_objave === "prihvacen" && (r.dopune || []).indexOf("D11") >= 0; })[0] || predmet.radovi.filter(function (r) { return r.status_objave === "prihvacen"; })[0];
      if (!r10) return { nedostupno: "U predmetu nema rada prihvaćenog za objavu, pa ovaj dopis nije potreban." };
      return { primatelj: ["Uredništvo časopisa", r10.casopis], predmet: "Potvrda o prihvaćanju rada za objavljivanje", odlomci: ["Poštovani,", "molim potvrdu uredništva da je rad „" + r10.naslov + "“ autora " + (r10.autori || []).join(", ") + " recenziran i prihvaćen za objavljivanje u vašem časopisu. Molim da potvrda sadržava datum predaje rukopisa, datum odluke o prihvaćanju, vrstu rada te, ako su poznati, svezak, broj i DOI.", "Potvrda mi je potrebna " + uvod + ". Prema članku 30. stavku 17. Nacionalnih sveučilišnih, znanstvenih i umjetničkih kriterija (NN 42/26) jedan se rad može priznati na temelju potvrde uredništva o prihvaćenosti za objavljivanje."], potpis: potpis };
    }
    if (d.oznaka === "D01") {
      if (p && p.vrsta === "reizbor" && p.rezim === "prijelazni") return { primatelj: [pr.jedinica, pr.ustanova], predmet: "Zahtjev za primjenu prijelaznih kriterija u postupku reizbora", odlomci: ["Poštovani,", "u postupku mojeg reizbora na znanstveno-nastavno radno mjesto " + razina(po.sadasnje).naziv_genitiv + " u znanstvenom području društvenih znanosti, polju " + pr.polje + ", na temelju članka 98. stavka 1. Nacionalnih sveučilišnih, znanstvenih i umjetničkih kriterija (NN 42/26) tražim da se umjesto Glave II. i Glave III. Dijela drugog primijene odredbe Priloga I., a umjesto Glave IV. odredbe Priloga II.", "Zahtjev podnosim prije isteka roka za dostavu dokaza o ispunjavanju kriterija. Dokaze ću dostaviti u elektroničkom obliku u roku od 15 dana od pokretanja postupka."], potpis: potpis };
      if (!p || p.vrsta !== "izbor") return { nedostupno: "Zahtjev D01 sastavlja se za izbor na više radno mjesto. Odabrani put je " + (p ? p.naziv : "nepoznat") + ", pa se postupak pokreće " + (p && p.vrsta === "natjecaj" ? "prijavom na natječaj" : "odlukom ustanove o reizboru uz redovne kriterije") + " i zahtjev pristupnika nije potreban." };
      var prijelazni = p.rezim === "prijelazni";
      return { primatelj: [pr.jedinica, pr.ustanova], predmet: "Zahtjev za izbor na više znanstveno-nastavno radno mjesto", odlomci: ["Poštovani,", "na temelju članka 43. stavka 1. Zakona o visokom obrazovanju i znanstvenoj djelatnosti (NN 119/22 i 110/26) podnosim zahtjev za izbor na znanstveno-nastavno radno mjesto " + cilj + " u znanstvenom području društvenih znanosti, polju " + pr.polje + ".", prijelazni ? "Na temelju članka 98. stavka 1. Nacionalnih sveučilišnih, znanstvenih i umjetničkih kriterija (NN 42/26) tražim da se u postupku mojeg izbora primijene odredbe Priloga I. i Priloga II." : "U postupku se primjenjuju redovne odredbe Nacionalnih sveučilišnih, znanstvenih i umjetničkih kriterija (NN 42/26).", "Dokaze o ispunjavanju kriterija dostavit ću u elektroničkom obliku u roku od 15 dana od pokretanja postupka."], potpis: potpis };
    }
    return null;
  }
  function redci(lista) { return (lista || []).map(function (x) { return e(x); }).join("<br>"); }
  function dopisHtml(dopis) {
    return "<p>" + redci(dopis.primatelj) + '</p><p class="predmet">' + e(dopis.predmet) + "</p>" +
      dopis.odlomci.map(function (x) { return x && typeof x === "object" ? "<ul>" + (x.popis || []).map(function (s) { return "<li>" + e(s) + "</li>"; }).join("") + "</ul>" : "<p>" + e(x) + "</p>"; }).join("") +
      "<p>" + redci(dopis.potpis) + "</p>";
  }
  function dopune() {
    var o = ocjena(), p = o.odabrani;
    var broj = { otvoreno: 0, za_potvrdu: 0, dokumentirano: 0 };
    predmet.dopune.forEach(function (d) { if (broj[d.stanje] != null) broj[d.stanje]++; });
    var odabrana = predmet.dopune.filter(function (d) { return d.oznaka === pogled.dopis; })[0];
    var dopis = odabrana ? tekstDopisa(odabrana, p) : null;
    var brojke = '<div style="display:flex;flex-wrap:wrap;gap:16px 32px" aria-label="Stanje dopuna">' + [["otvoreno", "otvoreno"], ["za_potvrdu", "za potvrdu"], ["dokumentirano", "dokumentirano"]].map(function (x) {
      return '<div style="display:flex;align-items:center;gap:12px">' + znak(x[0], 20, false) + '<span style="font-size:32px;line-height:36px;font-weight:500">' + broj[x[0]] + '</span><span style="font-size:14px;color:var(--tekst2)">' + x[1] + "</span></div>";
    }).join("") + "</div>";
    var popis = '<section class="stavke" style="flex:3 1 420px;min-width:0" aria-label="Popis dopuna">' + predmet.dopune.map(function (d, i) {
      var imaDopis = d.radnja === "dopis" || d.radnja === "zahtjev";
      var pogodjene = M.pogodjeneTvrdnje(predmet, d.oznaka);
      var cekaju = pogodjene.filter(function (t) { return t.stanje !== "dokumentirano"; });
      var veze = pogodjene.length ? '<span class="sitno">Utječe na: ' + pogodjene.map(function (t) { return '<a href="#' + t.zaslon + (t.vrsta === "rad" ? "-" + e(t.oznaka) : "") + '">' + e(t.oznaka) + "</a> (" + e(NAZIV_STANJA[t.stanje] || "bez stanja").toLowerCase() + ")"; }).join(", ") + "</span>" : "";
      var upozorenje = d.stanje === "dokumentirano" && cekaju.length ? '<span class="tekst"><b>Isprava je zaprimljena, ali ove tvrdnje još nisu potvrđene: ' + e(cekaju.map(function (t) { return t.oznaka; }).join(", ")) + ".</b> Primitak isprave ne mijenja ih sam. Pregledajte svaku i promijenite joj stanje ako isprava potvrđuje ono što tvrdnja kaže.</span>" : "";
      return '<article class="stavka' + (d.oznaka === pogled.dopis ? " odabrana" : "") + '" id="dopuna-' + e(d.oznaka) + '"><span class="sifra">' + e(d.oznaka) + '</span><div class="opis"><h3>' + e(d.naziv) + '</h3><span class="tekst">' + e(d.rjesava) + '</span><span class="sitno">Izdaje: ' + e(d.izdaje) + "</span>" + veze + upozorenje + '</div><div class="radnje"><span class="stanje">' + znak(d.stanje, 12, false) + izbornik("stanje-dopune", d.stanje, OPCIJE_STANJA, 'data-i="' + i + '" aria-label="Stanje dopune ' + e(d.oznaka) + '"') + "</span>" +
        (imaDopis ? '<button type="button" class="gumb' + (d.oznaka === pogled.dopis ? " puni" : "") + '" data-a="dopis" data-v="' + e(d.oznaka) + '">' + (d.radnja === "zahtjev" ? "Sastavi zahtjev" : "Sastavi dopis") + "</button>" : "") + "</div></article>";
    }).join("") + "</section>";
    var ploca = "";
    if (dopis && dopis.nedostupno) ploca = '<aside class="stupac g16" style="flex:2 1 300px;min-width:0" aria-label="Sastavljeni dopis"><span class="oznaka">Dopis za ' + e(odabrana.oznaka) + '</span><div class="obavijest">' + znak("za_potvrdu", 14, "Napomena") + '<p class="tekst16">' + e(dopis.nedostupno) + "</p></div></aside>";
    else if (dopis) ploca = '<aside class="stupac g16" style="flex:2 1 300px;min-width:0" aria-label="Sastavljeni dopis"><span class="oznaka">Dopis za ' + e(odabrana.oznaka) + (p ? " · " + e(p.naziv) : "") + '</span><div class="dopis" id="dopis-tekst"><div class="crta" aria-hidden="true"></div>' + dopisHtml(dopis) + '</div><div class="gumbi"><button type="button" class="gumb puni" data-a="kopiraj-dopis">Kopiraj tekst</button></div><p class="tekst">Kad isprava stigne, spremite je u mapu dokaza i ovdje promijenite stanje dopune. Zatim pregledajte tvrdnje na koje utječe i svakoj posebno potvrdite stanje.</p></aside>';
    return zaglavlje("Dopune i dopisi", "Što još treba pribaviti", null, brojke) + '<div style="display:flex;flex-wrap:wrap;gap:48px 56px;align-items:flex-start">' + popis + ploca + "</div>";
  }

  /* ---------- 7. Izvješće ---------- */
  function izvjesce() {
    var o = ocjena(), po = predmet.postupak, p = o.odabrani;
    if (!p) return bezPuta(o, "Izvješće");
    var otvoreno = p.uvjeti.filter(function (u) { return u.stanje !== "dokumentirano"; });
    var izm = brojIzmjena();
    var paket = [
      ["Obrazac zahtjeva", "Ispunjava ustanova, u Wordu", "nije_primjenjivo"],
      ["Dokaz I", "Odluka o pokretanju postupka i imenovanju povjerenstva", po.datum_pokretanja ? "za_potvrdu" : "otvoreno"],
      ["Dokaz III", "Izvješće stručnog povjerenstva. Ova aplikacija izrađuje nacrt", "za_potvrdu"],
      ["Dokaz IV", "Odluka Senata o usvajanju mišljenja", "otvoreno"],
      ["Dokaz V", "Dokaz o akademskom stupnju", (p.uvjet("doktorat") || {}).stanje || "otvoreno"],
      ["Dokaz VI", "Odluka o prethodnom izboru", M.aktivniIzbori(po).length ? "dokumentirano" : "nije_primjenjivo"],
      ["Dokaz VII", "Dokazi o ispunjavanju kriterija, iz mape dokaza", p.stanje_uvjeta]
    ];
    var kop = kopije();
    var kopijeHtml = kop.length ? '<section class="stupac g16"><h2>Sačuvane kopije</h2><p class="tekst16" style="max-width:720px">Preglednik čuva do ' + P.NAJVISE_KOPIJA + ' ranijih stanja predmeta. Vraćanje kopije zamjenjuje sadašnje izmjene, a sadašnje stanje pritom se i samo sačuva kao kopija.</p><div class="stavke">' + kop.map(function (k, i) {
      var mozeVratiti = !!k.predmet && (k.izvor_otisak === OTISAK || !!citajPohranu(KLJUC + ":izvor:" + k.izvor_otisak));
      return '<article class="stavka"><span class="sifra" style="flex-basis:28px">' + znak(k.predmet ? "za_potvrdu" : "otvoreno", 14, k.predmet ? "Kopija" : "Nečitljiva kopija") + '</span><div class="opis"><h3>' + e(k.razlog) + '</h3><span class="tekst">' + e(M.hrDatum(String(k.vrijeme).slice(0, 10)) + " u " + sat(k.vrijeme)) + (k.predmet && k.izvor_otisak !== OTISAK ? ". Spremljeno uz drugu inačicu datoteke predmeta" + (mozeVratiti ? ", pa se pri vraćanju izmjene prenose na sadašnju inačicu." : ". Može se samo preuzeti.") : ".") + '</span></div><div class="radnje">' + (mozeVratiti ? '<button type="button" class="gumb mali" data-a="vrati-kopiju" data-i="' + i + '">' + (k.izvor_otisak === OTISAK ? "Vrati" : "Prenesi izmjene") + "</button>" : "") + '<button type="button" class="gumb mali" data-a="preuzmi-spremljenu-kopiju" data-i="' + i + '">Preuzmi</button></div></article>';
    }).join("") + "</div></section>" : "";
    return zaglavlje("Izvješće", "Nacrt izvješća stručnog povjerenstva", "Izvješće se slaže iz predmeta, onako kako je sada upisan, i za put koji je sada odabran. Polja za mišljenje, odluke i potpise ostaju prazna za nadležna tijela.") +
      biljeskePuta(p) +
      '<section class="stupac g24"><div class="cetiri" style="align-items:end"><label class="polje">Put i kriteriji u izvješću' + izbornik("odabrani-put", po.odabrani_put, o.putovi.map(function (x) { return [x.oznaka, x.naziv]; })).replace('class="mali"', "") + '</label><button type="button" class="gumb puni" data-a="izradi-izvjesce">Izradi izvješće u Wordu</button></div>' +
      '<p class="tekst16" id="izvjesce-put"><b>' + e(p.naziv) + ".</b> " + e(pravila.rezimi[p.rezim].naziv + ", " + pravila.rezimi[p.rezim].izvor) + " Predmet revizija " + e(predmet.revizija == null ? "bez oznake" : predmet.revizija) + " od " + M.hrDatum(predmet.stanje_na_dan) + (izm ? ", uz " + hrBroj(izm, "izmjenu", "izmjene", "izmjena") + " iz preglednika." : ", bez izmjena u pregledniku.") + ' Isti put vrijedi na svim zaslonima i u zahtjevu D01. ' + e(GRADNJA.tekst) + "</p>" +
      '<p class="tekst" id="izvjesce-poruka" role="status">' + (IZ_MAPE ? "Datoteka se sprema u mapu preuzimanja pod nazivom Dokaz III izvjesce nacrt.docx." : "Prije spremanja datoteke Dokaz III izvjesce nacrt.docx preglednik će tražiti vašu potvrdu. Trajno spremanje predmeta dostupno je u inačici iz mape Aplikacija.") + "</p></section>" +
      pregledNacrta(o) +
      '<section class="stupac g16"><h2>Što u nacrtu još nije dokumentirano</h2>' + (otvoreno.length ? '<div class="stavke">' + otvoreno.map(function (u) {
        return '<article class="stavka"><span class="sifra" style="flex-basis:28px">' + znak(u.stanje, 14) + '</span><div class="opis"><h3>' + e(u.naziv) + '</h3><span class="tekst">Potrebno ' + e(u.potrebno) + ", ostvareno " + e(u.ostvareno || "bez podatka") + ". " + e(u.napomena || "") + ' <span class="sitno">' + e(u.izvor) + "</span></span></div><div class=\"radnje\">" + dopunaTag(u.dopuna) + "</div></article>";
      }).join("") + "</div>" : '<p class="tekst16">Svi uvjeti na odabranom putu su dokumentirani.</p>') + "</section>" +
      '<section class="stupac g8"><h2>Podaci o pristupniku i arhiva</h2><p class="tekst16" style="max-width:720px">Ime, ustanova i arhiva predmeta sa svim učitanim ispravama nalaze se na zaslonu <a href="#pocetak">Početak</a>. Sigurnosna kopija niže sadrži predmet bez učitanih datoteka.</p></section>' +
      '<section class="stupac g16"><h2>Predmet i sigurnosne kopije</h2><p class="tekst16" style="max-width:720px">Preuzeti predmet zamjenjuje datoteku predmet.js u mapi predmet i tako izmjene postaju trajne. Sigurnosna kopija sadrži samo podatke i služi za prijenos na drugo računalo ili za povratak na ovo stanje.</p><div class="gumbi">' + (IZ_MAPE ? '<button type="button" class="gumb" data-a="preuzmi-predmet">Preuzmi predmet</button>' : "") + '<button type="button" class="gumb" data-a="preuzmi-kopiju">Preuzmi sigurnosnu kopiju</button><label class="gumb" style="cursor:pointer">Učitaj sigurnosnu kopiju<input type="file" accept=".json,application/json" data-a="uvoz-kopije" class="vh"></label></div><p class="tekst" id="kopija-poruka" role="status">' + e(pogled.napomene.kopija || "") + "</p></section>" + kopijeHtml +
      '<section class="stupac g16"><h2>Paket za matični odbor</h2><p class="tekst16" style="max-width:720px">Prema uputi Ministarstva od 12. 6. 2026. ustanova šalje jednu mapu u obliku zip, s datotekama nazvanima točno ovako. Naziv se smije proširiti s najviše tri riječi bez dijakritičkih znakova.</p><div class="klizi" tabindex="0" role="region" aria-label="Paket za matični odbor"><table class="tablica" style="min-width:560px"><thead><tr><th scope="col">Datoteka</th><th scope="col">Sadržaj</th><th scope="col">Stanje</th></tr></thead><tbody>' +
      paket.map(function (x) { return '<tr><td style="font-weight:500;white-space:nowrap">' + x[0] + '</td><td class="serif">' + x[1] + "</td><td>" + stanje(x[2]) + "</td></tr>"; }).join("") + "</tbody></table></div></section>";
  }

  /* ---------- 8. Kako radi ---------- */
  function kako() {
    var mapa = [
      "Zvanje/",
      "├─ Aplikacija/",
      "│  ├─ Zvanje.html            dvoklik otvara aplikaciju",
      "│  ├─ Primjer.html           ista aplikacija s izmišljenim predmetom, za pokazivanje",
      "│  ├─ predmet/predmet.js     sve činjenice o pristupniku",
      "│  ├─ pravila/               tablice iz propisa, po područjima",
      "│  ├─ sustav/motor.js        računa i ocjenjuje",
      "│  ├─ sustav/pohrana.js      čuva izmjene i spaja kartice",
      "│  ├─ sustav/sucelje.js      crta zaslone",
      "│  ├─ sustav/izvjesce.js     slaže izvješće u Wordu",
      "│  └─ provjere/              ispiti koji čuvaju točnost motora",
      "├─ Dokazi_za_izvanrednog_profesora/   isprave na koje predmet pokazuje",
      "└─ Pravni_okvir/PDF/                  propisi iz kojih su pravila prepisana"
    ].join("\n");
    function korak(br, naslov, tekst) { return '<article class="stavka"><span class="sifra" style="font-size:28px;line-height:32px">' + br + '</span><div class="opis"><h3>' + naslov + '</h3><span class="tekst16">' + tekst + "</span></div></article>"; }
    function odlomak(naslov, tekst) { return '<section class="stupac g16"><h2>' + naslov + '</h2><p class="tekst16" style="max-width:720px">' + tekst + "</p></section>"; }
    return zaglavlje("Kako radi", "Tri ladice i jedan kalkulator", IZ_MAPE ? "Aplikacija je obična stranica koja se otvara s diska. Ništa se ne šalje na internet. Sve što zna nalazi se u tri ladice u ovoj mapi." : "Ovo je objavljena inačica aplikacije koja se inače otvara s diska, iz mape Aplikacija. Računa jednako, ali ne vidi mapu dokaza, pa se isprave otvaraju samo u inačici iz mape.") +
      '<section class="stavke">' +
      korak("01", "Pravila", "Prva ladica sadrži brojeve iz propisa. Koliko bodova nosi rad, koliko ih treba za koje mjesto, koja ograničenja vrijede. Uz svaki broj stoji članak. Kad se propis promijeni, mijenja se samo ova datoteka.") +
      korak("02", "Predmet", "Druga ladica opisuje vas. Svaki rad, doprinos i uvjet zapisan je kao tvrdnja sa stanjem. Plavi krug znači da je isprava u mapi, žuti trokut da je ocjena radna, crveni kvadrat da dokaz nedostaje. Predmet ima oznaku i broj revizije, koji se ispisuju i na zaslonu i u izvješću.") +
      korak("03", "Dokazi", "Treća ladica su same isprave u mapi dokaza. Predmet na njih samo pokazuje, pa se svaki naslov rada i svaki dokaz u aplikaciji otvara jednim klikom.") +
      korak("04", "Motor", "Kalkulator uzima pravila i predmet, zbraja bodove, primjenjuje ograničenja i za svaki put kaže što je ispunjeno. Ne sadrži nijedan broj iz propisa, pa isti kod može raditi za bilo koje područje.") +
      korak("05", "Zasloni i izvješće", "Zasloni i Word izvješće čitaju isti rezultat motora, uključujući priznate bodove svakog rada nakon ograničenja. Zato zbroj na zaslonu Radovi, u odjeljku 2.4. izvješća i u prilogu 2 mora biti isti broj.") +
      "</section>" +
      odlomak("Kako se broji", "Tvrdnja u stanju otvoreno ne ulazi ni u jedan zbroj, makar je kvačica postavljena. Uvjet je dokumentiran samo ako ga ispunjavaju same dokumentirane tvrdnje. Posebni kriteriji broje se po različitim oznakama, pa isti kriterij naveden dvaput vrijedi jednom. Računa se bez zaokruživanja, a zaokružuje se tek prikaz. Manjak se zaokružuje naviše, da stvaran manjak nikad ne piše kao 0,00.") +
      odlomak("Ograničenja koja se preklapaju", "Isti rad može teretiti više granica odjednom, na primjer isti časopis i uredničku ulogu. Zato se odbici ne računaju jedan za drugim, nego svi zajedno: traže se priznati bodovi po radu koji poštuju sve granice. Među takvim rasporedima bira se onaj uz koji su ispunjeni uvjeti puta, zatim onaj s najvećim zbrojem, a uz jednak zbroj onaj s više bodova u višoj skupini, jer se višak prenosi samo naniže. Uz sve jednako, odbitak pada na rad koji tereti više granica. Isto mjerilo vrijedi kad se bira koji se prihvaćeni rad priznaje i koji rad iz istog zbornika ili knjige: najprije uvjeti, zatim zbroj. Dodavanje rada zato ne može ni smanjiti zbroj ni pokvariti uvjet koji je bio ispunjen. Ako izbor koji ispunjava uvjete nije i izbor s najvećim zbrojem, zaslon Radovi i izvješće navode oba, a odlučuje povjerenstvo. Rad koji ostane izvan zbroja ne broji se ni u uvjetima koji broje radove. Redoslijed radova u predmetu ne utječe na rezultat. Kad bi mogućih izbora bilo više od " + M.NAJVISE_KOMBINACIJA + ", prikazuje se najbolji nađeni i uz njega piše da nije isproban svaki.") +
      odlomak("Datumi", "Je li rad nastao nakon posljednjeg izbora, motor određuje iz datuma objave ili prihvata, a ako ih nema, iz godine. Kad se datum izbora promijeni, radovi se odmah iznova razvrstavaju. Ako je godina rada jednaka godini izbora, rad čeka točan datum i dotad ne ulazi u zbroj. Ako rad nema ni datum ni godinu, ili mu je godina jednaka godini pokretanja postupka, razdoblje nije potvrđeno: rad ostaje u radnom zbroju, a u dokumentirani ne ulazi. Rad prihvaćen do dana pokretanja postupka, a objavljen poslije, boduje se kao prihvaćeni rad. Stariji rad uz koji je izričito upisano da ranije nije bodovan ulazi u karijerni zbroj, ali ne u bodove nakon izbora. Vrijede li prijelazni kriteriji, provjerava se prema danu pokretanja postupka, a dok on nije upisan, prema današnjem danu. Promjena datuma izbora mijenja razdoblje i za sve ostalo što o njemu ovisi. Obrane pod mentorstvom broje se iznova iz popisa s datumima, pa kriterij mentorstva prestaje vrijediti ako ih u novom razdoblju nema dovoljno, bez obzira na upisano stanje. Ostale tvrdnje vezane uz razdoblje nakon izbora vraćaju se na potvrdu kad se izbor pomakne na kasniji datum, jer je razdoblje tada kraće, i nose oznaku uz koji su datum bile potvrđene. Kad se izbor pomakne na raniji datum, razdoblje se samo proširilo, pa potvrde ostaju. Uz odgovor bez prethodnog izbora ne primjenjuju se ni zapisi o ranijim izborima ni bodovi upisani iz njih.") +
      odlomak("Što ovisi o čemu", "Izmjena jednog podatka mijenja više mjesta, a aplikacija ih mijenja zajedno. Objava prihvaćenog rada mijenja status, izdanje i datum, a u izvješću bibliografski zapis, svezak i stranice te stavlja oznaku uz obrazloženje razvrstavanja. Promjena publikacije mijenja i ograničenje istog časopisa te vraća razvrstavanje na potvrdu. Promjena datuma izbora mijenja razdoblje radova, broj obrana pod mentorstvom i tvrdnje vezane uz razdoblje. Odgovor bez prethodnog izbora isključuje zapise o izborima zajedno s bodovima iz njih. Uređivanje popisa dokaza mijenja samo onaj dokaz koji je uređen. Koji dio opisa rada u izvješću ovisi o kojem podatku, zapisano je na jednom mjestu u motoru, a izvješće se po tome ravna: bibliografski podaci ispisuju se iz sadašnjih podataka, a slobodni tekst napisan uz prijašnje podatke dobiva oznaku Uskladiti.") +
      '<section class="stupac g16"><h2>Gdje što živi</h2><div class="mapa" tabindex="0">' + e(mapa) + "</div></section>" +
      odlomak("Što se pamti, a što ne", "Izmjene koje napravite u aplikaciji pamti preglednik na ovom računalu, a u izborniku piše kad su zadnji put spremljene. Ako radite u dvije kartice, izmjene se spajaju polje po polje i nijedna kartica ne briše drugu. Kad obje kartice u isto vrijeme dodaju rad, ostaju oba, a jedan dobiva sljedeću slobodnu oznaku. Kad obje promijene isto polje, ostaje vrijednost iz kartice koja sprema zadnja, obje se vrijednosti ispisuju u obavijesti, a stanje druge kartice sačuva se među kopijama. Dokazi uz rad prepoznaju se po vlastitom identifikatoru, a ne po mjestu u popisu, pa se podaci dvaju različitih dokaza ne mogu pomiješati. Kad jedna kartica ukloni dokaz koji druga upravo mijenja, izmijenjeni dokaz ostaje cijel i to se javlja. Sigurnosna kopija učitava se tek kad prođe provjeru svih zapisa i probnu ocjenu, inače predmet ostaje kakav je bio. Tekst iz predmeta i iz učitane kopije uvijek se ispisuje kao tekst, pa ne može postati dio stranice. Datoteka predmet.js ostaje onakva kakva je bila. Da izmjene postanu trajne, na zaslonu Izvješće preuzmite predmet i zamijenite datoteku u mapi predmet. Gumb Vrati izvorni predmet najprije sačuva kopiju, a predmet vraća tek kad je kopija stvarno upisana, pa se vraćanje može poništiti. Ako se kopija ne može upisati, predmet se ne vraća i izmjene ostaju kakve jesu. Isto vrijedi za učitavanje i vraćanje kopije. Kad se datoteka predmeta promijeni, ranije izmjene iz preglednika ne primjenjuju se same, nego čekaju među sačuvanim kopijama. Ako se ni tada ne mogu sačuvati, ostaju netaknute u pregledniku, a nove se izmjene ne spremaju dok ih ne preuzmete.") +
      odlomak("Inačica aplikacije", "U izborniku piše inačica aplikacije. Ista oznaka, zajedno s inačicom pravila, upisuje se u izvješće, u sigurnosnu kopiju i u zapis u pregledniku, pa se uz svaki rezultat zna čime je izrađen. Revizija predmeta govori samo o podacima i ne mijenja se kad se promijeni kod. Sada radi: " + e(GRADNJA.tekst)) +
      odlomak("Što ova inačica još ne radi", "Unesena su pravila za znanstveno-nastavna mjesta u polju ekonomija. Na stvarnom predmetu provjereni su izbor iz docenta u izvanrednog profesora i reizbor docenta. Ostale razine i reizbor uz prijelazne kriterije prepisani su iz istih tablica i nose oznaku neprovjereno. Kod reizbora uz prijelazne kriterije propis traži polovicu uvjeta za više mjesto, a ne kaže kako se polovica primjenjuje na pojedini uvjet, pa aplikacija uz taj put ispisuje svoje radno tumačenje. Horizontalni kriteriji za redovitog profesora upisuju se na zaslonu Nastava i opći uvjeti, koji ih prikazuje kad ih odabrani put traži. Aplikacija ne čita isprave sama, pa se stanja mijenjaju ručno. Podatke o radu može dohvatiti po DOI-ju iz javnog registra Crossref, ali samo kad to sami zatražite gumbom uz rad. Podaci iz CroRIS-a još se ne dohvaćaju. Životopis i mišljenje povjerenstva u izvješću ostaju prazna polja. Vlastiti predmet započinje se na zaslonu Početak. U njemu se unose podaci o pristupniku, odgovori, radovi sa sažetkom i poveznicom, posebni kriteriji iz popisa u propisu, obrane pod mentorstvom i opći uvjeti. Uz svaku tvrdnju može se učitati rad, potvrda ili fotografija isprave. Učitane datoteke ostaju u pregledniku i sele se arhivom predmeta. Horizontalni kriteriji i popis dopuna još nemaju učitavanje.") +
      odlomak("Brza provjera, rokovi i ono što nedostaje", "Brza provjera na zaslonu Početak iz triju odgovora ispisuje uvjete za sljedeće radno mjesto i rokove. Računa ih isti motor na praznom predmetu, pa su brojevi isti kao na ostalim zaslonima. Zaslon Pregled za odabrani put ispisuje što još nedostaje, uvjet po uvjet. Rokovi se mogu preuzeti kao datoteka za kalendar, s podsjetnicima, pa podsjetnik ne traži ni račun ni poslužitelj. Kad vlastiti predmet postoji, aplikacija se otvara na Pregledu.") +
      odlomak("Pravila po poljima", "Svako polje ima svoju datoteku pravila, koja sama kaže koja polja pokriva i tko ju je provjerio. Registar po polju iz predmeta bira pravila, a motor, zasloni i izvješće pritom ostaju isti. Tko je provjerio pravila, piše na zaslonu Putovi. Stranice s kriterijima ispisuju se iz iste datoteke pravila, pa ne mogu odstupiti od onoga što aplikacija računa. Unesena polja: " + e(REG.unesena().map(function (x) { return x.naziv.toLowerCase() + " (" + x.sifra + ")"; }).join(", ") || "nijedno") + ".") +
      odlomak("Pokazivanje drugima", "Datoteka predmet.js sadrži osobne podatke, imena studenata i putanje do isprava. Za pokazivanje ili objavu koristite Primjer.html, koji učitava izmišljeni predmet iz datoteke predmet/primjer.js.");
  }

  /* ---------- Unos novog pristupnika: početni zaslon, učitane datoteke i arhiva predmeta ---------- */
  /* Učitane datoteke čuva modul datoteke.js, u pregledniku. Uz dokaz u predmetu stoji samo identifikator (prilog), naziv, vrsta i veličina. */
  var D = Z.datoteke;
  function vlastitiPredmet() { return predmet.vlastiti === true; }
  function imaSpremiste() { return !!(D && D.dostupno()); }
  function kljucPriloga(cilj, kljuc) { return "prilog:" + cilj + ":" + (kljuc == null ? "" : kljuc); }
  function napomenaPriloga(cilj, kljuc) { var t = pogled.napomene[kljucPriloga(cilj, kljuc)]; return t ? '<span class="tekst" role="status">' + e(t) + "</span>" : ""; }
  /* Gumb za učitavanje uz tvrdnju. cilj i kljuc kažu kamo dokaz ide: rad (oznaka), doprinos (redni broj), opci (ključ uvjeta), raniji, mentorstvo (redni broj). */
  function ucitajGumb(cilj, kljuc, tekst) {
    if (!imaSpremiste()) return '<span class="sitno">Ovaj preglednik ne dopušta spremanje datoteka. Dokaz upišite kao poveznicu.</span>';
    return '<label class="gumb mali ucitaj">' + e(tekst || "Učitaj PDF ili fotografiju") + '<input type="file" class="vh" accept="' + D.PRIHVACA + '" multiple data-a="ucitaj-prilog" data-cilj="' + cilj + '" data-o="' + e(kljuc == null ? "" : kljuc) + '"></label>' +
      /* Na telefonu i tabletu drugi gumb otvara kameru, da se isprava može snimiti čim stigne. */
      (DODIR ? '<label class="gumb mali ucitaj">Fotografiraj<input type="file" class="vh" accept="image/*" capture="environment" data-a="fotografiraj-prilog" data-cilj="' + cilj + '" data-o="' + e(kljuc == null ? "" : kljuc) + '"></label>' : "");
  }
  function vezaPriloga(d) { return '<button type="button" class="veza-prilog" data-a="otvori-prilog" data-id="' + e(d.prilog) + '" data-n="' + e(d.naziv) + '" title="Otvara učitanu datoteku">' + e(d.naziv) + "</button>"; }
  /* Popis dokaza uz tvrdnju. Učitana datoteka može se otvoriti i ukloniti. Dokaz iz datoteke predmeta ispisuje se kao i prije. */
  function popisPriloga(lista, cilj, kljuc) {
    if (!lista || !lista.length) return "";
    return '<ul class="prilozi">' + lista.map(function (d) {
      if (!d.prilog) return "<li>" + dokazi([d]) + "</li>";
      return "<li>" + vezaPriloga(d) + '<span class="sitno">' + e(D ? D.velicinaTekst(d.velicina) : "") + '</span><button type="button" class="gumb mali" data-a="ukloni-prilog" data-cilj="' + cilj + '" data-o="' + e(kljuc == null ? "" : kljuc) + '" data-id="' + e(d.id || "") + '" aria-label="Ukloni dokaz ' + e(d.naziv) + '">Ukloni</button></li>';
    }).join("") + "</ul>";
  }
  /* Tvrdnja kojoj dokaz pripada. Popis dokaza nastaje pri prvom unosu. */
  function ciljDokaza(cilj, kljuc) {
    var t = null;
    if (cilj === "rad") t = rad(kljuc);
    else if (cilj === "doprinos") t = predmet.doprinosi[+kljuc];
    else if (cilj === "mentorstvo") t = (predmet.mentorstva || [])[+kljuc];
    else if (cilj === "raniji") t = predmet.raniji_bodovi;
    else if (cilj === "opci" && /^[a-z_]+$/.test(String(kljuc))) { predmet.opci_uvjeti[kljuc] = predmet.opci_uvjeti[kljuc] || { stanje: "otvoreno", vrijednost: "", napomena: "", dokazi: [] }; t = predmet.opci_uvjeti[kljuc]; }
    if (!t) return null;
    t.dokazi = t.dokazi || [];
    return t;
  }
  /* Datoteka se briše iz preglednika tek kad na nju ne pokazuje ni predmet ni ijedna sačuvana kopija, da se kopija može vratiti s prilozima. */
  function ocistiPrilog(id) {
    if (!imaSpremiste() || !id) return;
    var uPredmetu = D.priloziPredmeta(predmet).some(function (x) { return x.id === id; });
    var uKopijama = kopije().some(function (k) { return k.predmet && D.priloziPredmeta(k.predmet).some(function (x) { return x.id === id; }); });
    if (!uPredmetu && !uKopijama) D.obrisi(id).catch(function () { /* datoteka ostaje, što ne šteti */ });
  }
  function ucitajPriloge(datoteke, cilj, kljuc) {
    var poruke = [], dodano = 0, red = Promise.resolve();
    datoteke.forEach(function (f) {
      red = red.then(function () {
        var pr = D.provjeri(f.name, f.type, f.size);
        if (!pr.ok) { poruke.push(pr.poruka); return null; }
        return D.procitajDatoteku(f).then(function (b) { return D.spremi(ID, f.name, D.vrsta(f.name, f.type), b); }).then(function (z) {
          var t = ciljDokaza(cilj, kljuc);
          if (!t) { D.obrisi(z.id); return; }
          t.dokazi.push({ id: P.noviId(), naziv: z.naziv, prilog: z.id, vrsta: z.vrsta, velicina: z.velicina, dodano: danas });
          dodano += 1;
        }, function (err) { poruke.push("Datoteka " + f.name + " nije spremljena. " + (err && err.message ? err.message : "Pohrana preglednika možda je puna.")); });
      });
    });
    red.then(function () {
      pogled.napomene[kljucPriloga(cilj, kljuc)] = (dodano ? "Učitano datoteka: " + dodano + ". Ostaju u ovom pregledniku. Stanje tvrdnje i dalje mijenjate sami. " : "") + poruke.join(" ");
      if (dodano) spremi();
      crtaj(true);
    });
  }
  /* Kriterij iz popisa u pravilima, prema oznaci i režimu. */
  function izKataloga(rezimKljuc, oznaka) {
    var popis = (pravila.rezimi[rezimKljuc].doprinosi.popis) || {}, out = null;
    ["A", "B", "C"].forEach(function (s) { (popis[s] || []).forEach(function (k) { if (k.oznaka === oznaka) out = { kriterij: k, skupina: s }; }); });
    return out;
  }
  /* Dio retka posebnog kriterija: opis, razdoblje, dokazi i učitavanje. Kriterij dodan u aplikaciji može se uređivati i ukloniti. */
  function dokaziDoprinosa(d, i, rezim) {
    var uredivo = !!d.dodan_u_aplikaciji, izPopisa = rezim.doprinosi.iz_popisa && rezim.doprinosi.iz_popisa[d.oznaka];
    var polja = !uredivo ? "" : '<label class="polje">Što je ostvareno<input type="text" data-a="doprinos-polje" data-i="' + i + '" data-k="ostvareno" value="' + e(d.ostvareno || "") + '" placeholder="ukratko, s godinama i brojevima"></label>' +
      '<label class="kvacica"><input type="checkbox" data-a="doprinos-kvacica" data-i="' + i + '" data-k="nakon_izbora"' + (d.nakon_izbora ? " checked" : "") + ">Ostvareno nakon posljednjeg izbora</label>";
    return polja + (izPopisa ? '<span class="tekst">Ovaj kriterij broji se iz popisa obranjenih radova. <a href="#opci">Obrane se upisuju na zaslonu Nastava i opći uvjeti.</a></span>' : "") +
      popisPriloga(d.dokazi, "doprinos", i) + '<div class="gumbi">' + ucitajGumb("doprinos", i, "Učitaj potvrdu") + (uredivo ? '<button type="button" class="gumb mali" data-a="ukloni-doprinos" data-i="' + i + '">Ukloni kriterij</button>' : "") + "</div>" + napomenaPriloga("doprinos", i);
  }
  function katalogKriterija(p, rezim, nazivSkupine) {
    var popis = rezim.doprinosi.popis; if (!popis) return "";
    var ima = {}; predmet.doprinosi.forEach(function (d) { if (d.rezim === p.rezim) ima[d.oznaka] = true; });
    return '<section class="stupac g16" id="katalog"><div class="stupac g8"><h2>Dodaj kriterij iz propisa</h2><p class="tekst16" style="max-width:720px">Odaberite kriterije koje ispunjavate. Uz svaki zatim opišite što je ostvareno i učitajte potvrdu. ' + e(rezim.doprinosi.popis_napomena || "") + "</p></div>" +
      ["A", "B", "C"].map(function (s) {
        return '<div class="stupac g8"><h3>' + nazivSkupine[s] + '</h3><ul class="katalog">' + (popis[s] || []).map(function (k) {
          return '<li><span class="sifra">' + e(k.oznaka) + '</span><span class="opis"><b>' + e(k.naziv) + '</b><span class="sitno">' + e(k.trazi) + " " + e(k.izvor) + "</span></span>" + (ima[k.oznaka] ? '<span class="sitno dodano">Dodano</span>' : '<button type="button" class="gumb mali" data-a="dodaj-doprinos" data-o="' + e(k.oznaka) + '" aria-label="Dodaj kriterij ' + e(k.oznaka) + ", " + e(k.naziv) + '">Dodaj</button>') + "</li>";
        }).join("") + "</ul></div>";
      }).join("") + "</section>";
  }
  /* Podatak i dokazi uz opći uvjet. U vlastitom predmetu podatak se upisuje ovdje, a isprava se može učitati u svakom. */
  function opciUnos(kljuc, s) {
    return (vlastitiPredmet() ? '<label class="polje">Podatak, npr. datum, broj ili ocjena<input type="text" data-a="opci-polje" data-k="' + kljuc + '" data-p="vrijednost" value="' + e(s.vrijednost || "") + '" placeholder="nije uneseno"></label>' : "") +
      popisPriloga(s.dokazi, "opci", kljuc) + '<div class="gumbi">' + ucitajGumb("opci", kljuc, "Učitaj ispravu") + "</div>" + napomenaPriloga("opci", kljuc);
  }
  var VRSTE_OBRANE = [["završni rad", "Završni rad"], ["diplomski rad", "Diplomski rad"], ["specijalistički rad", "Specijalistički rad"], ["doktorski rad", "Doktorski rad"]];
  /* Obrane upisane u aplikaciji uređuju se ovdje. Tablica iznad pokazuje sve obrane i razdoblje kojem pripadaju. */
  function urediMentorstva() {
    var lista = predmet.mentorstva || [];
    var redovi = lista.map(function (m, i) {
      if (!m.dodan_u_aplikaciji) return "";
      function polje(naziv, k, tip) { return '<label class="polje">' + naziv + '<input type="' + (tip || "text") + '" data-a="mentorstvo-polje" data-i="' + i + '" data-k="' + k + '" value="' + e(m[k] == null ? "" : m[k]) + '"></label>'; }
      return '<div class="red-mentorstva">' + polje("Student", "student") + polje("Naslov rada", "naslov") + '<label class="polje">Vrsta' + izbornik("mentorstvo-polje", m.vrsta || "diplomski rad", VRSTE_OBRANE, 'data-i="' + i + '" data-k="vrsta"').replace('class="mali"', "") + "</label>" + polje("Datum obrane", "datum", "date") + polje("Ustanova", "ustanova") +
        '<label class="polje">Uloga' + izbornik("mentorstvo-polje", m.uloga || "mentor", [["mentor", "Mentor"], ["komentor", "Komentor"]], 'data-i="' + i + '" data-k="uloga"').replace('class="mali"', "") + '</label><div class="gumbi" style="align-items:flex-end">' + ucitajGumb("mentorstvo", i, "Učitaj potvrdu") + '<button type="button" class="gumb mali" data-a="ukloni-mentorstvo" data-i="' + i + '">Ukloni</button></div>' + popisPriloga(m.dokazi, "mentorstvo", i) + napomenaPriloga("mentorstvo", i) + "</div>";
    }).join("");
    return '<section class="stupac g16" id="mentorstva">' + (lista.length ? "" : '<h2>Obranjeni radovi pod mentorstvom</h2><p class="tekst16" style="max-width:720px">Popis je prazan. Kriterij mentorstva broji se iz ovog popisa, prema datumu obrane.</p>') +
      redovi + '<div class="gumbi"><button type="button" class="gumb mali" data-a="dodaj-mentorstvo">Dodaj obranu</button></div></section>';
  }

  /* ---------- Ulaz: brza provjera, što nedostaje, rokovi za kalendar, polja bez pravila ---------- */
  var DODIR = (function () { try { return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches); } catch (err) { return false; } })();
  function veliko(t) { t = String(t == null ? "" : t); return t.charAt(0).toUpperCase() + t.slice(1); }
  function zapisPolja(podrucje, polje) { return REG.polja().filter(function (x) { return x.podrucje === podrucje && x.sifra === (polje || ""); })[0] || null; }
  function slugPolja(naziv) { return M.normNaziv(naziv).replace(/\s+/g, "-"); }
  /* Stranica s kriterijima za polje (alati/objasnjenje.js). Poveznica postoji samo za polje s unesenim pravilima. */
  function vezaKriterija(z, tekst) {
    var mapa = String(POSTAVKE.kriteriji_url || "");
    if (!z || !z.uneseno || !/^[a-z0-9_.\/-]+\/$/i.test(mapa)) return "";
    return '<a class="gumb mali" href="' + e(mapa + slugPolja(z.naziv) + ".html") + '">' + e(tekst) + "</a>";
  }
  /* Polje bez unesenih pravila: poveznica na obrazac za obavijest ili, dok ga nema, na javno mjesto za primjedbe.
     Poveznica se otvara tek kad je posjetitelj pritisne. Aplikacija na tu adresu ništa ne šalje. */
  function vezaObavijesti() {
    var obrazac = sigurnaAdresa(POSTAVKE.obavijest_url), primjedbe = sigurnaAdresa(POSTAVKE.primjedbe_url);
    if (obrazac) return '<a class="gumb mali" href="' + obrazac + '" target="_blank" rel="noopener">Javite mi kad pravila budu unesena</a>';
    return primjedbe ? '<a class="gumb mali" href="' + primjedbe + '" target="_blank" rel="noopener">Javite koje polje trebate</a>' : "";
  }
  /* Što na odabranom putu još nedostaje. Ispisuje se ono što motor vrati (stoNedostaje), bez ikakvog računa ovdje. */
  var ZASLON_PODRUCJA = { radovi: ["#radovi", "Radovi"], doprinosi: ["#doprinosi", "Doprinosi"], opci: ["#opci", "Nastava i opći uvjeti"] };
  function nedostajeHtml(p) {
    if (!p) return "";
    var n = M.stoNedostaje(p);
    function redak(u, st) {
      var z = ZASLON_PODRUCJA[u.podrucje] || ZASLON_PODRUCJA.opci;
      return '<article class="stavka"><span class="sifra" style="flex-basis:28px">' + znak(st, 14) + '</span><div class="opis"><h3>' + e(u.naziv) + '</h3><span class="tekst">Potrebno ' + e(u.potrebno) + ", ostvareno " + e(u.ostvareno || "bez podatka") + ". " + e(u.napomena) + ' <span class="sitno">' + e(u.izvor) + '</span></span></div><div class="radnje">' + dopunaTag(u.dopuna) + '<a class="gumb mali" href="' + z[0] + '">' + z[1] + "</a></div></article>";
    }
    var brojevi = "Otvoreno " + n.otvoreno.length + ", za potvrdu " + n.za_potvrdu.length + ", dokumentirano " + n.dokumentirano + " od " + n.ukupno + ".";
    var uvod, popis = "";
    if (n.otvoreno.length) {
      uvod = "Na putu " + p.naziv + " " + (n.otvoreno.length === 1 ? "jedan uvjet još nije ispunjen ili nema dokaz." : "ovi uvjeti još nisu ispunjeni ili nemaju dokaz.") + " " + brojevi;
      popis = '<div class="stavke">' + n.otvoreno.map(function (u) { return redak(u, "otvoreno"); }).join("") + "</div>";
    } else if (n.za_potvrdu.length) {
      uvod = "Svi uvjeti na putu " + p.naziv + " ispunjeni su na radnim tvrdnjama. Preostaje ih potvrditi ispravama. " + brojevi;
      popis = '<div class="stavke">' + n.za_potvrdu.map(function (u) { return redak(u, "za_potvrdu"); }).join("") + "</div>";
    } else uvod = "Svi uvjeti na putu " + p.naziv + " su dokumentirani.";
    var dalje = n.ispunjeno ? '<div class="gumbi"><a class="gumb puni" href="#izvjesce">Izradi nacrt izvješća</a></div>' : "";
    return '<section class="stupac g16" id="nedostaje"><div class="stupac g8"><h2>' + (n.otvoreno.length ? "Što još nedostaje" : "Uvjeti su ispunjeni") + '</h2><p class="tekst16" style="max-width:720px">' + e(uvod) + "</p></div>" + popis + dalje + "</section>";
  }

  /* Brza provjera. Tri odgovora žive samo na zaslonu (pogled.brza) i ne spremaju se dok posjetitelj ne odluči nastaviti. */
  var MJESTA_BRZE = [["nema", "Još nemam izbor na radno mjesto"], ["docent", "Docent"], ["izvanredni", "Izvanredni profesor"], ["redoviti", "Redoviti profesor"]];
  function brza() {
    if (!pogled.brza) { var prvo = REG.unesena()[0]; pogled.brza = { sadasnje: "docent", polje: prvo ? prvo.podrucje + "|" + prvo.sifra : "", datum: "" }; }
    return pogled.brza;
  }
  function odgovoriBrze() { var b = brza(), d = b.polje.split("|"); return { sadasnje: b.sadasnje, podrucje: d[0] || "", polje: d[1] || "", datum_posljednjeg_izbora: b.sadasnje === "nema" ? null : (b.datum || null) }; }
  function pravilaBrze() { var od = odgovoriBrze(); return REG.zaPolje(od.polje) || REG.zadana; }
  function brzaProvjeraHtml() {
    var b = brza(), od = odgovoriBrze(), pr = pravilaBrze(), prvi = b.sadasnje === "nema";
    var res = M.brzaProvjera(od, pr, danas), r = res.rokovi, z = zapisPolja(od.podrucje, od.polje);
    var imaDatum = !prvi && M.jeDatum(b.datum) && !pogled.greske["brza:datum"];
    var izborMjesta = '<select data-a="brza" data-k="sadasnje">' + MJESTA_BRZE.map(function (m) { return '<option value="' + m[0] + '"' + (m[0] === b.sadasnje ? " selected" : "") + ">" + e(m[1]) + "</option>"; }).join("") + "</select>";
    var izborPolja = '<select data-a="brza" data-k="polje">' + REG.katalog.map(function (pod) {
      return '<optgroup label="' + e(pod.naziv) + '">' + REG.polja().filter(function (x) { return x.podrucje === pod.sifra; }).map(function (x) {
        var v = x.podrucje + "|" + x.sifra;
        return '<option value="' + e(v) + '"' + (v === b.polje ? " selected" : "") + ">" + e((x.sifra ? x.sifra + " " : "") + x.naziv + (x.uneseno ? "" : ", pravila nisu unesena")) + "</option>";
      }).join("") + "</optgroup>";
    }).join("") + "</select>";
    var obrazac = '<form class="cetiri" onsubmit="return false"><label class="polje">Sadašnje radno mjesto' + izborMjesta + '</label><label class="polje">Polje' + izborPolja + '</label><label class="polje">Datum posljednjeg izbora<input type="date" data-a="brza" data-k="datum" max="' + danas + '" value="' + e(prvi ? "" : b.datum) + '"' + (prvi ? " disabled" : "") + ">" + greska("brza:datum") + "</label></form>";
    var cilj = pr.razine[res.postupak.ciljno] || pr.razine.nema;
    var rokovi = '<section class="rokovi" aria-label="Rokovi brze provjere"><div><b>' + e(veliko(cilj.naziv)) + '</b><span class="tekst">Sljedeće radno mjesto</span></div>' +
      (prvi ? '<div><b>Javni natječaj</b><span class="tekst">Prvi izbor ide natječajem, pa nema roka koji teče od izbora</span></div>'
        : (imaDatum && r.izbor ? "<div><b>" + M.hrDatum(r.najranije_pokretanje) + '</b><span class="tekst">Najraniji dan za pokretanje postupka</span></div><div><b>' + M.hrDatum(r.istek) + '</b><span class="tekst">Istek sadašnjeg izbora</span></div>'
          : '<div><b>Upišite datum</b><span class="tekst">Rokovi se računaju od dana posljednjeg izbora</span></div>')) +
      '<div style="padding-right:0"><b>' + M.hrDatum(pr.prijelazno_do) + '</b><span class="tekst">' + (res.prijelazno_vrijedi ? "Do tog dana postupak se može voditi prema prijelaznim kriterijima" : "Prijelazni kriteriji više ne vrijede") + "</span></div></section>" +
      (imaDatum && r.upozorenja.length ? '<div class="obavijest biljeska">' + znak("otvoreno", 14, "Upozorenje") + '<p class="tekst16">' + e(r.upozorenja.join(" ")) + "</p></div>" : "");
    var uvjeti;
    if (!res.pravila_unesena) {
      uvjeti = '<div class="obavijest">' + znak("otvoreno") + '<p class="tekst16">' + e("Pravila za " + (z && z.sifra ? "polje " + z.naziv.toLowerCase() : "područje " + (z ? z.naziv.toLowerCase() : "koje ste odabrali")) + " još nisu unesena, pa aplikacija za njega ne ispisuje uvjete ni bodove. Rokovi iz Zakona isti su za sva polja.") + '</p></div><div class="gumbi">' + vezaObavijesti() + "</div>";
    } else {
      var glavni = res.putovi.filter(function (p) { return prvi ? p.vrsta === "natjecaj" : p.vrsta === "izbor"; });
      uvjeti = '<div class="stupac g8"><h3>Što propis traži za radno mjesto ' + e(cilj.naziv_genitiv) + '</h3><p class="tekst" style="max-width:720px">Bodovi su ispisani kao ukupan broj, a u zagradi po skupinama a1, a2 i a3. ' + (glavni.length > 1 ? "Između redovnih i prijelaznih kriterija birate sami, dok prijelazni vrijede." : "") + '</p></div><div class="dva" style="gap:32px 48px;align-items:start">' + glavni.map(function (p) {
        return '<div class="stupac g12" style="min-width:0"><div class="stupac g4"><h3>' + e(pr.rezimi[p.rezim].naziv) + '</h3><span class="sitno">' + e(p.izvor) + '</span></div><dl class="popis">' + p.uvjeti.map(function (u) {
          return '<div><dt class="oznaka">' + e(u.naziv) + "</dt><dd>" + e(u.potrebno) + '</dd><dd class="sitno">' + e(u.izvor) + "</dd></div>";
        }).join("") + "</dl>" + (p.provjereno ? "" : '<span class="sitno">Tablice za ovu razinu prepisane su iz propisa i nisu provjerene na stvarnom predmetu.</span>') + "</div>";
      }).join("") + "</div>";
    }
    var mozeNastaviti = res.pravila_unesena && (prvi || imaDatum);
    var imaRokova = M.kalendar({ postupak: res.postupak }, pr, danas).dogadjaji.length > 0;
    return '<section class="stupac g24" id="brza"><div class="stupac g8"><h2>Brza provjera</h2><p class="tekst16" style="max-width:720px">Tri odgovora pokazuju što propis traži za vaše sljedeće radno mjesto i kada se postupak može pokrenuti. Ništa se ne sprema dok ne odlučite nastaviti.</p></div>' +
      obrazac + rokovi + uvjeti +
      '<div class="stupac g8"><div class="gumbi"><button type="button" class="gumb puni" data-a="brza-nastavi"' + (mozeNastaviti ? "" : " disabled") + ">Nastavi s ovim odgovorima</button>" + (imaRokova ? '<button type="button" class="gumb" data-a="kalendar-brza">Preuzmi rokove za kalendar</button>' : "") + vezaKriterija(z, "Svi kriteriji za polje " + (z ? z.naziv.toLowerCase() : "")) +
      '</div><p class="tekst" role="status" id="brza-poruka">' + e(pogled.napomene.brza || (mozeNastaviti ? "Nastavak otvara prazan predmet s ovim odgovorima, u koji upisujete radove i doprinose." : (res.pravila_unesena ? "Za nastavak upišite datum posljednjeg izbora." : ""))) + "</p></div></section>";
  }
  /* Prazan predmet za vlastiti unos, sam ili s odgovorima brze provjere. Sadašnje stanje prvo se čuva među kopijama.
     Ako se ne može sačuvati, ništa se ne mijenja. */
  function zapocniPredmet(od) {
    var prazan = prazanPredmet(od);
    var nedostaciPraznog = provjeri(prazan);
    if (!nedostaciPraznog.length) nedostaciPraznog = probniPrikaz(prazan);
    if (nedostaciPraznog.length) { pogled.napomene.pristupnik = "Prazan predmet nije se mogao složiti. " + nedostaciPraznog[0] + " Predmet nije promijenjen."; pogled.napomene.brza = pogled.napomene.pristupnik; crtaj(true); return; }
    if (brojIzmjena() > 0 && !sacuvajKopiju("Prije započinjanja vlastitog predmeta", P.kopija(predmet), OTISAK)) { pogled.napomene.pristupnik = "Sadašnje stanje nije se moglo sačuvati, jer je pohrana preglednika puna ili nedostupna. Najprije preuzmite sigurnosnu kopiju. Predmet nije promijenjen."; pogled.napomene.brza = pogled.napomene.pristupnik; crtaj(true); return; }
    P.dopuniIdentitete(prazan);
    predmet = prazan; pogled.odgovori = null; pogled.uredi_rad = null; pogled.greske = {}; pogled.napomene = {}; pogled.brza = null;
    osigurajPut();
    var prazanSpremljen = spremi();
    pogled.napomene.pristupnik = (od ? "Prazan predmet je spreman, s odgovorima iz brze provjere." : "Prazan predmet je spreman.") + " Upišite ime i ustanovu, a zatim slijedite korake." + (prazanSpremljen || !pohrana.radi ? "" : " Promjena se nije mogla upisati u preglednik, pa vrijedi samo dok je kartica otvorena.");
    if (location.hash === "#pocetak") { crtaj(true); window.scrollTo(0, 0); } else location.hash = "#pocetak";
  }
  /* Pregled nacrta izvješća na zaslonu: početak dokumenta i popis odjeljaka, složeni istim kodom koji slaže Word. */
  function pregledNacrta(o) {
    if (!Z.izvjesce || !Z.izvjesce.pregled || !window.docx || !o.odabrani) return "";
    var pg; try { pg = Z.izvjesce.pregled(predmet, o, pravila, { izmjena: brojIzmjena(), otisak: OTISAK, danas: danas }); } catch (err) { return ""; }
    return '<section class="stupac g16" id="pregled-nacrta"><div class="stupac g8"><h2>Pregled nacrta</h2><p class="tekst16" style="max-width:720px">Ovako počinje nacrt za odabrani put. Cijeli dokument, s analizom svakog rada, ocjenom i prilozima, izrađuje gumb iznad.</p></div>' +
      '<div class="nacrt"><span class="oznaka">Izvješće stručnog povjerenstva · nacrt</span><h3 class="nacrt-naslov">' + e(pg.naslov) + '</h3><p class="tekst16">' + e(pg.pristupnik + " · " + pg.kriteriji) + '</p>' +
      '<span class="oznaka">Podaci o predmetu</span><dl class="popis">' + pg.podaci.map(function (x) { return '<div><dt class="oznaka">' + e(x[0]) + '</dt><dd class="serif">' + e(x[1]) + "</dd></div>"; }).join("") + "</dl>" +
      '<span class="oznaka">Odjeljci nacrta</span><ol class="kazalo">' + pg.kazalo.map(function (k) { return '<li class="' + (k.razina === 1 ? "glavni" : "podnaslov") + '">' + e(k.naslov) + "</li>"; }).join("") + "</ol></div></section>";
  }
  /* Podaci o radu iz javnog registra. Upisuju se u polja rada, a potvrde koje su vrijedile za prijašnje podatke traže se iznova. */
  function primijeniUvoz(r, polja) {
    if (polja.naslov) { r.naslov = polja.naslov; if (!r.kratki_naslov || /^Novi rad N\d+$/.test(r.kratki_naslov)) r.kratki_naslov = polja.naslov.length > 70 ? polja.naslov.slice(0, 67) + "…" : polja.naslov; }
    if (polja.autori) { r.autori = polja.autori.slice(); r.broj_autora = polja.broj_autora || polja.autori.length; if (r.broj_autora === 1) r.samostalni = true; autorstvoNaProvjeru(r); }
    if (polja.casopis && M.normNaziv(polja.casopis) !== M.normNaziv(r.casopis)) { r.casopis = polja.casopis; r.casopis_kljuc = kljucCasopisa(polja.casopis, r); razvrstavanjeNaProvjeru(r); }
    if (polja.godina) r.godina = polja.godina;
    if (polja.datum_objave) r.datum_objave = polja.datum_objave;
    if (polja.izdanje) r.izdanje = polja.izdanje;
    if (polja.vrsta && OPCIJE_VRSTE.some(function (x) { return x[0] === polja.vrsta; }) && polja.vrsta !== r.vrsta) { r.vrsta = polja.vrsta; razvrstavanjeNaProvjeru(r); }
    if (polja.zbornik) r.zbornik = true;
    if (polja.sazetak && !r.sazetak) r.sazetak = polja.sazetak;
    if (polja.hrvatski !== undefined) r.hrvatski = !!polja.hrvatski;
    if (polja.svezak_kljuc && !r.svezak_kljuc) r.svezak_kljuc = polja.svezak_kljuc;
    if (polja.doi) r.doi = polja.doi;
  }
  /* Pita registar za jedan DOI, i to samo na pritisak gumba. Šalje se samo DOI, bez kolačića i bez adrese stranice s koje upit dolazi. */
  function dohvatiDoi(el, oznaka) {
    var r = rad(oznaka); if (!r || !U) return;
    function reci(t) { var rr = rad(oznaka); if (rr) napomenaRada(rr, "uvoz", t); crtaj(true); }
    var doi = U.doi(r.doi);
    if (!doi) { reci("U polje DOI upišite oznaku oblika 10.1234/primjer, pa pokušajte ponovno. Ništa nije poslano."); return; }
    if (typeof fetch !== "function") { reci("Ovaj preglednik ne može dohvatiti podatke. Upišite ih ručno."); return; }
    el.disabled = true; el.textContent = "Tražim u registru";
    fetch(U.adresa(doi), { headers: { Accept: "application/json" }, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" }).then(function (odgovor) {
      if (odgovor.status === 404) throw { poruka: "Registar " + U.NAZIV_REGISTRA + " ne poznaje ovaj DOI. Provjerite je li dobro upisan." };
      if (!odgovor.ok) throw { poruka: "Registar " + U.NAZIV_REGISTRA + " nije odgovorio kako treba (" + odgovor.status + "). Pokušajte kasnije ili upišite podatke ručno." };
      return odgovor.json();
    }).then(function (json) {
      var u = U.izCrossrefa(json);
      if (!u.ok) throw { poruka: u.poruka };
      var rr = rad(oznaka); if (!rr) return;
      primijeniUvoz(rr, u.polja);
      var imaSpremljeno = spremi();
      reci("Preuzeto iz registra " + U.NAZIV_REGISTRA + ": " + U.opisPolja(u.polja).join(", ") + ". Provjerite podatke, a skupinu i kvartil odredite sami." + (imaSpremljeno || !pohrana.radi ? "" : " Izmjena se nije mogla upisati u preglednik."));
    }).catch(function (err) {
      reci(err && err.poruka ? err.poruka : "Podaci se nisu mogli dohvatiti. Provjerite vezu s internetom ili upišite podatke ručno.");
    });
  }

  /* ---------- 0. Početak ---------- */
  function pocetak() {
    var o = ocjena(), p = predmet.pristupnik, po = predmet.postupak, vl = vlastitiPredmet();
    var prilozi = D ? D.priloziPredmeta(predmet) : [], velicina = prilozi.reduce(function (z, x) { return z + (+x.velicina || 0); }, 0);
    var poruka = '<p class="tekst" role="status" id="pocetak-poruka">' + e(pogled.napomene.pristupnik || "") + "</p>";
    var uvozGumb = '<label class="gumb ucitaj">Učitaj predmet iz arhive<input type="file" class="vh" accept=".zip,.json,application/zip,application/json" data-a="uvoz-arhive"></label>';
    var privatnost = '<section class="stupac g8"><h2>Gdje su vaši podaci</h2><p class="tekst16" style="max-width:720px">Sve što upišete i učitate ostaje u ovom pregledniku, na ovom računalu. Aplikacija nema poslužitelj ni korisničke račune i sama ništa ne šalje. Jedina iznimka je gumb Dohvati podatke po DOI-ju uz rad: kad ga pritisnete, javnom registru Crossref šalje se samo taj DOI. Zato predmet na drugom računalu ne postoji dok ga ne prenesete arhivom. Arhiva je jedna datoteka s predmetom i svim učitanim ispravama.</p></section>';
    if (!vl) {
      return zaglavlje("Početak", "Izračunajte svoj izbor na radno mjesto", "Aplikacija uspoređuje vaše radove i doprinose s propisanim kriterijima, pokazuje što je ispunjeno i što nedostaje te slaže nacrt izvješća stručnog povjerenstva. Sada je otvoren izmišljeni predmet, da se vidi kako radi.") +
        brzaProvjeraHtml() +
        '<section class="stupac g16"><h2>Vaš predmet</h2><p class="tekst16" style="max-width:720px">Započnite prazan predmet i upišite svoje podatke, radove i kriterije. Uz svaki rad i kriterij možete učitati rad, potvrdu ili fotografiju isprave.</p><div class="gumbi"><button type="button" class="gumb puni" data-a="novi-predmet">Započni svoj predmet</button>' + uvozGumb + "</div>" + poruka +
        '<ul class="tekst16 trebat-cete"><li>popis radova s časopisom, godinom i kvartilom</li><li>datum posljednjeg izbora i bodove iz usvojenog izvješća</li><li>potvrde za posebne kriterije, primjerice o mentorstvima, recenzijama i članstvima</li><li>potvrdu o nastavi i ostale isprave za opće uvjete</li></ul></section>' +
        '<section class="stupac g16"><h2>Primjer</h2><p class="tekst16" style="max-width:720px">Izmišljena pristupnica Ana Primjer pokazuje sve zaslone na popunjenom predmetu.</p><div class="gumbi"><a class="gumb" href="#pregled">Pogledaj primjer</a><a class="gumb" href="#kako">Kako aplikacija radi</a></div></section>' + privatnost;
    }
    var popunjeno = p.ime && p.ime !== "Ime i prezime" && !!p.ustanova;
    var uZbroju = predmet.radovi.filter(function (r) { return r.ubrojen && r.skupina; }).length;
    var rb = predmet.raniji_bodovi || {}, ranijiUpisani = ["a1", "a2", "a3"].every(function (g) { return rb[g] != null && rb[g] !== ""; });
    var rezimPuta = o.odabrani ? o.odabrani.rezim : "redovni";
    var kriterija = predmet.doprinosi.filter(function (d) { return d.rezim === rezimPuta && d.ubrojen; }).length;
    var opciUpisani = Object.keys(predmet.opci_uvjeti || {}).filter(function (k) { return (predmet.opci_uvjeti[k] || {}).stanje && predmet.opci_uvjeti[k].stanje !== "otvoreno"; }).length;
    var prviIzbor = po.sadasnje === "nema";
    function korak(n, naslov, adresa, gotovo, opis) { return '<li class="korak' + (gotovo ? " gotov" : "") + '"><span class="redni">' + n + '</span><div class="stupac" style="gap:2px;min-width:0"><a href="' + adresa + '">' + e(naslov) + '</a><span class="tekst">' + e(opis) + '</span></div><span class="sitno stanje-koraka">' + (gotovo ? "upisano" : "čeka") + "</span></li>"; }
    var koraci = '<ol class="koraci">' +
      korak(1, "Podaci o pristupniku", "#pocetak-podaci", popunjeno, popunjeno ? p.ime + ", " + p.ustanova : "Upišite ime i ustanovu, niže na ovom zaslonu.") +
      korak(2, "Odgovori i datumi", "#putovi", prviIzbor || !!po.datum_posljednjeg_izbora, razina(po.sadasnje).naziv + " → " + razina(po.ciljno).naziv + (prviIzbor ? ", prvi izbor" : (po.datum_posljednjeg_izbora ? ", posljednji izbor " + M.hrDatum(po.datum_posljednjeg_izbora) : ". Nedostaje datum posljednjeg izbora."))) +
      korak(3, "Radovi", "#radovi", predmet.radovi.length > 0 && (prviIzbor || ranijiUpisani), "Upisano radova: " + predmet.radovi.length + ", u zbroju " + uZbroju + "." + (prviIzbor ? "" : (ranijiUpisani ? " Raniji bodovi su upisani." : " Nedostaju bodovi iz prethodnih izbora."))) +
      korak(4, "Posebni kriteriji", "#doprinosi", kriterija > 0, "Odabrano kriterija: " + kriterija + ". Dodaju se iz popisa u propisu.") +
      korak(5, "Nastava i opći uvjeti", "#opci", opciUpisani > 0, "Uvjeta s upisanim stanjem: " + opciUpisani + ". Ovdje su i obrane pod mentorstvom.") +
      korak(6, "Izvješće", "#izvjesce", false, "Nacrt izvješća u Wordu, s onim što je do tada upisano.") + "</ol>";
    var sazetak = o.odabrani ? '<div class="obavijest" style="border-top:0;padding:0">' + znak(o.odabrani.stanje, 14) + '<p class="tekst16">' + e("Put " + o.odabrani.naziv + ". " + (o.odabrani.stanje === "dokumentirano" ? "Svi uvjeti su dokumentirani." : (o.odabrani.stanje === "za_potvrdu" ? "Svi uvjeti su ispunjeni na temelju tvrdnji koje čekaju potvrdu." : "Neki uvjeti još nisu ispunjeni."))) + ' <a href="#pregled">Otvori pregled</a></p></div>' : "";
    return zaglavlje("Početak · vlastiti predmet", p.ime, "Šest koraka do izračuna i nacrta izvješća. Redoslijed nije obvezan, a sve se sprema samo.") + sazetak +
      '<section class="stupac g16"><h2>Koraci</h2>' + koraci + "</section>" +
      '<section class="stupac g16" id="pocetak-podaci"><h2>Podaci o pristupniku</h2><p class="tekst16" style="max-width:720px">Ovi podaci ispisuju se na zaslonima, u dopisima i u izvješću.</p><div class="dva" style="gap:16px 48px;max-width:860px">' + poljePristupnika("ime", "Ime i prezime") + poljePristupnika("titula", "Titula") + poljePristupnika("ustanova", "Ustanova") + poljePristupnika("ustanova_genitiv", "Ustanova u genitivu, za dopise") + poljePristupnika("jedinica", "Sastavnica ili odjel") + poljePristupnika("mjesto", "Mjesto") + "</div>" + poruka + "</section>" +
      '<section class="stupac g16"><h2>Arhiva predmeta</h2><p class="tekst16" style="max-width:720px">Arhiva je jedna zip datoteka s predmetom i svim učitanim ispravama. Njome predmet selite na drugo računalo, čuvate ga ili predajete povjerenstvu. Učitanih datoteka: ' + prilozi.length + (prilozi.length ? ", ukupno " + e(D.velicinaTekst(velicina)) : "") + '.</p><div class="gumbi">' + (imaSpremiste() ? '<button type="button" class="gumb" data-a="preuzmi-arhivu">Preuzmi cijeli predmet s prilozima</button>' : "") + uvozGumb + '</div><p class="tekst" role="status" id="arhiva-poruka">' + e(pogled.napomene.arhiva || "") + "</p></section>" +
      '<section class="stupac g16"><h2>Novi početak</h2><p class="tekst16" style="max-width:720px">Prazan predmet briše upisano. Sadašnje stanje prije toga se čuva među kopijama na zaslonu Izvješće. Izmišljeni primjer vraća gumb Vrati izvorni predmet u izborniku.</p><div class="gumbi"><button type="button" class="gumb" data-a="novi-predmet">Isprazni predmet</button></div></section>' + privatnost;
  }
  /* Učitava predmet iz teksta sigurnosne kopije, istim provjerama kao i učitavanje kopije na zaslonu Izvješće. Vraća poruku o grešci ili prazan tekst. */
  function predmetIzKopije(tekst) {
    var k = P.procitajKopiju(tekst, provjeri);
    if (!k.ok) return { greska: k.poruka };
    if (k.id && k.id !== ID) return { greska: "Arhiva pripada drugom predmetu (" + k.id + "), a otvoren je " + ID + "." };
    var neprikazivo = probniPrikaz(k.predmet);
    if (neprikazivo.length) return { greska: neprikazivo[0] };
    return { kopija: k };
  }
  function primijeniUvezeniPredmet(k) {
    var imaloIzmjena = brojIzmjena() > 0;
    if (imaloIzmjena && !sacuvajKopiju("Prije učitavanja arhive", P.kopija(predmet), OTISAK)) return "Sadašnje stanje nije se moglo sačuvati, jer je pohrana preglednika puna ili nedostupna. Najprije preuzmite sigurnosnu kopiju sadašnjeg stanja.";
    P.dopuniIdentitete(k.predmet);
    predmet = k.predmet; pogled.odgovori = null; pogled.uredi_rad = null; pogled.greske = {}; pogled.napomene = {};
    osigurajPut(); spremi();
    return "";
  }
  function uveziArhivu(datoteka) {
    function javi(tekst) { pogled.napomene.arhiva = tekst; pogled.napomene.pristupnik = vlastitiPredmet() ? "" : tekst; crtaj(true); }
    if (datoteka.size > D.NAJVECA_ARHIVA) { javi("Arhiva je veća od " + Math.round(D.NAJVECA_ARHIVA / 1048576) + " MB. Predmet nije promijenjen."); return; }
    D.procitajDatoteku(datoteka).then(function (b) {
      var u8 = new Uint8Array(b);
      if (!(u8[0] === 0x50 && u8[1] === 0x4B)) return { tekst: D.izUtf8(u8), prilozi: [] };
      return D.raspakiraj(u8).then(function (stavke) {
        var glavna = stavke.filter(function (s) { return s.ime === "predmet.json"; })[0];
        if (!glavna) throw new Error("U arhivi nema datoteke predmet.json.");
        return { tekst: D.izUtf8(glavna.podaci), prilozi: stavke.filter(function (s) { return /^prilozi\/[^\/]+__/.test(s.ime); }) };
      });
    }).then(function (ulaz) {
      var r = predmetIzKopije(ulaz.tekst);
      if (r.greska) { javi("Arhiva nije učitana. " + r.greska + " Predmet nije promijenjen."); return null; }
      /* Datoteke se spremaju prije zamjene predmeta. Ako ne stanu u preglednik, predmet ostaje kakav je bio. */
      var potrebni = {}; D.priloziPredmeta(r.kopija.predmet).forEach(function (x) { potrebni[x.id] = x; });
      var zaSpremiti = ulaz.prilozi.map(function (s) { var id = s.ime.slice(8, s.ime.indexOf("__")); return potrebni[id] ? { id: id, opis: potrebni[id], podaci: s.podaci } : null; }).filter(Boolean);
      if (zaSpremiti.length && !imaSpremiste()) { javi("Arhiva nije učitana. Ovaj preglednik ne dopušta spremanje datoteka. Predmet nije promijenjen."); return null; }
      return zaSpremiti.reduce(function (red, z) { return red.then(function () { return D.spremi(ID, z.opis.naziv, D.vrsta(z.opis.naziv, z.opis.vrsta) || "application/octet-stream", z.podaci.buffer.slice(z.podaci.byteOffset, z.podaci.byteOffset + z.podaci.byteLength), z.id); }); }, Promise.resolve()).then(function () {
        var greska = primijeniUvezeniPredmet(r.kopija);
        if (greska) { javi("Arhiva nije učitana. " + greska + " Predmet nije promijenjen."); return null; }
        var nedostaje = Object.keys(potrebni).length - zaSpremiti.length;
        var tekst = "Predmet je učitan" + (zaSpremiti.length ? ", s datotekama: " + zaSpremiti.length : "") + "." + (nedostaje > 0 ? " Datoteka koje predmet navodi, a u arhivi ih nema: " + nedostaje + "." : "");
        pogled.napomene.arhiva = tekst; pogled.napomene.pristupnik = tekst;
        if (trenutni() === "pocetak") crtaj(true); else location.hash = "#pocetak";
        return null;
      });
    }).catch(function (err) { javi("Arhiva nije učitana. " + (err && err.message ? err.message : "Datoteka se nije mogla pročitati.") + " Predmet nije promijenjen."); });
  }
  function preuzmiArhivu() {
    function javi(tekst) { pogled.napomene.arhiva = tekst; var m = document.getElementById("arhiva-poruka"); if (m) m.textContent = tekst; else { dodajObavijest("arhiva", "info", tekst); crtaj(true); } }
    var svi = D.priloziPredmeta(predmet), vidjeno = {}, jedinstveni = svi.filter(function (x) { if (vidjeno[x.id]) return false; vidjeno[x.id] = true; return true; });
    var stavke = [{ ime: "predmet.json", podaci: D.utf8(JSON.stringify(P.sigurnosnaKopija(predmet, izvorniSirovi(), null, GRADNJA), null, 2)) }], nedostaje = [], imena = {};
    jedinstveni.reduce(function (red, x) {
      return red.then(function () { return D.dohvati(x.id); }).then(function (z) {
        if (!z) { nedostaje.push(x.naziv); return; }
        var ime = "prilozi/" + x.id + "__" + D.sigurnoIme(z.naziv);
        if (imena[ime]) return;
        imena[ime] = true; stavke.push({ ime: ime, podaci: new Uint8Array(z.podaci) });
      });
    }, Promise.resolve()).then(function () {
      var popis = ["Predmet: " + predmet.pristupnik.ime, "Izrađeno: " + new Date().toISOString(), "Aplikacija: " + GRADNJA.kratko, "", "predmet.json je zapis predmeta. Učitava se u aplikaciji, na zaslonu Početak, gumbom Učitaj predmet iz arhive.", "Mapa prilozi sadrži učitane isprave. Ime svake počinje identifikatorom po kojem je predmet pronalazi.", "", "Isprave i tvrdnje kojima pripadaju:"].concat(svi.map(function (x) { return "  " + x.naziv + " · " + x.uz; }), nedostaje.length ? ["", "Predmet navodi i datoteke koje nisu u ovom pregledniku:"].concat(nedostaje.map(function (n) { return "  " + n; })) : []);
      stavke.push({ ime: "PROCITAJ.txt", podaci: D.utf8(popis.join("\r\n")) });
      var naziv = "zvanje_" + (M.normNaziv(predmet.pristupnik.ime).replace(/\s+/g, "_") || "predmet") + "_" + danas + ".zip";
      return preuzmi(new Blob([D.sloziZip(stavke)], { type: "application/zip" }), naziv).then(function () { javi("Arhiva je preuzeta, s datotekama: " + (stavke.length - 2) + "." + (nedostaje.length ? " Nedostaje datoteka: " + nedostaje.length + ", jer nisu u ovom pregledniku." : "")); });
    }).catch(function (err) { javi(err && err.code ? porukaPreuzimanja(err) : "Arhiva se nije mogla složiti. " + (err && err.message ? err.message : "")); });
  }

  /* ---------- Crtanje ---------- */
  var CRTAJ = { pocetak: pocetak, pregled: pregled, putovi: putovi, radovi: radovi, doprinosi: doprinosi, opci: opci, dopune: dopune, izvjesce: izvjesce, kako: kako };
  /* Zaslon se crta iznova nakon svake izmjene. Da tipkanje ne izgubi mjesto,
     pamti se koje je polje bilo u fokusu i fokus mu se vraća nakon crtanja. */
  function izbornikFokusa(el) {
    if (!el || !el.getAttribute || !el.getAttribute("data-a")) return null;
    function navod(v) { return '"' + String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\a ") + '"'; }
    var s = el.tagName.toLowerCase() + "[data-a=" + navod(el.getAttribute("data-a")) + "]";
    /* Polje dokaza prati se po identifikatoru dokaza, jer se njegovo mjesto u popisu može promijeniti pri spajanju. */
    (el.getAttribute("data-id") ? ["data-k", "data-o", "data-id", "data-v"] : ["data-k", "data-o", "data-i", "data-v"]).forEach(function (a) { if (el.getAttribute(a) != null) s += "[" + a + "=" + navod(el.getAttribute(a)) + "]"; });
    if (el.type === "radio") s += "[value=" + navod(el.value) + "]";
    return s;
  }
  function crtaj(zadrziPomak, fokusNaNaslov) {
    var t = trenutni(), y = window.scrollY, fokus = zadrziPomak ? izbornikFokusa(document.activeElement) : null;
    var o, sadrzaj;
    try { o = ocjena(); sadrzaj = CRTAJ[t](); }
    catch (err) {
      /* Zaslon se nije mogao nacrtati. Aplikacija ne ostaje u slijepoj ulici: nudi povratak i kopiju. */
      o = o || { putovi: [] };
      sadrzaj = zaglavlje("Greška", "Ovaj se zaslon nije mogao prikazati", e("Predmet sadrži podatak koji aplikacija ne zna prikazati. " + (err && err.message ? err.message : ""))) + '<div class="gumbi"><button type="button" class="gumb puni" data-a="vrati-izvorno">Vrati izvorni predmet</button><button type="button" class="gumb" data-a="preuzmi-kopiju">Preuzmi sigurnosnu kopiju</button></div><p class="tekst" id="kopija-poruka" role="status"></p>';
    }
    document.getElementById("app").innerHTML = '<button type="button" class="preskoci" data-a="preskoci">Preskoči na sadržaj</button><div class="app">' + nav(t, o) + '<main class="main" id="sadrzaj"><div class="wrap">' + obavijestiHtml() + sadrzaj + "</div></main></div>";
    document.title = "Zvanje · " + ZASLONI.filter(function (z) { return z[0] === t; })[0][1];
    if (zadrziPomak) window.scrollTo(0, y); else window.scrollTo(0, 0);
    if (fokus) { var el = null; try { el = document.querySelector(fokus); } catch (err) { el = null; } if (el) el.focus({ preventScroll: true }); }
    else if (fokusNaNaslov) { var h = document.getElementById("naslov"); if (h) h.focus({ preventScroll: true }); }
  }
  var zakazano = false;
  function nacrtajUskoro() {
    if (zakazano) return;
    zakazano = true;
    setTimeout(function () { zakazano = false; crtaj(true); }, 0);
  }
  function izmjena() { spremi(); nacrtajUskoro(); }
  /* Broj iz polja za unos. Vraća { ok, vrijednost, poruka }. Prazno polje znači da podatak nije unesen. */
  function procitajBroj(tekst, opis, cijeli, najmanje, najvise) {
    if (tekst === "" || tekst == null) return { ok: true, vrijednost: null };
    var v = +String(tekst).replace(",", ".");
    if (isNaN(v) || !isFinite(v)) return { ok: false, poruka: opis + " mora biti broj. Unos nije spremljen." };
    if (v < (najmanje == null ? 0 : najmanje)) return { ok: false, poruka: opis + " ne može biti manje od " + M.broj(najmanje == null ? 0 : najmanje) + ". Unos " + tekst + " nije spremljen." };
    if (najvise != null && v > najvise) return { ok: false, poruka: opis + " ne može biti više od " + M.broj(najvise) + ". Unos " + tekst + " nije spremljen." };
    if (cijeli && Math.floor(v) !== v) return { ok: false, poruka: opis + " mora biti cijeli broj. Unos " + tekst + " nije spremljen." };
    return { ok: true, vrijednost: v };
  }
  function zabiljezi(kljuc, r) { if (r.ok) delete pogled.greske[kljuc]; else pogled.greske[kljuc] = r.poruka; return r.ok; }
  /* Vraća obećanje. Iz mape preglednik sprema datoteku sam. Objavljena stranica to ne smije,
     pa datoteku predaje domaćinu, koji korisnika pita smije li je spremiti. */
  function preuzmi(blob, naziv) {
    if (!IZ_MAPE && window.claude && typeof window.claude.use === "function") {
      return window.claude.use("downloads").then(function (d) {
        if (!d) throw { code: "unavailable" };
        return d.save({ filename: naziv, data: blob });
      });
    }
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = naziv; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return Promise.resolve({ status: "saved" });
  }
  function porukaPreuzimanja(err) {
    var kod = err && err.code;
    if (kod === "declined") return "Spremanje je otkazano. Možete pokušati ponovno.";
    if (kod === "rate_limited") return "Upit za spremanje je već otvoren. Odgovorite na njega pa pokušajte ponovno.";
    if (kod) return "Domaćin ove stranice ne dopušta spremanje datoteke. U inačici iz mape Aplikacija spremanje uvijek radi.";
    return "Datoteka nije izrađena. " + (err && err.message ? err.message : "");
  }
  /* Identitet publikacije određuje njezin naziv. Radovi istog naziva (bez obzira na velika slova, dijakritike
     i interpunkciju) dijele oznaku casopis_kljuc, a po njoj se računa ograničenje istog časopisa.
     Novi naziv dobiva novu oznaku, koja ne smije slučajno biti oznaka neke druge publikacije. */
  function kljucCasopisaU(p, naziv, osimRada) {
    var norm = M.normNaziv(naziv);
    if (!norm) return "";
    var isti = p.radovi.filter(function (r) { return r !== osimRada && M.normNaziv(r.casopis) === norm && r.casopis_kljuc; })[0];
    if (isti) return isti.casopis_kljuc;
    var osnova = String(naziv).trim().toLowerCase().replace(/[^a-z0-9čćžšđ]+/g, "_").replace(/^_+|_+$/g, "") || norm.replace(/ /g, "_"), kljuc = osnova, i = 2;
    while (p.radovi.some(function (r) { return r !== osimRada && r.casopis_kljuc === kljuc; })) kljuc = osnova + "_" + (i++);
    return kljuc;
  }
  function kljucCasopisa(naziv, osimRada) { return kljucCasopisaU(predmet, naziv, osimRada); }
  function istiCasopis(r) { return r.casopis_kljuc ? predmet.radovi.filter(function (x) { return x !== r && x.casopis_kljuc === r.casopis_kljuc; }) : []; }
  /* Publikacija sličnog, ali ne istog naziva: moguća pogreška u pisanju. */
  function slicanCasopis(r) {
    var norm = M.normNaziv(r.casopis);
    if (norm.length < 5) return null;
    return predmet.radovi.filter(function (x) {
      if (x === r || !x.casopis_kljuc || x.casopis_kljuc === r.casopis_kljuc) return false;
      var n = M.normNaziv(x.casopis);
      return n.length >= 5 && (n.indexOf(norm) >= 0 || norm.indexOf(n) >= 0 || razmak(n, norm) <= 2);
    })[0] || null;
  }
  function razmak(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 99;
    var prije = [], i, j;
    for (j = 0; j <= b.length; j++) prije[j] = j;
    for (i = 1; i <= a.length; i++) {
      var sad = [i];
      for (j = 1; j <= b.length; j++) sad[j] = Math.min(prije[j] + 1, sad[j - 1] + 1, prije[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      prije = sad;
    }
    return prije[b.length];
  }
  function autorstvoNaProvjeru(r) {
    var poruke = [];
    if (+r.broj_autora > 1 && r.samostalni) { r.samostalni = false; poruke.push("Oznaka samostalnog rada je uklonjena, jer rad sada ima " + r.broj_autora + " autora."); }
    if (r.autorstvo_dokumentirano) { r.autorstvo_dokumentirano = false; poruke.push("Potvrda autorstva vrijedila je za prijašnji popis autora, pa je označena za ponovnu provjeru."); }
    napomenaRada(r, "autori", poruke.join(" "));
  }
  /* Dokaz na koji se odnosi polje ili gumb: po identifikatoru, a tek bez njega po mjestu u popisu. */
  function dokazRada(r, d) {
    var lista = r.dokazi || [];
    if (d.id) return lista.filter(function (x) { return x && x.id === d.id; })[0] || null;
    return lista[+d.i] || null;
  }
  function novaOznaka() { var n = 1; predmet.radovi.forEach(function (r) { var m = /^N(\d+)$/.exec(r.oznaka || ""); if (m) n = Math.max(n, +m[1] + 1); }); return "N" + n; }
  function napomenaRada(r, k, tekst) { if (tekst) pogled.napomene["rad:" + r.oznaka + ":" + k] = tekst; else delete pogled.napomene["rad:" + r.oznaka + ":" + k]; }
  /* Potvrda razvrstavanja i potvrda autorstva vrijede za podatke uz koje su dane. Kad se ti podaci promijene, potvrda se traži iznova. */
  function razvrstavanjeNaProvjeru(r) { if (r.skupina && r.stanje === "dokumentirano") { r.stanje = "za_potvrdu"; return true; } return false; }
  /* Mogu li se svi zasloni nacrtati s ovim predmetom. Ništa ne mijenja: vraća popis nedostataka. */
  function probniPrikaz(kandidat) {
    var stariPredmet = predmet, stariPogled = pogled, nedostaci = [];
    try {
      predmet = kandidat; pogled = { dopis: stariPogled.dopis, odgovori: null, uredi_rad: null, greske: {}, napomene: {} };
      Object.keys(CRTAJ).forEach(function (z) { CRTAJ[z](); });
      kandidat.radovi.forEach(function (r) { var o = ocjena(); if (o.odabrani) uredjivacRada(r, o.odabrani); });
    } catch (err) { nedostaci.push("Predmet sadrži podatak koji se ne može prikazati. " + (err && err.message ? err.message : "")); }
    predmet = stariPredmet; pogled = stariPogled;
    return nedostaci;
  }
  function postaviPut(oznaka) {
    if (!pravila.putovi[oznaka] || predmet.postupak.odabrani_put === oznaka) return false;
    predmet.postupak.odabrani_put = oznaka;
    obavijesti = obavijesti.filter(function (x) { return x.id !== "put"; });
    return true;
  }

  document.addEventListener("change", function (ev) {
    var el = ev.target, a = el.getAttribute && el.getAttribute("data-a"); if (!a) return;
    var d = el.dataset, r, v, br;
    if (a === "ubroji-rad") { r = rad(d.o); if (!r) return; r.ubrojen = el.checked; }
    else if (a === "skupina-rada") {
      r = rad(d.o); if (!r) return; v = el.value.split("|");
      var prije = razvrstavanje(r), bezSkupine = !r.skupina;
      r.skupina = v[0] || null; r.kvartil = v[1] || null;
      if (!r.skupina) r.ubrojen = false;
      /* Rad dodan u aplikaciji: prvo razvrstavanje odmah ga ubraja kao tvrdnju koja čeka potvrdu, da se bodovi vide bez dodatnih koraka. */
      else if (r.dodan_u_aplikaciji && bezSkupine && r.stanje === "otvoreno") { r.ubrojen = true; r.stanje = "za_potvrdu"; }
      /* Novo razvrstavanje još nitko nije potvrdio, pa ne može ostati dokumentirano. */
      if (razvrstavanje(r) !== prije && r.stanje === "dokumentirano") r.stanje = "za_potvrdu";
    }
    else if (a === "stanje-rada") { r = rad(d.o); if (!r) return; r.stanje = el.value; }
    else if (a === "rad-kvacica") {
      r = rad(d.o); if (!r) return;
      /* Samostalni rad ima jednog autora. Proturječna oznaka se ne sprema. */
      if (d.k === "samostalni" && el.checked && +r.broj_autora > 1) { napomenaRada(r, "samostalni", "Rad ima " + r.broj_autora + " autora, pa ne može biti samostalni. Oznaka nije spremljena."); nacrtajUskoro(); return; }
      r[d.k] = el.checked;
      if (d.k === "samostalni") napomenaRada(r, "samostalni", "");
      if (d.k === "zbornik") razvrstavanjeNaProvjeru(r);
    }
    else if (a === "rad-polje") {
      r = rad(d.o); if (!r) return;
      var gk = "rad:" + r.oznaka + ":" + d.k;
      if (d.k === "autori") {
        var noviAutori = el.value.split(",").map(function (x) { return x.trim(); }).filter(Boolean);
        var drugaciji = (r.autori || []).map(M.normNaziv).join("|") !== noviAutori.map(M.normNaziv).join("|");
        r.autori = noviAutori; if (r.autori.length) r.broj_autora = r.autori.length;
        if (drugaciji) autorstvoNaProvjeru(r);
      }
      else if (d.k === "broj_autora") {
        br = procitajBroj(el.value, "Broj autora", true, 1); if (!zabiljezi(gk, br.vrijednost == null ? { ok: false, poruka: "Broj autora je obvezan." } : br)) { nacrtajUskoro(); return; }
        var stariBroj = r.broj_autora; r.broj_autora = br.vrijednost;
        if (+stariBroj !== br.vrijednost) autorstvoNaProvjeru(r);
      }
      else if (d.k === "godina") { br = procitajBroj(el.value, "Godina", true, 1950, 2100); if (!zabiljezi(gk, br)) { nacrtajUskoro(); return; } r.godina = br.vrijednost; }
      else if (d.k === "datum_objave" || d.k === "datum_prihvata") { if (el.value && !M.jeDatum(el.value)) { pogled.greske[gk] = "Datum nije ispravan."; nacrtajUskoro(); return; } delete pogled.greske[gk]; r[d.k] = el.value || null; }
      else if (d.k === "recenziran") { r.recenziran = el.value !== "ne"; if (!r.recenziran) r.ubrojen = false; }
      else if (d.k === "ranije_bodovan") { r.ranije_bodovan = el.value === "da" ? true : (el.value === "ne" ? false : null); if (r.ranije_bodovan === true) r.ubrojen = false; }
      else if (d.k === "status_objave") {
        var stariStatus = r.status_objave || "objavljen";
        r.status_objave = el.value;
        if (el.value === "u_postupku") r.ubrojen = false;
        /* Izdanje koje kaže da je rad prihvaćen za objavu opisuje prijašnji status. Kad rad postane objavljen, prazni se,
           da se ta rečenica ne ispiše uz objavljeni rad. Opis rada u izvješću prati promjenu sam (motor, uskladjenostPrikaza). */
        var oStatusu = [];
        if (el.value === "objavljen" && stariStatus !== "objavljen") {
          if (M.spominjePrihvat(r.izdanje)) { r.izdanje = ""; oStatusu.push("Izdanje je ispražnjeno, jer je navodilo da je rad prihvaćen za objavu. Upišite svezak, broj, godinu i stranice."); }
          if (!M.jeDatum(r.datum_objave)) oStatusu.push("Upišite datum objave.");
        }
        if (stariStatus !== el.value && M.uskladjenostPrikaza(r).razlike.indexOf("status") >= 0) oStatusu.push("Opis rada u izvješću napisan je uz prijašnji status. Bibliografski zapis ispisuje se iz sadašnjih podataka, a tekst opisa nosi oznaku da ga treba uskladiti.");
        napomenaRada(r, "status_objave", oStatusu.join(" "));
      }
      else if (d.k === "casopis") {
        /* Ispravak pisanja (isti naziv bez obzira na velika slova, dijakritike i interpunkciju) ne mijenja ništa osim naziva.
           Drugi naziv znači drugu publikaciju: iznova se određuje s kojim radovima dijeli ograničenje istog časopisa,
           izdanje koje je opisivalo prijašnju publikaciju se prazni, a potvrda razvrstavanja traži se iznova. */
        var stariNaziv = r.casopis, noviNaziv = el.value.trim();
        var druga = M.normNaziv(stariNaziv) !== M.normNaziv(noviNaziv);
        r.casopis = noviNaziv;
        if (druga || !r.casopis_kljuc) r.casopis_kljuc = kljucCasopisa(noviNaziv, r);
        if (druga) {
          var poruke = [];
          if (M.normNaziv(stariNaziv) && r.izdanje) { poruke.push("Izdanje je ispražnjeno jer je opisivalo prijašnju publikaciju (" + r.izdanje + "). Upišite svezak, broj i godinu nove."); r.izdanje = ""; }
          if (M.normNaziv(stariNaziv) && razvrstavanjeNaProvjeru(r)) poruke.push("Razvrstavanje je vraćeno u stanje za potvrdu, jer je bilo potvrđeno za prijašnju publikaciju.");
          if (M.normNaziv(stariNaziv) && r.skupina) poruke.push("Provjerite i podatke koji ovise o publikaciji: skupinu i kvartil, baze WoSCC i Scopus, uredničku ulogu.");
          napomenaRada(r, "casopis", poruke.join(" "));
        }
      }
      else if (d.k === "vrsta") {
        var staraVrsta = r.vrsta; r.vrsta = el.value;
        if (staraVrsta !== r.vrsta && razvrstavanjeNaProvjeru(r)) napomenaRada(r, "vrsta", "Razvrstavanje je vraćeno u stanje za potvrdu, jer je bilo potvrđeno za drugu vrstu rada.");
      }
      else if (d.k === "svezak_kljuc") { if (el.value.trim()) r.svezak_kljuc = el.value.trim(); else delete r.svezak_kljuc; }
      else if (d.k === "izdanje") { r.izdanje = el.value.trim(); napomenaRada(r, "casopis", ""); }
      else if (d.k === "doi" || d.k === "url") r[d.k] = el.value.trim() || null;
      else r[d.k] = el.value;
    }
    else if (a === "rad-dokaz") {
      r = rad(d.o); var dk = r ? dokazRada(r, d) : null; if (!dk) return;
      if (d.k === "naziv") dk.naziv = el.value;
      else { delete dk.url; delete dk.datoteka; var adr = el.value.trim(); if (/^https?:\/\//i.test(adr)) dk.url = adr; else if (adr) dk.datoteka = adr; }
    }
    else if (a === "hor-ubroji" || a === "hor-stanje" || a === "hor-opis") {
      /* Popis horizontalnih kriterija nastaje u predmetu pri prvom unosu. */
      var def = pravila.rezimi.redovni.horizontalni.popis.filter(function (x) { return x.oznaka === d.o; })[0]; if (!def) return;
      predmet.horizontalni = predmet.horizontalni || [];
      var hk = predmet.horizontalni.filter(function (x) { return x.oznaka === d.o; })[0];
      if (!hk) { hk = { oznaka: def.oznaka, naziv: def.naziv, ubrojen: false, stanje: "otvoreno", ostvareno: "" }; predmet.horizontalni.push(hk); }
      if (a === "hor-ubroji") hk.ubrojen = el.checked; else if (a === "hor-stanje") hk.stanje = el.value; else hk.ostvareno = el.value;
    }
    else if (a === "ubroji-doprinos") predmet.doprinosi[+d.i].ubrojen = el.checked;
    /* Kad korisnik sam odabere stanje, tvrdnja je ponovno pregledana, pa oznaka provjere razdoblja nestaje. */
    else if (a === "stanje-doprinosa") { predmet.doprinosi[+d.i].stanje = el.value; delete predmet.doprinosi[+d.i].razdoblje_provjera; }
    else if (a === "raniji") {
      br = procitajBroj(el.value, d.k === "glavni_autor" ? "Broj radova" : "Broj bodova", d.k === "glavni_autor");
      if (!zabiljezi("raniji:" + d.k, br)) { nacrtajUskoro(); return; }
      predmet.raniji_bodovi[d.k] = br.vrijednost;
    }
    else if (a === "raniji-stanje") predmet.raniji_bodovi.stanje = el.value;
    else if (a === "nastava") {
      br = procitajBroj(el.value, "Broj normi");
      if (!zabiljezi("nastava:" + d.k, br)) { nacrtajUskoro(); return; }
      predmet.opci_uvjeti.nastava = predmet.opci_uvjeti.nastava || { stanje: "otvoreno", dokazi: [] };
      predmet.opci_uvjeti.nastava[d.k] = br.vrijednost;
    }
    else if (a === "nastava-stanje") { predmet.opci_uvjeti.nastava = predmet.opci_uvjeti.nastava || { dokazi: [] }; predmet.opci_uvjeti.nastava.stanje = el.value; delete predmet.opci_uvjeti.nastava.razdoblje_provjera; }
    else if (a === "postupak-udio") {
      br = procitajBroj(el.value, "Udio radnog vremena", false, 5, 100);
      if (!zabiljezi("postupak:udio", br.vrijednost == null ? { ok: false, poruka: "Udio radnog vremena je obvezan, od 5 do 100 posto." } : br)) { nacrtajUskoro(); return; }
      predmet.postupak.udio_radnog_vremena = br.vrijednost / 100;
    }
    else if (a === "opci-stanje") { predmet.opci_uvjeti[d.k] = predmet.opci_uvjeti[d.k] || { vrijednost: "", napomena: "", dokazi: [] }; predmet.opci_uvjeti[d.k].stanje = el.value; delete predmet.opci_uvjeti[d.k].razdoblje_provjera; }
    else if (a === "postupak") {
      if (d.k !== "datum_pokretanja") return;
      var pd = M.provjeriDatum("datum_pokretanja", el.value, predmet, pravila, danas);
      if (!pd.ok) { pogled.greske["postupak:datum_pokretanja"] = pd.poruka + " Unos nije spremljen."; nacrtajUskoro(); return; }
      delete pogled.greske["postupak:datum_pokretanja"];
      predmet.postupak.datum_pokretanja = el.value || null;
      osigurajPut();
    }
    else if (a === "stanje-dopune") predmet.dopune[+d.i].stanje = el.value;
    else if (a === "odabrani-put" || a === "put") { if (!postaviPut(el.value)) return; }
    else if (a === "odgovor") {
      pogled.odgovori[d.k] = el.type === "checkbox" ? el.checked : el.value;
      if (d.k === "podrucje") { var pod = REG.katalog.filter(function (x) { return x.sifra === el.value; })[0]; pogled.odgovori.polje = pod && pod.polja ? pod.polja[0].sifra : null; }
      /* Povratak s odgovora "bez prethodnog izbora" nudi datum koji je bio upisan prije. */
      if (d.k === "sadasnje" && el.value !== "nema" && !pogled.odgovori.datum_posljednjeg_izbora) pogled.odgovori.datum_posljednjeg_izbora = M.sacuvanaPovijest(predmet.postupak).datum || "";
      delete pogled.greske["odgovor:datum_posljednjeg_izbora"]; delete pogled.greske.odgovori;
      nacrtajUskoro(); return;
    }
    else if (a === "brza") {
      /* Odgovori brze provjere žive samo na zaslonu. U predmet ulaze tek gumbom Nastavi s ovim odgovorima. */
      var bz = brza();
      if (d.k === "datum") {
        if (el.value && !M.jeDatum(el.value)) pogled.greske["brza:datum"] = "Datum nije ispravan.";
        else if (el.value && el.value > danas) pogled.greske["brza:datum"] = "Datum posljednjeg izbora ne može biti u budućnosti.";
        else delete pogled.greske["brza:datum"];
        bz.datum = el.value || "";
      }
      else if (d.k === "sadasnje" && MJESTA_BRZE.some(function (m) { return m[0] === el.value; })) bz.sadasnje = el.value;
      else if (d.k === "polje" && REG.polja().some(function (x) { return x.podrucje + "|" + x.sifra === el.value; })) bz.polje = el.value;
      pogled.napomene.brza = "";
      nacrtajUskoro(); return;
    }
    else if (a === "pristupnik") {
      /* Podaci o pristupniku i ustanovi. Ime je obvezno, jer ga nose zasloni, dopisi i izvješće. */
      if (POLJA_PRISTUPNIKA.indexOf(d.k) < 0) return;
      var vrP = String(el.value == null ? "" : el.value).replace(/\s+/g, " ").trim();
      if (d.k === "ime" && !vrP) { pogled.napomene.pristupnik = "Ime i prezime ne može ostati prazno. Podatak nije promijenjen."; crtaj(true); return; }
      predmet.pristupnik[d.k] = vrP; pogled.napomene.pristupnik = "";
    }
    else if (a === "ucitaj-prilog" || a === "fotografiraj-prilog") {
      var odabrane = Array.prototype.slice.call(el.files || []); if (!odabrane.length || !imaSpremiste()) return;
      ucitajPriloge(odabrane, d.cilj, d.o);
      el.value = "";
      return;
    }
    else if (a === "uvoz-arhive") {
      var arh = el.files && el.files[0]; if (!arh) return;
      uveziArhivu(arh); el.value = "";
      return;
    }
    else if (a === "doprinos-polje") { var dp = predmet.doprinosi[+d.i]; if (!dp || ["ostvareno", "napomena"].indexOf(d.k) < 0) return; dp[d.k] = el.value.replace(/\s+/g, " ").trim(); }
    else if (a === "doprinos-kvacica") { var dkv = predmet.doprinosi[+d.i]; if (!dkv || d.k !== "nakon_izbora") return; dkv.nakon_izbora = el.checked; }
    else if (a === "opci-polje") {
      if (!/^[a-z_]+$/.test(String(d.k)) || ["vrijednost", "napomena"].indexOf(d.p) < 0) return;
      predmet.opci_uvjeti[d.k] = predmet.opci_uvjeti[d.k] || { stanje: "otvoreno", vrijednost: "", napomena: "", dokazi: [] };
      predmet.opci_uvjeti[d.k][d.p] = el.value.replace(/\s+/g, " ").trim();
    }
    else if (a === "mentorstvo-polje") {
      var mm = (predmet.mentorstva || [])[+d.i]; if (!mm || !mm.dodan_u_aplikaciji || ["student", "naslov", "vrsta", "datum", "ustanova", "uloga"].indexOf(d.k) < 0) return;
      if (d.k === "datum") { if (el.value && !M.jeDatum(el.value)) return; mm.datum = el.value || null; }
      else mm[d.k] = el.value.replace(/\s+/g, " ").trim();
    }
    else if (a === "uvoz-kopije") {
      var dat = el.files && el.files[0]; if (!dat) return;
      var citac = new FileReader();
      citac.onload = function () {
        var k = P.procitajKopiju(String(citac.result), provjeri);
        if (!k.ok) { pogled.napomene.kopija = k.poruka + " Predmet nije promijenjen."; crtaj(true); return; }
        if (k.id && k.id !== ID) { pogled.napomene.kopija = "Kopija pripada drugom predmetu (" + k.id + "), a otvoren je " + ID + ". Predmet nije promijenjen."; crtaj(true); return; }
        /* Kopija je prošla provjeru zapisa i probnu ocjenu. Prije zamjene još se provjerava mogu li se nacrtati svi zasloni. */
        var neprikazivo = probniPrikaz(k.predmet);
        if (neprikazivo.length) { pogled.napomene.kopija = "Kopija nije učitana. " + neprikazivo[0] + " Predmet nije promijenjen."; crtaj(true); return; }
        /* Sadašnje izmjene čuvaju se prije zamjene. Ako se ne mogu sačuvati, kopija se ne učitava. */
        var imaloIzmjena = brojIzmjena() > 0;
        if (imaloIzmjena && !sacuvajKopiju("Prije učitavanja sigurnosne kopije", P.kopija(predmet), OTISAK)) {
          pogled.napomene.kopija = "Kopija nije učitana. Sadašnje stanje nije se moglo sačuvati, jer je pohrana preglednika puna ili nedostupna, pa bi učitavanje obrisalo vaše izmjene. Najprije preuzmite sigurnosnu kopiju sadašnjeg stanja. Predmet nije promijenjen."; crtaj(true); return;
        }
        P.dopuniIdentitete(k.predmet);
        predmet = k.predmet; pogled.odgovori = null; pogled.uredi_rad = null;
        osigurajPut();
        var uvozSpremljen = spremi();
        pogled.napomene.kopija = "Sigurnosna kopija je učitana" + (k.izradjeno && M.hrDatum(String(k.izradjeno).slice(0, 10)) ? ", izrađena " + M.hrDatum(String(k.izradjeno).slice(0, 10)) : ".") + (imaloIzmjena ? " Prethodno stanje sačuvano je među kopijama." : "") + (uvozSpremljen || !pohrana.radi ? "" : " Učitano stanje nije se moglo upisati u preglednik, pa vrijedi samo dok je kartica otvorena.");
        crtaj(true);
      };
      citac.onerror = function () { pogled.napomene.kopija = "Datoteka se nije mogla pročitati. Predmet nije promijenjen."; crtaj(true); };
      citac.readAsText(dat);
      return;
    } else return;
    izmjena();
  });

  document.addEventListener("click", function (ev) {
    var el = ev.target.closest ? ev.target.closest("button[data-a]") : null; if (!el) return;
    var a = el.getAttribute("data-a"), v = el.getAttribute("data-v"), d = el.dataset, o, r;
    if (a === "rezim") { o = ocjena(); if (!o.odabrani) return; var par = parPuta(o, o.odabrani, v); if (par && postaviPut(par.oznaka)) { spremi(); crtaj(true); } }
    else if (a === "odaberi-put") { if (postaviPut(v)) { spremi(); crtaj(true); } }
    else if (a === "dopis") { pogled.dopis = v; crtaj(true); }
    else if (a === "preskoci") { var h = document.getElementById("naslov"); if (h) { h.focus(); h.scrollIntoView(); } }
    else if (a === "zatvori-obavijest") { obavijesti = obavijesti.filter(function (x) { return x.id !== v; }); crtaj(true); }
    else if (a === "kopiraj-dopis") {
      var tekst = document.getElementById("dopis-tekst").innerText;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(tekst).then(function () { el.textContent = "Kopirano"; }, function () { el.textContent = "Označite tekst i kopirajte ručno"; });
      else el.textContent = "Označite tekst i kopirajte ručno";
    }
    else if (a === "otvori-prilog") {
      /* Prozor se otvara odmah, dok traje klik, jer ga preglednik inače zaustavlja. Datoteka se u njega upisuje kad stigne iz spremišta. */
      if (!imaSpremiste()) return;
      var prozor = null; try { prozor = window.open("", "_blank"); } catch (err) { prozor = null; }
      D.dohvati(d.id).then(function (z) {
        if (!z) { if (prozor) prozor.close(); dodajObavijest("prilog", "upozorenje", "Datoteka " + (d.n || "") + " nije u ovom pregledniku. Učitana je na drugom računalu ili je pohrana preglednika obrisana. Učitajte arhivu predmeta ili datoteku ponovno."); crtaj(true); return; }
        /* Vrsta se određuje iznova i samo s popisa dopuštenih. Sve drugo se preuzima, a ne otvara, da uvezena arhiva ne može podmetnuti stranicu. */
        var vrstaZaPrikaz = D.vrsta(z.naziv, z.vrsta);
        var adresa = URL.createObjectURL(new Blob([z.podaci], { type: vrstaZaPrikaz || "application/octet-stream" }));
        if (!vrstaZaPrikaz && prozor) { prozor.close(); prozor = null; }
        if (prozor) prozor.location.href = adresa;
        else { var veza = document.createElement("a"); veza.href = adresa; veza.download = z.naziv; document.body.appendChild(veza); veza.click(); veza.remove(); }
        setTimeout(function () { URL.revokeObjectURL(adresa); }, 120000);
      }, function () { if (prozor) prozor.close(); });
    }
    else if (a === "ukloni-prilog") {
      var tU = ciljDokaza(d.cilj, d.o); if (!tU) return;
      var zaU = tU.dokazi.filter(function (x) { return x.id === d.id; })[0]; if (!zaU) return;
      tU.dokazi.splice(tU.dokazi.indexOf(zaU), 1);
      pogled.napomene[kljucPriloga(d.cilj, d.o)] = "";
      spremi(); ocistiPrilog(zaU.prilog); crtaj(true);
    }
    else if (a === "dodaj-doprinos") {
      var putD = ocjena().odabrani; if (!putD) return;
      var kat = izKataloga(putD.rezim, d.o);
      if (!kat || predmet.doprinosi.some(function (x) { return x.rezim === putD.rezim && x.oznaka === d.o; })) return;
      /* Novi kriterij je tvrdnja koja čeka potvrdu. Je li ostvaren nakon posljednjeg izbora, pristupnik označuje sam. */
      predmet.doprinosi.push({ uid: P.noviId(), rezim: putD.rezim, oznaka: kat.kriterij.oznaka, skupina: kat.skupina, naziv: kat.kriterij.naziv, izvor: kat.kriterij.izvor, trazi_se: kat.kriterij.trazi, ostvareno: "", stanje: "za_potvrdu", ubrojen: true, nakon_izbora: false, dokazi: [], dodan_u_aplikaciji: true });
      spremi(); crtaj(true);
    }
    else if (a === "ukloni-doprinos") {
      var zaUkl = predmet.doprinosi[+d.i]; if (!zaUkl || !zaUkl.dodan_u_aplikaciji) return;
      predmet.doprinosi.splice(+d.i, 1); pogled.napomene = {};
      spremi(); (zaUkl.dokazi || []).forEach(function (x) { ocistiPrilog(x.prilog); }); crtaj(true);
    }
    else if (a === "dodaj-mentorstvo") {
      predmet.mentorstva = predmet.mentorstva || [];
      predmet.mentorstva.push({ uid: P.noviId(), student: "", ustanova: predmet.pristupnik.ustanova_kratko || predmet.pristupnik.ustanova || "", datum: null, naslov: "", vrsta: "diplomski rad", uloga: "mentor", dokazi: [], dodan_u_aplikaciji: true });
      spremi(); crtaj(true);
    }
    else if (a === "ukloni-mentorstvo") {
      var mU = (predmet.mentorstva || [])[+d.i]; if (!mU || !mU.dodan_u_aplikaciji) return;
      predmet.mentorstva.splice(+d.i, 1); pogled.napomene = {};
      spremi(); (mU.dokazi || []).forEach(function (x) { ocistiPrilog(x.prilog); }); crtaj(true);
    }
    else if (a === "preuzmi-arhivu") { if (imaSpremiste()) preuzmiArhivu(); }
    else if (a === "novi-predmet") { zapocniPredmet(null); }
    else if (a === "brza-nastavi") { zapocniPredmet(odgovoriBrze()); }
    else if (a === "kalendar" || a === "kalendar-brza") {
      /* Rokovi koje motor već računa, u obliku koji uvozi svaki kalendar. Iz brze provjere dolaze odgovori sa zaslona, inače predmet. */
      var izBrze = a === "kalendar-brza", gdjeK = izBrze ? "brza" : "kalendar";
      var kal = M.kalendar(izBrze ? { postupak: M.postupakIzOdgovora(odgovoriBrze()) } : predmet, izBrze ? pravilaBrze() : pravila, danas);
      var reciK = function (t) { pogled.napomene[gdjeK] = t; var m = document.getElementById(gdjeK + "-poruka"); if (m) m.textContent = t; };
      if (!kal.dogadjaji.length) { reciK("Nema rokova koji tek dolaze."); return; }
      preuzmi(new Blob([kal.tekst], { type: "text/calendar;charset=utf-8" }), "zvanje_rokovi.ics").then(function () { reciK("Datoteka zvanje_rokovi.ics je preuzeta, s rokovima: " + kal.dogadjaji.length + ". Otvorite je i kalendar će ponuditi uvoz, zajedno s podsjetnicima."); }).catch(function (err) { reciK(porukaPreuzimanja(err)); });
    }
    else if (a === "dohvati-doi") { dohvatiDoi(el, d.o); }
    else if (a === "vrati-izvorno" || a === "vrati-izvorno-bez-kopije") {
      /* Vraćanje i čuvanje prethodnog stanja jedna su radnja. Stanje se prvo sprema kao kopija, a predmet se vraća
         tek kad je kopija stvarno upisana. Ako upis ne uspije, ništa se ne mijenja i to se kaže.
         Vraćanje bez kopije moguće je samo izričito, gumbom iz te obavijesti. */
      var bezKopije = a === "vrati-izvorno-bez-kopije", imaIzmjena = brojIzmjena() > 0, sacuvano = false;
      if (imaIzmjena && !bezKopije) {
        sacuvano = sacuvajKopiju("Prije vraćanja izvornog predmeta", P.kopija(predmet), OTISAK);
        if (!sacuvano) {
          dodajObavijest("vracanje", "upozorenje", "Izvorni predmet nije vraćen. Sadašnje stanje nije se moglo sačuvati kao kopija, jer je pohrana preglednika puna ili nedostupna, pa bi vraćanje nepovratno obrisalo vaše izmjene. Izmjene su ostale kakve jesu. Preuzmite sigurnosnu kopiju pa, ako i dalje želite, vratite izvorni predmet bez kopije.",
            { gumbi: [{ a: "preuzmi-kopiju", tekst: "Preuzmi sigurnosnu kopiju" }, { a: "vrati-izvorno-bez-kopije", tekst: "Vrati bez kopije" }] });
          crtaj(true); return;
        }
      }
      predmet = izvorniPredmet(); pogled.odgovori = null; pogled.uredi_rad = null; pogled.greske = {}; pogled.napomene = {};
      obavijesti = obavijesti.filter(function (x) { return x.id === "pohrana" || x.id === "nesacuvano"; });
      osigurajPut();
      var vracenoSpremljeno = spremi();
      pohrana.poruka = "Vraćen je izvorni predmet." + (sacuvano ? " Prethodno stanje je sačuvano." : (imaIzmjena ? " Prethodno stanje nije sačuvano." : "")) + (vracenoSpremljeno || !pohrana.radi ? "" : " Promjena se nije mogla upisati u preglednik, pa će se pri idućem otvaranju prikazati ranije spremljeno stanje.");
      crtaj(true);
    }
    else if (a === "ponisti-vracanje" || a === "vrati-kopiju") {
      var popis = kopije(), i = a === "vrati-kopiju" ? +d.i : popis.map(function (k) { return k.razlog; }).indexOf("Prije vraćanja izvornog predmeta");
      var k = popis[i]; if (!k || !k.predmet) return;
      var novo, sukoba = 0;
      if (k.izvor_otisak === OTISAK) novo = P.kopija(k.predmet);
      else {
        var stariIzvor = citajPohranu(KLJUC + ":izvor:" + k.izvor_otisak); if (!stariIzvor) return;
        var s; try { var stariPredmet = JSON.parse(stariIzvor), izKopije = P.kopija(k.predmet); P.dopuniIdentitete(stariPredmet); P.dopuniIdentitete(izKopije); s = P.spoji(stariPredmet, izKopije, izvorniPredmet()); } catch (err) { return; }
        novo = s.rezultat; sukoba = s.sukobi.length;
      }
      var nedostaciKopije = provjeri(novo);
      if (!nedostaciKopije.length) nedostaciKopije = probniPrikaz(novo);
      if (nedostaciKopije.length) { pogled.napomene.kopija = "Kopija se ne može vratiti. " + nedostaciKopije[0] + " Predmet nije promijenjen."; crtaj(true); return; }
      /* Zamjena u tri koraka, da ni sadašnje stanje ni kopija koja se vraća ne mogu nestati.
         1. Sadašnje stanje upisuje se među kopije, a kopija koja se vraća još ostaje u popisu.
         2. Vraćeno stanje upisuje se kao predmet. Ako upis ne uspije, u kartici ostaje prijašnje stanje.
         3. Tek tada se vraćena kopija uklanja iz popisa. */
      P.dopuniIdentitete(novo);
      var popisSad = popis;
      if (brojIzmjena()) {
        popisSad = P.dodajKopiju(popis, zapisKopije("Prije vraćanja kopije", P.kopija(predmet), OTISAK), k);
        if (!pisiKopije(popisSad)) { pogled.napomene.kopija = "Kopija nije vraćena. Sadašnje stanje nije se moglo sačuvati, jer je pohrana preglednika puna ili nedostupna, pa bi vraćanje obrisalo vaše izmjene. Najprije preuzmite sigurnosnu kopiju sadašnjeg stanja. Predmet nije promijenjen."; crtaj(true); return; }
      }
      var prijeVracanja = predmet, pogledPrije = { odgovori: pogled.odgovori, uredi_rad: pogled.uredi_rad };
      predmet = novo; pogled.odgovori = null; pogled.uredi_rad = null;
      osigurajPut();
      if (!spremi()) {
        predmet = prijeVracanja; pogled.odgovori = pogledPrije.odgovori; pogled.uredi_rad = pogledPrije.uredi_rad;
        pogled.napomene.kopija = "Kopija nije vraćena, jer se vraćeno stanje nije moglo upisati u preglednik. Predmet nije promijenjen, a kopija je ostala u popisu."; crtaj(true); return;
      }
      pisiKopije(popisSad.filter(function (x) { return x !== k; }));
      pohrana.poruka = "Kopija je vraćena." + (sukoba ? " Na " + hrBroj(sukoba, "polju", "polja", "polja") + " nova se datoteka predmeta razlikovala od vaše izmjene, a zadržana je vaša vrijednost." : "");
      pogled.napomene.kopija = pohrana.poruka;
      crtaj(true);
    }
    else if (a === "preuzmi-spremljenu-kopiju") {
      var kk = kopije()[+d.i]; if (!kk) return;
      var sadrzaj = kk.predmet ? JSON.stringify(P.sigurnosnaKopija(kk.predmet, null, kk.vrijeme, GRADNJA), null, 2) : String(kk.sirovo || "");
      preuzmi(new Blob([sadrzaj], { type: "application/json" }), "zvanje_kopija_" + String(kk.vrijeme).slice(0, 10) + ".json").catch(function (err) { pogled.napomene.kopija = porukaPreuzimanja(err); crtaj(true); });
    }
    else if (a === "primijeni-odgovore") {
      var od = pogled.odgovori, po = predmet.postupak;
      if (od.sadasnje !== "nema") {
        var pdi = M.provjeriDatum("datum_posljednjeg_izbora", od.datum_posljednjeg_izbora, predmet, pravila, danas);
        if (!pdi.ok) { pogled.greske["odgovor:datum_posljednjeg_izbora"] = pdi.poruka; pogled.greske.odgovori = "Odgovori nisu primijenjeni. Ispravite datum posljednjeg izbora."; crtaj(true); return; }
      }
      var izborPrije = M.djelatniIzbor(po);
      po.vrsta_mjesta = od.vrsta_mjesta; po.sadasnje = od.sadasnje; po.ciljno = od.ciljno; po.podrucje_sifra = od.podrucje; po.polje_sifra = od.polje; po.zaposlenik = od.zaposlenik; po.natjecaj_otvoren = od.natjecaj_otvoren;
      if (od.sadasnje !== "nema") {
        po.datum_posljednjeg_izbora = od.datum_posljednjeg_izbora;
        delete po.sacuvani_datum_izbora;
        po.prethodni_izbori.forEach(function (x) { delete x.neaktivan; });
      } else {
        /* Bez prethodnog izbora nema ni datuma posljednjeg izbora ni rokova koji iz njega slijede.
           Zapisi se ne brišu: datum se čuva sa strane, a raniji izbori označavaju kao neaktivni. */
        if (M.jeDatum(po.datum_posljednjeg_izbora)) po.sacuvani_datum_izbora = po.datum_posljednjeg_izbora;
        po.datum_posljednjeg_izbora = null;
        po.prethodni_izbori.forEach(function (x) { x.neaktivan = true; });
      }
      /* Promjena razdoblja mijenja više od radova. Radovi i tvrdnje s popisom datuma računaju se iznova u motoru,
         bodovi iz ranijih izbora vrijede samo uz aktivnu povijest, a ostale tvrdnje vezane uz razdoblje vraćaju se na potvrdu. */
      if (izborPrije !== M.djelatniIzbor(po)) razdobljeNaProvjeru(izborPrije, M.djelatniIzbor(po));
      pogled.odgovori = null; pogled.greske = {};
      osigurajPut(); spremi(); location.hash = "#pregled";
      if (trenutni() === "pregled") crtaj(false, true);
    }
    else if (a === "odbaci-odgovore") { pogled.odgovori = null; pogled.greske = {}; crtaj(true); }
    else if (a === "uredi-rad") { pogled.uredi_rad = d.o; crtaj(true); var ur = document.getElementById("uredjivac"); if (ur) { ur.scrollIntoView({ block: "start" }); var prvo = ur.querySelector("input"); if (prvo) prvo.focus({ preventScroll: true }); } }
    else if (a === "zatvori-uredjivanje") { var bio = pogled.uredi_rad; pogled.uredi_rad = null; crtaj(true); var g = [].slice.call(document.querySelectorAll('button[data-a="uredi-rad"]')).filter(function (x) { return x.getAttribute("data-o") === bio; })[0]; if (g) g.focus(); }
    else if (a === "dodaj-rad") {
      var oz = novaOznaka();
      predmet.radovi.push({ uid: P.noviId(), oznaka: oz, godina: +danas.slice(0, 4), kratki_naslov: "Novi rad " + oz, naslov: "", autori: [], broj_autora: 1, casopis: "", izdanje: "", casopis_kljuc: "", vrsta: "clanak", skupina: null, kvartil: null, samostalni: false, glavni_autor: false, hrvatski: false, wos_scopus: false, urednik: false, zbornik: false, ubrojen: false, stanje: "otvoreno", dopune: [], pitanja: [], doi: null, datoteka: null, url: null, razdoblje: "nakon", autorstvo_dokumentirano: false, status_objave: "objavljen", recenziran: true, datum_objave: null, datum_prihvata: null, ranije_bodovan: null, razlog_iskljucenja: "", dokazi: [], dodan_u_aplikaciji: true, prikaz: {} });
      /* Ako je druga kartica u međuvremenu dodala rad s istom oznakom, spajanje je ovom radu dalo novu. Uređivač prati rad, a ne oznaku. */
      pogled.uredi_rad = oz; spremi(); crtaj(true);
      var nu = document.getElementById("uredjivac"); if (nu) { nu.scrollIntoView({ block: "start" }); var pi = nu.querySelector("input"); if (pi) pi.focus({ preventScroll: true }); }
    }
    else if (a === "ukloni-rad") { r = rad(d.o); if (!r || !r.dodan_u_aplikaciji) return; predmet.radovi.splice(predmet.radovi.indexOf(r), 1); pogled.uredi_rad = null; spremi(); crtaj(true); }
    else if (a === "dodaj-dokaz") { r = rad(d.o); if (!r) return; r.dokazi = r.dokazi || []; r.dokazi.push({ id: P.noviId(), naziv: "Novi dokaz" }); spremi(); crtaj(true); }
    else if (a === "isti-casopis") {
      /* Naziv se izjednačuje s nazivom rada na koji gumb pokazuje, pa oba rada dijele isto ograničenje. */
      r = rad(d.o); var uzor = rad(v); if (!r || !uzor) return;
      r.casopis = uzor.casopis; r.casopis_kljuc = uzor.casopis_kljuc; napomenaRada(r, "casopis", "Publikacija je izjednačena s radom " + uzor.oznaka + ".");
      spremi(); crtaj(true);
    }
    else if (a === "ukloni-dokaz") { r = rad(d.o); var zaUkloniti = r ? dokazRada(r, d) : null; if (!zaUkloniti) return; r.dokazi.splice(r.dokazi.indexOf(zaUkloniti), 1); spremi(); ocistiPrilog(zaUkloniti.prilog); crtaj(true); }
    else if (a === "preuzmi-predmet") {
      var js = "(function (root) {\n  var predmet = " + JSON.stringify(predmet, null, 2).replace(/\n/g, "\n  ") + ";\n\n  if (typeof module !== \"undefined\" && module.exports) { module.exports = predmet; }\n  else { root.ZVANJE = root.ZVANJE || {}; root.ZVANJE.predmet = predmet; }\n})(typeof window !== \"undefined\" ? window : globalThis);\n";
      preuzmi(new Blob([js], { type: "text/javascript" }), "predmet.js").then(function () { pogled.napomene.kopija = "Predmet je preuzet. Zamijenite njime datoteku predmet.js u mapi predmet i povećajte broj revizije."; crtaj(true); }).catch(function (err) { pogled.napomene.kopija = porukaPreuzimanja(err); crtaj(true); });
    }
    else if (a === "preuzmi-kopiju") {
      /* Poruka se ispisuje na zaslonu Izvješće, a kad gumb stoji u obavijesti na drugom zaslonu, kao nova obavijest. */
      var javi = function (tekst, uspjeh) {
        var m = document.getElementById("kopija-poruka");
        if (uspjeh) pogled.napomene.kopija = tekst;
        if (m) m.textContent = tekst; else { dodajObavijest("kopija", uspjeh ? "info" : "upozorenje", tekst); crtaj(true); }
      };
      preuzmi(new Blob([JSON.stringify(P.sigurnosnaKopija(predmet, izvorniSirovi(), null, GRADNJA), null, 2)], { type: "application/json" }), "zvanje_kopija_" + ID + "_" + danas + ".json").then(function () { javi("Sigurnosna kopija je preuzeta.", true); }).catch(function (err) { javi(porukaPreuzimanja(err), false); });
    }
    else if (a === "preuzmi-nesacuvano") {
      if (!nesacuvano) return;
      var raniji = nesacuvano.predmet ? JSON.stringify(P.sigurnosnaKopija(nesacuvano.predmet, null, null, GRADNJA), null, 2) : String(nesacuvano.sirovo || "");
      preuzmi(new Blob([raniji], { type: "application/json" }), "zvanje_ranije_izmjene_" + ID + "_" + danas + ".json").then(function () { dodajObavijest("kopija", "info", "Ranije izmjene su preuzete. Datoteku možete učitati na zaslonu Izvješće, gumbom Učitaj sigurnosnu kopiju. Kad je datoteka na sigurnom, odaberite Nastavi bez njih."); crtaj(true); }).catch(function (err) { dodajObavijest("kopija", "upozorenje", porukaPreuzimanja(err)); crtaj(true); });
    }
    else if (a === "odbaci-nesacuvano") {
      /* Izričita odluka korisnika: raniji zapis se više ne čuva i sljedeće spremanje ga zamjenjuje. */
      if (!nesacuvano) return;
      nesacuvano = null; makniObavijest("nesacuvano");
      spremi();
      crtaj(true);
    }
    else if (a === "izradi-izvjesce") {
      var poruka = document.getElementById("izvjesce-poruka");
      if (!Z.izvjesce || !window.docx) { poruka.textContent = "Knjižnica koja piše Word datoteke nije se učitala. U mapi Aplikacija provjerite postoji li datoteka sustav/docx.min.js. U objavljenoj inačici provjerite vezu s internetom i osvježite stranicu."; return; }
      o = ocjena();
      if (!o.odabrani) { poruka.textContent = "Odabrani put nije otvoren za ovaj predmet. Odaberite put u izborniku iznad."; return; }
      var odabrani = o.odabrani, nazivRezima = pravila.rezimi[odabrani.rezim].naziv;
      el.disabled = true; poruka.textContent = "Slažem izvješće za put " + odabrani.naziv + ".";
      /* Gumb se vraća u upotrebu u svakom ishodu, i kad slaganje ili spremanje ne uspije. */
      Promise.resolve().then(function () { return Z.izvjesce.izradi(predmet, o, pravila, { izmjena: brojIzmjena(), otisak: OTISAK, danas: danas }); }).then(function (blob) {
        return preuzmi(blob, "Dokaz III izvjesce nacrt.docx");
      }).then(function () {
        poruka.textContent = "Izvješće je spremljeno pod nazivom Dokaz III izvjesce nacrt.docx. Izrađeno je za put " + odabrani.naziv + " (" + nazivRezima + "), predmet revizija " + (predmet.revizija == null ? "bez oznake" : predmet.revizija) + ".";
      }).catch(function (err) {
        poruka.textContent = (err && err.code ? "" : "Izvješće nije izrađeno. ") + porukaPreuzimanja(err).replace(/^Datoteka nije izrađena\. /, "");
      }).then(function () { el.disabled = false; });
    }
  });

  function primijeniAdresu() {
    var d = dijeloviAdrese();
    if (d[0] === "dopune" && d[1]) pogled.dopis = d[1];
    if (d[0] === "radovi" && d[1] && rad(d[1])) pogled.uredi_rad = d[1];
    return d;
  }
  function nakonAdrese(d) {
    var cilj = d[0] === "dopune" && d[1] ? document.getElementById("dopuna-" + d[1]) : (d[0] === "radovi" && d[1] ? document.getElementById("uredjivac") : null);
    if (cilj) cilj.scrollIntoView({ block: "start" });
  }
  window.addEventListener("hashchange", function () { var d = primijeniAdresu(); crtaj(false, true); nakonAdrese(d); });
  if (osigurajPut() || popravljeno) spremi();
  var pocetna = primijeniAdresu();
  crtaj(false);
  nakonAdrese(pocetna);
})();
