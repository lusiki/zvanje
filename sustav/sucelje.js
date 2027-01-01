/*
  SUČELJE · crta zaslone i sprema izmjene
  ----------------------------------------------------------------------------
  Sučelje ne računa ništa samo. Pri svakoj izmjeni zove motor i ponovno crta zaslon.
  Jedan put je odabran (postupak.odabrani_put) i njega koriste svi zasloni, dopisi i izvješće.
  Izmjene se pamte u pregledniku na ovom računalu, uz spajanje s drugim karticama (sustav/pohrana.js).
  Pri prvom otvaranju koristi se prazan predložak. Osobni podaci ostaju u zasebnom zapisu.
*/
(function () {
  var Z = window.ZVANJE, M = Z.motor, P = Z.pohrana;
  /* Pravila se biraju prema polju iz predmeta (sustav/registar.js). Za polje bez unesenih pravila ostaju zadana,
     a motor tada ne otvara nijedan put. Dok je uneseno jedno polje, to su uvijek ista pravila. */
  var REG = Z.registar.izradi(Z.sva_pravila && Z.sva_pravila.length ? Z.sva_pravila : [Z.pravila]);
  function pravilaZa(p) { return REG.zaPolje(p && p.postupak ? p.postupak.polje_sifra : null) || REG.zadana; }
  var pravila = pravilaZa(Z.predmet);
  /* Zapisi se čitaju i pišu kroz spremište (sustav/spremiste.js), a ne izravno u pohranu preglednika. */
  var SP = Z.spremiste.trenutno, POSTAVKE = Z.postavke || {};
  var izvorniTekst = JSON.stringify(Z.predmet);
  var ID = Z.predmet.id || "predmet";
  var KLJUC = P.kljuc(ID), KLJUC_KOPIJA = P.kljucKopija(ID), STARI_KLJUC = "zvanje_predmet_v1";
  var racun = Z.racun, korisnik = racun?.username;
  if (korisnik) {
    var prefiks = "racun:" + korisnik + ":";
    KLJUC = prefiks + KLJUC;
    KLJUC_KOPIJA = prefiks + KLJUC_KOPIJA;
    STARI_KLJUC = prefiks + STARI_KLJUC;
    Z.datoteke.BAZA += ":" + korisnik;
  }
  const iznova=Z.iznova.postavi({sp:SP,id:ID,kljuc:KLJUC,kopije:KLJUC_KOPIJA,stari:STARI_KLJUC,racun});
  var OTISAK = P.otisak(izvorniTekst);
  // Do 2.21 osobni su predmeti imali otisak tadašnjeg oglednog predloška.
  // Cijeli osobni zapis već je u omotnici. Ne spajamo ga s praznim obrascem.
  const stariPredlozak = "7f7e846cee18b711:12637";
  const istiPredlozak = k => k.izvor_otisak === OTISAK || (k.izvor_otisak === stariPredlozak && k.predmet?.vlastiti === true);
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
  var pogled = { odgovori: null, uredi_rad: null, greske: {}, napomene: {} };
  var cekaOsvjezenje = false;
  /* Predmet je čitljiv tek kad prođe provjeru zapisa i kad ga motor može ocijeniti. */
  function provjeri(p) {
    const greske=M.provjeriPredmet(p,pravilaZa(p),danas).concat(Z.list.validate(p),Z.evidencija.validate(p),Z.knjiga.validate(p),
      Z.zaposlenje.provjeri(p),Z.nastava.provjeri(p),Z.dorade.provjeri(p),Z.stol.provjeriPortfelj(p));
    if(Array.isArray(p?.radovi)&&!p.radovi.every(Z.obrazacRada.valjaneUloge))greske.push("Provjerite odabrane uloge CRediT uz rad.");
    if(p?.tudji_radovi!==undefined && !Z.crosbi.valjaniTudji(p.tudji_radovi))greske.push("Provjerite popis pogrešno pripisanih radova.");
    return greske;
  }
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
  function pisiPohranu(k, v) { return iznova.aktivno() && SP.pisi(k, v); }
  function brisiPohranu(k) { return iznova.aktivno() && SP.brisi(k); }
  function pohranaDostupna() { return SP.dostupno(KLJUC); }
  /* Čita zapis predmeta iz pohrane. Dokazi u pročitanom predmetu dobivaju identifikatore kao i u izvornom. */
  function procitajPohranu() {
    var sirovo = citajPohranu(KLJUC), r = P.procitaj(sirovo, ID, OTISAK, provjeri);
    if (r.stanje === "drugi_izvor" && istiPredlozak(r.omotnica)) r.stanje = "u_redu";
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
      dodajObavijest("pohrana", "upozorenje", "Ovaj preglednik ne dopušta spremanje. Izmjene vrijede samo dok je kartica otvorena. Prije zatvaranja preuzmite kopiju u izborniku Arhiva.");
      return izvorniPredmet();
    }
    /* Izmjene spremljene prvom inačicom aplikacije ne mogu se pouzdano prenijeti, ali se ne bacaju. */
    var staro = citajPohranu(STARI_KLJUC);
    if (staro && !citajPohranu(KLJUC + ":v1")) {
      /* Stari zapis se ne briše. Oznaka da je obrađen upisuje se tek kad je kopija stvarno sačuvana, inače se pokušava pri idućem otvaranju. */
      var obradjeno = true;
      try { var s = JSON.parse(staro); if (s && s.predmet) { obradjeno = sacuvajKopiju("Izmjene iz prve inačice aplikacije", s.predmet, "v1"); if (obradjeno) dodajObavijest("v1", "info", "U pregledniku su nađene izmjene iz prve inačice aplikacije. Nisu primijenjene, a sačuvane su među kopijama.", { hash: "#pocetak-kopije", tekst: "Otvori kopije" }); } } catch (err) { /* nečitljivo, nema se što sačuvati */ }
      if (obradjeno) pisiPohranu(KLJUC + ":v1", "1");
    }
    var r = procitajPohranu();
    if (r.stanje === "u_redu") { pohrana.redni = r.omotnica.redni || 0; pohrana.spremljeno = r.omotnica.spremljeno || null; return r.omotnica.predmet; }
    /* Zapis koji se ne može primijeniti briše se tek kad je sačuvan kao kopija. Ako kopija ne uspije, zapis ostaje u pohrani. */
    if (r.stanje === "drugi_izvor") {
      if (sacuvajKopiju("Izmjene uz prethodnu inačicu predmeta", r.omotnica.predmet, r.omotnica.izvor_otisak)) {
        brisiPohranu(KLJUC);
        dodajObavijest("izvor", "upozorenje", "Predložak se promijenio. Ranije izmjene sačuvane su kao kopija koju možete preuzeti.", { hash: "#pocetak-kopije", tekst: "Otvori kopije" });
      } else zadrziZapis("Izmjene uz prethodnu inačicu predmeta", r.omotnica.predmet, r.omotnica.izvor_otisak, null, "Datoteka predmeta promijenila se otkad ste zadnji put radili u aplikaciji, pa vaše ranije izmjene nisu primijenjene na novu inačicu.");
    } else if (r.stanje === "neispravno") {
      if (sacuvajKopiju("Nečitljiv zapis iz preglednika", r.omotnica ? r.omotnica.predmet : null, null, r.omotnica ? null : r.sirovo)) {
        brisiPohranu(KLJUC);
        dodajObavijest("zapis", "upozorenje", "Izmjene spremljene u pregledniku nisu se mogle učitati. " + r.razlog + " Učitan je izvorni predmet, a zapis je sačuvan među kopijama.", { hash: "#pocetak-kopije", tekst: "Otvori kopije" });
      } else zadrziZapis("Nečitljiv zapis iz preglednika", r.omotnica ? r.omotnica.predmet : null, null, r.sirovo, "Izmjene spremljene u pregledniku nisu se mogle učitati. " + r.razlog + " Učitan je izvorni predmet.");
    }
    return izvorniPredmet();
  }

  /* Prije svakog spremanja čita se što je u pohrani. Ako je u međuvremenu spremala druga kartica,
     njezine se izmjene spajaju s mojima polje po polje, pa nijedna kartica ne gazi drugu. */
  function ocjenaZaPovijest(p) { return M.ocijeniPredmet(p, pravilaZa(p), danas); }
  function spremi(radnja) {
    if (!iznova.aktivno()) return false;
    dobrodoslica = false;
    if (!pohrana.radi) { pohrana.poruka = "Izmjena nije spremljena. Vrijedi dok je kartica otvorena."; return false; }
    if (nesacuvano) {
      /* Prije prepisivanja još jednom se pokuša sačuvati raniji zapis. Dok to ne uspije, u pohranu se ne piše. */
      if (!sacuvajKopiju(nesacuvano.razlog, nesacuvano.predmet, nesacuvano.izvor_otisak, nesacuvano.sirovo)) {
        pohrana.poruka = "Izmjena nije spremljena, da ne prebriše ranije izmjene koje još nisu sačuvane. Vrijedi dok je kartica otvorena.";
        return false;
      }
      nesacuvano = null; makniObavijest("nesacuvano");
      dodajObavijest("izvor", "info", "Ranije izmjene sada su sačuvane među kopijama.", { hash: "#pocetak-kopije", tekst: "Otvori kopije" });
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
      const zapis = P.omotnica(ID, OTISAK, predmet.revizija, redni, predmet, null, GRADNJA);
      Z.povijest.zabiljezi(zapis, r.omotnica, njihovo || baza, typeof radnja === "string" ? radnja : "", ocjenaZaPovijest);
      ok = pisiPohranu(KLJUC, JSON.stringify(zapis));
      // Ako ponestane mjesta, najprije skratimo dnevnik. Sam predmet ostaje potpun.
      while (!ok && zapis.povijest?.length) {
        zapis.povijest.length = Math.floor(zapis.povijest.length / 2);
        if (!zapis.povijest.length) delete zapis.povijest;
        ok = pisiPohranu(KLJUC, JSON.stringify(zapis));
      }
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
      dodajObavijest("spajanje-sukob", "upozorenje", "Obje su kartice promijenile isto polje. Zadržana je vrijednost iz ove kartice. " + s.detalji.slice(0, 4).map(function (x) { return opisPutanje(x.put).replace(/^r/, "R") + ": ovdje " + kratko(x.moje) + ", u drugoj kartici " + kratko(x.njihovo) + "."; }).join(" ") + (s.detalji.length > 4 ? " I još " + (s.detalji.length - 4) + "." : "") + (sacuvanoDrugo ? " Stanje druge kartice sačuvano je među kopijama." : " Stanje druge kartice nije se moglo sačuvati među kopijama, jer je pohrana preglednika puna ili nedostupna. Vrijednosti iz druge kartice ispisane su samo ovdje."), sacuvanoDrugo ? { hash: "#pocetak-kopije", tekst: "Otvori kopije" } : null);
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
    if(document.querySelector("#stol[open] #pf-form"))return true;
    var el = document.activeElement;
    if (!el || !el.tagName) return false;
    if (el.tagName === "TEXTAREA") return true;
    return el.tagName === "INPUT" && ["text", "number", "date", "url", "search"].indexOf(el.type) >= 0;
  }
  function preuzmiIzPohrane() {
    if (!iznova.aktivno()) return;
    cekaOsvjezenje = false;
    var r = procitajPohranu();
    var njihovo = r.stanje === "u_redu" ? r.omotnica.predmet : (r.stanje === "nema" ? izvorniPredmet() : null);
    if (dobrodoslica) {
      /* Početni obrazac još nije spremljen. Ako ga korisnik započne u drugoj kartici, prikaži ga i ovdje. */
      if (r.stanje !== "u_redu") return;
      if (njihovo.vlastiti && trenutni() === "pocetak") location.hash = "#pocetak";
      dobrodoslica = false;
      predmet = njihovo;
      pogled.brza = null; pogled.uredi_rad = null; pogled.greske = {}; pogled.napomene = {};
    } else {
      if (!njihovo || P.jednako(njihovo, predmet)) { if (njihovo) baza = P.kopija(njihovo); return; }
      primijeniSpajanje(P.spoji(baza, predmet, njihovo), njihovo);
    }
    baza = P.kopija(njihovo);
    if (r.stanje === "u_redu") { pohrana.redni = r.omotnica.redni || pohrana.redni; pohrana.spremljeno = r.omotnica.spremljeno || pohrana.spremljeno; }
    if (!P.jednako(predmet, njihovo)) spremi();
    pohrana.poruka = "Preuzete su izmjene iz druge kartice.";
    pogled.odgovori = null;
    crtaj(true);
  }
  window.addEventListener("storage", function (ev) {
    if (ev.key !== null && ev.key !== KLJUC) return;
    if (neprimijenjeniOdgovori() || (!dobrodoslica && tipkaSe())) { cekaOsvjezenje = true; return; }
    preuzmiIzPohrane();
  });
  window.addEventListener("focus", function () { if (cekaOsvjezenje && !tipkaSe() && !neprimijenjeniOdgovori()) preuzmiIzPohrane(); });
  function brojIzmjena() { return dobrodoslica ? 0 : P.brojRazlika(izvorniPredmet(), predmet); }

  /* ---------- Pomoćne funkcije ---------- */
  var POLJA_PRISTUPNIKA = ["ime", "titula", "ustanova", "ustanova_genitiv", "jedinica", "mjesto", "spol", "polje", "podrucje", "mbz", "croris"];
  function poljePristupnika(k, naziv) {
    var vrijednost = predmet.pristupnik[k] || "";
    if (k === "ime" && vrijednost === "Ime i prezime") vrijednost = "";
    return '<label class="polje">' + e(naziv) + '<input type="text" data-a="pristupnik" data-k="' + k + '" value="' + e(vrijednost) + '" autocomplete="off"' +
      (k==="croris"?' aria-describedby="croris-uputa croris-greska"':'') + '></label>';
  }
  function osnovniPodaci() {
    return '<div class="dva" style="gap:16px 48px;max-width:860px">' + poljePristupnika("ime", "Ime i prezime") + poljePristupnika("ustanova", "Ustanova") + '</div>' +
      '<p class="tekst" role="status" id="pocetak-poruka">' + e(pogled.napomene.pristupnik || "") + "</p>";
  }
  function prazanPredmet(od) {
    const novi = izvorniPredmet();
    novi.stanje_na_dan = danas;
    if (od) {
      const po = M.postupakIzOdgovora(od);
      po.natjecaj_otvoren = false;
      novi.postupak = po;
      const z = zapisPolja(po.podrucje_sifra, po.polje_sifra);
      novi.pristupnik.podrucje = z?.podrucje_naziv.toLowerCase() || "";
      novi.pristupnik.polje = z?.sifra ? z.naziv.toLowerCase() : "";
      const pravilo = pravilaZa(novi);
      if (M.nepotpunPostupak(po, pravilo)) po.nepotpun = true;
      const ponuda = M.ocijeniPredmet(novi, pravilo, danas).putovi;
      const postupci = ponuda.filter(x => x.vrsta === od.vrsta);
      po.odabrani_put = (postupci.find(x => x.rezim === od.rezim) || postupci[0] || ponuda[0])?.oznaka || null;
    }
    Z.list.ensure(novi);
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
  /* Znakovi stanja dijele boje i mjeru sa znakom aplikacije. Žuti trokut zadržava tanak obrub jer je sama žuta na bijeloj podlozi preslaba. */
  function znak(stanje, v, opis) {
    var tekst = opis === false ? "" : '<span class="vh">' + e(opis || NAZIV_STANJA[stanje] || "Nije primjenjivo") + ". </span>";
    var svg = '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">';
    if (stanje === "dokumentirano") return svg + '<circle cx="6" cy="6" r="6" fill="var(--plava)"/></svg>' + tekst;
    if (stanje === "za_potvrdu") return svg + '<path d="M6 1.3 L11.2 11.5 L0.8 11.5 Z" fill="var(--zuta)" stroke="var(--tinta)" stroke-width="1"/></svg>' + tekst;
    if (stanje === "otvoreno") return svg + '<rect width="12" height="12" fill="var(--cinober, #C4331C)"/></svg>' + tekst;
    return svg + '<circle cx="6" cy="6" r="5" fill="none" stroke="var(--oznaka)" stroke-width="1.5"/></svg>' + tekst;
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
    var naslov = ((r.crosbi || r.kratki_naslov === "Novi rad " + r.oznaka) && r.naslov) || r.kratki_naslov || r.naslov || "Rad bez naslova", adresa;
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
    if (pogled.odgovori && pogled.odgovori.odabrani_put === stari) pogled.odgovori.odabrani_put = novi.oznaka;
    dodajObavijest("put", "upozorenje", "Put " + (pravila.putovi[stari] ? pravila.putovi[stari].naziv : String(stari)) + " nije otvoren za ovaj predmet. Odabran je put " + novi.naziv + ". Možete ga promijeniti na Početku.");
    return true;
  }
  /* Stanje koraka u izborniku. Zapisano je u atributima, pa naziv poveznice ostaje isti. */
  function stanjeKoraka(zaslon, o) {
    const p = o && o.odabrani;
    if (!p || !Array.isArray(p.uvjeti)) return "";
    const atributi = (stanje, broj, opis) => ' data-stanje="' + stanje + '" data-broj="' + e(broj) + '" title="' + e(opis) + '"';
    if (["radovi", "doprinosi", "opci"].includes(zaslon)) {
      const uvjeti = p.uvjeti.filter(u => u.podrucje === zaslon);
      if (!uvjeti.length) return "";
      const otv = uvjeti.filter(u => u.stanje === "otvoreno").length, zp = uvjeti.filter(u => u.stanje === "za_potvrdu").length;
      if (otv) return atributi("otvoreno", otv, hrBroj(otv, "uvjet otvoren", "uvjeta otvorena", "uvjeta otvoreno"));
      if (zp) return atributi("za_potvrdu", zp, hrBroj(zp, "uvjet čeka potvrdu", "uvjeta čekaju potvrdu", "uvjeta čeka potvrdu"));
      return atributi("dokumentirano", "", "Svi uvjeti ovog koraka su dokumentirani");
    }
    if (zaslon === "dopune") {
      let n = 0; try { n = Z.evidencija.otvoreno(predmet, o).length; } catch (err) { n = 0; }
      return n ? atributi("stavke", n, hrBroj(n, "otvorena stavka", "otvorene stavke", "otvorenih stavki")) : "";
    }
    if (zaslon === "pregled") {
      const d = p.uvjeti.filter(u => u.stanje === "dokumentirano").length;
      return atributi("zbroj", d + " od " + p.uvjeti.length, "Dokumentirano " + d + " od " + hrBroj(p.uvjeti.length, "uvjeta", "uvjeta", "uvjeta"));
    }
    return "";
  }
  /* ---------- Navigacija ---------- */
  const KORACI = [
    ["pocetak","Početak"], ["radovi","Radovi","Nastavi na radove"],
    ["doprinosi","Doprinosi","Nastavi na doprinose"], ["opci","Nastava i opći uvjeti","Nastavi na nastavu"],
    ["dopune","Dopune","Nastavi na dopune"], ["pregled","Pregled","Nastavi na pregled"],
    ["izvjesce","Izvješće","Nastavi na izvješće"]
  ];
  const IZBORNIK = [...KORACI, ["kako","Kako radi"]];
  const ZASLONI = [...IZBORNIK, ["arhiva","Arhiva"]];
  /* Stare poveznice na Putove otvaraju postupak na Početku. */
  function dijeloviAdrese() {
    let h;
    // Predmet koji već ima radove otvara se na Pregledu. Novi predmet i predmet bez radova počinju na Početku.
    const pocetni = !dobrodoslica && predmet && predmet.radovi?.length ? "#pregled" : "#pocetak";
    try { h = decodeURIComponent((location.hash || pocetni).slice(1)); } catch (err) { h = "pocetak"; }
    if (h === "putovi") h = "pocetak-postupak";
    if (h === "pocetak-kopije" && !dobrodoslica) h = "arhiva-kopije";
    const i = h.indexOf("-");
    return i < 0 ? [h] : [h.slice(0, i), h.slice(i + 1)];
  }
  function trenutni() { var h = dijeloviAdrese()[0]; if (dobrodoslica && h !== "kako") return "pocetak"; return ZASLONI.some(function (z) { return z[0] === h; }) ? h : "pocetak"; }
  function statusPohrane() {
    if (!pohrana.radi) return "Spremanje nije dostupno. Izmjene vrijede dok je kartica otvorena.";
    var n = brojIzmjena();
    if (nesacuvano) return "Ranije izmjene čekaju u pregledniku i nisu sačuvane kao kopija. Nove izmjene ne spremaju se dok ih ne preuzmete." + (n ? " U ovoj kartici: " + hrBroj(n, "izmjena", "izmjene", "izmjena") + "." : "");
    return (pohrana.spremljeno ? "Spremljeno u pregledniku u " + sat(pohrana.spremljeno) + "." : "") + (pohrana.poruka ? " " + pohrana.poruka : "");
  }
  function opisMjesta(po, put) {
    if (!po.sadasnje || !po.ciljno) return po.sadasnje && po.sadasnje !== "nema" ? razina(po.sadasnje).naziv : "Radno mjesto nije odabrano";
    return put?.vrsta === "reizbor" ? "Reizbor · " + razina(po.sadasnje).naziv :
      razina(po.sadasnje).naziv + " → " + razina(po.ciljno).naziv;
  }
  function nav(t, o) {
    var p = predmet.pristupnik, po = predmet.postupak;
    const logo = '<a class="znak-rijec" href="' + (dobrodoslica ? '#pocetak' : '#pregled') + '"><svg aria-hidden="true" width="55" height="16" viewBox="0 0 55 16"><circle cx="8" cy="8" r="8" fill="var(--plava)"/><rect x="19" width="16" height="16" fill="var(--cinober, #C4331C)"/><path d="M46 0 55 16H37Z" fill="var(--zuta)"/></svg>zvanje</a>';
    const prijava = racun ? '<button class="gumb" type="button" data-racun-otvori>' +
      (korisnik ? "Račun i kopija" : "Prijavi se") + '</button>' : "";
    if (dobrodoslica) return '<nav class="ulaz-nav" aria-label="Glavna navigacija">' + logo +
      (t === "kako" ? '<a href="#pocetak">Natrag na početak</a>' : '<a href="#kako">Kako radi<svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 16 16 4M4 4h12v12"/></svg></a>') +
      prijava + '</nav>';
    return '<nav class="nav" aria-label="Glavna navigacija">' + logo +
      '<div class="nav-predmet"><span class="oznaka">Moj profil</span><b>' + (p.ime === "Ime i prezime" ? "Moji podaci" : e(p.ime)) + '</b><span class="tekst">' + e(opisMjesta(po, o.odabrani)) + '</span>' + iznova.gumb() + '</div>' +
      '<div class="nav-veze">' + IZBORNIK.map(function (z) { return '<a href="#' + z[0] + '"' + (z[0] === t ? ' aria-current="page"' : "") + stanjeKoraka(z[0], o) + ">" + z[1] + "</a>"; }).join("") + "</div>" +
      (racun ? '<div class="stupac g8 racun-veza">' + prijava + '<span class="sitno">' +
        (korisnik ? e(korisnik) + " · spremanje na zahtjev" : "Lokalni rad bez prijave") + "</span></div>" : "") +
      '<div class="nav-dno"><div class="nav-alati"><a href="#arhiva"' + (t==="arhiva" ? ' aria-current="page"' : '') + '>Arhiva</a>' + vezaPropisa() + '</div>' +
      '<button class="st-trazi" type="button" aria-keyshortcuts="Control+k Meta+k" data-stol="trazi"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="8" cy="8" r="6"/><path d="M12.5 12.5 18 18"/></svg>Traži u predmetu</button>' +
      '<span class="nav-status" role="status">' + e(statusPohrane()) + "</span>" +
      '<span class="nav-gradnja">Zvanje ' + e(M.INACICA.oznaka) + '</span></div></nav>';
  }
  function zaglavlje(oznaka, naslov, uvod, desno) {
    return '<header class="red-izmedju"><div class="stupac g16" style="min-width:0"><span class="oznaka">' + e(oznaka) + '</span><h1 id="naslov" tabindex="-1">' + e(naslov) + "</h1>" + (uvod ? '<p class="uvod">' + uvod + "</p>" : "") + "</div>" + (desno || "") + "</header>";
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
  function bezPuta(oznaka) {
    return zaglavlje(oznaka, "Nema puta za ocjenu", "Za sadašnje i ciljno radno mjesto upisano u predmetu nema otvorenog puta.") +
      '<p class="tekst16">Odgovore možete promijeniti na <a href="#pocetak-postupak">Početku</a>.</p>';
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
    else if (k && k.stanje === "otvoreno") t = k.ostvareno_broj == null ? (n ? "Bodovi nakon izbora dovoljni su. " : "") + "Karijerni zbroj još nije potpun. Provjerite ranije bodove." : "Karijernom zbroju nedostaje " + M.fmtManjak(k.prijenos.manjak_ukupno) + " boda.";
    else if (p.stanje_uvjeta === "dokumentirano") t = "Svi uvjeti su dokumentirani.";
    else if (p.stanje_uvjeta === "za_potvrdu") t = "Uvjeti su ispunjeni na radnim tvrdnjama. Preostaje ih potvrditi ispravama.";
    else { var otv = p.uvjeti.filter(function (u) { return u.stanje === "otvoreno"; }).map(function (u) { return u.naziv; }); t = "Bodovi su dovoljni. Otvoreno: " + otv.slice(0, 3).join(", ") + (otv.length > 3 ? " i još " + (otv.length - 3) : "") + "."; }
    if (p.bez_natjecaja) t = "U predmetu nije zabilježen raspisan natječaj. Ocjena pokazuje stanje za slučaj da se raspiše. " + t;
    if (!p.provjereno) t += " Tablice za ovu razinu nisu provjerene na stvarnom predmetu.";
    return t;
  }
  function celijaRadovi(p) {
    var n = p.uvjet("bodovi_nakon"), k = p.uvjet("bodovi_kumulativno"), d = "", ds = "dokumentirano", glavni = n || k;
    if (!glavni) return "";
    var glavno = n ? M.fmt(n.ostvareno_broj) + " od " + M.broj(n.potrebno_broj) + (p.bez_prethodnog ? " za izbor" : " nakon izbora") : (k.ostvareno_broj == null ? "Karijerni zbroj čeka podatke" : M.fmt(k.ostvareno_broj) + " od " + M.broj(k.potrebno_broj) + " kumulativno");
    if (n && k) { d = "Kumulativno · " + (k.ostvareno_broj == null ? k.ostvareno : M.fmt(k.ostvareno_broj) + " od " + M.broj(k.potrebno_broj)) + "."; ds = k.stanje; }
    if (p.uvjet("samostalni")) {
      d = "Samostalni radovi " + p.uvjet("samostalni").ostvareno + " od " + p.uvjet("samostalni").potrebno + ", rad na hrvatskom " + p.uvjet("hrvatski").ostvareno + " od " + p.uvjet("hrvatski").potrebno + ", časopisi u WoSCC-u ili Scopusu " + p.uvjet("wos_scopus").ostvareno + " od " + p.uvjet("wos_scopus").potrebno + ".";
      ds = M.najgore([p.uvjet("samostalni").stanje, p.uvjet("hrvatski").stanje, p.uvjet("wos_scopus").stanje]);
    } else if (p.uvjet("glavni_autor") && !d) { d = "Glavni ili samostalni autor " + p.uvjet("glavni_autor").ostvareno + " od " + p.uvjet("glavni_autor").potrebno + "."; ds = p.uvjet("glavni_autor").stanje; }
    return '<div class="celija"><span class="oznaka">Radovi</span><span class="glavno">' + znak(glavni.stanje) + e(glavno) + "</span>" + (d ? '<span class="tekst" style="display:flex;gap:8px"><span style="margin-top:5px;display:inline-flex">' + znak(ds) + "</span><span>" + e(d) + "</span></span>" : "") + "</div>";
  }
  function celijaDoprinosi(p) {
    var u = p.uvjet("doprinosi");
    const rec=p.recenzije;
    const popis=rec && (rec.ukupno||rec.aktivno)?'<span class="tekst">'+e(rec.sazetak)+(rec.aktivno?"":" · ručna procjena")+
      (p.oznaka===predmet.postupak.odabrani_put?' · <a href="#doprinosi-recenzije">Otvori popis</a>':"")+'</span>':"";
    return '<div class="celija"><span class="oznaka">Doprinosi</span><span class="glavno">' + znak(u.stanje) + u.ostvareno_broj + " ubrojeno za " + u.potrebno_broj + '</span><span class="tekst">' + e(u.napomena || "Nema ubrojenih doprinosa") + ". Dokumentirano " + u.dokumentirano_broj + "." + (u.otvoreno_broj ? " Bez dokaza i izvan zbroja " + e(u.otvoreni.join(", ")) + "." : "") + "</span>"+popis+"</div>";
  }
  function celijaOpci(p) {
    var opci = p.uvjeti.filter(function (u) { return u.podrucje === "opci"; });
    var otv = opci.filter(function (u) { return u.stanje === "otvoreno"; }), zp = opci.filter(function (u) { return u.stanje === "za_potvrdu"; });
    var glavno = otv.length ? hrBroj(otv.length, "uvjet otvoren", "uvjeta otvorena", "uvjeta otvoreno") : (zp.length ? "Za potvrdu" : "Dokumentirano");
    var d = otv.length ? "Otvoreno: " + otv.map(function (u) { return u.naziv; }).join(", ") + "." : (zp.length ? "Za potvrdu: " + zp.map(function (u) { return u.naziv; }).join(", ") + "." : "Svi opći uvjeti imaju ispravu u spisu.");
    return '<div class="celija"><span class="oznaka">Opći uvjeti</span><span class="glavno">' + znak(p.stanje_podrucja.opci) + e(glavno) + '</span><span class="tekst">' + e(d) + "</span></div>";
  }
  /* Datumi i upozorenja dolaze iz istog izračuna kao i izvješće. */
  function trajanje(dan) {
    const n = Math.round((Date.parse(dan) - Date.parse(danas)) / 86400000);
    return n === 0 ? "Danas" : (n < 0 ? "Prije " : "Za ") + hrBroj(Math.abs(n), "dan", "dana", "dana");
  }
  function datumiPostupka(r,brzo=false) {
    return [
      [brzo ? null : predmet.zaposlenje?.rok, "Rok iz ugovora o radu"],
      [r.izbor, "Posljednji izbor", false],
      [r.najranije_pokretanje, "Najranije pokretanje postupka"],
      [r.pokretanje, r.pokretanje > danas ? "Planirano pokretanje postupka" : "Postupak pokrenut", r.pokretanje > danas],
      [r.rok_za_dokaze, "Predaja dokaza i izbor kriterija"],
      [r.istek, "Istek sadašnjeg izbora"]
    ].filter(x => M.jeDatum(x[0])).sort((a,b)=>a[0].localeCompare(b[0]));
  }
  function sljedeciDatum(dogadjaji) {
    return dogadjaji.find(([dan, , rok = true]) => rok && dan >= danas);
  }
  function rasporedRokova(r, po, pr, brzo) {
    const dogadjaji = datumiPostupka(r,brzo);
    const buduci = sljedeciDatum(dogadjaji);
    const upozorenje = r.upozorenja.length ? '<div class="obavijest biljeska"><p class="tekst16">' + e(r.upozorenja.join(" ")) + '</p></div>' : "";
    const sljedeci = buduci ?
      '<span class="oznaka">Sljedeći datum</span><strong>' + trajanje(buduci[0]) + '</strong><span>' + buduci[1] + '</span><time datetime="' + buduci[0] + '">' + M.hrDatum(buduci[0]) + '</time>' :
      (po.sadasnje === "trajni" && !r.pokretanje ? '<strong>Trajni izbor</strong><span>Nema automatskog roka za napredovanje.</span>' :
      !po.sadasnje && !r.pokretanje ? '<strong>Radno mjesto</strong><a href="#pocetak-postupak">Odaberite sadašnje mjesto</a>' :
      po.sadasnje !== "nema" && !r.izbor ?
        '<strong>Nedostaje datum izbora</strong>' + (brzo ? '<span>Upišite datum posljednjeg izbora.</span>' : '<a href="#pocetak-postupak">Upišite datum posljednjeg izbora</a>') :
        '<strong>' + (po.sadasnje === "nema" && !r.pokretanje ? "Prvi izbor" : "Nema novih rokova") + '</strong><span>' +
        (r.pokretanje ? "Provjerite datume u odluci o izboru." : "Nakon pokretanja postupka upišite datum odluke.") + '</span>');
    const redci = dogadjaji.map(stavka=>{
      const [datum,naziv] = stavka;
      return '<li class="' + (stavka===buduci ? "prvi-rok" : datum<danas ? "prosli-rok" : "") + '">' +
        '<time datetime="' + datum + '">' + M.hrDatum(datum) + '</time><span>' + naziv + '</span><small>' + trajanje(datum) + '</small></li>';
    }).join("");
    const izOdluke = !brzo && !r.pokretanje ? procitajDatum(predmet.odbor?.datumSenata) || "" : "";
    const unos = brzo ? "" :
      '<div class="rok-unos"><label class="polje">Datum pokretanja postupka' + poljeDatuma('data-a="postupak" data-k="datum_pokretanja"', r.pokretanje) +
      greska("postupak:datum_pokretanja") + '</label><p class="tekst">' +
      (r.rok_za_dokaze ? 'Rok za dokaze je <b>' + M.hrDatum(r.rok_za_dokaze) + '</b> <a href="#izvjesce-isprave">Priloži isprave</a>' :
        'Upišite datum iz odluke kad ga dobijete. Tada će se prikazati rok za dokaze.') + '</p>' +
      // Datum odluke već upisan uz stavku izvješća nudi se jednim dodirom, da se isti podatak ne upisuje dvaput.
      (izOdluke ? '<button type="button" class="gumb mali" data-a="pokretanje-iz-odluke" data-d="' + izOdluke + '">Upotrijebi datum odluke iz izvješća · ' + M.hrDatum(izOdluke) + '</button>' : "") + '</div>';
    const opcije = !brzo && M.kalendar(predmet,pr,danas).dogadjaji.length ?
      '<details class="kalendar-opcija"><summary>Izvoz u osobni kalendar</summary><button type="button" class="gumb mali" data-a="kalendar">Preuzmi rokove za kalendar</button><span class="tekst" role="status" id="kalendar-poruka"></span></details>' : "";
    return '<section class="rok-plan" id="pregled-rokovi" tabindex="-1" aria-label="Rokovi"><div class="red-izmedju"><h2>Rokovi</h2><span class="tekst">Danas je ' +
      M.hrDatum(danas) + '</span></div>' + (!brzo && Z.ploca && Z.plocaUi ? Z.plocaUi.brojaci(Z.ploca.vrijeme(r, pr, danas), { hrBroj }) : "") +
      '<div class="rok-tijek"><div class="rok-iduci">' + sljedeci + '</div><div class="rok-datumi">' +
      (redci ? '<ol>' + redci + '</ol>' : '') + unos +
      '<p class="tekst">' + (r.prijelazno_do ? 'Prijelazni kriteriji do ' + M.hrDatum(r.prijelazno_do) : '') + (r.istek ? ' Datum isteka izbora potvrdite s kadrovskom službom.' : '') +
      '</p></div></div>' + upozorenje + (!brzo && (predmet.odbor?.pocetakRada || predmet.zaposlenje) ?
        '<p class="tekst">'+e([predmet.odbor?.pocetakRada && "Početak rada · "+predmet.odbor.pocetakRada,predmet.zaposlenje?.izvor].filter(Boolean).join(" · "))+
        ' <a href="#pocetak-zaposlenje">Radni odnos i raspored rada</a></p>' : "") + opcije + '</section>';
  }
  function radUZbroju(p,r) {
    return p?.radovi[r.oznaka]?.priznat;
  }
  function stanjeRadova(p) {
    const radovi=M.radoviZaVrednovanje(predmet);
    return {
      ubrojeno: predmet.radovi.filter(r=>radUZbroju(p,r)).length,
      ceka: radovi.filter(r=>r.crosbi?.ceka && !r.ranije_bodovan).length,
      prije: radovi.filter(r=>r.ranije_bodovan).length,
      izdvojeno: predmet.radovi.length-radovi.length
    };
  }
  function rokNapredovanja(r) {
    const po = predmet.postupak;
    const sljedeci = sljedeciDatum(datumiPostupka(r));
    if (sljedeci) return [trajanje(sljedeci[0]), sljedeci[1], sljedeci[0]];
    if (r.rok_za_dokaze) return [trajanje(r.rok_za_dokaze), "Predaja dokaza", r.rok_za_dokaze];
    if (po.sadasnje === "trajni") return ["Trajni izbor", "Nema automatskog roka za napredovanje."];
    if (!po.sadasnje) return ["Odaberite mjesto", "Dodajte podatke o izboru."];
    if (po.sadasnje === "nema") return ["Prvi izbor", "Provjerite rok u natječaju."];
    if (!r.izbor) return ["Upišite datum", "Potreban je datum posljednjeg izbora."];
    return [trajanje(r.istek), "Izbor je istekao", r.istek];
  }
  function sazetakNapredovanja(o) {
    const p = o.odabrani, {ubrojeno, ceka, prije, izdvojeno} = stanjeRadova(p), broj = predmet.radovi.length;
    const radovi = [p && "U zbroju " + ubrojeno, ceka && "Za provjeru " + ceka, prije && "Ranije vrednovano " + prije, izdvojeno && "Izvan vrednovanja " + izdvojeno].filter(Boolean).join("\n");
    const nakon = p?.uvjet("bodovi_nakon"), karijera = p?.uvjet("bodovi_kumulativno");
    const bodovi = nakon || karijera;
    const red = u => u.ostvareno_broj == null ? "Čeka podatke" : M.fmt(u.ostvareno_broj) + " od " + M.broj(u.potrebno_broj);
    let opis = o.nadjeno.nepotpun ? "Dopunite podatke o postupku i polju." : "Za ovaj odabir nema automatskog bodovanja.";
    if (bodovi) {
      const dijelovi = [];
      if (nakon && !p.bez_prethodnog && !o.rokovi.izbor) dijelovi.push("Privremeno, bez datuma izbora");
      else if (nakon) dijelovi.push("Dokumentirano " + M.fmt(nakon.dokumentirano_broj));
      if (bodovi.prijenos && !bodovi.prijenos.ispunjeno) dijelovi.push("Nedostaje " + M.fmtManjak(bodovi.prijenos.manjak_ukupno));
      if (karijera && nakon) dijelovi.push("Karijerni zbroj · " + red(karijera));
      else if (karijera) dijelovi.push(karijera.ostvareno_broj == null ? "Provjerite ranije bodove." : "Karijerni zbroj");
      opis = dijelovi.join("\n");
    }
    const [vrijeme, oznaka, datum] = rokNapredovanja(o.rokovi);
    function stupac(kategorija, vrijednost, pojasnjenje, link, radnja) {
      return '<div><span class="oznaka">' + e(kategorija) + '</span><strong>' + e(vrijednost) +
        '</strong><span class="tekst">' + e(pojasnjenje) + '</span><a href="' + link + '">' + e(radnja) + '</a></div>';
    }
    return '<section class="napredovanje" aria-label="Moje napredovanje">' +
      stupac("Radovi", broj, radovi || (broj ? "Na popisu radova" : "Još nema unesenih radova."), broj ? "#radovi-popis" : "#radovi", broj ? "Svi radovi" : "Dodaj radove") +
      stupac(nakon && !p.bez_prethodnog ? "Radni bodovi nakon izbora" : "Radni bodovi", bodovi ? red(bodovi) : "—", opis,
        bodovi ? "#radovi-bodovi" : "#pocetak-postupak", bodovi ? "Provjeri bodove" : "Postavke bodovanja") +
      stupac("Rokovi", vrijeme, oznaka + (datum ? " · " + M.hrDatum(datum) : ""), datum || ["nema","trajni"].includes(predmet.postupak.sadasnje) ? "#pregled-rokovi" : "#pocetak-postupak", datum ? "Svi rokovi" : "Podaci o izboru") +
      '</section>';
  }
  function popisZaPregled(p) {
    const radovi = M.radoviZaVrednovanje(predmet).slice().sort((a,b) => b.godina - a.godina);
    const red = r => {
      const info = p?.radovi[r.oznaka];
      const status = r.ranije_bodovan ? "Ranije vrednovan" : r.crosbi?.ceka ? "Za provjeru" :
        !p ? "Bez obračuna" : radUZbroju(p,r) ? "Bodovi · " + M.fmt(info.priznato) :
        info?.ulazi_kumulativno && !info.iskljuceno ? "Karijerni zbroj · " + M.fmt(info.priznato_kumulativno) : "Izvan zbroja";
      return '<li><span>' + e(r.godina || "—") + '</span><a href="#radovi-' + encodeURIComponent(r.oznaka) + '">' +
        e(r.naslov || r.kratki_naslov || r.oznaka) + '</a><span>' + e(status) + '</span></li>';
    };
    const izvan = predmet.radovi.length-radovi.length;
    return '<section class="moji-radovi stupac g16"><div class="red-izmedju"><h2>Moji radovi</h2><a href="#radovi">Dodaj radove</a></div>' +
      (radovi.length ? '<ul>' + radovi.slice(0,5).map(red).join("") + '</ul>' +
        (radovi.length > 5 ? '<a href="#radovi-popis">Prikaži sve radove (' + radovi.length + ')</a>' : "") :
        '<p class="tekst16">Dodajte rad ručno ili uvezite radove iz CroRIS-a, Google Scholara ili datoteke.</p>') +
      (izvan?'<a href="#radovi-izvan">Izvan vrednovanja · '+izvan+'</a>':"") + '</section>';
  }
  function pregled() {
    var o = ocjena(), r = o.rokovi, p = predmet.pristupnik, po = predmet.postupak;
    const uvod = zaglavlje("Pregled", "Moje napredovanje",
      e([p.ime === "Ime i prezime" ? "" : p.ime, p.ustanova, veliko(p.polje || p.podrucje || ""), o.odabrani && naslovPostupka(o.odabrani)].filter(Boolean).join(" · "))) + sazetakNapredovanja(o);
    // Izračun bodova otvara se iz ploče uvjeta. Bez ploče gumb ostaje uz portfelj.
    const ploca = o.odabrani && Z.ploca && Z.plocaUi ? Z.plocaUi.prikaz(Z.ploca.ploca(predmet, o, pravila, danas), { stanje, hrBroj, gumb: Z.stol.gumb("racun","Kako se računaju bodovi?") }) : "";
    const alati='<div class="gumbi st-pregled">'+(o.odabrani&&!ploca?Z.stol.gumb("racun","Kako se računaju bodovi?"):"")+Z.stol.gumb("portfelj","Akademski portfelj")+'</div>';
    const dorade=Z.dorade.broj(predmet);
    const rokovi = rasporedRokova(r,po,pravila,false) +
      (dorade?'<p class="tekst16 dr-veza"><a href="#izvjesce-dorade">Otvorene dorade povjerenstva · '+dorade+'</a></p>':"")+
      Z.dopisi.otvoreno(predmet,o);
    if (!o.odabrani) return uvod + alati + popisZaPregled(null) + rokovi +
      '<section class="stupac g16"><h2>Ostali podaci</h2><div class="gumbi">' +
      '<a class="gumb" href="#doprinosi">Doprinosi' + (predmet.odbor?.doprinosi ? " · upisano" : "") + '</a>' +
      '<a class="gumb" href="#opci">Nastava i opći uvjeti' + (predmet.odbor?.nastava ? " · upisano" : "") + '</a>' +
      '<a class="gumb" href="#dopune">Isprave i dopune</a></div></section>';
    function prikazPuta(x) {
      var odabran = x.oznaka === po.odabrani_put;
      return '<article class="put' + (x.bez_natjecaja ? " mirno" : "") + (odabran ? " odabran" : "") + '"><span class="redni">' + x.redni + '</span><div class="naslov"><h3>' + e(x.vrsta === "reizbor" ? "Reizbor na radno mjesto " + razina(po.sadasnje).naziv_genitiv + ", " + pravila.rezimi[x.rezim].naziv.toLowerCase() : x.naziv) + '</h3><span class="sitno">' + e(x.izvor) + '</span><p class="tekst16" style="margin-top:4px">' + e(sazetakPuta(x)) + "</p>" +
        (odabran ? '<span class="oznaka odabrano">Vrijedi za dopise i izvješće</span>' : "") + "</div>" +
        celijaRadovi(x) + celijaDoprinosi(x) + celijaOpci(x) + "</article>";
    }
    const ostali = o.putovi.filter(x => x.oznaka !== po.odabrani_put);
    const usporedba = ostali.length ? '<details id="pregled-usporedba"><summary>Usporedi ostale postupke i kriterije</summary>' +
      '<a href="#pocetak-postupak">Promijeni postupak i kriterije na Početku</a>' + ostali.map(prikazPuta).join("") + '</details>' : "";
    var nijeUneseno = popisNeunesenog(o.nadjeno.nije_uneseno, "Propis poznaje i mogućnosti koje aplikacija ne računa. Provjerite odnosi li se koja na vaš predmet.");
    return uvod + ploca + Z.izdavanje.stanjeIzvora(predmet,o,pravila) + alati + popisZaPregled(o.odabrani) +
      rokovi + nedostajeHtml(o.odabrani) +
      '<section class="stupac g8"><div class="red-izmedju" style="padding-bottom:16px;align-items:baseline"><h2>Odabrani postupak</h2>' + LEGENDA + "</div>" + prikazPuta(o.odabrani) +
      '<div class="putovi-izvori">' + usporedba + (nijeUneseno ? '<details><summary>Što aplikacija ne računa za ove postupke</summary>' + nijeUneseno + '</details>' : "") + '</div></section>';
  }

  /* ---------- 2. Putovi ---------- */
  function odgovoriIzPredmeta() {
    var po = predmet.postupak;
    return {
      ...M.odgovoriIzPredmeta(predmet),
      datum_posljednjeg_izbora: po.datum_posljednjeg_izbora || "", natjecaj_otvoren: !!po.natjecaj_otvoren,
      odabrani_put: po.odabrani_put || null
    };
  }
  /* Motor i dalje određuje dopuštene kombinacije. Obrazac ih prikazuje kao
     dva odvojena izbora, a u predmet se sprema postojeća oznaka puta. */
  function ponudaPutova(od) {
    const propis = REG.zaPolje(od.polje) || REG.zadana;
    const datum = predmet.postupak.datum_pokretanja;
    const n = M.pronadjiPutove(od, propis, M.jeDatum(datum) ? datum : danas);
    const putovi = n.pravila_unesena ? n.putovi.map(k => propis.putovi[k]) : [];
    const odabrani = putovi.find(p => p.oznaka === od.odabrani_put) ||
      putovi.find(p => p.oznaka === predmet.postupak.odabrani_put) || putovi[0];
    return { propis, n, putovi, odabrani };
  }
  function promijeniPostupak(od, akcija, vrijednost) {
    const {putovi, odabrani} = ponudaPutova(od);
    if (!odabrani) return;
    const vrsta = akcija === "vrsta-puta" ? vrijednost : odabrani.vrsta;
    const rezim = akcija === "kriteriji-puta" ? vrijednost : odabrani.rezim;
    const postupci = putovi.filter(p => p.vrsta === vrsta);
    const izbor = postupci.find(p => p.rezim === rezim) || postupci[0];
    if (izbor) od.odabrani_put = izbor.oznaka;
  }
  function odabirPostupka(od, ponuda) {
    const {n, putovi, odabrani} = ponuda;
    if (n.nepotpun) {
      return '<h2>Postavke pregleda</h2><p class="tekst16">Odaberite vrstu radnog mjesta, sadašnje i ciljno mjesto te područje ili polje za provjeru dostupnih kriterija.</p>' +
        '<p class="tekst">Radove, nastavu i doprinose možete upisivati i prije odabira.</p>';
    }
    if (!n.pravila_unesena) {
      const naziv = n.polje?.naziv || n.podrucje?.naziv;
      return '<h2>' + e(naziv || "Pregled") + '</h2><p class="tekst16">Za ovo polje i radno mjesto nema automatskog bodovanja.</p>' +
        '<p class="tekst">Pratite radove, doprinose i rokove. Bodove provjerite prema kriterijima svojeg polja.</p>';
    }
    if (!odabrani) return '<h2>Provjerite radna mjesta</h2><p class="tekst">Za ove odgovore nema dostupnog postupka. Provjerite sadašnje i ciljno mjesto te zaposlenje.</p>';
    const opis = {
      izbor: ["Napredovanje", "Prelazite na više radno mjesto u svojoj ustanovi."],
      reizbor: ["Reizbor", "Ostajete na mjestu " + razina(od.sadasnje).naziv_genitiv + "."],
      natjecaj: ["Natječaj", "Prijavljujete se za slobodno radno mjesto."]
    };
    const vrste = [...new Set(putovi.map(p => p.vrsta))];
    const kriteriji = putovi.filter(p => p.vrsta === odabrani.vrsta);
    function opcija(akcija, vrijednost, oznaceno, naslov, opis) {
      return '<label class="put-opcija"><input type="radio" name="' + akcija + '" data-a="' + akcija + '" value="' +
        e(vrijednost) + '"' + (oznaceno ? " checked" : "") + '><span><b>' + e(naslov) + '</b>' +
        (opis ? '<span class="tekst">' + e(opis) + '</span>' : '') + '</span></label>';
    }
    const postupak = vrste.length > 1 ?
      '<fieldset class="put-izbor"><legend>Što želite učiniti?</legend>' +
      vrste.map(v => opcija("vrsta-puta", v, odabrani.vrsta === v, ...opis[v])).join("") + '</fieldset>' :
      '<div class="stupac g8"><h2>' + e(opis[odabrani.vrsta][0]) + '</h2><p class="tekst16">' + e(opis[odabrani.vrsta][1]) + '</p></div>';
    const upozorenje = odabrani.vrsta === "natjecaj" && !od.natjecaj_otvoren ?
      '<p class="tekst put-upozorenje">Niste označili da je natječaj raspisan. Ovaj odabir služi za provjeru uvjeta.</p>' : "";
    const odabir = kriteriji.length > 1 ?
      '<fieldset class="put-izbor put-kriteriji"><legend>Koje kriterije primjenjujete?</legend>' +
      kriteriji.map(p => opcija("kriteriji-puta", p.rezim, odabrani.rezim === p.rezim,
        p.rezim === "prijelazni" ? "Prijelazni" : "Redovni")).join("") +
      '<p class="tekst">Odabir vrijedi za cijeli predmet. Prijelazne kriterije trebate zasebno zatražiti od ustanove.</p></fieldset>' :
      '<p class="tekst16">Za ovaj postupak dostupni su samo redovni kriteriji.</p>';
    const mjesto = odabrani.vrsta === "reizbor" ? od.sadasnje : od.ciljno;
    return postupak + upozorenje + odabir +
      '<div class="put-sazetak"><span class="oznaka">Odabrani postupak</span><strong>' +
      e(opis[odabrani.vrsta][0] + " · " + razina(mjesto).naziv) + '</strong><span class="tekst">' +
      e(n.polje.naziv + " · " + ponuda.propis.rezimi[odabrani.rezim].naziv.toLowerCase()) + '</span></div>';
  }
  // Uređivanje je lokalizirano. U predmet se sprema samo provjereni ISO datum.
  function procitajDatum(unos) {
    const t=String(unos??"").trim();
    if (!t) return "";
    const m=t.match(/^(\d{1,2})\s*([./-])\s*(\d{1,2})\s*\2\s*(\d{4})\.?$/) ||
      t.match(/^(\d{2})()(\d{2})(\d{4})$/);
    const iso=m?m[4]+"-"+m[3].padStart(2,"0")+"-"+m[1].padStart(2,"0"):t;
    return M.jeDatum(iso) && iso[0]!=="0" ? iso : null;
  }
  /* Datum se u polje upisuje kao u tekstu, 15. 3. 2022. Stari oblici s kosom crtom i s osam znamenki i dalje vrijede.
     Uz upis stoji kalendar preglednika. On nosi oznake polja i vrijednost u obliku koji očekuje ostatak aplikacije. */
  const MJESTO_DATUMA="d. m. gggg.", UPUTA_DATUMA="Upišite dan, mjesec i godinu, na primjer 15. 3. 2022.";
  function poljeDatuma(oznake,iso) {
    iso=M.jeDatum(iso)?iso:"";
    const iskljuceno=/(^|\s)disabled(\s|$)/.test(oznake)?" disabled":"";
    return '<span class="datum-unos"><input class="datum-tekst" type="text" inputmode="numeric" placeholder="'+MJESTO_DATUMA+
      '" autocomplete="off" maxlength="24" value="'+M.hrDatum(iso)+'"'+iskljuceno+'>'+
      '<input class="izbor-kalendar" type="date" '+oznake+' aria-label="Odaberi datum u kalendaru" title="Odaberi datum u kalendaru" value="'+iso+'"></span>'+
      '<span class="izbor-uputa" aria-live="polite"></span>';
  }
  function porukaUzDatum(omot,poruka) {
    const tekst=omot.querySelector(".datum-tekst"), uputa=omot.nextElementSibling;
    if(poruka)tekst.setAttribute("aria-invalid","true"); else tekst.removeAttribute("aria-invalid");
    // Neispravan upis zaustavlja spremanje obrasca, kao i nepotpun datum u polju preglednika.
    tekst.setCustomValidity(poruka);
    if(uputa && uputa.classList.contains("izbor-uputa"))uputa.textContent=poruka;
  }
  function uskladiDatum(kalendar) {
    const omot=kalendar.closest(".datum-unos");
    if(!omot)return;
    omot.querySelector(".datum-tekst").value=M.hrDatum(kalendar.value);
    porukaUzDatum(omot,"");
  }
  function upisanDatum(tekst) {
    const omot=tekst.closest(".datum-unos"), kalendar=omot.querySelector(".izbor-kalendar"), iso=procitajDatum(tekst.value);
    const poruka=iso===null?UPUTA_DATUMA:
      iso && kalendar.max && iso>kalendar.max?"Datum ne može biti nakon "+M.hrDatum(kalendar.max):
      iso && kalendar.min && iso<kalendar.min?"Datum ne može biti prije "+M.hrDatum(kalendar.min):"";
    porukaUzDatum(omot,poruka);
    if(poruka)return;
    tekst.value=M.hrDatum(iso);
    if(kalendar.value===iso)return;
    kalendar.value=iso;
    kalendar.dispatchEvent(new Event("input",{bubbles:true}));
    kalendar.dispatchEvent(new Event("change",{bubbles:true}));
  }
  // Hvatanje ide prije ostalih slušača, pa oni već vide usklađeno polje.
  document.addEventListener("change",ev=>{
    const el=ev.target;
    if(!el.classList)return;
    if(el.classList.contains("datum-tekst"))upisanDatum(el);
    else if(el.classList.contains("izbor-kalendar"))uskladiDatum(el);
  },true);
  document.addEventListener("input",ev=>{ if(ev.target.classList && ev.target.classList.contains("izbor-kalendar"))uskladiDatum(ev.target); },true);
  Z.datum={procitaj:procitajDatum,prikazi:iso=>M.hrDatum(iso),polje:poljeDatuma,uskladi:uskladiDatum,MJESTO:MJESTO_DATUMA,UPUTA:UPUTA_DATUMA};
  function datumIzbora(akcija,vrijednost,iskljuceno=false) {
    const kljuc=akcija==="brza"?"datum":"datum_posljednjeg_izbora", id="izbor-"+akcija;
    const iso=procitajDatum(vrijednost), tekst=iso?M.hrDatum(iso):vrijednost;
    const disabled=iskljuceno?" disabled":"";
    return '<div class="polje datum-izbora"><label for="'+id+'">Datum posljednjeg izbora</label>'+
      '<div class="izbor-unos"><input id="'+id+'" type="text" inputmode="numeric" placeholder="'+MJESTO_DATUMA+'" autocomplete="off" maxlength="24" data-a="'+akcija+'" data-k="'+kljuc+'" value="'+e(tekst||"")+'"'+disabled+'>'+
      '<input class="izbor-kalendar" type="date" aria-label="Odaberi datum u kalendaru" title="Odaberi datum u kalendaru" max="'+danas+'" value="'+e(iso||"")+'"'+disabled+'></div>'+
      '<span class="izbor-uputa" role="status">'+(iskljuceno?"":greska(akcija+":"+kljuc))+'</span></div>';
  }
  function promijeniDatum(el,zavrseno) {
    const iso=procitajDatum(el.value), brz=el.dataset.a==="brza";
    const polje=el.closest(".datum-izbora"), info=polje.querySelector(".izbor-uputa");
    const unos=iso??el.value;
    const poruka=iso===null?UPUTA_DATUMA:
      iso>danas?"Datum posljednjeg izbora ne može biti u budućnosti.":"";
    polje.querySelector(".izbor-kalendar").value=iso||"";
    el.setAttribute("aria-invalid",String(!!poruka && zavrseno));
    if(zavrseno && iso)el.value=M.hrDatum(iso);
    const kljuc=el.dataset.a+":"+el.dataset.k;
    if(poruka && zavrseno)pogled.greske[kljuc]=poruka;
    else delete pogled.greske[kljuc];
    info.textContent=poruka?(zavrseno?poruka:""):"";
    if(!brz && !poruka && unos!==(predmet.postupak.datum_posljednjeg_izbora||""))
      info.textContent="Za spremanje odaberite „Primijeni i nastavi”.";
    // Klik na primjenu može istodobno izazvati change. Zadrži gumb ispod pokazivača.
    if (zavrseno && (brz?brza().datum:pogled.odgovori.datum_posljednjeg_izbora)===unos) return;
    if (brz) {
      const b=brza();
      b.datum=unos;
      // Osvježi rokove i gumbe bez zamjene polja u koje osoba upravo piše.
      if (poruka)pogled.greske[kljuc]=poruka;
      const dio=document.createElement("template");
      dio.innerHTML=brzaProvjeraHtml();
      document.getElementById("brza-ishod").replaceWith(dio.content.querySelector("#brza-ishod"));
      document.querySelector('#brza [data-a="novi-predmet"]').disabled = !!poruka;
    } else {
      const od=pogled.odgovori;
      od.datum_posljednjeg_izbora=unos;
      delete pogled.greske.odgovori;
      document.getElementById("putovi-primjena").outerHTML=primjenaPutova(ponudaPutova(od));
    }
  }
  document.addEventListener("input",ev=>{
    const el=ev.target;
    if(el.matches?.(".izbor-unos input[type=text]")) promijeniDatum(el,false);
  });
  function neprimijenjeniOdgovori() {
    return pogled.odgovori && !P.jednako(pogled.odgovori, odgovoriIzPredmeta());
  }
  function primjenaPutova(ponuda) {
    const promjena = neprimijenjeniOdgovori();
    return '<div id="putovi-primjena" class="stupac g12">' +
      '<div id="putovi-izmjene"' + (promjena ? "" : " hidden") + '><div class="gumbi">' +
      '<button type="button" class="gumb mali" data-a="odbaci-odgovore">Odbaci izmjene</button></div></div>' +
      '<p class="tekst" role="status" id="putovi-stanje">' + (promjena ? "Izmjene još nisu primijenjene." : "") +
      '</p>' + greska("odgovori") + '</div>';
  }
  function putovi() {
    var po = predmet.postupak;
    var od = pogled.odgovori || (pogled.odgovori = odgovoriIzPredmeta());
    var ponuda = ponudaPutova(od);
    var podrucje = REG.katalog.filter(function (x) { return x.sifra === od.podrucje; })[0];
    function radio(v, naziv) { return '<label class="kvacica"><input type="radio" name="vrsta" data-a="odgovor" data-k="vrsta_mjesta" value="' + v + '"' + (od.vrsta_mjesta === v ? " checked" : "") + ">" + naziv + "</label>"; }
    function sel(k, opcije) { return '<select data-a="odgovor" data-k="' + k + '">' +
      (od[k] ? "" : '<option value="" selected disabled>Odaberite</option>') + opcije.map(function (o) { return '<option value="' + o[0] + '"' + (od[k] === o[0] ? " selected" : "") + ">" + e(o[1]) + "</option>"; }).join("") + "</select>"; }
    var mjesta = MJESTA_BRZE.filter(([oznaka]) => oznaka !== "nema");
    function pitanje(br, naslov, sadrzaj, prvo) {
      return '<fieldset class="pitanje' + (prvo ? " prvo" : "") + '"><legend>' + br + '</legend><div class="stupac g12" style="flex:1 1 240px;min-width:0"><span style="font-size:var(--v19);line-height:32px;font-weight:var(--t550)">' + naslov + "</span>" + sadrzaj + "</div></fieldset>";
    }
    var dvaStupca = 'style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:16px 24px"';
    var bezIzbora = od.sadasnje === "nema";
    var povijest = bezIzbora ? { zapisa: (po.prethodni_izbori || []).length, datum: M.jeDatum(po.datum_posljednjeg_izbora) ? po.datum_posljednjeg_izbora : (po.sacuvani_datum_izbora || null) } : { zapisa: 0, datum: null };
    var povijestHtml = bezIzbora && (povijest.zapisa || povijest.datum) ? '<span class="tekst" role="status">U predmetu ' + (povijest.zapisa ? (povijest.zapisa === 1 ? "je zabilježen 1 raniji izbor" : "su zabilježena " + povijest.zapisa + " ranija izbora") : "") + (povijest.zapisa && povijest.datum ? " i " : "") + (povijest.datum ? "datum posljednjeg izbora" : "") + ". Uz odgovor bez prethodnog izbora ti se zapisi čuvaju, ali se ne primjenjuju: nema rokova koji teku od izbora, broje se svi radovi, a bodovi i radovi upisani iz ranijih izbora ne zbrajaju se. Sve se vraća kad ponovno odaberete sadašnje mjesto.</span>" : "";
    var obrazac = '<div id="putovi-obrazac">' +
      pitanje("01", "Vrsta radnog mjesta", "<div " + dvaStupca.replace("16px 24px", "0 24px") + ">" + radio("znanstveno-nastavno", "Znanstveno-nastavno") + radio("znanstveno", "Znanstveno") + radio("umjetnicko-nastavno", "Umjetničko-nastavno") + radio("nastavno", "Nastavno") + "</div>", true) +
      pitanje("02", "Sadašnje i ciljno mjesto", "<div " + dvaStupca + '><label class="polje">Sadašnje' + sel("sadasnje", MJESTA_BRZE) + '</label><label class="polje">Ciljno' + sel("ciljno", mjesta) + "</label></div>") +
      pitanje("03", "Područje i polje", "<div " + dvaStupca + '><label class="polje">Područje' + sel("podrucje", REG.katalog.map(function (x) { return [x.sifra, (/^\d$/.test(x.sifra) ? x.sifra + ". " : "") + x.naziv]; })) + "</label>" +
        (podrucje && podrucje.polja ? '<label class="polje">Polje' + sel("polje", podrucje.polja.map(function (x) { return [x.sifra, x.sifra + ". " + x.naziv]; })) + "</label>" : (podrucje ? '<span class="tekst" style="align-self:end;padding-bottom:10px">Za ovo područje naziv polja možete upisati u dodatne podatke.</span>' : "")) + "</div>") +
      pitanje("04", "Zaposlenje i natječaj", '<label class="kvacica"><input type="checkbox" data-a="odgovor" data-k="zaposlenik"' + (od.zaposlenik ? " checked" : "") + '>Zaposlen/a sam na ustanovi koja provodi izbor</label><label class="kvacica"><input type="checkbox" data-a="odgovor" data-k="natjecaj_otvoren"' + (od.natjecaj_otvoren ? " checked" : "") + ">Raspisan je natječaj za ciljno mjesto</label>") +
      (bezIzbora || !od.sadasnje ? povijestHtml : pitanje("05", "Posljednji izbor",
        datumIzbora("odgovor",od.datum_posljednjeg_izbora) +
        (po.datum_posljednjeg_izbora && od.datum_posljednjeg_izbora !== po.datum_posljednjeg_izbora ?
          '<span class="tekst">Promjena datuma ponovno razvrstava radove i mentorstva. Provjerite podatke za razdoblje nakon izbora.</span>' : ""))) + "</div>";

    var ploca = '<aside class="ploca putovi-odabir" aria-label="Odabir postupka">' +
      odabirPostupka(od, ponuda) + primjenaPutova(ponuda) + '</aside>';

    return '<section id="pocetak-postupak" tabindex="-1" class="stupac g16"><h2>Postupak i kriteriji</h2>' +
      '<div class="putovi-raspored">' + obrazac + ploca + '</div></section>';
  }

  /* ---------- 3. Radovi ---------- */
  var OPCIJE_SKUPINE = [["a1|Q1", "a1, Q1"], ["a1|Q2", "a1, Q2"], ["a1|Q3", "a1, Q3"], ["a1|Q4", "a1, Q4"], ["a2|", "a2"], ["a3|", "a3"], ["|", "Bez skupine"]];
  var NAZIV_OGRANICENJA = { isti_casopis: "isti časopis", urednik: "urednička uloga", zbornici: "zbornici", prihvaceni: "prihvaćeni radovi", isti_svezak: "isti svezak", nije_objavljeno: "knjiga nije objavljena" };
  var NAZIV_RAZDOBLJA = { nakon: "nakon posljednjeg izbora", prije: "do posljednjeg izbora", nejasno: "godina izbora, čeka datum", poslije_presjeka: "nakon pokretanja postupka" };
  var OPCIJE_OBJAVE = [["objavljen", "Objavljen"], ["prihvacen", "Prihvaćen za objavu"], ["u_postupku", "U postupku, nije prihvaćen"]];
  var OPCIJE_VRSTE = [["clanak", "Članak"], ["poglavlje", "Poglavlje u knjizi"], ["knjiga", "Knjiga"], ["radni_rad", "Radna inačica"]];
  function razvrstavanje(r) { return (r.skupina || "") + "|" + (r.skupina === "a1" ? (r.kvartil || (r.kvartil_procjena ? "" : "Q4")) : ""); }
  function mjera(naziv, potrebnoTekst, vrijednostTekst, udio, tiho) {
    var sirina = Math.max(0, Math.min(1, udio || 0)) * 100;
    return '<div class="mjera"><div class="gore"><span class="oznaka">' + e(naziv) + '</span><span class="sitno">' + e(potrebnoTekst) + '</span></div><span class="veliko' + (tiho ? " tiho" : "") + '">' + e(vrijednostTekst) + '</span><div class="traka" aria-hidden="true"><i style="width:' + sirina.toFixed(1) + '%"></i><u style="left:66.6%"></u></div></div>';
  }
  /* Što bi bilo da se ubroji još jedan rad. Računa motor na kopiji predmeta. */
  function stoAko(p) {
    return M.radoviZaVrednovanje(predmet).filter(function (r) { var i = p.radovi[r.oznaka]; return !r.ubrojen && i && i.prihvatljiv && r.stanje !== "otvoreno" && (i.razdoblje === "nakon" || p.bez_prethodnog); }).map(function (r) {
      var k = P.kopija(predmet);
      k.radovi.filter(function (x) { return x.oznaka === r.oznaka; })[0].ubrojen = true;
      var q = M.ocijeniPredmet(k, pravila, danas).put(p.oznaka);
      return { rad: r, ukupno: q.bodovi.radno.ukupno, dodaje: q.bodovi.radno.ukupno - p.bodovi.radno.ukupno };
    });
  }
  function uredjivacRada(r, p) {
    const baza=r.baza || (r.wos_scopus ? "ws" : "");
    var info = p.radovi[r.oznaka] || {};
    function polje(naziv, k, tip, dodatno) {
      var v = r[k] == null ? "" : (k === "autori" ? (r.autori || []).join(", ") : r[k]);
      var oznake = 'data-a="rad-polje" data-o="' + e(r.oznaka) + '" data-k="' + k + '"';
      var unos = tip === "date" ? poljeDatuma(oznake + (dodatno ? " " + dodatno : ""), v) :
        tip === "decimalno" ? '<input type="text" inputmode="decimal" autocomplete="off" maxlength="14" ' + oznake + ' value="' + e(brojUPolju(v)) + '">' :
        '<input type="' + (tip || "text") + '" ' + oznake + ' value="' + e(v) + '" ' + (dodatno || "") + ">";
      return '<label class="polje">' + naziv + unos + greska("rad:" + r.oznaka + ":" + k) + napomenaPolja("rad:" + r.oznaka + ":" + k) + (k === "casopis" ? casopisStatus : "") + "</label>";
    }
    /* Uz publikaciju se odmah vidi s kojim radovima dijeli ograničenje istog časopisa. */
    var isti = istiCasopis(r), slican = isti.length ? null : slicanCasopis(r);
    var casopisStatus = !p.oznaka || !M.normNaziv(r.casopis) ? "" : '<span class="napomena-polja">' + (isti.length ? "Ista publikacija kao " + e(isti.map(function (x) { return x.oznaka; }).join(", ")) + ". Na te radove zajedno primjenjuje se ograničenje istog časopisa." : "Jedini rad iz ove publikacije.") + "</span>";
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
      if (d.prilog) return '<div class="red-dokaza"><label class="polje">Naziv dokaza<input type="text" data-a="rad-dokaz" ' + cilj + ' data-k="naziv" value="' + e(d.naziv) + '"></label><span class="polje">Učitana datoteka<span class="red-priloga">' + vezaPriloga({ prilog: d.prilog, naziv: "Otvori" }) + Z.list.paperRead(d,r) + (r.izvan_vrednovanja ? "" : Z.formulacijeUI.gumb(d)) + '<span class="sitno">' + e(D ? D.velicinaTekst(d.velicina) : "") + '</span></span></span><button type="button" class="gumb mali" data-a="ukloni-dokaz" ' + cilj + ">Ukloni</button></div>";
      return '<div class="red-dokaza"><label class="polje">Naziv dokaza<input type="text" data-a="rad-dokaz" ' + cilj + ' data-k="naziv" value="' + e(d.naziv) + '"></label><label class="polje">Poveznica ili putanja u mapi<input type="text" data-a="rad-dokaz" ' + cilj + ' data-k="adresa" value="' + e(d.url || d.datoteka || "") + '"></label><button type="button" class="gumb mali" data-a="ukloni-dokaz" ' + cilj + ">Ukloni</button></div>";
    }).join("");
    return '<section class="ploca uredjivac" id="uredjivac" aria-label="Podaci o radu ' + e(r.oznaka) + '"><div class="red-izmedju" style="align-items:center"><h2>Podaci o radu ' + e(r.oznaka) + '</h2><div class="rad-radnje">' +
      izborRada(r,true) + '<button type="button" class="gumb mali" data-a="zatvori-uredjivanje">Zatvori</button></div></div>' +
      Z.obrazacRada.uputa(r,p) +
      (p.oznaka ? sazetak + provjereHtml + slicanHtml : "") + (r.crosbi ? Z.crosbi.izvori(r) + Z.crosbi.potvrda(r) : "") +
      '<div class="cetiri">' + polje("Puni naslov", "naslov") + polje("Kratki naslov", "kratki_naslov") + polje("Autori, odvojeni zarezom", "autori") + polje("Broj autora", "broj_autora", "number", 'min="1" step="1"') + "</div>" +
      '<div class="cetiri">' + polje("Časopis ili publikacija", "casopis") + polje("Izdanje, kako se ispisuje", "izdanje") + odabir("Vrsta rada", "vrsta", r.vrsta || (r.crosbi ? "" : "clanak"), r.crosbi ? [["","Provjerite vrstu"], ...OPCIJE_VRSTE, ["ostalo","Ostalo, izvan bodovanja"]] : OPCIJE_VRSTE) + polje("DOI", "doi") + "</div>" +
      (Z.radUvoz ? '<div class="uvoz-doi"><button type="button" class="gumb mali" data-a="dohvati-doi" data-o="' + e(r.oznaka) + '">Dohvati podatke po DOI-ju</button>'+
        '<button class="gumb mali" type="button" data-a="provjeri-doi" data-o="'+e(r.oznaka)+'">Provjeri obavijesti</button>'+
        '<span class="sitno">Registru Crossref šalje se samo DOI. Provjera sprema obavijesti o ispravcima i povlačenju bez promjene bodova.</span><span class="ru-status tekst" role="status"></span>' + napomenaPolja("rad:" + r.oznaka + ":uvoz") + "</div>" +
        Z.radUvoz.hrcakVeza(r)+'<div id="ru-pregled-obavijesti" role="status">'+Z.uvozIzvora.upozorenje(r.crossref_provjera,r.doi)+'</div>' : "") +
      '<label class="polje">Sažetak rada<textarea rows="4" data-a="rad-polje" data-o="' + e(r.oznaka) + '" data-k="sazetak" placeholder="nije uneseno">' + e(r.sazetak || "") + "</textarea></label>" +
      Z.tekstRadaUI.prikaz(r,kontekstTeksta(r,p)) + Z.list.details(r) +
      (p.oznaka && (sv.potreban || r.svezak_kljuc) ? '<div style="display:flex;flex-wrap:wrap;gap:16px 40px;align-items:flex-end"><div style="flex:1 1 220px;min-width:0;display:flex;flex-direction:column">' + polje("ISBN ili oznaka sveska", "svezak_kljuc") + '</div><p class="tekst" style="flex:3 1 280px;min-width:0;margin:0">' + (sv.kljuc ? (sv.temelj === "oznaka" ? "Svezak se prepoznaje po upisanoj oznaci." : "Svezak se prepoznaje po publikaciji i izdanju. Dva rada s istom publikacijom i izdanjem smatraju se radovima iz istog sveska.") + " Iz istog sveska priznaje se jedan rad." : "Za poglavlje i rad u zborniku obvezno je upisati publikaciju i izdanje, ili ISBN. Dotad se rad ne boduje.") + "</p></div>" : "") +
      '<div class="cetiri">' + odabir("Status objave", "status_objave", r.status_objave || (r.crosbi ? "" : "objavljen"), r.crosbi ? [["","Provjerite status"], ...OPCIJE_OBJAVE.slice(0,2), ["u_postupku","Nije objavljen ni prihvaćen"]] : OPCIJE_OBJAVE) + polje("Godina", "godina", "number", 'min="1950" max="2100" step="1"') + polje("Datum objave", "datum_objave", "date") + polje("Datum prihvata", "datum_prihvata", "date") + "</div>" + napomenaPolja("rad:" + r.oznaka + ":status_objave") +
      '<div class="cetiri">' + odabir("Recenziran", "recenziran", r.recenziran == null ? "nepoznato" : r.recenziran === false ? "ne" : "da", [["nepoznato","Nije utvrđeno"],["da", "Da"], ["ne", "Ne, ne boduje se"]]) + odabir("Bodovan u ranijem izboru", "ranije_bodovan", r.ranije_bodovan === true ? "da" : (r.ranije_bodovan === false ? "ne" : "nepoznato"), [["nepoznato", "Nije utvrđeno"], ["ne", "Nije bodovan"], ["da", "Bodovan, ne boduje se ponovno"]]) + polje("Javna poveznica", "url") + polje("Zašto nije u zbroju", "razlog_iskljucenja") + "</div>" +
      '<div class="dva">' + odabir("Indeksiranost publikacije", "baza", baza,
        [["","Nije utvrđeno"]].concat(Z.propisi.baze(pravila.rezimi[p.rezim],baza))) +
        Z.propisi.skupine(pravila.rezimi[p.rezim],"uredi-skupine")+'</div>'+
      '<div class="kvacice">' + kvacica("Samostalni rad", "samostalni") + napomenaPolja("rad:" + r.oznaka + ":samostalni") + napomenaPolja("rad:" + r.oznaka + ":vrsta") + kvacica("Glavni autor", "glavni_autor") + kvacica("Autorstvo dokumentirano", "autorstvo_dokumentirano") + "</div>" +
      Z.obrazacRada.obiljezja(r) +
      (p.oznaka ? '<div class="dva">' + polje("Ograniči tražene bodove (neobvezno)", "bodovni_limit", "decimalno") + polje("Obrazloženje ograničenja", "bodovni_limit_razlog") + "</div>" : "") +
      '<div class="stupac g12"><h3>Dokazi</h3>' + (dok || '<span class="tekst">Uz ovaj rad nema posebno navedenih dokaza.</span>') + '<div class="gumbi">' + ucitajGumb("rad", r.oznaka, "Učitaj rad ili potvrdu") + '<button type="button" class="gumb mali" data-a="dodaj-dokaz" data-o="' + e(r.oznaka) + '">Dodaj poveznicu</button>' + "</div>" + napomenaPriloga("rad", r.oznaka) + '<div id="rl-rad" aria-live="polite"></div></div></section>';
  }
  function promijeniObuhvat(zapis,vodic,nacrt,odabir) {
    const izdvoji=!M.izvanVrednovanja(zapis);
    const provjera=izdvoji && zapis.crosbi?.ceka && !zapis.ranije_bodovan;
    const novi={...zapis};
    if (!izdvoji && !zapis.ranije_bodovan && Z.ranijeIzvjesce?.podudaranje(zapis,predmet.raniji_radovi||[])?.ubrojen) {
      if (!window.confirm("Rad se podudara s već bodovanim radom iz prethodnog izbora. Vratiti ga među ranije vrednovane bez ponovnog bodovanja?")) return false;
      novi.ranije_bodovan=true;
      novi.ubrojen=false;
    }
    if(nacrt) {
      novi.crosbi={...zapis.crosbi,nacrt};
      if(odabir!==undefined) novi.crosbi.odabir=odabir;
      novi.ubrojen=false;
    }
    M.postaviIzvanVrednovanja(novi,izdvoji);
    const i=predmet.radovi.indexOf(zapis);
    predmet.radovi[i]=novi;
    if(!spremi()) {
      predmet.radovi[i]=zapis;
      if(!document.querySelector("#ru-pregled[open]")) crtaj(true);
      return false;
    }
    if (pogled.uredi_rad===zapis.oznaka) pogled.uredi_rad=null;
    pogled.porukaRadova=zapis.oznaka+(izdvoji?" je premješten u Izvan vrednovanja.":novi.ranije_bodovan?" je vraćen među ranije vrednovane radove.":" je vraćen među aktualne radove.");
    crtaj(true);
    if(vodic || (provjera && document.querySelector('#sljedeci[data-korak="nastavak"]'))) Z.sljedeci.prikaziKorak();
    else fokusPorukeRada();
    return true;
  }
  function fokusPorukeRada() {
    const poruka=document.getElementById("rad-rezultat");
    if (poruka) {poruka.tabIndex=-1;poruka.focus({preventScroll:true});}
  }
  function karticaRada(r) {
    return M.izvanVrednovanja(r) ? "izvan" : r.ranije_bodovan ? "prije" : "sada";
  }
  function prikaziRad(r) {
    pogled.karticaRadova = r ? karticaRada(r) : "sada";
    pogled.samoProvjera = false;
    pogled.traziRad = "";
  }
  function izborRada(r, uredjivanje) {
    const oznaka = e(r.oznaka), izvan = M.izvanVrednovanja(r);
    const ukloni = r.dodan_u_aplikaciji && (uredjivanje || !r.crosbi || izvan);
    return '<button type="button" class="rad-premjesti" data-a="izvan-vrednovanja" data-o="' + oznaka + '" aria-label="' +
      (izvan ? 'Vrati na popis · rad ' + oznaka : uredjivanje ? 'Izdvoji iz vrednovanja · rad ' + oznaka : 'Izdvoji rad ' + oznaka + ' iz vrednovanja') + '">' +
      (izvan ? "Vrati na popis" : uredjivanje ? "Izdvoji iz vrednovanja" : "Izdvoji") + '</button>' +
      (ukloni ? '<button type="button" class="rad-premjesti rad-ukloni" data-a="ukloni-rad" data-o="' + oznaka +
        '" aria-label="Ukloni zapis ' + oznaka + ' iz predmeta">Ukloni zapis</button>' : "");
  }
  // Potvrđeni odlomak nestaje iz Worda kad se podaci rada promijene. Zaslon izvješća to kaže prije izvoza.
  function povuceniOdlomci(p) {
    const a = Z.tekstRada.povuceni(predmet, pravila.rezimi[p?.rezim]);
    if (!a.length) return "";
    return '<div id="tr-upozorenja" role="status"><strong>Potvrđeni odlomci čekaju ponovnu provjeru</strong><ul>' +
      a.map(x => '<li><a href="#radovi-' + encodeURIComponent(x.oznaka) + '">' + e(x.oznaka) + '</a> · ' + e(x.naziv) + '</li>').join("") + '</ul>' +
      '<p>Podaci tih radova promijenili su se nakon potvrde. U Wordu na mjestu odlomka stoji napomena dok ga ponovno ne potvrdite uz rad.</p></div>';
  }
  function kontekstTeksta(r,p) {
    return Z.tekstRada.kontekst(predmet,pravila.rezimi[p?.rezim],p?.radovi?.[r.oznaka]);
  }
  function tekstRetka(r,p) {
    // Ime gumba čita se iz njegova teksta, da čitač zaslona čuje i stanje odlomaka, primjerice „Ponovite provjeru”.
    return '<button type="button" class="tr-otvori" data-a="tekst-rada" data-o="'+e(r.oznaka)+
      '">Kategorizacija i doprinos polju<span class="vh"> za rad '+e(r.oznaka)+' · </span>'+
      '<span class="sitno" data-tr-kratko="'+e(r.oznaka)+'">'+Z.tekstRadaUI.sazetak(r,kontekstTeksta(r,p))+'</span></button>';
  }
  function radnjeRetka(r) {
    return '<div class="rad-radnje">' + (Z.crosbi?.potvrda(r)||"") +
      '<button type="button" class="gumb mali" data-a="uredi-rad" data-o="' + e(r.oznaka) + '" aria-label="Uredi zapis rada ' +
      e(r.oznaka) + '">Uredi zapis</button>' + izborRada(r,false) + '</div>';
  }
  function oznakeRetka(r,p) {
    return ' data-popis="' + karticaRada(r) + '" data-broj="' + e(r.oznaka) + '"' +
      (radUZbroju(p,r) ? " data-zbroj" : "") + (r.crosbi?.ceka && karticaRada(r)==="sada" ? " data-provjera" : "");
  }
  function karticeRadova(p) {
    if (!predmet.radovi.length) return "";
    const broj = {sada:0, zbroj:0, provjera:0, prije:0, izvan:0};
    for (const r of predmet.radovi) {
      const t = karticaRada(r);
      broj[t]++;
      if (t==="sada" && r.crosbi?.ceka) broj.provjera++;
      if (radUZbroju(p,r)) broj.zbroj++;
    }
    if (!broj.provjera) pogled.samoProvjera = false;
    if (!broj[pogled.karticaRadova] && !broj.sada) pogled.karticaRadova = broj.prije ? "prije" : "izvan";
    else if (!broj[pogled.karticaRadova]) pogled.karticaRadova = "sada";
    function gumb(k, tekst) {
      return '<button type="button" data-kartica="' + k + '">' + tekst + ' <span>' + broj[k] + '</span></button>';
    }
    const koraci = !p ? "" : '<div class="rad-pomoc"><details class="ru-detalji" id="rad-kako"><summary>Kako ubrojiti rad?</summary>'+
      '<ol class="rad-koraci tekst"><li><b>Odaberite skupinu</b>Provjerite a1, a2 ili a3. Za članak a1 odaberite i kvartil.</li>'+
      (broj.provjera ? '<li><b>Provjeri rad</b>Provjerite uvjete za bodovanje. Za ispravke i priloge odaberite „Uredi zapis”.</li>' :
      '<li><b>Uredi zapis</b>Provjerite podatke, recenziju i ranije bodovanje. Ovdje možete priložiti dokaz.</li>')+
      '<li><b>Označite Ubroji</b>'+(broj.provjera?'Kvačica na nacrtu otvara istu provjeru. Za izračun potvrdite i spremite rad.':'Kvačica uključuje rad u izračun prema pravilima. Skinite je za usporedbu.')+'</li></ol>'+
      '</details>'+Z.propisi.skupine(pravila.rezimi[p.rezim],"rad-skupine")+
      '<details class="ru-detalji" id="rad-stanja"><summary>Što znači stanje rada?</summary><div class="tekst stupac g8">'+
      '<p><b>Za provjeru</b> · Uvezeni nacrt čeka vašu provjeru i ne donosi bodove.</p>'+
      '<p><b>Otvoreno</b> · Razvrstavanje je neriješeno. Rad ostaje izvan zbroja čak i s kvačicom.</p>'+
      '<p><b>Za potvrdu</b> · Razvrstavanje je privremeno. Ubrojeni rad može ući u radni zbroj.</p>'+
      '<p><b>Dokumentirano</b> · Provjerili ste razvrstavanje prema dokazu. Za dokumentirani zbroj provjerava se i razdoblje rada.</p>'+
      '<p>Kvačica označava što prijavljujete. Stupac Bodovi pokazuje što ulazi u izračun nakon primjene pravila.</p></div></details></div>';
    return koraci+'<div class="rad-alati"><div class="rad-kartice" role="group" aria-label="Prikaži radove">' +
      gumb("sada","Aktualni") + (p ? gumb("zbroj","U zbroju") : "") +
      (broj.provjera ? '<label><input type="checkbox" data-a="samo-provjera"' + (pogled.samoProvjera ? " checked" : "") + '>Za provjeru <span>' + broj.provjera + '</span></label>' : "") +
      gumb("prije","Ranije vrednovani") + gumb("izvan","Izvan vrednovanja") + '</div>' +
      '<input type="search" id="trazi-rad" placeholder="Naslov, godina, oznaka ili DOI" aria-label="Traži među prikazanim radovima" value="' + e(pogled.traziRad) + '"></div>' +
      '<p class="tekst" id="rad-objasnjenje"></p><p class="rad-rezultat" role="status" id="rad-rezultat"></p>';
  }
  function poveziPopis() {
    const dio = document.getElementById("radovi-popis"), trazi = dio?.querySelector("#trazi-rad");
    if (!trazi) return;
    const provjera = dio.querySelector('[data-a="samo-provjera"]');
    const usporedi = s => s.toLocaleLowerCase("hr").normalize("NFD").replace(/\p{M}/gu,"").replace(/đ/g,"d");
    const naslovi = new Map(predmet.radovi.map(r=>[String(r.oznaka),usporedi([r.oznaka,r.naslov,r.kratki_naslov,r.godina,r.doi,r.casopis].join(" "))]));
    const redci = dio.querySelectorAll("[data-popis]");
    function osvjezi() {
      const t = pogled.samoProvjera ? "provjera" : pogled.karticaRadova;
      const upit = usporedi(trazi.value.trim());
      let broj = 0;
      for (const el of redci) {
        const prikazi = t==="zbroj" ? el.hasAttribute("data-zbroj") : t==="provjera" ? el.hasAttribute("data-provjera") : el.dataset.popis===t;
        el.hidden = !prikazi || !naslovi.get(el.dataset.broj)?.includes(upit);
        if (!el.hidden) broj++;
      }
      dio.querySelectorAll("[data-kartica]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.kartica===t)));
      if (provjera) provjera.checked = t==="provjera";
      const mala = ["prije","izvan"].includes(t);
      const tablica = dio.querySelector(".radovi-tablica"), zbroj = tablica?.querySelector(".zbroj");
      if (tablica) {
        tablica.hidden = !broj;
        tablica.classList.toggle("rad-kratko",mala);
        if (zbroj) zbroj.hidden = mala || t==="provjera" || !!upit;
      }
      const upute=dio.querySelector(".rad-vodic");
      if (upute) upute.hidden=mala;
      const opis = {
        sada:"„Izdvoji” čuva rad u popisu „Izvan vrednovanja”. „Ukloni zapis” briše ga iz predmeta.",
        zbroj:"Ovdje su radovi koje pravila priznaju u ovom obračunu. Uklonite kvačicu za privremenu usporedbu.",
        provjera:"Uvezeni nacrti čekaju provjeru. Ako nedostaje podatak, odaberite „Spremi kao nacrt”.",
        prije:"Ovi su radovi vrednovani u prethodnom izboru. Njihovi se bodovi preuzimaju iz ranijeg zbroja samo jednom.",
        izvan:"Izdvojeni radovi ostaju spremljeni sa svim podacima. Ne utječu na bodove, provjere ni izvješće. Povratak čuva raniji odabir."
      };
      dio.querySelector("#rad-objasnjenje").textContent = opis[t];
      dio.querySelector("#rad-rezultat").textContent = pogled.porukaRadova || (upit ? "Pronađeno radova · " + broj : !broj ? "U ovoj skupini još nema radova." : "");
      pogled.porukaRadova = "";
    }
    function prikazi(t) {
      pogled.karticaRadova = t==="provjera" ? "sada" : t;
      pogled.samoProvjera = t==="provjera";
      pogled.traziRad = trazi.value = "";
      osvjezi();
    }
    dio.querySelectorAll("[data-kartica]").forEach(b=>b.onclick=()=>prikazi(b.dataset.kartica));
    provjera?.addEventListener("change",()=>prikazi(provjera.checked ? "provjera" : "sada"));
    trazi.oninput = () => { pogled.traziRad = trazi.value; osvjezi(); };
    dio.addEventListener("otkrij-rad",ev=>prikazi(ev.target.closest("[data-popis]")?.dataset.popis || "sada"));
    osvjezi();
  }

  // Raniji popis sprječava dvostruko bodovanje. Za zbroj trebamo i iznose po skupinama.
  function objasniKarijeru(k) {
    if (!k || !k.raniji_primjenjuju_se && !k.neuskladjeno_razdoblje) return "";
    const rb=predmet.raniji_bodovi, broj=predmet.raniji_radovi.filter(r=>r.ubrojen).length;
    const nedostaje=["a1","a2","a3"].filter(g=>k.raniji_uneseno[g]==null);
    const korak=Z.razdoblja.korak(predmet);
    let tekst, izbor="";
    if (k.neuskladjeno_razdoblje) {
      tekst=e(k.napomena);
      izbor='<button class="gumb mali" type="button" data-a="do-razdoblja">Provjeri razdoblje</button>';
    } else if (nedostaje.length) {
      const premaPopisu=broj && !k.djelomicno && korak;
      tekst=(broj ? 'Ranije vrednovano · <b>'+hrBroj(broj,"rad","rada","radova")+'</b>. '+(broj===1?'Taj se rad neće ponovno bodovati. ':'Ti se radovi neće ponovno bodovati. ') : '')+
        'Za karijerni zbroj još trebaju raniji iznosi za <b>'+nedostaje.join(", ")+'</b>. '+
        (premaPopisu?'Provjerite prijenos s popisa ili upišite iznose iz odluke.':'Prepišite ih iz odluke ili usvojenog izvješća.');
      if (premaPopisu) izbor='<button class="gumb mali" type="button" data-a="do-prijenosa">'+e(korak.akcija)+'</button>';
    } else {
      const z=k.sastav;
      if (!z) return "";
      tekst='<b>Karijerni zbroj</b> · ranije '+M.fmt(z.raniji)+(rb.izracun_iz_popisa?' (procjena)':rb.stanje!=="dokumentirano"?' (za potvrdu)':'')+
        (z.stariji_radovi?' + stariji radovi koji se prvi put boduju '+M.fmt(z.stariji_radovi):'')+
        ' + nakon izbora '+M.fmt(z.nakon_izbora)+' = <b>'+M.fmt(k.ostvareno_broj)+'</b>. '+e(k.napomena||"");
    }
    if (!k.neuskladjeno_razdoblje) izbor+='<button class="rad-premjesti" type="button" data-a="do-iznosa" data-k="'+(nedostaje[0]||"a1")+'">'+
      (nedostaje.length?"Unesi iznose iz odluke":"Pregledaj ranije iznose")+'</button>';
    return '<div class="rad-karijera"><p class="tekst">'+tekst+'</p><div class="gumbi">'+izbor+'</div></div>';
  }

  function radovi() {
    var o = ocjena(), p = o.odabrani;
    const datumIzbora=M.djelatniIzbor(predmet.postupak);
    const prethodni=!predmet.postupak.sadasnje || predmet.postupak.sadasnje==="nema"?"":'<div class="stupac g12"><div class="cb-red"><span>Posljednji izbor · '+
      (datumIzbora?e(M.hrDatum(datumIzbora)):"datum nije upisan")+'</span><a href="#pocetak-izbor">'+(datumIzbora?"Promijeni datum":"Upiši datum")+'</a></div>'+
      (Z.ranijeIzvjesce?.prikaz(predmet,!!p,pravila.rezimi[p?.rezim])||"")+'</div>';
    const izvori =
      (predmet.vlastiti ? '<details id="cb-google" class="ru-detalji"><summary>Google Scholar · CSV</summary>' +
        '<div class="stupac g12"><p class="tekst16">Na svojem profilu Google Scholar označite radove pa odaberite <b>Izvoz → CSV</b>. Ovdje učitajte tu datoteku i odaberite radove za provjeru.</p>' +
        '<label class="gumb ucitaj">Učitaj CSV<input class="vh" type="file" id="cb-scholar" accept=".csv,text/csv"></label>' +
        '<span class="sitno">Datoteka se čita u pregledniku. Uvoz ne dodjeljuje bodove.</span>' +
        '<p id="cb-scholar-rezultat" role="status" class="tekst"></p></div></details>' : "") +
      (Z.radUvoz?.panel() || "") + (Z.crosbi?.panel(predmet) || "");
    const unosRada = '<div class="rad-izvori"><button class="gumb" type="button" data-a="dodaj-rad">Dodaj rad ručno</button>' +
      (predmet.radovi.length ? '<details id="cb-dodatno" class="ru-detalji"><summary>Uvezi još radova</summary>' +
        '<div class="rad-izvori rad-uvoz-izbor">'+izvori+'</div></details>' : izvori) + '</div>';
    const alati = (bodovi,raniji) => '<section class="rad-unos" aria-label="Dodavanje radova i pregled bodova">'+
      unosRada + bodovi + povijest(raniji) + '<p id="rad-uvoz-ishod" role="status" class="tekst"></p></section>';
    const nastavak = '<div class="sk-nastavak"></div>';
    const povijest = sadrzaj => !prethodni && !sadrzaj ? "" :
      '<details class="ru-detalji" id="radovi-ranije"><summary>Prethodni izbor' +
      (sadrzaj ? ' · raniji bodovi za karijerni zbroj' : ' · ranije vrednovani radovi') +
      '</summary><div class="stupac g16">' +
      (sadrzaj ? '<p class="tekst">Ako pratite samo nove radove, ovaj dio možete preskočiti. Raniji bodovi potrebni su za karijerni zbroj.</p>' : '') +
      prethodni + sadrzaj + nastavak + '</div></details>';
    if (!p) {
      const odabran = pogled.uredi_rad && rad(pogled.uredi_rad);
      return zaglavlje("Evidencija", "Moji radovi", 'Uvezite popis radova ili dodajte pojedini rad. <a href="#radovi-popis">Pogledajte unesene radove</a>.') + alati("","") +
        '<section class="stupac g16" id="radovi-popis" tabindex="-1"><h2>Popis radova (' + predmet.radovi.length + ')</h2><p class="tekst">Bodovanje i odabir skupine dostupni su samo za postupke s unesenim pravilima. <a href="#pocetak-postupak">Provjerite odabrani postupak.</a></p>' + karticeRadova(p) + predmet.radovi.map(r=>
          '<div class="red-izmedju rad-zapis"' + oznakeRetka(r,p) + '><span>' + e(r.oznaka) + ' · ' + naslovRada(r) + tekstRetka(r,p) +
          '</span>'+(karticaRada(r)==="prije"?'<span class="rad-ranije">Prethodni izbor</span>':"")+radnjeRetka(r)+'</div>').join("") +
        (odabran ? uredjivacRada(odabran, {radovi:{}}) : "") + nastavak + '</section>';
    }
    var rezim = pravila.rezimi[p.rezim], n = p.uvjet("bodovi_nakon"), k = p.uvjet("bodovi_kumulativno"), z = p.bodovi.radno;
    var pr = n ? n.prijenos : (k && k.prijenos ? k.prijenos : null);

    var mjere = ["a1", "a2", "a3"].map(function (g) {
      return pr ? mjera("Skupina " + g, "potrebno " + M.broj(pr.potrebno[g]), M.fmt(pr.raspodjela[g]), pr.potrebno[g] ? pr.raspodjela[g] / (1.5 * pr.potrebno[g]) : 1) : mjera("Skupina " + g, "", M.fmt(z[g]), 0);
    }).join("");
    if (n && k) mjere += mjera("Karijerni zbroj", "potrebno " + M.broj(k.potrebno_broj), k.ostvareno_broj == null ? (k.neuskladjeno_razdoblje ? "Provjerite datume" : "Čeka ranije iznose") : M.fmt(k.ostvareno_broj), k.ostvareno_broj == null ? 0 : k.ostvareno_broj / (1.5 * k.potrebno_broj), k.ostvareno_broj == null);
    else if (p.uvjet("wos_scopus")) { var w = p.uvjet("wos_scopus"); mjere += mjera("WoSCC ili Scopus", "potrebno " + w.potrebno, w.ostvareno, w.ostvareno_broj / (1.5 * w.potrebno_broj)); }
    else if (!n && k) mjere += mjera("Ukupno", "potrebno " + M.broj(k.potrebno_broj), k.ostvareno_broj == null ? "čeka podatke" : M.fmt(k.ostvareno_broj), k.ostvareno_broj == null ? 0 : k.ostvareno_broj / (1.5 * k.potrebno_broj), k.ostvareno_broj == null);

    function redak(r) {
      var info = p.radovi[r.oznaka] || { bodovi: 0, priznato: 0, odbijeno: [], prihvatljiv: false };
      var najteze = M.najgore((r.pitanja || []).map(function (q) { return q.tezina; }).concat([r.skupina ? r.stanje : "dokumentirano"]).concat(info.razlog_izvan && !info.ulazi_kumulativno ? ["otvoreno"] : []).concat((info.provjere || []).length || (info.ulazi && info.razdoblje_pouzdano === false) ? ["za_potvrdu"] : []));
      /* Kvačica ostaje dostupna i kad rad čeka podatak koji se upisuje u uređivaču, pa ulazi u zbroj čim se upiše. */
      const nacrt=!!r.crosbi?.ceka;
      const odabir=nacrt?r.crosbi.odabir||"|":razvrstavanje(r);
      const ranije=r.ranije_bodovan===true && Z.ranijeIzvjesce?.podudaranje(r,predmet.raniji_radovi||[]);
      const prepreka=nacrt && (r.vrsta==="ostalo"?"Provjerite vrstu rada. Odabrana vrsta ne donosi bodove.":
        r.status_objave==="u_postupku"?"Provjerite status objave. Rad još nije prihvaćen.":"");
      const nedovrsen=!nacrt && !r.ubrojen && r.dodan_u_aplikaciji && r.skupina && !r.ranije_bodovan &&
        (r.recenziran==null || (!p.bez_prethodnog && r.ranije_bodovan==null));
      const smije=!r.ranije_bodovan && (nacrt ? !prepreka && odabir!=="|" : !nedovrsen && !!r.skupina && (info.prihvatljiv || info.ceka_podatak));
      const povijest=ranije?.ubrojen?'<span class="rad-ranije">Prethodni izbor · '+e(ranije.skupina||"")+
        (ranije.bodovi==null?"":" · "+(ranije.procjena_bodova?"procjena ":"")+e(M.fmt(ranije.bodovi))+" bodova")+'</span>':"";
      if (karticaRada(r)!=="sada") {
        const raniji = povijest || (r.ranije_bodovan ? '<span class="rad-ranije">Prethodni izbor</span>' : "");
        return '<tr class="rad-zapis"' + oznakeRetka(r,p) + '><td class="oz">' + e(r.oznaka) + '</td><td>' +
          naslovRada(r) + '<span class="sitno">' + e(M.izdanjeRada(r)||r.casopis||r.godina) + '</span>'+tekstRetka(r,p)+'</td><td colspan="3">' +
          (raniji || e(r.skupina || "")) + '</td><td>' + radnjeRetka(r) + '</td></tr>';
      }
      const odaberi=izbornik("skupina-rada",odabir,r.kvartil_procjena&&!r.kvartil ? [["a1|","a1 · provjeriti kvartil"]].concat(OPCIJE_SKUPINE) : OPCIJE_SKUPINE,
        'data-o="'+e(r.oznaka)+'" aria-label="Skupina rada '+e(r.oznaka)+'"');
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
      if(nacrt)biljeske=prepreka?[prepreka]:[];
      else {
        const nesklad=Z.propisi.provjeriBazu(rezim,r);
        if(nesklad) biljeske.push(e(nesklad));
        if(nedovrsen) biljeske.push("Otvorite „Uredi zapis” i provjerite "+[r.recenziran==null?"recenziju":"",!p.bez_prethodnog && r.ranije_bodovan==null?"ranije bodovanje":""].filter(Boolean).join(" i ")+".");
      }
      const stanja={otvoreno:"Izvan zbroja",za_potvrdu:"Radna procjena",dokumentirano:"Provjereno prema dokazu"};
      const detalji=biljeske.concat((r.dopune || []).map(dopunaTag)).join(" ");
      const biljeska=detalji?'<div class="stanje rad-razlog">'+znak(najteze)+'<span>'+detalji+'</span></div>':"";
      return '<tr' + oznakeRetka(r,p) + ' class="' + (info.ulazi && !info.iskljuceno ? "" : "izvan") + '"><td><span class="oz">' + e(r.oznaka) + '</span><label class="kvacica"><input type="checkbox" data-a="ubroji-rad" data-o="' + e(r.oznaka) + '"' + (r.ubrojen ? " checked" : "") + (smije ? "" : " disabled") + (nacrt ? ' aria-haspopup="dialog" title="Otvori provjeru s odabranim uključivanjem u zbroj"' : '') + ' aria-label="Ubroji ' + e(r.oznaka) + '">Ubroji</label></td>' +
        "<td>" + naslovRada(r) + '<span class="sitno" style="display:block">' + e(M.izdanjeRada(r) || r.casopis || "") + " · " + (!r.broj_autora ? "provjerite broj autora" : +r.broj_autora === 1 ? "samostalni rad" : r.broj_autora + " autora") + (r.hrvatski ? " · hrvatski" : "") + (r.urednik ? " · urednička uloga" : "") + "</span>" + dokazi(r.dokazi) + tekstRetka(r,p) + "</td>" +
        '<td>'+odaberi+'</td>'+
        '<td class="desno">' + (nacrt?"—":bodovi) + "</td>" +
        "<td>" + (nacrt?'<span class="sitno">'+(r.crosbi.nacrt?"Spremljen nacrt":e(r.crosbi.izvor||"CroRIS")+" · za provjeru")+'</span>':r.skupina ? '<span class="stanje">' + znak(r.stanje, 12, false) + izbornik("stanje-rada", r.stanje, OPCIJE_STANJA, 'data-o="' + e(r.oznaka) + '" aria-label="Stanje razvrstavanja ' + e(r.oznaka) + '"') + '</span><span class="sitno rad-stanje">'+e(stanja[r.stanje]||"")+'</span>' : '<span class="sitno">bez skupine</span>') + "</td>" +
        '<td>' + biljeska + radnjeRetka(r) + '</td></tr>';
    }
    /* U zbroju su samo priznati radovi. Rad koji ispunjava uvjete, a isključen je zbog broja prihvaćenih radova ili istog sveska, nije u zbroju. */
    var uZbroju = predmet.radovi.filter(r=>radUZbroju(p,r));
    const ostali = predmet.radovi.filter(r=>!radUZbroju(p,r)).sort((a,b)=>Number(!!a.crosbi?.ceka)-Number(!!b.crosbi?.ceka));
    const filtar=karticeRadova(p);
    var tablica = '<div class="klizi radovi-tablica" tabindex="0" role="region" aria-label="Tablica radova"><table class="tablica"><thead><tr><th scope=\"col\">Rad</th><th scope=\"col\">Naslov i časopis</th><th scope=\"col\">Skupina</th><th scope=\"col\" style=\"text-align:right\">Bodovi</th><th scope=\"col\">Stanje</th><th scope=\"col\">Provjera i radnje</th></tr></thead><tbody>' +
      uZbroju.map(redak).join("") +
      '<tr class="zbroj"><td></td><td>U zbroju, ' + hrBroj(uZbroju.length, "rad", "rada", "radova") + '</td><td></td><td class="desno" style="font-size:var(--v19)">' + M.fmt(z.ukupno) + '</td><td></td><td style="font-weight:var(--t400)" class="tekst">' + M.fmt(z.a1) + " a1, " + M.fmt(z.a2) + " a2 i " + M.fmt(z.a3) + " a3 prije prijenosa viška.</td></tr>" +
      ostali.map(redak).join("") + "</tbody></table></div>";

    var uredi = pogled.uredi_rad ? rad(pogled.uredi_rad) : null;
    var uredjivac = uredi ? uredjivacRada(uredi, p) : "";

    var scen = stoAko(p);
    var scenarij = scen.length ? '<section class="stupac g16"><h2>Što ako se ubroji još jedan rad</h2><p class="tekst16">Sada je u zbroju ' + M.fmt(z.ukupno) + ". Svaki redak pokazuje zbroj kad bi se ubrojio samo taj rad, uz sva ograničenja. Predmet se pritom ne mijenja.</p><div class=\"klizi\" tabindex=\"0\" role=\"region\" aria-label=\"Scenariji\"><table class=\"tablica\" style=\"min-width:560px\"><thead><tr><th scope=\"col\">Rad</th><th scope=\"col\" style=\"text-align:right\">Zbroj s njim</th><th scope=\"col\">Zašto sada nije u zbroju</th></tr></thead><tbody>" +
      scen.map(function (s) { return '<tr><td style="font-weight:var(--t550);white-space:nowrap">' + e(s.rad.oznaka) + '</td><td class="desno">' + M.fmt(s.ukupno) + '</td><td class="serif">' + e(s.rad.razlog_iskljucenja || "Kvačica nije postavljena.") + "</td></tr>"; }).join("") + "</tbody></table></div></section>" : "";

    var rb = predmet.raniji_bodovi;
    function unos(kljuc, naziv, korak) { return '<label class="polje">' + naziv + (korak === "1" ? '<input type="number" step="1" min="0"' : '<input type="text" inputmode="decimal" autocomplete="off" maxlength="14"') + ' data-a="raniji" data-k="' + kljuc + '" value="' + brojUPolju(rb[kljuc]) + '" placeholder="nije uneseno">' + greska("raniji:" + kljuc) + "</label>"; }
    const nedostajeDatum = predmet.postupak.sadasnje !== "nema" && !M.djelatniIzbor(predmet.postupak);
    const imaPopis = predmet.raniji_radovi.some(r=>r.ubrojen);
    const imaIznos = ["a1","a2","a3"].some(g=>rb[g]!=null && rb[g]!=="");
    const iznosi = '<details id="raniji-iznosi"'+(imaPopis && !imaIznos ? '' : ' open')+'><summary>'+
      (rb.izracun_iz_popisa ? 'Prenesena procjena · provjeri prema odluci' : imaIznos ? 'Raniji iznosi u karijernom zbroju' : 'Unesi iznose iz odluke po skupinama')+
      '</summary><div class="stupac g16">'+
      '<p class="tekst">'+(imaPopis && !imaIznos ? 'Ako imate zbrojeve iz odluke, možete ih ovdje upisati umjesto prijenosa s popisa. ' :
        'Ovi se iznosi pribrajaju novim bodovima samo jednom. ')+
      (rb.izracun_iz_popisa ? 'Ostavite „Za potvrdu” dok ne provjerite procjenu prema usvojenom izvješću.' :
        'Za nepoznat iznos ostavite prazno polje. Upišite 0 samo ako je potvrđeno da u toj skupini nema bodova.')+
      ' '+e(rb.napomena || "")+' '+dopunaTag(rb.dopuna)+'</p>'+
      '<div class="raniji-iznosi">'+unos("a1","Bodovi a1","any")+unos("a2","Bodovi a2","any")+unos("a3","Bodovi a3","any")+'</div>'+
      '<div class="raniji-autori">'+unos("glavni_autor","Broj radova glavnog ili samostalnog autora","1")+
      '<label class="polje">Stanje ranijih bodova'+izbornik("raniji-stanje", rb.stanje, OPCIJE_STANJA, 'aria-label="Stanje ranijih bodova"').replace('class="mali"', "")+'</label></div>'+
      '<p class="tekst">Broj radova glavnog ili samostalnog autora služi za provjeru autorstva. Stanje „Dokumentirano” odaberite nakon provjere svih iznosa prema odluci.</p></div></details>';
    const raniji = k && predmet.postupak.sadasnje !== "nema" ? '<section class="stupac g16 rad-raniji-podaci">'+iznosi+
      '<div class="rad-prilozi stupac g8">'+popisPriloga(rb.dokazi, "raniji", "")+'<div class="gumbi">'+
      ucitajGumb("raniji", "", "Priloži dokaz bez čitanja")+'</div>'+napomenaPriloga("raniji", "")+'</div>'+
      Z.razdoblja.prikaz(predmet, p, e)+'</section>' : "";

    function pravilo(st, naslov, tekst) { return '<div class="pravilo">' + znak(st) + '<div class="stupac" style="gap:2px"><span style="font-weight:var(--t550)">' + e(naslov) + '</span><span class="tekst">' + e(tekst) + "</span></div></div>"; }
    var pr1 = pr && pr.prijenosi.length ? pr.prijenosi.map(function (t) { return M.fmt(t.bodovi) + " iz " + t.iz + " u " + t.u; }).join(", ") + ". " : "Nije potreban. ";
    var maxAut = Math.max.apply(null, uZbroju.map(function (r) { return +r.broj_autora || 1; }).concat([1]));
    var prag = rezim.udio_autora[0].do_autora;
    var ur = z.urednik || { bodovi: 0, granica: 0, radovi: [] };
    function ogr(vrsta) { return z.ogranicenja.filter(function (x) { return x.vrsta === vrsta; }); }
    function uzPravilo(t) { return t ? " " + t : ""; }
    var zadnjiIzbor = M.izborZaRadove(predmet.postupak, p.oznaka);
    var ranijeUpitni = M.radoviZaVrednovanje(predmet).filter(function (r) { return r.skupina && r.ranije_bodovan == null && M.jeDatum(r.datum_prihvata) && zadnjiIzbor && r.datum_prihvata <= zadnjiIzbor; });
    var ranijeBodovani = M.radoviZaVrednovanje(predmet).filter(function (r) { return r.ranije_bodovan === true; });
    var prihvaceni = uZbroju.filter(function (r) { return p.radovi[r.oznaka].status_na_presjek === "prihvacen"; });
    var prihvaceniPriznati = prihvaceni.filter(function (r) { return !p.radovi[r.oznaka].iskljuceno; });
    var pravilaHtml = '<details class="ru-detalji" id="ru-pravila"><summary>Pravila primijenjena na ubrojene radove</summary><div class="dva">' +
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
      pravilo("dokumentirano", "Recenzija", "Boduju se samo recenzirani radovi. " + (M.radoviZaVrednovanje(predmet).filter(function (r) { return r.recenziran === false; }).map(function (r) { return r.oznaka; }).join(", ") || "Nijedan rad") + " " + (M.radoviZaVrednovanje(predmet).some(function (r) { return r.recenziran === false; }) ? "nije recenziran i ne može u zbroj. " : "nije označen kao nerecenziran. ") + rezim.rad.recenzija_izvor) +
      (p.uvjet("glavni_autor") ? pravilo(p.uvjet("glavni_autor").stanje, "Glavni ili samostalni autor", "Potrebno " + p.uvjet("glavni_autor").potrebno + " kumulativno, ostvareno " + p.uvjet("glavni_autor").ostvareno + " (" + (p.uvjet("glavni_autor").napomena || "nijedan") + "), od toga dokumentirano " + p.uvjet("glavni_autor").dokumentirano_broj + ". " + rezim.izbor_izvor) : "") +
      (p.uvjet("samostalni") ? pravilo(M.najgore([p.uvjet("samostalni").stanje, p.uvjet("hrvatski").stanje]), "Samostalni radovi i jezik", "Samostalni " + p.uvjet("samostalni").ostvareno + " od " + p.uvjet("samostalni").potrebno + " (" + (p.uvjet("samostalni").napomena || "nijedan") + "), na hrvatskom " + p.uvjet("hrvatski").ostvareno + " od " + p.uvjet("hrvatski").potrebno + ". " + rezim.polje.izvor) : "") +
      (p.uvjet("wos_scopus") ? pravilo(p.uvjet("wos_scopus").stanje, "Časopisi u WoSCC-u ili Scopusu", "Potrebno " + p.uvjet("wos_scopus").potrebno + ", ostvareno " + p.uvjet("wos_scopus").ostvareno + ". " + p.uvjet("wos_scopus").napomena + " Zato ovaj broj može biti manji od zbroja punih vrijednosti tih radova. " + rezim.polje.izvor) : "") +
      (z.odabir && z.odabir.najveci_zbroj ? pravilo("za_potvrdu", "Izbor priznatih radova", "Priznati su radovi uz koje su ispunjeni uvjeti koji ovise o radovima. Postoji i dopušten izbor s većim zbrojem, " + M.fmt(z.odabir.najveci_zbroj.ukupno) + (z.odabir.najveci_zbroj.prihvaceni && z.odabir.najveci_zbroj.prihvaceni.length ? ", uz priznati prihvaćeni rad " + z.odabir.najveci_zbroj.prihvaceni.join(", ") : "") + ", ali on ostavlja neispunjen uvjet koji ovaj izbor ispunjava. Koji će se rad priznati, odlučuje povjerenstvo.") : "") +
      (z.odabir && z.odabir.napomena ? pravilo("za_potvrdu", "Pretraga izbora radova", z.odabir.napomena) : "") +
      (p.izvan_zbroja.length ? pravilo("otvoreno", "Označeno, a izvan zbroja", p.izvan_zbroja.map(function (x) { return x.oznaka + ": " + x.razlog; }).join(" ")) : "") +
      "</div></details>";

    var glavni = n || k, poruka;
    if (!glavni) poruka = "Za ovaj put nema bodovnog praga.";
    else if (n && n.neocijenjeno) poruka = n.napomena;
    else if (n) poruka = n.stanje === "otvoreno" ? "Na ubrojenim radovima nedostaje " + M.fmtManjak(pr.manjak_ukupno) + " boda do potrebnih " + M.broj(n.potrebno_broj) + "." : (p.bez_prethodnog ? "Bodovi za izbor: " : "Bodovi nakon izbora: ") + M.fmt(n.ostvareno_broj) + " od potrebnih " + M.broj(n.potrebno_broj) + (n.stanje === "za_potvrdu" ? ", na radnim razvrstavanjima. Dokumentirano je " + M.fmt(n.dokumentirano_broj) + "." : ", dokumentirano.");
    else poruka = k.ostvareno_broj == null ? "Kumulativni zbroj još se ne može izračunati. " + k.napomena : "Kumulativno " + M.fmt(k.ostvareno_broj) + " od potrebnih " + M.broj(k.potrebno_broj) + ". " + k.napomena;
    if (n && n.scenarij) poruka += " Kad bi se ubrojili i radovi bez dokaza (" + n.scenarij.radovi.join(", ") + "), zbroj bi bio " + M.fmt(n.scenarij.ukupno) + ".";

    const bodovi = '<details class="ru-detalji" id="radovi-bodovi"><summary>Bodovi i pragovi · ' +
      (nedostajeDatum ? 'privremeno ' : '') + M.fmt(z.ukupno) + (n?.potrebno_broj!=null?' od '+M.broj(n.potrebno_broj):'') +
      '</summary><div class="stupac g16"><div class="obavijest" style="border-top:0;padding:0">' +
      znak(nedostajeDatum ? "za_potvrdu" : glavni ? glavni.stanje : "nije_primjenjivo", 14) + '<p class="tekst16">' +
      (nedostajeDatum ? '<a href="#pocetak-postupak">Upišite datum posljednjeg izbora</a> za razvrstavanje radova po razdobljima. Dotad je zbroj privremen.' : e(poruka)) +
      '</p></div><div class="cetiri" aria-label="Bodovi">' + mjere + "</div>" +
      (nedostajeDatum ? "" : objasniKarijeru(k)) + "</div></details>";
    return zaglavlje("Radovi · " + rezim.naziv, "Radovi pristupnika") +
      alati(bodovi,raniji) + (nedostajeDatum ? "" : biljeskePuta(p)) +
      '<section class="stupac g16" id="radovi-popis" tabindex="-1"><div class="cb-red"><h2>Moji radovi · '+predmet.radovi.length+'</h2></div>' + filtar +
      (predmet.radovi.length?tablica:'<p class="tekst">Još nema spremljenih radova. Odaberite <b>Dodaj rad ručno</b> za pojedini rad ili uvezite popis iz CroRIS-a ili Google Scholara.</p>') + uredjivac + nastavak + "</section>" +
      (scenarij ? '<details class="ru-detalji"><summary>Usporedi zbroj s dodatnim radom</summary>' + scenarij + '</details>' : "") +
      pravilaHtml;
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
    const aktivneRecenzije=Array.isArray(predmet.recenzije) && predmet.recenzije_primijeni!==false;
    var tvrdnje = (predmet.doprinosi || []).filter(function (d) { return d && d.nakon_izbora && !izPopisa(d) && !(aktivneRecenzije && M.jeRecenzijaRada(d)); });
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
    if (!p) return o.pravila_unesena ? bezPuta("Posebni kriteriji") : Z.list.rucniUnos(predmet, "doprinosi");
    var rezim = pravila.rezimi[p.rezim], u = p.uvjet("doprinosi");
    var lista = predmet.doprinosi.filter(function (d) { return d.rezim === p.rezim; });
    var nazivSkupine = p.rezim === "redovni" ? { A: "A · Nastavni doprinos", B: "B · Znanstveno-stručni doprinos", C: "C · Doprinos društvenoj misiji i prepoznatljivosti" } : { A: "A · Nastavni doprinos", B: "B · Znanstveno-stručni doprinos", C: "C · Institucijski doprinos" };
    function zapis(d) {
      const i=predmet.doprinosi.indexOf(d);
      const oc=p.doprinosi?.[i] || {stanje:d.stanje};
      const izvan=oc.neispunjeno ? oc.razlog : !d.ubrojen ? "Dokazi ostaju spremljeni. Označite „Ubroji” za prijavu ovog kriterija." :
        d.stanje==="otvoreno" ? "Otvoreni kriterij još ne ulazi u zbroj." :
        oc.ubrojen===false ? "Ova oznaka kriterija već je ubrojena." : "";
      const vrijedi=M.primjenjivostDoprinosa(d.oznaka,p,predmet.postupak);
      const pb=oc.prebrojano;
      const prebrojano=pb?.popis==="mentorstva" && !oc.neispunjeno ? "Obrane u razdoblju · "+pb.broj+" od "+pb.ukupno+
        (pb.najmanje!=null?" · potrebno "+pb.najmanje:"")+(pb.bez_datuma?" · bez datuma "+pb.bez_datuma:"")+
        (pb.druga_vrsta?" · izvan A1 zbog vrste rada "+pb.druga_vrsta:"")+
        (pb.izvan_a1?" · izdvojeno iz A1 po vašem odabiru "+pb.izvan_a1:"")+
        (pb.ponovljeno?" · ponovljene obrane "+pb.ponovljeno:"")+(pb.nejasno?" · provjerite podatke "+pb.nejasno:"")+
        (pb.nakon_presjeka?" · nakon presjeka "+pb.nakon_presjeka:"") : "";
      return '<div class="dk-doprinos stupac g8">'+
        (!d.dodan_u_aplikaciji && d.ostvareno?'<p>'+e(d.ostvareno)+'</p>':"")+
        (d.napomena?'<p class="tekst">'+e(d.napomena)+'</p>':"")+
        (prebrojano?'<strong>'+e(prebrojano)+'</strong>':"")+
        (izvan?'<p class="tekst">'+e(izvan)+'</p>':"")+provjeraRazdobljaHtml(d.razdoblje_provjera)+
        '<div class="dk-odluka"><label class="stanje">'+znak(oc.neispunjeno?"otvoreno":d.stanje,12,false)+
        izbornik("stanje-doprinosa",d.stanje,OPCIJE_STANJA,'data-i="'+i+'" aria-label="Stanje doprinosa '+e(d.oznaka)+'"')+'</label>'+
        (!pb && vrijedi.primjenjivo && (d.dodan_u_aplikaciji || vrijedi.nakon_izbora)?'<label class="kvacica"><input type="checkbox" data-a="doprinos-kvacica" data-i="'+i+'" data-k="nakon_izbora"'+(d.nakon_izbora?' checked':'')+'>Ostvareno nakon posljednjeg izbora'+(vrijedi.nakon_izbora?" (obvezno)":"")+'</label>':"")+
        '</div>'+dokaziDoprinosa(d,i,rezim)+'</div>';
    }
    const reizbor = p.vrsta === "reizbor";
    const minimum = rezim.doprinosi.izbor[p.razina];
    const obvezno = reizbor ? "Broje se samo doprinosi nakon posljednjeg izbora." :
      "Najmanje " + [minimum.A + " iz nastave (A)", minimum.B + " iz znanosti i struke (B)",
        minimum.C && (minimum.C + (p.rezim === "redovni" ? " iz društvene misije (C)" : " iz institucijskog doprinosa (C)"))]
        .filter(Boolean).join(" i ") + ".";
    var tekst = u.stanje === "dokumentirano" ? "Prag je dosegnut doprinosima koje ste označili kao dokumentirane." :
      u.stanje === "za_potvrdu" ? "Za ispunjenje uvjeta još treba potvrditi prijavljene doprinose." :
      u.ostvareno_broj >= u.potrebno_broj ? "Nedostaju doprinosi u obveznim skupinama. U zbroju je " + u.ostvareno + "." : "";
    if (u.otvoreno_broj) tekst += " Označeno, a bez dokaza: " + u.otvoreni.join(", ") + ". Te tvrdnje ne ulaze u zbroj." + (u.scenarij ? " Kad bi se dokazale, bilo bi ih " + u.scenarij.broj + (u.scenarij.ispunjeno ? ", što bi ispunilo uvjet." : ", što još ne bi ispunilo uvjet.") : "");
    if (u.prebrojano_neispunjeno && u.prebrojano_neispunjeno.length) tekst += " Ne broji se " + u.prebrojano_neispunjeno.join(", ") + ". Razlozi su navedeni uz kriterije.";
    if (u.ponovljeno_broj) tekst += " Isti kriterij naveden je više puta i broji se jednom.";
    const sazetak = '<div class="dk-sazetak"><div><strong>Ubrojeno ' + e(u.ostvareno_broj) +
      (u.ostvareno_broj > u.potrebno_broj ? ' · potrebno ' : ' od ') + e(u.potrebno_broj) + '</strong><span>Dokumentirano ' + e(u.dokumentirano_broj) + '</span></div>' +
      '<p class="tekst">' + e(obvezno) + ' <span class="sitno">Izvor · ' + e(u.izvor) + '</span></p>' +
      (tekst ? '<p class="tekst16">' + e(tekst.trim()) + '</p>' : "") + '</div>';
    return zaglavlje("Posebni kriteriji · " + rezim.naziv, "Doprinosi") +
      '<div class="dk-unos stupac g24">'+sazetak+katalogKriterija(p,rezim,nazivSkupine,lista,zapis)+'</div>'+Z.list.biljeske(predmet,"doprinosi");
  }

  /* ---------- 5. Nastava i opći uvjeti ---------- */
  function koraciUvjeta(izbor) {
    if(!izbor) return;
    const red=izbor.closest("label");
    const traka=document.createElement("div");
    traka.className="opci-koraci";
    traka.setAttribute("role","group");
    traka.setAttribute("aria-label","Kretanje po uvjetima");
    traka.innerHTML='<button type="button" class="gumb mali" data-uvjet-smjer="-1">← Prethodna</button>'+
      '<button type="button" class="gumb mali" data-uvjet-smjer="1">Sljedeća →</button>';
    red.replaceWith(traka);
    traka.firstElementChild.after(red);
    traka.onclick=ev=>{
      const gumb=ev.target.closest("button[data-uvjet-smjer]");
      if(!gumb) return;
      const i=izbor.selectedIndex+Number(gumb.dataset.uvjetSmjer);
      if(!izbor.options[i]) return;
      izbor.selectedIndex=i;
      prikaziOpciOdjeljak(izbor);
      if(gumb.disabled) izbor.focus({preventScroll:true});
      traka.scrollIntoView({block:"nearest"});
    };
    prikaziOpciOdjeljak(izbor);
  }
  function prikaziOpciOdjeljak(izbor) {
    const obrazac = izbor.closest(".opci-unos");
    if (!obrazac) return;
    for (const dio of obrazac.querySelectorAll("[data-opci-odjeljak]"))
      dio.hidden = dio.dataset.opciOdjeljak !== izbor.value;
    const traka=obrazac.querySelector(".opci-koraci");
    if(!traka || izbor.selectedIndex<0) return;
    const i=izbor.selectedIndex;
    const status=traka.querySelector("[role=status]");
    status.textContent="Stavka "+(i+1)+" od "+izbor.length;
    status.insertAdjacentHTML("beforeend",'<span class="vh"> · '+e(izbor.options[i].text)+'</span>');
    for(const gumb of traka.querySelectorAll("button")) {
      const pomak=Number(gumb.dataset.uvjetSmjer), cilj=izbor.options[i+pomak];
      gumb.disabled=!cilj;
      gumb.title=cilj?.text || "";
      gumb.setAttribute("aria-label",(pomak>0?"Sljedeća stavka":"Prethodna stavka")+(cilj?" · "+cilj.text:""));
    }
  }
  document.addEventListener("change", ev => {
    if (ev.target.id === "opci-odabir") prikaziOpciOdjeljak(ev.target);
  });
  function opci() {
    var o = ocjena(), p = o.odabrani;
    if (!p) return o.pravila_unesena ? bezPuta("Opći kriteriji") : Z.list.rucniUnos(predmet, "opci");
    var ou = predmet.opci_uvjeti, po = predmet.postupak, n = p.uvjet("nastava");
    var nas = ou.nastava || {};
    function uputeZaDopunu(oznaka) {
      if (!oznaka) return "";
      const naziv = oznaka === "D03" ? "Kako do potvrde o održanoj nastavi?" :
        predmet.dopune?.find(d => d.oznaka === oznaka)?.naziv || "Upute za dopunu";
      return '<a href="#dopune-' + e(oznaka) + '">' + e(naziv) + '</a>';
    }
    function stavka(naslov, tekst, st, dodatno, radnje, kljuc) {
      return '<article class="stavka" tabindex="-1" data-uvjet="' + e(kljuc) + '"><span class="sifra" style="flex-basis:28px">' + znak(st, 14) + '</span><div class="opis"><h3>' + e(naslov) + '</h3><span class="tekst16">' + tekst + "</span>" + (dodatno || "") + '</div><div class="radnje">' + (radnje || "") + "</div></article>";
    }
    function opciStavka(kljucUvjeta, kljuc) {
      var u = p.uvjet(kljucUvjeta), s = ou[kljuc] || {};
      if (!u) return "";
      var tekst = e((!vlastitiPredmet() && s.vrijednost ? s.vrijednost + ". " : "") + (s.napomena || ""));
      return stavka(u.naziv, tekst + ' <span class="sitno">' + e(u.izvor) + "</span> " + uputeZaDopunu(s.dopuna), u.stanje, provjeraRazdobljaHtml(s.razdoblje_provjera) + opciUnos(kljuc, s), izbornik("opci-stanje", u.stanje, OPCIJE_STANJA, 'data-k="' + kljuc + '" aria-label="Stanje, ' + e(u.naziv) + '"'),kljuc);
    }
    var nastava = '<section class="stupac g16" tabindex="-1" data-uvjet="nastava" aria-label="Nastava"><h2 class="vh">Nastava</h2>' +
      (nas.napomena ? '<p class="tekst16">' + e(nas.napomena) + '</p>' : "") +
      dokazUvjeta("nastava",nas) +
      Z.nastava.prikaz(predmet,p.rezim==="redovni") +
      '<details id="opci-norme" class="opci-norme"'+
      (nas.normi_kumulativno!=null || nas.normi_nakon_izbora!=null || nas.stanje==="dokumentirano" ? " open" : "")+
      '><summary>Norme u predmetu · ručni unos i stanje</summary><div class="stupac g8">' +
      '<p class="tekst">Ovdje se prikazuju prenesene norme. Možete ih i sami upisati s potvrde. Nepoznate iznose ostavite praznima.</p>' +
      '<div class="cetiri">' +
      '<label class="polje">Norme kumulativno<input type="text" inputmode="decimal" autocomplete="off" maxlength="14" data-a="nastava" data-k="normi_kumulativno" value="' + brojUPolju(nas.normi_kumulativno) + '" placeholder="nije uneseno">' + greska("nastava:normi_kumulativno") + "</label>" +
      '<label class="polje">Norme nakon posljednjeg izbora<input type="text" inputmode="decimal" autocomplete="off" maxlength="14" data-a="nastava" data-k="normi_nakon_izbora" value="' + brojUPolju(nas.normi_nakon_izbora) + '" placeholder="nije uneseno">' + greska("nastava:normi_nakon_izbora") + "</label>" +
      '<label class="polje">Udio radnog vremena, postotak<input type="text" inputmode="decimal" autocomplete="off" maxlength="14" data-a="postupak-udio" value="' + brojUPolju(Math.round((po.udio_radnog_vremena || 1) * 10000)/100) + '">' + greska("postupak:udio") + "</label>" +
      '<label class="polje">Stanje' + izbornik("nastava-stanje", nas.stanje, OPCIJE_STANJA, 'aria-label="Stanje, nastava"').replace('class="mali"', "") + "</label></div>" +
      '</div></details>' + (nas.dopuna ? '<p class="tekst">' + uputeZaDopunu(nas.dopuna) + '</p>' : "") +
      '<div class="obavijest" style="border-top:0;padding:0">' + znak(n ? n.stanje : "nije_primjenjivo", 14) + '<p class="tekst16">' + (n ? "Za " + (p.vrsta === "reizbor" ? "reizbor je potrebno " + e(n.potrebno) + " standardne godišnje norme nakon posljednjeg izbora" : "izbor je potrebno " + e(n.potrebno) + " standardne godišnje norme kumulativno") + " (" + e(n.izvor) + "), razmjerno udjelu radnog vremena. Ostvareno: " + e(n.ostvareno) + ". " + e(n.napomena) : "Na ovom putu nastavna norma nije uvjet. Ostvareno: " + e(nas.normi_kumulativno == null ? "nije uneseno" : M.broj(+nas.normi_kumulativno)) + ".") + "</p></div>" + provjeraRazdobljaHtml(nas.razdoblje_provjera) + "</section>";
    const grupe = [];
    function grupa(naziv, stavke) {
      const dostupne = stavke.filter(([, , sadrzaj]) => sadrzaj);
      if (dostupne.length) grupe.push({naziv, stavke:dostupne});
    }
    grupa("Nastava", [
      ["nastava", "Nastavna norma", nastava],
      ["anketa", "Studentske ankete", opciStavka("anketa", "anketa")],
      ["nastupno_predavanje", "Nastupno predavanje", opciStavka("nastupno", "nastupno_predavanje")]
    ]);
    grupa("Opći uvjeti", [
      ["doktorat", "Doktorat", opciStavka("doktorat", "doktorat")],
      ["upisnik", "Upisnik znanstvenika", opciStavka("upisnik", "upisnik")],
      ["croris", "CroRIS profil", opciStavka("croris", "croris")],
      ["dodatni_uvjeti", "Kriteriji ustanove", opciStavka("dodatni", "dodatni_uvjeti")]
    ]);
    var hor = p.uvjet("horizontalni");
    if (hor) {
      var ph = pravila.rezimi[p.rezim].horizontalni, upisani = predmet.horizontalni || [];
      const ishod = '<div class="obavijest">' + znak(hor.stanje, 14) + '<p class="tekst16">' +
        e("Potrebno " + hor.potrebno + " (" + hor.izvor + "). Ubrojeno " + (hor.ostvareno_broj || 0) + ", od toga dokumentirano " + hor.dokumentirano_broj + ". " +
          (hor.otvoreno_broj ? "Označeno, a bez dokaza i izvan zbroja: " + hor.otvoreno_broj + ". " : "") + "Kriteriji se ispunjavaju kumulativno i ne vrednuju se u reizboru ni uz prijelazne kriterije.") + '</p></div>';
      grupa("Horizontalni kriteriji", ph.popis.map(function (k, i) {
        var h = upisani.filter(function (x) { return x.oznaka === k.oznaka; })[0] || { ubrojen: false, stanje: "otvoreno", ostvareno: "" };
        const unos = '<article class="stavka" tabindex="-1" data-uvjet="' + e(k.oznaka) + '"' + (i===0?' id="horizontalni"':'') + '><span class="sifra">' + e(k.oznaka) + '</span><div class="opis"><h3>' + e(k.naziv) + '</h3><span class="sitno">' + e((k.trazi && k.trazi[p.razina]) || "") + '</span><label class="polje">Što je ostvareno i koji je dokaz<input type="text" data-a="hor-opis" data-o="' + e(k.oznaka) + '" value="' + e(h.ostvareno || "") + '" placeholder="nije uneseno"></label>' + (h.ubrojen && h.stanje === "otvoreno" ? '<span class="tekst"><b>Označeno, ali bez dokaza. Ne ulazi u zbroj dok je stanje otvoreno.</b></span>' : "") + dokazUvjeta(k.oznaka,h,"horizontalni") + '</div><div class="radnje"><label class="kvacica" style="min-height:36px"><input type="checkbox" data-a="hor-ubroji" data-o="' + e(k.oznaka) + '"' + (h.ubrojen ? " checked" : "") + ' aria-label="Ubroji kriterij ' + e(k.oznaka) + '">Ubroji</label><span class="stanje">' + znak(h.stanje, 12, false) + izbornik("hor-stanje", h.stanje, OPCIJE_STANJA, 'data-o="' + e(k.oznaka) + '" aria-label="Stanje kriterija ' + e(k.oznaka) + '"') + "</span></div></article>";
        return [k.oznaka, k.oznaka + " · " + k.naziv, unos + ishod];
      }));
    }
    const prethodni = po.prethodni_izbori.length ? '<p class="tekst">Prethodni izbori · ' + po.prethodni_izbori.map(function (x) { return e(M.hrDatum(x.datum) + " " + x.opis); }).join(". ") + ". " + dokazi(po.prethodni_izbori.filter(function (x) { return x.datoteka; }).map(function (x) { return { naziv: "Odluka od " + M.hrDatum(x.datum), datoteka: x.datoteka }; })) + "</p>" : "";
    var rok = '<section class="stupac g16" tabindex="-1" data-uvjet="datum_pokretanja"><h2>Datum pokretanja postupka</h2><p class="tekst16">Kad nadležno tijelo donese odluku, upišite datum. Od njega teče rok od ' + pravila.rokovi.rok_za_dokaze_dana + " dana za dokaze, a postignuća se utvrđuju do tog dana." + (o.rokovi.najranije_pokretanje ? " Najraniji mogući datum za izbor na više mjesto je " + M.hrDatum(o.rokovi.najranije_pokretanje) : "") + '</p><label class="polje" style="max-width:260px">Datum odluke o pokretanju' + poljeDatuma('data-a="postupak" data-k="datum_pokretanja"' + (o.rokovi.izbor ? ' min="' + M.dodajDane(o.rokovi.izbor, 1) + '"' : ""), po.datum_pokretanja) + greska("postupak:datum_pokretanja") + "</label>" +
      dokazUvjeta("datum_pokretanja",ou.datum_pokretanja || {}) +
      (o.rokovi.rok_za_dokaze ? '<p class="tekst16">Rok za dokaze istječe ' + M.hrDatum(o.rokovi.rok_za_dokaze) + "</p>" : "") +
      (o.rokovi.upozorenja.length ? '<div class="obavijest biljeska">' + znak("otvoreno", 14, "Upozorenje") + '<p class="tekst16">' + e(o.rokovi.upozorenja.join(" ")) + "</p></div>" : "") + "</section>";
    /* Uz svaku obranu piše pripada li razdoblju nakon posljednjeg izbora, jer se samo te broje u kriterije koji to razdoblje traže. */
    var NAZIV_RAZDOBLJA_ZAPISA = { nakon: o.rokovi.izbor ? "nakon posljednjeg izbora" : "u razdoblju", prije: "do posljednjeg izbora", poslije_presjeka: "nakon presjeka", bez_datuma: "bez datuma" };
    var brojNakon = (predmet.mentorstva || []).filter(function (m) { return M.razdobljeZapisa(m.datum, po, danas) === "nakon"; }).length;
    const pregledA1=p.obrane_a1;
    var ment = (predmet.mentorstva || []).length ? '<section class="stupac g16"><h2>Obranjeni radovi pod mentorstvom</h2>' + (o.rokovi.izbor ? '<p class="tekst16">Nakon posljednjeg izbora, ' + M.hrDatum(o.rokovi.izbor) + " Obrana u tom razdoblju: " + brojNakon + " od " + predmet.mentorstva.length + ".</p>" : "") +
      (pregledA1?'<p class="tekst16">Za A1 se broji '+pregledA1.broj+' od '+pregledA1.ukupno+' obrana. Ako ostvarenje koristite za drugi kriterij, izdvojite ga iz A1. Obrana i prilozi ostaju u popisu.</p>':"")+
      '<div class="klizi" tabindex="0" role="region" aria-label="Mentorstva"><table class="tablica" style="min-width:720px"><thead><tr><th scope="col">Obrana</th><th scope="col">Student i rad</th><th scope="col">Ustanova</th><th scope="col">Uloga</th><th scope="col">Razdoblje i A1</th></tr></thead><tbody>' +
      predmet.mentorstva.map(function (m, i) {
        const rz = M.razdobljeZapisa(m.datum, po, danas);
        const status=pregledA1?.redovi[i];
        const a1=status?'<span class="tekst" style="display:block">'+e(status.ubrojen?"U zbroju A1":status.razlog)+'</span>'+
          '<label class="kvacica"><input type="checkbox" data-a="mentorstvo-izvan-a1" data-i="'+i+'"'+(m.izvan_a1?' checked':'')+
          ' aria-label="Izdvoji iz A1 · '+e(m.student||m.naslov||String(i+1))+'">Izdvoji iz A1</label>':"";
        const uredi = m.dodan_u_aplikaciji ? '<br><button type="button" class="gumb mali" data-a="uredi-mentorstvo" data-i="' + i +
          '" aria-label="Uredi obranu · ' + e(m.student || m.naslov || String(i + 1)) + '">Uredi</button>' : "";
        return '<tr' + (rz === "nakon" ? "" : ' class="izvan"') + '><td class="broj" style="white-space:nowrap">' + (M.hrDatum(m.datum) || "bez datuma") + uredi +
          '</td><td><span style="font-weight:var(--t550)">' + e(m.student) + '</span><span class="tekst" style="display:block">' + e([m.naslov, m.vrsta].filter(Boolean).join(", ")) +
          "</span></td><td>" + e(m.ustanova) + "</td><td>" + e(m.uloga) + "</td><td>" + e(NAZIV_RAZDOBLJA_ZAPISA[rz]) + a1 + "</td></tr>";
      }).join("") + "</tbody></table></div></section>" : "";
    grupa("Mentorstva i odluke", [
      ["mentorstva", "Obrane pod mentorstvom", ment + urediMentorstva()],
      ["datum_pokretanja", "Pokretanje postupka", rok + prethodni]
    ]);
    const stavke = grupe.flatMap(g => g.stavke);
    const prije = pogled.doObrana?"mentorstva":document.getElementById("opci-odabir")?.value;
    delete pogled.doObrana;
    const aktivno = stavke.some(([id]) => id === prije) ? prije : "nastava";
    const izbor = grupe.map(g => '<optgroup label="' + e(g.naziv) + '">' +
      g.stavke.map(([id,naziv]) => '<option value="' + e(id) + '"' + (id === aktivno ? ' selected' : '') + '>' + e(naziv) + '</option>').join("") + '</optgroup>').join("");
    const odjeljci = stavke.map(([id, , sadrzaj]) =>
      '<div class="stupac g16" data-opci-odjeljak="' + e(id) + '"' + (id === aktivno ? '' : ' hidden') + '>' + sadrzaj + '</div>').join("");
    return zaglavlje("Opći kriteriji · " + p.naziv, "Nastava i opći uvjeti", "") +
      '<div class="opci-unos stupac g24">' +
      '<label class="polje"><span role="status"></span><select id="opci-odabir" aria-label="Skoči na drugu stavku" autocomplete="off">' + izbor + '</select></label>' +
      odjeljci + '<div class="opci-izbor"><span class="tekst">Niste sigurni kojem uvjetu pripada isprava?</span>' +
      Z.opciDokaz.uvod() + '</div></div>' + Z.list.biljeske(predmet, "opci");
  }

  /* ---------- 6. Dopune i dopisi ---------- */
  function dopune() {
    var o = ocjena();
    return zaglavlje("Dopune", "Isprave i predaja", "Ako vam nedostaje isprava, odaberite je na popisu i pripremite zahtjev. Ako već imate sve što vam treba, nastavite na pregled.") +
      Z.dopisi.render(predmet, o, pravila);
  }

  /* ---------- 7. Izvješće ---------- */
  function prethodniPredmet(k) {
    return k.razlog === "Prije vraćanja izvornog predmeta" && k.predmet?.vlastiti;
  }
  function sacuvaneKopije(kop, naPocetku) {
    if (!kop.length) return "";
    const naslov = naPocetku ? '<summary>Sačuvane kopije</summary>' : '<h2>Sačuvane kopije</h2>';
    const opis = '<div class="stupac g16"><p class="tekst16">Preglednik čuva do ' + P.NAJVISE_KOPIJA + ' ranijih stanja predmeta. Vraćanje kopije zamjenjuje sadašnje izmjene, a sadašnje stanje pritom se i samo sačuva kao kopija.</p><div class="stavke">' + kop.map(function (k, i) {
      var mozeVratiti = !!k.predmet && (istiPredlozak(k) || !!citajPohranu(KLJUC + ":izvor:" + k.izvor_otisak));
      return '<article class="stavka"><span class="sifra" style="flex-basis:28px">' + znak(k.predmet ? "za_potvrdu" : "otvoreno", 14, k.predmet ? "Kopija" : "Nečitljiva kopija") + '</span><div class="opis"><h3>' + e(k.razlog) + '</h3><span class="tekst">' + e(M.hrDatum(String(k.vrijeme).slice(0, 10)) + " u " + sat(k.vrijeme)) + (k.predmet && !istiPredlozak(k) ? ". Spremljeno uz drugu inačicu datoteke predmeta" + (mozeVratiti ? ", pa se pri vraćanju izmjene prenose na sadašnju inačicu." : ". Može se samo preuzeti.") : ".") + '</span></div><div class="radnje">' + (mozeVratiti ? '<button type="button" class="gumb mali" data-a="vrati-kopiju" data-kad="' + e(k.vrijeme) + '" data-i="' + i + '">' + (istiPredlozak(k) ? "Vrati" : "Prenesi izmjene") + "</button>" : "") + '<button type="button" class="gumb mali" data-a="preuzmi-spremljenu-kopiju" data-i="' + i + '">Preuzmi</button></div></article>';
    }).join("") + "</div></div>";
    if (!naPocetku) return '<section class="stupac g16">' + naslov + opis + '</section>';
    return '<details class="po-pomoc" id="pocetak-kopije"' + (pogled.napomene.kopija ? " open" : "") + '>' +
      naslov + opis + '<p class="tekst" role="status" id="kopija-poruka">' + e(pogled.napomene.kopija || "") + '</p></details>';
  }
  function kopijeIzvjesca() {
    return (
      '<section class="stupac g16"><h2>Predmet i sigurnosne kopije</h2><p class="tekst16">Sigurnosna kopija u JSON-u čuva podatke bez isprava. Za kopiju s prilozima otvorite <a href="#arhiva">Arhivu</a>.</p><div class="gumbi">' + (IZ_MAPE ? '<button type="button" class="gumb" data-a="preuzmi-predmet">Preuzmi predmet</button>' : "") + '<button type="button" class="gumb" data-a="preuzmi-kopiju">Preuzmi sigurnosnu kopiju</button><label class="gumb" style="cursor:pointer">Učitaj sigurnosnu kopiju<input type="file" accept=".json,application/json" data-a="uvoz-kopije" class="vh"></label></div><p class="tekst" id="kopija-poruka" role="status">' + e(pogled.napomene.kopija || "") + "</p></section>" + sacuvaneKopije(kopije(), false) +
      '<section class="stupac g8"><h2>Paket za matični odbor</h2><p class="tekst16">U <a href="#dopune-obrazac">popisu za ustanovu</a> provjerite obrazac, odluke i numerirane dokaze. Arhiva aplikacije služi za čuvanje i prijenos predmeta. Službeni paket priprema ustanova.</p></section>');
  }

  /* Ista datoteka može biti povezana s ispravom i radom. U arhivu ulazi jednom. */
  function jedinstveniPrilozi(prilozi) {
    var datoteke = new Map();
    prilozi.forEach(function (x) {
      if (!datoteke.has(x.id)) datoteke.set(x.id, x);
    });
    return Array.from(datoteke.values());
  }

  function postavkeIzvjesca(o) {
    var p = o.odabrani, po = predmet.postupak, pr = predmet.pristupnik;
    const {ceka, ubrojeno, prije} = stanjeRadova(p);
    const podaci='Upisano radova: '+predmet.radovi.length+
      (p?' · U radnom zbroju: '+ubrojeno:'')+(prije?' · Ranije vrednovani: '+prije:'')+
      (ceka?' · Uvezeni radovi za provjeru · '+ceka:'')+' · Učitano datoteka: '+(D ? jedinstveniPrilozi(D.priloziPredmeta(predmet)).length : 0)+'.';
    var odabir = p ? '<div class="stupac g4"><span class="tekst">Odabrani postupak</span><span>' + e(p.naziv) + '</span></div>' : "";
    var podaciPuta = p ? '<details class="rl-detalji"><summary>Izvor kriterija i inačica predmeta</summary>' +
      '<p class="tekst16" id="izvjesce-put"><b>' + e(p.naziv) + ".</b> " + e(pravila.rezimi[p.rezim].naziv + ", " + pravila.rezimi[p.rezim].izvor) + " Predmet revizija " + e(predmet.revizija == null ? "bez oznake" : predmet.revizija) + " od " + M.hrDatum(predmet.stanje_na_dan) + "." + ' Isti postupak vrijedi za izvješće i dopise. ' + e(GRADNJA.tekst) + "</p>" + '</details>' : "";
    var nedostaje = pr.ime === "Ime i prezime" || !pr.ime || !pr.ustanova;
    var upozorenje = ' <a id="izvoz-podaci" href="' + (p ? '#pocetak-podaci' : '#izvjesce-podaci') + '"' + (nedostaje ? "" : " hidden") + '>Dopunite ime i ustanovu za naslovnicu.</a>';
    return '<section class="stupac g16" id="izvjesce-izvoz" tabindex="-1" aria-label="Preuzimanje nacrta">' +
      '<div class="stupac g8">' +
      '<p class="tekst16" id="izvoz-broj">'+podaci+upozorenje+'</p>'+
      (ceka && p?'<p class="tekst16">Nepotvrđeni radovi navode se u nacrtu bez bodova. <a href="#radovi" data-sk-uvjet="nacrt">Provjeri sljedeći rad</a></p>':'')+'</div>' +
      Z.izdavanje.izbor(predmet,o,pravila,odabir)+
      '<div id="up-upozorenja" role="status" data-rezim="'+e(p?.rezim||"")+'">'+Z.uputnice.poruke(predmet,p?.rezim)+'</div>'+
      povuceniOdlomci(p)+
      Z.izdavanje.gumbi(predmet,o)+Z.knjigaUI.prikaz(predmet,p?.rezim)+
      podaciPuta + '</section>';
  }

  function izvjesce() {
    var o = ocjena(), p = o.odabrani, rucno = !o.pravila_unesena;
    if (!p && !rucno) return bezPuta("Izvješće") + Z.dorade.prikaz(predmet,null) + kopijeIzvjesca();
    const stavke=Z.evidencija.pregled(predmet,o), dorade=Z.dorade.prikaz(predmet,stavke,p?.rezim);
    var naslov = rucno ? "Nacrt bez bodovanja" : "Nacrt izvješća";
    var uvod = rucno ? "Provjerite naslovnicu. Za ovaj odabir kriterije provjerava povjerenstvo." : "";
    var identitet = rucno ? '<div id="izvjesce-podaci" class="stupac g16">' + osnovniPodaci() +
      '<div class="dva">' + poljePristupnika("podrucje", "Znanstveno područje") + poljePristupnika("polje", "Polje") + '</div>' +
      '<label class="polje">Vrsta postupka i ciljno radno mjesto<input data-odbor="postupak" value="' + e(predmet.odbor?.postupak) + '"></label></div>' : "";
    var uvodniDio = zaglavlje("Izvješće", naslov, uvod) + identitet;
    var dopune = '<div class="gumbi"><a href="#izvjesce-isprave">Učitaj isprave</a><a href="#izvjesce-formulacije">Formulacije i tumačenja</a><a href="#izvjesce-tekst">Uredi tekst</a>' +
      '<a class="dr-veza" href="#izvjesce-dorade">Pregled povjerenstva<span id="dr-broj">'+(Z.dorade.broj(predmet)?" · "+Z.dorade.broj(predmet):"")+'</span></a>'+
      (p ? '<a href="#izvjesce-pregled">Sažetak predmeta</a>' : "") + Z.stol.gumb("izvoz","Provjera prije izvoza") + '</div>' +
      (korisnik && racun.ai ? '<div class="gumbi"><button type="button" class="gumb" data-pisanje-otvori>Pripremi odlomak uz AI</button></div><p class="tekst">Prije slanja usluzi OpenAI pregledajte i uredite izvadak. Odlomak se upisuje tek nakon vaše potvrde.</p>' : "");
    var pocetniDio = uvodniDio + (p ? biljeskePuta(p) : "") + postavkeIzvjesca(o) + dopune + (p ? Z.izdavanje.pregled(predmet,o,pravila) : "") +
      '<div id="izvjesce-otvoreno">' + Z.dopisi.otvoreno(predmet,o,stavke) + '</div>' + dorade + Z.list.render(predmet, rucno);
    if (rucno) return pocetniDio + kopijeIzvjesca();
    var otvoreno = p.uvjeti.filter(function (u) { return u.stanje !== "dokumentirano"; });
    return pocetniDio +
      pregledNacrta(o) +
      '<section class="stupac g16"><h2>Što u nacrtu još nije dokumentirano</h2>' + (otvoreno.length ? '<div class="stavke">' + otvoreno.map(function (u) {
        return '<article class="stavka"><span class="sifra" style="flex-basis:28px">' + znak(u.stanje, 14) + '</span><div class="opis"><h3>' + e(u.naziv) + '</h3><span class="tekst">Potrebno ' + e(u.potrebno) + ", ostvareno " + e(String(u.ostvareno || "bez podatka").replace(/\.\s*$/, "")) + ". " + e(u.napomena || "") + ' <span class="sitno">' + e(u.izvor) + "</span></span></div><div class=\"radnje\">" + dopunaTag(u.dopuna) + poveznicaUvjeta(u) + "</div></article>";
      }).join("") + "</div>" : '<p class="tekst16">Svi uvjeti na odabranom putu su dokumentirani.</p>') + "</section>" + kopijeIzvjesca();
  }

  /* ---------- 8. Kako radi ---------- */
  /* Vodič je dio sučelja. Njegovo otvaranje ne stvara predmet ni zapis u pohrani. */
  function koraciVodica(aktivan, rucno) {
    const pocetak = aktivan
      ? 'Na zaslonu <a href="#pocetak-podaci">Početak</a> unesite ime i ustanovu ili ih preuzmite s profila. Provjerite <a href="#pocetak-postupak">radno mjesto, polje i datume</a>.'
      : 'Na <a href="#pocetak">Početku</a> odaberite <b>Nastavi na unos</b>. Radno mjesto, polje i datum posljednjeg izbora možete dopuniti i poslije.';
    const koraci = [
      ["Početak", pocetak],
      ["Radovi", "Dodajte rad ručno ili uvezite popis iz CroRIS-a ili Google Scholara. Ako imate izvješće iz prošlog izbora, učitajte ga da izdvojite već vrednovane radove."],
      ["Doprinosi", rucno ? "Opišite recenzije, projekte i druge aktivnosti." : "Priložite dokaz i provjerite predloženi kriterij ili ručno odaberite kriterij za svoju aktivnost."],
      ["Nastava i opći uvjeti", "Odaberite temu i unesite podatke koje imate. Za drugačiju vrstu podataka odaberite drugu temu."],
      ["Dopune", "Ovdje možete pripremiti zahtjev za potvrdu koja vam nedostaje."],
      ["Pregled", rucno ? "Provjerite unesene podatke i rokove. Za ovaj odabir nema automatskog bodovanja." : "Provjerite radove, bodove i rokove. Poveznice uz uvjete vode do odgovarajućeg unosa."],
      ["Izvješće", (aktivan ? '<a href="#izvjesce-isprave">Priložite isprave</a>' : 'Priložite isprave') + " ako ih imate, provjerite podatke i preuzmite nacrt u Wordu. Za nastavak rada s prilozima sačuvajte ZIP."]
    ];
    return '<ol class="vodic-koraci">' + koraci.map(([naslov,opis]) =>
      '<li><h3>' + naslov + '</h3><p class="tekst16">' + opis + '</p></li>').join("") + '</ol>';
  }
  function kako() {
    const aktivan = !dobrodoslica && vlastitiPredmet();
    const rucno = aktivan && !ocjena().pravila_unesena;
    return zaglavlje("Kako radi", "Od unosa do pregleda", "Na dnu zaslona odaberite <b>Nastavi</b> za sljedeći korak ili <b>Natrag</b> za prethodni. Podatke koje nemate možete dopuniti poslije. Kretanjem kroz korake ništa ne potvrđujete ni predajete ustanovi.") +
      '<section class="stupac g16"><h2>' + (aktivan ? 'Rad na otvorenom predmetu' : 'Prvi koraci') + '</h2>' + koraciVodica(aktivan,rucno) + '</section>' +
      '<details class="po-pomoc"><summary>Kako prenijeti podatke s profila, iz rada ili prethodnog izvješća?</summary><div class="stupac g12">' +
      '<p class="tekst16"><b>Profil.</b> Na Početku odaberite <b>Unesi ručno</b> ili <b>Preuzmi s poveznice</b>. Zalijepite adresu svoje stranice na sveučilištu ili drugog javnog profila. Ako na stranici nema poveznice na CroRIS, možete je sami zalijepiti uz prijedloge. Provjerite podatke pa odaberite <b>Preuzmi označeno</b>. Ako se stranica ne može pročitati, zalijepite ime, ustanovu i poveznicu na CroRIS ako je imate.</p>' +
      '<p class="tekst16"><b>Prethodni izbor.</b> U odjeljku <b>Radovi → Prethodni izbor</b> odaberite <b>Učitaj izvješće</b>. Za skenirane stranice aplikacija prepoznaje tekst u pregledniku. Provjerite skupine prema izvorniku i označite prethodno vrednovane radove. Ako izvješće ne navodi bodove, polja ostavite prazna. Odaberite <b>Na potvrdu</b>, provjerite podudaranja i odaberite <b>Spremi popis</b>. Prijenos bodova potvrdite samo ako zbroj odgovara usvojenom izvješću.</p>' +
      '<p class="tekst16"><b>Procjena ranijih bodova.</b> Za već spremljene radove odaberite <b>Provjeri bodove</b>. Možete ispraviti skupinu, vrstu rada, broj autora, kvartil ili iznos. Ako kvartil nije poznat, prikazuje se donja procjena. Odaberite <b>Spremi procjenu</b> za nastavak poslije ili <b>Spremi i prenesi procjenu</b> za promjenu karijernog zbroja.</p>' +
      '<p class="tekst16"><b>Dodavanje radova.</b> Odaberite <b>Dodaj rad ručno</b> za pojedini rad. Nakon prvog unosa izvore ćete naći pod <b>Uvezi još radova</b>. Za Google Scholar učitajte CSV izvoz svojeg profila. Za Zotero ili drugu bibliografiju odaberite CSL JSON, BibTeX ili RIS. Za CroRIS odaberite <b>Dohvati radove</b>, označite radove pa odaberite <b>Dodaj u Radove</b>. Ako imate izvješće iz prošlog izbora, učitajte ga i provjerite podudaranja. Možete odabrati i <b>Nastavi bez izvješća</b>.</p>' +
      '<p class="tekst16"><b>Provjera radova.</b> Najprije odaberite skupinu u popisu. Za provjeru uvjeta bodovanja odaberite <b>Provjeri rad</b>. Ako vam nedostaje podatak, odaberite <b>Spremi kao nacrt</b>. Za članak a1 provjerite i kvartil. Označite <b>Ubroji u zbroj</b> pa odaberite <b>Potvrdi i spremi rad</b>. Za rad koji ne prijavljujete odaberite <b>Izdvoji</b> u popisu ili izravno u provjeri. Vratite ga iz popisa <b>Izvan vrednovanja</b>. Za brisanje pogrešnog unosa otvorite <b>Uredi zapis</b> i odaberite <b>Ukloni zapis</b>.</p>' +
      '<p class="tekst16"><b>Nakon provjere.</b> Ako rad nedostaje, odaberite <b>Dodaj rad ručno</b>. Kad završite, na dnu zaslona odaberite <b>Nastavi na doprinose</b>. Ranije bodove možete provjeriti poslije.</p>' +
      '<p class="tekst16"><b>Doprinosi.</b> Označite ispunjeni kriterij i odaberite <b>Dodaj dokaz</b>. Možete učitati više priloga. Za naknadni pregled odaberite <b>Provjeri</b> uz datoteku. Za A1 pregledajte i potvrdite označene obrane. Opis se sastavlja iz odabranih podataka.</p>' +
      '<p class="tekst16"><b>Nastava.</b> Odaberite <b>Dodaj potvrde o nastavi</b>. Ako su već spremljene, u <a href="#opci-nastava">izračunu normi</a> odaberite <b>Izračunaj iz priloga</b>. Provjerite kolegije, radne sate i broj radnih sati po godišnjoj normi. Spremite odabrane sate i razriješite ponovljene retke. Za upis izračuna odaberite <b>Pregledaj prijenos normi</b>. Uvjet potvrdite zasebno.</p>' +
      '<p class="tekst16"><b>Studentske ankete.</b> Na sljedeću stavku prijeđite gumbom <b>Sljedeća</b>. Odaberite <b>Dodaj anketu</b> ili <b>Provjeri</b> uz prilog. Usporedite ocjenu, kolegij i semestar s anketom. Ako niste sigurni, spremite prilog za kasnije. Zamjenu odaberite samo ako novim rezultatom želite promijeniti sažetak u predmetu.</p>' +
      '<p class="tekst16"><b>Rokovi.</b> Pregled prikazuje važne datume. Kad dobijete odluku o pokretanju postupka, upišite njezin datum za izračun roka za dokaze.</p></div></details>' +
      '<section class="stupac g8"><h2>Gdje priložiti isprave</h2><p class="tekst16">U Izvješću priložite bibliometrijsku potvrdu uz stavku 8, potvrdu o nastavi uz 11, studentske ankete uz 12, ispis iz CroRIS-a na dan pokretanja postupka uz 13, a cjelovite radove uz 16. Uz istu stavku možete dodati više datoteka.</p></section>' +
      '<section class="stupac g8"><h2>Što još treba provjeriti</h2>' +
      '<p class="tekst16">Na Početku otvorite <b>Radni odnos i raspored rada</b> za ugovoreni rok ili promjene udjela po jedinicama. U Dopunama, Pregledu i Izvješću otvorite <b>Otvorene stavke</b>. Tamo možete usporediti različite inačice isprava i prijeći na uvjet koji čeka provjeru.</p>' +
      '<p class="tekst16">U Doprinosima uz recenzije znanstvenih radova otvorite <b>Popis recenziranih radova</b>. Svakom radu dajte svoju oznaku bez povjerljivih podataka. Povežite ga s potvrdom uredništva iz stavke 15 ili s dokazom uz kriterij. Jedna potvrda može obuhvatiti više radova.</p>' +
      '<p class="tekst16">Za pojedinačnu ispravu odaberite <b>Pročitaj tekst</b>. Provjerite imena, datume i brojke prije prijenosa u nacrt. U odjeljku <a href="#dopune">Dopune</a> potražite izdavatelja potvrde i pripremite zahtjev.</p>' +
      (rucno ? '<p class="tekst16">Za vaše polje nema automatskog izračuna. Usporedite unesene podatke s kriterijima za svoje polje i ustanovu.</p>' :
      '<p class="tekst16">Automatsko bodovanje dostupno je za ekonomiju. Provjerite <a href="#radovi">Radove</a>, <a href="#doprinosi">Doprinose</a> te <a href="#opci">Nastavu i opće uvjete</a>. <a href="#pregled">Pregled</a> pokazuje što još nedostaje. U radni zbroj mogu ući podaci koji čekaju potvrdu.</p>') +
      (korisnik && racun.ai ? '<p class="tekst16">Za pomoć pri pisanju u Izvješću odaberite <b>Pripremi odlomak uz AI</b>. Prije slanja uklonite osobne podatke iz izvatka. Provjerite izvore i uredite tekst prije uvrštavanja u nacrt.</p>' : '') + '</section>' +
      '<section class="stupac g8"><h2>Kako nastaviti na drugom uređaju</h2><p class="tekst16">U izborniku <b>Arhiva</b> odaberite <b>Preuzmi cijeli predmet s prilozima</b>. Na novom uređaju odaberite <b>Nastavi na unos</b>. Polja možete ostaviti prazna. U izborniku otvorite <b>Arhiva</b> i odaberite <b>Učitaj predmet iz arhive</b>. ZIP vraća predmet s prilozima. JSON sadrži samo podatke.</p>' +
      '<p class="tekst16">Arhiva prikazuje vrijeme zadnjeg spremanja, provjeru priloga i povijest izmjena u ovom pregledniku. Prije zamjene popunjenog predmeta usporedite podatke i provjerite nedostaju li izvornici. Odabirom <b>Odustani</b> zadržavate otvoreni predmet.</p>' +
      (racun ? '<p class="tekst16">Za rad s računom prijavite se prije otvaranja predmeta. U odjeljku <b>Račun i kopija</b> možete spremiti i otvoriti kopiju na poslužitelju. Slanje kopije pokrećete sami.</p>' : '') + '</section>' +
      '<section class="stupac g16"><h2>Privatnost</h2><p class="tekst16">' + privatnostPodataka() + '</p></section>' +
      Z.propisi();
  }

  /* Učitane datoteke čuva modul datoteke.js, u pregledniku. Uz dokaz u predmetu stoji samo identifikator (prilog), naziv, vrsta i veličina. */
  var D = Z.datoteke;
  function vlastitiPredmet() { return predmet.vlastiti === true; }
  function imaSpremiste() { return !!(D && D.dostupno()); }
  function kljucPriloga(cilj, kljuc) { return "prilog:" + cilj + ":" + (kljuc == null ? "" : kljuc); }
  function napomenaPriloga(cilj, kljuc) { var t = pogled.napomene[kljucPriloga(cilj, kljuc)]; return t ? '<span class="tekst" role="status">' + e(t) + "</span>" : ""; }
  /* Gumb za učitavanje uz tvrdnju. cilj i kljuc kažu kamo dokaz ide: rad (oznaka), doprinos (redni broj), opci (ključ uvjeta), raniji, mentorstvo (redni broj). */
  function ucitajGumb(cilj, kljuc, tekst) {
    if (!imaSpremiste()) return '<span class="sitno">Ovaj preglednik ne dopušta spremanje datoteka. Dokaz upišite kao poveznicu.</span>';
    return '<label class="gumb mali ucitaj">' + e(tekst || "Učitaj PDF, DOCX, TXT ili fotografiju") + '<input type="file" class="vh" accept="' + D.PRIHVACA + '" multiple data-a="ucitaj-prilog" data-cilj="' + cilj + '" data-o="' + e(kljuc == null ? "" : kljuc) + '"></label>' +
      /* Na telefonu i tabletu drugi gumb otvara kameru, da se isprava može snimiti čim stigne. */
      (DODIR ? '<label class="gumb mali ucitaj">Fotografiraj<input type="file" class="vh" accept="image/*" capture="environment" data-a="fotografiraj-prilog" data-cilj="' + cilj + '" data-o="' + e(kljuc == null ? "" : kljuc) + '"></label>' : "");
  }
  function vezaPriloga(d) { return '<button type="button" class="veza-prilog" data-a="otvori-prilog" data-id="' + e(d.prilog) + '" data-n="' + e(d.naziv) + '" data-sha="' + e(d.sha256 || "") + '" title="Otvara učitanu datoteku">' + e(d.naziv) + "</button>"; }
  /* Popis dokaza uz tvrdnju. Učitana datoteka može se otvoriti i ukloniti. Dokaz iz datoteke predmeta ispisuje se kao i prije. */
  function popisPriloga(lista, cilj, kljuc) {
    if (!lista || !lista.length) return "";
    return '<ul class="prilozi">' + lista.map(function (d) {
      if (!d.prilog) return "<li>" + dokazi([d]) + "</li>";
      let provjera="";
      if (trenutni()!=="izvjesce" && /\.(pdf|docx|txt|png|jpe?g|webp)$/i.test(d.naziv)) {
        if (cilj==="doprinos") provjera=Z.dokazKriterija.gumb(predmet.doprinosi[+kljuc].oznaka,d);
        else if ((cilj==="opci" || cilj==="horizontalni") && ocjena().odabrani) provjera=Z.opciDokaz.gumb(kljuc,null,d);
        else if (cilj==="mentorstvo") provjera=Z.opciDokaz.gumb("mentorstvo",kljuc,d);
      }
      return "<li>" + vezaPriloga(d) + provjera + Z.formulacijeUI.gumb(d) + (trenutni()==="izvjesce"?Z.list.readButton(d,cilj):"") + '<span class="sitno">' + e(D ? D.velicinaTekst(d.velicina) : "") + '</span><button type="button" class="gumb mali" data-a="ukloni-prilog" data-cilj="' + cilj + '" data-o="' + e(kljuc == null ? "" : kljuc) + '" data-id="' + e(d.id || "") + '" aria-label="Ukloni dokaz ' + e(d.naziv) + '">Ukloni</button></li>';
    }).join("") + "</ul>";
  }
  /* Tvrdnja kojoj dokaz pripada. Popis dokaza nastaje pri prvom unosu. */
  function ciljDokaza(cilj, kljuc) {
    var t = null;
    if (cilj === "rad") t = rad(kljuc);
    else if (cilj === "evidencija") t = Z.evidencija.zapis(predmet, kljuc);
    else if (cilj === "odbor") t = Z.list.target(predmet,kljuc);
    else if (cilj === "doprinos") t = predmet.doprinosi[+kljuc];
    else if (cilj === "horizontalni") t = (predmet.horizontalni || []).find(x=>x.oznaka===kljuc);
    else if (cilj === "mentorstvo") t = (predmet.mentorstva || [])[+kljuc];
    else if (cilj === "raniji") t = predmet.raniji_bodovi;
    else if (cilj === "opci" && /^[a-z_]+$/.test(String(kljuc))) { predmet.opci_uvjeti[kljuc] = predmet.opci_uvjeti[kljuc] || { stanje: "otvoreno", vrijednost: "", napomena: "", dokazi: [] }; t = predmet.opci_uvjeti[kljuc]; }
    if (!t) return null;
    t.dokazi = t.dokazi || [];
    return t;
  }
  /* Datoteka se briše iz preglednika tek kad na nju ne pokazuje ni predmet ni ijedna sačuvana kopija, da se kopija može vratiti s prilozima. */
  function ocistiPrilog(id) {
    if (!iznova.aktivno() || !imaSpremiste() || !id) return;
    var uPredmetu = D.priloziPredmeta(predmet).some(function (x) { return x.id === id; });
    var uKopijama = kopije().some(function (k) { return k.predmet && D.priloziPredmeta(k.predmet).some(function (x) { return x.id === id; }); });
    if (!uPredmetu && !uKopijama) D.obrisi(id).catch(function () { /* datoteka ostaje, što ne šteti */ });
  }
  function ucitajPriloge(datoteke, cilj, kljuc) {
    const p = predmet;
    const noviIzvori=[];
    var poruke = [], dodano = 0, red = Promise.resolve();
    datoteke.forEach(function (f) {
      red = red.then(function () {
        var pr = D.provjeri(f.name, f.type, f.size);
        if (!pr.ok) { poruke.push(pr.poruka); return null; }
        return D.procitajDatoteku(f).then(async function (b) {
          var digest = await Z.citanje.sha(b);
          if (p !== predmet || !iznova.aktivno()) return null;
          var t = ciljDokaza(cilj, kljuc);
          if (!t || t.dokazi.some(x => x.sha256 === digest)) {
            poruke.push("Datoteka " + f.name + " već je priložena uz ovu stavku.");
            return null;
          }
          const isti = await D.zajednickiIzvor(D.priloziPredmeta(predmet), digest, Z.citanje.sha);
          if (isti) return {...isti,naziv:f.name,zajednicki:true};
          var z = await D.spremi(ID, f.name, D.vrsta(f.name, f.type), b);
          z.sha256 = digest;
          return z;
        }).then(function (z) {
          if (!z) return;
          var t = p === predmet && iznova.aktivno() ? ciljDokaza(cilj, kljuc) : null;
          if (!t) { if (!z.zajednicki) ocistiPrilog(z.id); return; }
          t.dokazi.push(Z.knjiga.novaVeza(predmet,cilj,kljuc,t,{ id: P.noviId(), naziv: z.naziv, prilog: z.id, sha256: z.sha256, vrsta: z.vrsta, velicina: z.velicina, dodano: danas }));
          noviIzvori.push(t.dokazi.at(-1));
          if (z.zajednicki) poruke.push("Datoteka " + z.naziv + " povezana je s postojećim izvornikom.");
          if (cilj === "odbor" && t.stanje !== "za_potvrdu") t.stanje = "za_potvrdu";
          if (cilj === "odbor" || cilj === "evidencija") {
            var ev = Z.evidencija.zapis(predmet, kljuc);
            if (ev) delete ev.stanje;
          }
          dodano += 1;
        }, function (err) { poruke.push("Datoteka " + f.name + " nije spremljena. " + (err && err.message ? err.message : "Pohrana preglednika možda je puna.")); });
      });
    });
    return red.then(function () {
      if (p !== predmet || !iznova.aktivno()) return;
      pogled.napomene[kljucPriloga(cilj, kljuc)] = (dodano ? "Učitano datoteka: " + dodano + ". Ostaju u ovom pregledniku. Stanje tvrdnje i dalje mijenjate sami. " : "") + poruke.join(" ");
      if (dodano) spremi();
      crtaj(true);
      if(dodano) Z.formulacijeUI.pripremi(predmet,noviIzvori);
      return noviIzvori[0]?.id;
    });
  }
  /* Kriterij iz popisa u pravilima, prema oznaci i režimu. */
  function noviDoprinos(kat,rezim) {
    return { uid: P.noviId(), rezim: rezim, oznaka: kat.kriterij.oznaka, skupina: kat.skupina, naziv: kat.kriterij.naziv, izvor: kat.kriterij.izvor, trazi_se: kat.kriterij.trazi, ostvareno: "", stanje: "za_potvrdu", ubrojen: true, nakon_izbora: false, dokazi: [], dodan_u_aplikaciji: true };
  }
  function izKataloga(rezimKljuc, oznaka) {
    var popis = (pravila.rezimi[rezimKljuc].doprinosi.popis) || {}, out = null;
    ["A", "B", "C"].forEach(function (s) { (popis[s] || []).forEach(function (k) { if (k.oznaka === oznaka) out = { kriterij: k, skupina: s }; }); });
    return out;
  }
  /* Dio retka posebnog kriterija: opis, razdoblje, dokazi i učitavanje. Kriterij dodan u aplikaciji može se uređivati i ukloniti. */
  function dokaziDoprinosa(d, i, rezim) {
    var uredivo = !!d.dodan_u_aplikaciji, izPopisa = rezim.doprinosi.iz_popisa && rezim.doprinosi.iz_popisa[d.oznaka];
    const polja = uredivo ? '<label class="polje">Kratak opis (neobvezno)<input type="text" data-a="doprinos-polje" data-i="'+i+'" data-k="ostvareno" value="'+e(d.ostvareno || "")+'" placeholder="Npr. uloga i razdoblje"></label>' : "";
    return (izPopisa ? '<span class="tekst">Priložite popis obrana i potvrdite prepoznate radove. Pojedine obrane možete urediti u <a href="#opci" data-do-obrana>Nastavi i općim uvjetima</a>.</span>' : "")+
      Z.dokazKriterija.prikaz(d,i) + popisPriloga(Z.dokazKriterija.ostali(d.dokazi||[]),"doprinos",i)+napomenaPriloga("doprinos",i)+polja+
      '<div class="dk-dalje"><button type="button" class="dk-natrag" data-dk-dalje>Sljedeći kriterij →</button>'+
      '<details><summary>Dodatne mogućnosti</summary><div class="gumbi">'+ucitajGumb("doprinos",i,"Priloži bez provjere")+
      (uredivo?'<button type="button" class="gumb mali" data-a="ukloni-doprinos" data-i="'+i+'">Ukloni kriterij</button>':"")+'</div></details></div>';
  }
  function katalogKriterija(p,rezim,nazivi,lista,zapis) {
    const popis=rezim.doprinosi.popis || {};
    const brojevi=lista.filter(d=>d.ubrojen).length;
    const filtri=[["svi","Svi"],["A","A"],["B","B"],["C","C"],["odabrani","Označeni ("+brojevi+")"]];
    function red(s,k,d) {
      const vrijedi=M.primjenjivostDoprinosa(k.oznaka,p,predmet.postupak);
      if(!vrijedi.primjenjivo && !d)return "";
      const i=d?predmet.doprinosi.indexOf(d):-1, kod=e(k.oznaka);
      const oznaka=d ? 'data-a="ubroji-doprinos" data-i="'+i+'"'+(d.ubrojen?' checked':'') : 'data-a="dodaj-doprinos" data-o="'+kod+'"';
      return '<li tabindex="-1" data-kod="'+kod+'"'+(d?' class="stavka" data-kriterij="'+kod+'"':"")+'>'+
        '<label class="dk-oznaka"><input type="checkbox" '+oznaka+(!vrijedi.primjenjivo && !d?.ubrojen?" disabled":"")+' aria-label="Ubroji doprinos '+kod+'"><span class="sifra">'+kod+'</span></label>'+
        '<div class="opis"><b>'+e(d?.naziv||k.naziv)+'</b><span class="sitno">'+e(d?.trazi_se||k.trazi)+' '+e(d?.izvor||k.izvor)+'</span>'+
        Z.nastava.doprinos(predmet,k.oznaka,p.rezim)+'</div>'+
        '<div class="dk-alati">'+Z.dokazKriterija.gumb(k.oznaka)+'</div>'+
        (p.recenzije?.oznaka===k.oznaka && (!d||lista.find(x=>x.oznaka===k.oznaka)===d)?Z.recenzije.prikaz(predmet,p,d,vezaPriloga):"")+
        (d?zapis(d):"")+'</li>';
    }
    const skupine=["A","B","C"].map(s=>{
      const dani=lista.filter(d=>d.skupina===s), kriteriji=popis[s]||[];
      const retci=kriteriji.map(k=>{
        const isti=dani.filter(d=>d.oznaka===k.oznaka);
        return isti.length?isti.map(d=>red(s,k,d)).join(""):red(s,k);
      }).join("")+dani.filter(d=>!kriteriji.some(k=>k.oznaka===d.oznaka)).map(d=>red(s,d,d)).join("");
      return '<div class="stupac g8" data-dk-skupina="'+s+'"><h3>'+nazivi[s]+'</h3><ul class="katalog">'+retci+'</ul></div>';
    }).join("");
    return '<section class="stupac g24" id="katalog" aria-labelledby="dk-odabir"><div class="stupac g8">'+
      '<h2 id="dk-odabir">Odaberite kriterije</h2><p class="tekst">Kvačicom prijavite kriterij za radni zbroj. Možete priložiti više dokaza. Nakon provjere odaberite „Dokumentirano”.</p>'+
      '<div class="dk-filter"><input type="search" aria-label="Pretražite po aktivnosti ili oznaci" id="dk-trazi" autocomplete="off" placeholder="Pretražite kriterije, npr. mentorstvo ili B4">'+
      '<div role="group" aria-label="Prikaži kriterije">'+filtri.map(([k,n])=>'<button type="button" data-dk-filter="'+k+'" aria-pressed="false">'+e(n)+'</button>').join("")+'</div></div>'+
      '<p id="dk-nema" role="status" hidden>Nema kriterija za taj odabir. <button type="button" class="dk-natrag" data-dk-svi>Prikaži sve</button></p></div>'+
      skupine+(rezim.doprinosi.popis_napomena?'<p class="sitno">'+e(rezim.doprinosi.popis_napomena)+'</p>':"")+'</section>';
  }
  function poveziKatalog(obnovi) {
    const div=document.getElementById("katalog");
    if(!div) return;
    if(!obnovi || !pogled.katalog) pogled.katalog={f:"svi",upit:""};
    const stanje=pogled.katalog, trazi=div.querySelector("#dk-trazi");
    const svi=Array.from(div.querySelectorAll("li[data-kod]"));
    trazi.value=stanje.upit;
    function osvjezi() {
      const upit=M.normNaziv(trazi.value).replace(/recenzij[a-z]*/g,"recenz");
      const kod=/^[abc]\s*\d+$/.test(upit)?upit.replace(/\s/g,""):"";
      stanje.upit=trazi.value;
      for(const b of div.querySelectorAll("[data-dk-filter]")) b.setAttribute("aria-pressed",String(stanje.f===b.dataset.dkFilter));
      for(const red of svi) {
        const sifra=red.dataset.kod.toLowerCase();
        const odgovara=kod?sifra===kod:(sifra+" "+M.normNaziv(red.querySelector(".opis b").textContent)).includes(upit);
        red.hidden=!odgovara || !(stanje.f==="svi" || red.dataset.kod.startsWith(stanje.f) || stanje.f==="odabrani" && red.querySelector(".dk-oznaka input").checked);
      }
      for(const g of div.querySelectorAll("[data-dk-skupina]")) g.hidden=!g.querySelector("li[data-kod]:not([hidden])");
      div.querySelector("#dk-nema").hidden=svi.some(red=>!red.hidden);
      for(const b of div.querySelectorAll("[data-dk-dalje]")) b.textContent=svi.at(-1)===b.closest("[data-kod]")?"Na početak popisa ↑":"Sljedeći kriterij →";
    }
    function prikaziSve(){ stanje.f="svi"; trazi.value=""; osvjezi(); }
    trazi.oninput=osvjezi;
    div.addEventListener("otkrij-kriterij",prikaziSve);
    div.onclick=ev=>{
      const b=ev.target.closest("button"); if(!b)return;
      if(b.hasAttribute("data-dk-filter")) {stanje.f=b.dataset.dkFilter; trazi.value=""; osvjezi();}
      if(b.hasAttribute("data-dk-svi")) {prikaziSve(); trazi.focus();}
      if(b.hasAttribute("data-dk-dalje")) {
        const red=svi[svi.indexOf(b.closest("[data-kod]"))+1];
        if(!red || red.hidden)prikaziSve();
        const cilj=red?.querySelector(".dk-oznaka input")||trazi;
        cilj.focus({preventScroll:true}); (red||trazi).scrollIntoView({block:"center"});
      }
    };
    osvjezi();
  }
  function dokazUvjeta(kljuc, s, cilj="opci") {
    const ostalo=Z.dokazKriterija.ostali(s.dokazi || []);
    return Z.dokazKriterija.prikaz(s,kljuc,cilj) + popisPriloga(ostalo,cilj,kljuc) +
      '<div class="gumbi">' + Z.opciDokaz.gumb(kljuc) + (cilj==="opci" ? ucitajGumb(cilj,kljuc,"Priloži bez provjere") : "") +
      '</div>' + napomenaPriloga(cilj,kljuc);
  }
  function opciUnos(kljuc, s) {
    const anketa=kljuc==="anketa";
    const atributi='data-a="opci-polje" data-k="' + kljuc + '" data-p="vrijednost"';
    const polje=!vlastitiPredmet() ? "" : '<label class="polje">' + (anketa ?
      'Sažetak vrednovanja za izvješće<textarea rows="3" '+atributi+' placeholder="Npr. Statistika, ljetni semestar 2025./26., ocjena 4,5">'+e(s.vrijednost||"")+'</textarea>' :
      'Podatak, npr. datum, broj ili ocjena<input type="text" '+atributi+' value="'+e(s.vrijednost||"")+'" placeholder="nije uneseno">')+'</label>';
    const dokazi=dokazUvjeta(kljuc,s);
    return anketa ? '<p class="tekst">Priložite anketu. Uz spremljeni prilog odaberite „Provjeri” za prijedlog ocjene, kolegija i semestra. Sažetak možete dopuniti i poslije.</p>'+dokazi+polje : polje+dokazi;
  }
  var VRSTE_OBRANE = [["završni rad", "Završni rad"], ["diplomski rad", "Diplomski rad"], ["specijalistički rad", "Specijalistički rad"], ["doktorski rad", "Doktorski rad"]];
  /* Obrane upisane u aplikaciji uređuju se ovdje. Tablica iznad pokazuje sve obrane i razdoblje kojem pripadaju. */
  function prikaziObranu(red) {
    for (const obrazac of document.querySelectorAll("#mentorstva .red-mentorstva")) obrazac.hidden = obrazac !== red;
  }
  function urediMentorstva() {
    var lista = predmet.mentorstva || [];
    const aktivna = document.querySelector("#mentorstva .red-mentorstva:not([hidden])")?.dataset.uvjet;
    var redovi = lista.map(function (m, i) {
      if (!m.dodan_u_aplikaciji) return "";
      function polje(naziv, k, tip) {
        var oznake = 'data-a="mentorstvo-polje" data-i="' + i + '" data-k="' + k + '"';
        return '<label class="polje">' + naziv + (tip === "date" ? poljeDatuma(oznake, m[k]) : '<input type="' + (tip || "text") + '" ' + oznake + ' value="' + e(m[k] == null ? "" : m[k]) + '">') + "</label>";
      }
      return '<div class="red-mentorstva" tabindex="-1" data-uvjet="mentorstvo-' + i + '"' + (aktivna === "mentorstvo-" + i ? "" : " hidden") + '>' +
        polje("Student", "student") + polje("Naslov rada", "naslov") + '<label class="polje">Vrsta' + izbornik("mentorstvo-polje", m.vrsta || "diplomski rad", VRSTE_OBRANE, 'data-i="' + i + '" data-k="vrsta"').replace('class="mali"', "") + "</label>" + polje("Datum obrane", "datum", "date") + polje("Ustanova", "ustanova") +
        '<label class="polje">Uloga' + izbornik("mentorstvo-polje", m.uloga || "mentor", [["mentor", "Mentor"], ["komentor", "Komentor"]], 'data-i="' + i + '" data-k="uloga"').replace('class="mali"', "") + '</label><div class="gumbi" style="align-items:flex-end">' +
        '<button type="button" class="gumb mali puni" data-a="zatvori-mentorstvo" data-i="' + i + '">Gotovo</button>' + Z.opciDokaz.gumb("mentorstvo",i) + ucitajGumb("mentorstvo", i, "Priloži bez provjere") + '<button type="button" class="gumb mali" data-a="ukloni-mentorstvo" data-i="' + i + '">Ukloni</button></div>' + Z.dokazKriterija.prikaz(m,i,"mentorstvo") + popisPriloga(Z.dokazKriterija.ostali(m.dokazi||[]), "mentorstvo", i) + napomenaPriloga("mentorstvo", i) + "</div>";
    }).join("");
    return '<section class="stupac g16" id="mentorstva" tabindex="-1">' + (pogled.napomene.priloziObrana?'<p role="status">'+e(pogled.napomene.priloziObrana)+' <a href="#doprinosi" data-do-a1>Otvori A1</a></p>':"") + (lista.length ? "" : '<h2>Obranjeni radovi pod mentorstvom</h2><p class="tekst16">Popis je prazan. Kriterij mentorstva broji se iz ovog popisa, prema datumu obrane.</p>') +
      '<div class="gumbi">' + Z.opciDokaz.gumb("mentorstvo") + '<button type="button" class="gumb mali" data-a="dodaj-mentorstvo">Dodaj obranu</button></div>' + redovi + '</section>';
  }

  /* ---------- Ulaz: brza provjera, što nedostaje, rokovi za kalendar, polja bez pravila ---------- */
  var DODIR = (function () { try { return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches); } catch (err) { return false; } })();
  function veliko(t) { t = String(t == null ? "" : t); return t.charAt(0).toUpperCase() + t.slice(1); }
  function zapisPolja(podrucje, polje) { return REG.polja().filter(function (x) { return x.podrucje === podrucje && x.sifra === (polje || ""); })[0] || null; }
  function slugPolja(naziv) { return M.normNaziv(naziv).replace(/\s+/g, "-"); }
  /* Stranica s kriterijima za polje (alati/objasnjenje.js). Poveznica postoji samo za polje s unesenim pravilima. */
  function vezaPropisa() {
    const mapa = String(POSTAVKE.kriteriji_url || "");
    return /^[a-z0-9_./-]+\/$/i.test(mapa) ?
      '<a href="' + e(mapa + "index.html#propisi") + '" target="_blank" rel="noopener noreferrer">Propisi</a>' :
      '<a href="#kako-propisi">Propisi</a>';
  }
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
  function poveznicaUvjeta(u) {
    const z=ZASLON_PODRUCJA[u.podrucje]||ZASLON_PODRUCJA.opci;
    return '<a class="gumb mali" href="'+z[0]+'" data-sk-uvjet="'+e(u.kljuc)+'">'+z[1]+'</a>';
  }
  function nedostajeHtml(p) {
    if (!p) return "";
    var n = M.stoNedostaje(p);
    function redak(u, st) {
      return '<article class="stavka"><span class="sifra" style="flex-basis:28px">' + znak(st, 14) + '</span><div class="opis"><h3>' + e(u.naziv) + '</h3><span class="tekst">Potrebno ' + e(u.potrebno) + ", ostvareno " + e(String(u.ostvareno || "bez podatka").replace(/\.\s*$/, "")) + ". " + e(u.napomena) + ' <span class="sitno">' + e(u.izvor) + '</span></span></div><div class="radnje">' + dopunaTag(u.dopuna) + poveznicaUvjeta(u) + "</div></article>";
    }
    var brojevi = "Otvoreno " + n.otvoreno.length + ", za potvrdu " + n.za_potvrdu.length + ", dokumentirano " + n.dokumentirano + " od " + n.ukupno + ".";
    var uvod, popis = "";
    if (n.otvoreno.length) {
      uvod = brojevi;
      popis = '<div class="stavke">' + n.otvoreno.map(function (u) { return redak(u, "otvoreno"); }).join("") + "</div>";
    } else if (n.za_potvrdu.length) {
      uvod = "Priložite isprave za potvrdu ovih uvjeta. " + brojevi;
      popis = '<div class="stavke">' + n.za_potvrdu.map(function (u) { return redak(u, "za_potvrdu"); }).join("") + "</div>";
    } else uvod = "Svi uvjeti imaju priložene dokaze.";
    var dalje = n.ispunjeno ? '<div class="gumbi"><a class="gumb puni" href="#izvjesce">Izradi nacrt izvješća</a></div>' : "";
    return '<section class="stupac g16" id="nedostaje"><div class="stupac g8"><h2>' + (n.otvoreno.length ? "Što još nedostaje" : "Uvjeti su ispunjeni") + '</h2><p class="tekst16">' + e(uvod) + "</p></div>" + popis + dalje + "</section>";
  }

  /* Prvi unos ostaje u ovoj kartici do nastavka. I djelomični odgovori su korisni. */
  const MJESTA_BRZE = [["nema", "Bez prethodnog izbora"], ["docent", "Docent"], ["izvanredni", "Izvanredni profesor"], ["redoviti", "Redoviti profesor"], ["trajni", "Redoviti profesor u trajnom izboru"]];
  function brza() {
    return pogled.brza || (pogled.brza = { sadasnje: "", polje: "", datum: "" });
  }
  function odgovoriBrze() {
    const b = brza(), [podrucje, polje] = b.polje.split("|");
    return { sadasnje: b.sadasnje, podrucje, polje: polje || "",
      rezim: b.rezim || "redovni",
      vrsta: b.sadasnje === "nema" ? "natjecaj" : (b.vrsta || "izbor"),
      datum_posljednjeg_izbora: !b.sadasnje || b.sadasnje === "nema" ? null : b.datum || null };
  }
  function pravilaBrze() { return REG.zaPolje(odgovoriBrze().polje) || REG.zadana; }
  function brzaProvjeraHtml() {
    const b = brza(), od = odgovoriBrze(), pr = pravilaBrze(), prvi = b.sadasnje === "nema";
    const res = M.brzaProvjera(od, pr, danas), r = res.rokovi, z = zapisPolja(od.podrucje, od.polje);
    const bezDatuma = prvi || !od.sadasnje;
    const neispravan = !bezDatuma && !!pogled.greske["brza:datum"];
    const izborMjesta = '<select data-a="brza" data-k="sadasnje"><option value="">Odaberite radno mjesto</option>' +
      MJESTA_BRZE.map(([k,n]) => '<option value="' + k + '"' + (k === b.sadasnje ? " selected" : "") + ">" + e(n) + "</option>").join("") + "</select>";
    const izborPolja = '<select data-a="brza" data-k="polje"><option value="">Odaberite područje ili polje</option>' +
      REG.katalog.map(pod => {
        if (!pod.polja?.length) return '<option value="' + pod.sifra + '|"' + (b.polje === pod.sifra + "|" ? " selected" : "") + '>' + e(pod.naziv) + '</option>';
        return '<optgroup label="' + e(pod.naziv) + '">' + pod.polja.map(x => {
          const v = pod.sifra + "|" + x.sifra;
          return '<option value="' + e(v) + '"' + (v === b.polje ? " selected" : "") + ">" + e(x.naziv) + "</option>";
        }).join("") + "</optgroup>";
      }).join("") + "</select>";
    const postupci = {izbor:"Napredovanje",reizbor:"Reizbor",natjecaj:"Natječaj"};
    const odabir = res.pravila_unesena ? '<label class="polje">Postupak<select data-a="brza" data-k="vrsta"' +
      (prvi ? " disabled" : "") + '>' + [...new Set(res.putovi.map(x=>x.vrsta))].map(k=>
        '<option value="' + k + '"' + (k === od.vrsta ? " selected" : "") + '>' + postupci[k] + '</option>').join("") + '</select></label>' : "";
    const zaPostupak = res.putovi.filter(p => p.vrsta === od.vrsta);
    const izborKriterija = zaPostupak.length > 1 ?
      '<label class="polje">Kriteriji<select data-a="brza" data-k="rezim">' +
      zaPostupak.map(p => '<option value="' + e(p.rezim) + '"' + (od.rezim === p.rezim ? ' selected' : '') + '>' +
        e(pr.rezimi[p.rezim].naziv) + '</option>').join("") + '</select></label>' : "";
    const rokovi = (prvi ? '<p class="tekst">Prvi izbor · Javni natječaj za radno mjesto docenta</p>' : '') +
      (r.izbor && !neispravan ? rasporedRokova(r,res.postupak,pr,true) : "");
    const cilj = pr.razine[od.vrsta === "reizbor" ? od.sadasnje : res.postupak.ciljno];
    let uvjeti = "";
    if (z && !z.uneseno) {
      uvjeti = '<div class="ulaz-napomena"><p class="tekst16">Pravila za automatsko bodovanje još nisu unesena za ovaj odabir. Možete pratiti radove, doprinose i rokove.</p>' + vezaObavijesti() + '</div>';
    } else if (res.pravila_unesena) {
      uvjeti = '<div class="stupac g8"><h3>Što propis traži za radno mjesto ' + e(cilj.naziv_genitiv) + '</h3><p class="tekst">Bodovi su ispisani kao ukupan broj, a u zagradi po skupinama a1, a2 i a3. ' + (zaPostupak.length > 1 ? "Odabir možete promijeniti na Početku." : "") + '</p></div><div class="dva" style="gap:32px 48px;align-items:start">' + zaPostupak.map(function (p) {
        return '<div class="stupac g12" style="min-width:0"><div class="stupac g4"><h3>' + e(pr.rezimi[p.rezim].naziv) + '</h3><span class="sitno">' + e(p.izvor) + '</span></div><dl class="popis">' + p.uvjeti.map(function (u) {
          return '<div><dt class="oznaka">' + e(u.naziv) + "</dt><dd>" + e(u.potrebno) + '</dd><dd class="sitno">' + e(u.izvor) + "</dd></div>";
        }).join("") + "</dl>" + "</div>";
      }).join("") + "</div>";
    }
    const kriteriji = res.pravila_unesena ? '<details class="po-pomoc"><summary>Uvjeti za radno mjesto ' +
      e(cilj.naziv_genitiv) + '</summary><div class="stupac g16">' + uvjeti +
      '<div>' + vezaKriterija(z, "Svi kriteriji za polje " + z.naziv.toLowerCase()) + '</div>' + Z.propisi() + '</div></details>' : uvjeti;
    return '<section id="brza" aria-labelledby="pocetak-brza"><div class="ulaz-obrazac" id="dobrodoslica-korak">' +
      '<div><h2 id="pocetak-brza" tabindex="-1">Početni podaci</h2><p class="tekst16">Sve podatke možete dopuniti i poslije.</p></div>' +
      '<label class="polje">Područje ili polje' + izborPolja + '</label>' +
      '<label class="polje">Sadašnje radno mjesto' + izborMjesta + '</label>' +
      datumIzbora("brza",bezDatuma?"":b.datum,bezDatuma) +
      (izborKriterija ? '<div class="ulaz-postupak">' + odabir + izborKriterija + '</div>' : odabir) +
      '<button class="gumb puni" type="button" data-a="novi-predmet"' + (neispravan ? ' disabled' : '') +
      '>Nastavi na unos<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 12h17m-7-7 7 7-7 7"/></svg></button>' +
      '<p class="tekst" role="status" id="pocetak-poruka">' + e(pogled.napomene.pristupnik || "") + '</p></div>' +
      '<div id="brza-ishod" class="stupac g24">' + rokovi + kriteriji + '</div></section>';
  }
  /* Prazan predmet za vlastiti unos, sam ili s odgovorima brze provjere. Sadašnje stanje prvo se čuva među kopijama.
     Ako se ne može sačuvati, ništa se ne mijenja. */
  function zapocniPredmet(od) {
    /* Obavijest o promjeni pohrane može kasniti iza klika u drugoj kartici. */
    var zapis = procitajPohranu();
    if (zapis.stanje === "u_redu" && (dobrodoslica || !P.jednako(zapis.omotnica.predmet, baza))) {
      preuzmiIzPohrane();
      if (trenutni()==="arhiva") location.hash="#pocetak";
      return;
    }
    if (vlastitiPredmet() && !dobrodoslica && !window.confirm("Isprazniti predmet? Sadašnje stanje sačuvat će se među kopijama.")) return;
    var prazan = prazanPredmet(od);
    var nedostaciPraznog = provjeri(prazan);
    if (!nedostaciPraznog.length) nedostaciPraznog = probniPrikaz(prazan);
    const poruka = trenutni() === "arhiva" ? "arhiva" : "pristupnik";
    if (nedostaciPraznog.length) { pogled.napomene[poruka] = "Prazan predmet nije se mogao složiti. " + nedostaciPraznog[0] + " Predmet nije promijenjen."; crtaj(true); return; }
    if (brojIzmjena() > 0 && !sacuvajKopiju("Prije započinjanja vlastitog predmeta", P.kopija(predmet), OTISAK)) { pogled.napomene[poruka] = "Sadašnje stanje nije se moglo sačuvati, jer je pohrana preglednika puna ili nedostupna. Najprije preuzmite sigurnosnu kopiju. Predmet nije promijenjen."; crtaj(true); return; }
    P.dopuniIdentitete(prazan);
    predmet = prazan; pogled.odgovori = null; pogled.uredi_rad = null; pogled.greske = {}; pogled.napomene = {}; pogled.brza = null;
    osigurajPut();
    var prazanSpremljen = spremi("novi");
    pogled.napomene.pristupnik = prazanSpremljen || !pohrana.radi ? "" : "Promjena se nije mogla upisati u preglednik, pa vrijedi samo dok je kartica otvorena.";
    const cilj = "#pocetak";
    if (location.hash===cilj) crtaj(false,true);
    else location.hash=cilj;
  }
  /* Pregled nacrta izvješća na zaslonu: početak dokumenta i popis odjeljaka, složeni istim kodom koji slaže Word. */
  function pregledNacrta(o) {
    if (!Z.izvjesce || !Z.izvjesce.pregled || !window.docx || !o.odabrani) return "";
    var pg; try { pg = Z.izvjesce.pregled(predmet, o, pravila, { izmjena: vlastitiPredmet() ? 0 : brojIzmjena(), otisak: OTISAK, danas: danas }); } catch (err) { return ""; }
    return '<section class="stupac g16" id="pregled-nacrta" tabindex="-1"><div class="stupac g8"><h2>Sažetak predmeta</h2><p class="tekst16">Ovdje je sadržaj zasebnog sažetka. Za pregled svih odjeljaka i tablica otvorite <a href="#izvjesce-izvoz">Pregled nacrta</a> pri vrhu stranice.</p></div>' +
      '<div class="nacrt"><span class="oznaka">Izvješće stručnog povjerenstva · nacrt</span><h3 class="nacrt-naslov">' + e(pg.naslov) + '</h3><p class="tekst16">' + e(pg.pristupnik + " · " + pg.kriteriji) + '</p>' +
      '<span class="oznaka">Podaci o predmetu</span><dl class="popis">' + pg.podaci.map(function (x) { return '<div><dt class="oznaka">' + e(x[0]) + '</dt><dd class="serif">' + e(x[1]) + "</dd></div>"; }).join("") + "</dl>" +
      '<span class="oznaka">Sažeti prikaz sadržaja</span><ol class="kazalo">' + pg.kazalo.map(function (k) { return '<li class="' + (k.razina === 1 ? "glavni" : "podnaslov") + '">' + e(k.naslov) + "</li>"; }).join("") + "</ol><div class=\"gumbi\"><button type=\"button\" class=\"gumb mali\" data-a=\"kratki-nacrt\">Preuzmi sažeti prikaz u Wordu</button></div></div></section>";
  }
  Z.crosbi?.povezi({
    predmet:()=>predmet,
    dodaj(polja,tudji) {
      const r=procitajPohranu(), sada=r.stanje==="u_redu"?r.omotnica.predmet:r.stanje==="nema"?izvorniPredmet():null;
      if(!sada || !P.jednako(sada,baza))return "Predmet se promijenio. Ponovno otvorite uvoz.";
      const prije=predmet.radovi.length, stari=predmet.tudji_radovi;
      if(tudji!==undefined){
        if(!Z.crosbi.valjaniTudji(tudji))return "Provjerite popis pogrešno pripisanih radova.";
        if(tudji.length)predmet.tudji_radovi=tudji;
        else delete predmet.tudji_radovi;
      }
      for (const polje of polja) {
        const r=Z.bibliografija.record(polje,novaOznaka(),P.noviId());
        r.casopis_kljuc=kljucCasopisa(r.casopis,r);
        r.razlog_iskljucenja="Uvezeni rad čeka provjeru podataka.";
        predmet.radovi.push(r);
      }
      const greske=provjeri(predmet);
      if (greske.length || !spremi()) {
        predmet.radovi.splice(prije);
        if(stari)predmet.tudji_radovi=stari;else delete predmet.tudji_radovi;
        return greske.length?"Uvoz nije spremljen. "+greske[0]:pohrana.poruka;
      }
      if(polja.length)prikaziRad();
      return "";
    },
    osvjezi(ishod) {
      const izvori=document.getElementById("cb-dodatno");
      if (izvori) izvori.open=false;
      document.getElementById("cb-google")?.removeAttribute("open");
      document.getElementById("cb-bibliografija")?.removeAttribute("open");
      crtaj(true);
      const poruka=document.getElementById("rad-uvoz-ishod");
      if (poruka) poruka.textContent=ishod;
      Z.sljedeci.prikaziKorak();
    }
  });
  /* Novi i postojeći zapis prolaze isti pregled prije upisa. Uvoz ne daje bodove. */
  Z.radUvoz?.bind({
    get: () => predmet, skupine:OPCIJE_SKUPINE,
    spremiProvjeru(r,info){
      const stanje=procitajPohranu();
      if(!predmet.radovi.includes(r)||stanje.stanje!=="u_redu"||!P.jednako(stanje.omotnica.predmet,baza))
        return "Predmet se promijenio. Ponovite provjeru.";
      const prije=r.crossref_provjera;
      r.crossref_provjera=info;
      if(!spremi("Provjera obavijesti uz DOI")){
        if(prije===undefined)delete r.crossref_provjera;else r.crossref_provjera=prije;
        return pohrana.poruka;
      }
      return "";
    },
    rezim:()=>pravila.rezimi[ocjena().odabrani?.rezim],
    vrste: OPCIJE_VRSTE, statusi: OPCIJE_OBJAVE,
    izdvoji(r,nacrt,odabir) {
      if (!r?.crosbi?.ceka || !predmet.radovi.includes(r) || M.izvanVrednovanja(r)) return false;
      return promijeniObuhvat(r,true,nacrt,odabir);
    },
    spremiNacrt(r,polja,odabir) {
      if (!r?.crosbi?.ceka || !predmet.radovi.includes(r)) return false;
      const prije=r.crosbi, ubrojen=r.ubrojen;
      r.crosbi={...prije,nacrt:polja};
      if(odabir!==undefined) r.crosbi.odabir=odabir;
      r.ubrojen=false;
      if(!spremi()) {
        r.crosbi=prije;
        r.ubrojen=ubrojen;
        return false;
      }
      crtaj(true);
      Z.sljedeci.prikaziKorak();
      return true;
    },
    potvrdi(polja, r, izvor) {
      const novi = !r, izCrosbi=!!r?.crosbi?.ceka;
      if (novi) document.getElementById("cb-dodatno")?.removeAttribute("open");
      if (novi) {
        r = Z.bibliografija.record(polja, novaOznaka(), P.noviId());
        r.razlog_iskljucenja = "";
        predmet.radovi.push(r);
      } else {
        const promjenaNaslova = r.naslov !== polja.naslov;
        Object.assign(r, polja);
        if (izCrosbi) {
          r.crosbi.ceka=false;
          delete r.crosbi.odabir;
          delete r.crosbi.nacrt;
          r.razlog_iskljucenja=r.vrsta==="ostalo"?"Zapis izvan bodovanja.":"";
        }
        if (promjenaNaslova) r.kratki_naslov = r.naslov.slice(0,90);
        delete r.kvartil_procjena;
      }
      r.casopis_kljuc = kljucCasopisa(r.casopis, r);
      if (novi || (izCrosbi && !pogled.samoProvjera)) prikaziRad(r);
      pogled.uredi_rad = izCrosbi ? null : r.oznaka;
      const automatski = !!ocjena().odabrani;
      napomenaRada(r, "uvoz", (izvor === "Crossref" ? "Preuzeto iz registra Crossref." : "Podaci su uneseni.") +
        (automatski && !r.skupina ? " Provjerite podatke, a skupinu i kvartil odredite sami u popisu radova." : ""));
      spremi();
      crtaj(true);
      const uredjivac = document.getElementById("uredjivac");
      if(izCrosbi && pogled.samoProvjera) {
        const sljedeci=document.querySelector("#radovi-popis [data-provjera]:not([hidden]) .cb-potvrdi");
        if(sljedeci) {
          sljedeci.scrollIntoView({block:"center"});
          sljedeci.focus({preventScroll:true});
          return;
        }
      }
      if(izCrosbi && document.querySelector("#sljedeci:not([hidden])")) return Z.sljedeci.prikaziKorak();
      const izbor = (novi || izCrosbi) && automatski && document.querySelector('select[data-a="skupina-rada"][data-o="'+r.oznaka+'"]');
      const cilj = izbor || uredjivac;
      if (cilj) {
        cilj.scrollIntoView({block:izbor?"center":"start"});
        (izbor || uredjivac.querySelector("input"))?.focus({preventScroll:true});
      }
    }
  });

  /* ---------- 0. Početak ---------- */
  function privatnostPodataka() {
    return "Predmet se sprema u ovaj preglednik. Za dohvat profila šalje se javna poveznica, za dohvat radova iz CroRIS-a javne oznake osobe i radova, za metapodatke Hrčka broj članka, a za provjeru u registru Crossref DOI. " +
      (racun ? "Nakon prijave možete poslati cijeli ZIP na poslužitelj. Odjava ne briše podatke u pregledniku. " : "") +
      (racun?.ai ? "Za nacrt uz AI odabrani odjeljak, polje, naslov i pregledani tekst nakon potvrde šalju se putem poslužitelja usluzi OpenAI. " : "") +
      "Na dijeljenom računalu koristite privatan prozor i preuzmite arhivu prije zatvaranja. Arhiva nije šifrirana.";
  }
  /* Odlazak iz polja može biti početak klika na poveznicu za učitavanje.
     Promijeni samo sažetak kako bi gumb, fokus i otvoreni pregled isprava ostali na mjestu. */
  function spremiPristupnika() {
    var prije = predmet, podaci = document.getElementById("pocetak-poruka");
    if (!spremi() || prije !== predmet || !podaci) { nacrtajUskoro(); return; }
    var p = predmet.pristupnik, ime = p.ime === "Ime i prezime" ? "Moji podaci" : p.ime;
    var status = document.querySelector(".nav-status"), naziv = document.querySelector(".nav-predmet b");
    if (status) status.textContent = statusPohrane();
    if (naziv) naziv.textContent = ime;
    if (trenutni() === "pocetak") document.getElementById("naslov").textContent = ime;
    var upozorenje = document.getElementById("izvoz-podaci");
    if (upozorenje) upozorenje.hidden = !!(p.ime && p.ime !== "Ime i prezime" && p.ustanova);
    var uputa = document.getElementById("analiza-ime");
    if (uputa) uputa.hidden = !!(p.ime && p.ime !== "Ime i prezime");
    podaci.textContent = "";
  }

  // Crtež prati mrežu od tri kvadrata. Služi samo kao ukras.
  function grafikaUlaza() {
    const lukovi=Array.from({length:11},(_,i)=>{
      const r=40+i*16;
      return "M"+(600-r)+" 200a"+r+" "+r+" 0 0 1 "+r+" -"+r;
    }).join("");
    return '<svg class="ulaz-grafika" aria-hidden="true" focusable="false" viewBox="0 0 600 200" fill="none">' +
      '<path d="M0 200V100a100 100 0 0 1 200 0v100h-50V100a50 50 0 0 0-100 0v100Z" fill="var(--plava)"/>' +
      '<circle cx="244" cy="44" r="44" fill="var(--cinober)"/>' +
      '<path d="M200 200v-40h40v-40h40V80h40V40h40V0h40v200Z" fill="currentColor"/>' +
      '<path d="M400 0a200 200 0 0 1 200 200H400Z" fill="var(--zuta)"/>' +
      '<path d="'+lukovi+'" stroke="currentColor" stroke-width="2.4"/>' +
      '</svg>';
  }
  function pocetak() {
    var p = predmet.pristupnik, po = predmet.postupak;
    var poruka = '<p class="tekst" role="status" id="pocetak-poruka">' + e(pogled.napomene.pristupnik || "") + "</p>";
    const kop = kopije();
    if (dobrodoslica) {
      return '<div class="ulaz-sadrzaj"><div class="ulaz-uvod"><header>' +
        '<h1 id="naslov" tabindex="-1">Pratite svoje napredovanje</h1>' +
        '<p class="uvod">Unesite radove, nastavu i doprinose. Pratite bodove i rokove za sljedeći izbor.</p></header>' +
        grafikaUlaza() + '</div>' + brzaProvjeraHtml() + '</div>' +
        '<ul class="ulaz-popis">' +
        '<li><h3>Radovi i doprinosi</h3><p>Dodajte rad ručno ili uvezite popis iz CroRIS-a ili Google Scholara. Zabilježite nastavu, mentorstva i druge aktivnosti.</p></li>' +
        '<li><h3>Bodovi</h3><p>Za polja s dostupnim pravilima vidjet ćete koliko vam bodova donosi svaki rad i koliko vam još nedostaje.</p></li>' +
        '<li><h3>Rokovi</h3><p>Prema datumu posljednjeg izbora provjerite kada možete pokrenuti postupak i koliko vam je vremena ostalo.</p></li></ul>' +
        '<footer class="ulaz-dno">' + vezaPropisa() +
        (kop.some(prethodniPredmet) ? '<button type="button" class="gumb" data-a="ponisti-vracanje">Vrati prethodni predmet</button>' : "") +
        '<span class="tekst"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="9" width="12" height="9" rx="1"/><path d="M6 9V6a4 4 0 1 1 8 0v3M10 12v3"/></svg>' + (pohrana.radi ? "Podaci se čuvaju u ovom pregledniku." : "Spremanje u pregledniku nije dostupno.") +
        (racun && !korisnik ? " Ako imate račun, prijavite se prije unosa." : "") + '</span></footer>' + sacuvaneKopije(kop, true);
    }
    const naslov = p.ime === "Ime i prezime" ? "Moji podaci" : p.ime;
    return '<div class="pocetak-uvod">' + zaglavlje("Početak", naslov, "") +
      '<section class="stupac g16" id="pocetak-podaci"><h2 id="nacin-naslov">Kako želite unijeti podatke?</h2>' +
      Z.profil.prikaz() + '<div id="profil-rucno" class="stupac g16">' +
      '<div class="po-ime">' + poljePristupnika("ime","Ime i prezime") + poljePristupnika("ustanova","Ustanova") +
      poljePristupnika("croris","CroRIS profil (neobavezno)") + '</div>' +
      '<p class="tekst" id="croris-uputa">Za uvoz radova zalijepite poveznicu na svoj CroRIS profil ili upišite broj profila. To možete učiniti i poslije.</p>' +
      '<p class="tekst" role="alert" id="croris-greska"></p>' + poruka +
      '<details class="po-pomoc" id="dodatni-podaci"><summary>Dodatni podaci</summary><div class="dva" style="gap:16px 48px;max-width:860px">' + poljePristupnika("titula", "Titula") + poljePristupnika("ustanova_genitiv", "Ustanova u genitivu, za dopise") + poljePristupnika("jedinica", "Sastavnica ili odjel") + poljePristupnika("mjesto", "Mjesto") + poljePristupnika("mbz", "Matični broj znanstvenika") +
      (po.podrucje_sifra && !po.polje_sifra && !REG.katalog.find(x => x.sifra === po.podrucje_sifra)?.polja?.length ? poljePristupnika("polje", "Polje") : "") + '<label class="polje">Oblik oslovljavanja<select data-a="pristupnik" data-k="spol"><option value="">Opći oblik</option><option value="ž"' + (p.spol === "ž" ? " selected" : "") + '>Pristupnica</option><option value="m"' + (p.spol === "m" ? " selected" : "") + '>Pristupnik</option></select></label>'  + "</div></details>" +
      '</div></section></div>' + putovi() + Z.zaposlenje.prikaz(predmet,danas);
  }

  function arhiva() {
    const uvoz = '<label class="gumb ucitaj">Učitaj predmet iz arhive<input type="file" class="vh" accept=".zip,.json,application/zip,application/json" data-a="uvoz-arhive"></label>';
    return zaglavlje("Sigurnosne kopije", "Arhiva predmeta", "Spremite predmet s prilozima u ZIP datoteku ili učitajte kopiju s drugog uređaja.") +
      '<section class="stupac g12"><div class="gumbi">' +
      (imaSpremiste() ? '<button type="button" class="gumb puni" data-a="preuzmi-arhivu">Preuzmi cijeli predmet s prilozima</button>' : "") + uvoz +
      '</div><p class="tekst">Arhiva sadrži osobne podatke. Čuvajte je na sigurnom mjestu.</p>' +
      '<p class="sitno" id="arhiva-inacica">Zvanje ' + e(M.INACICA.oznaka) + ' · ' + e(M.hrDatum(M.INACICA.datum)) + '</p>' +
      '<p class="tekst" role="status" id="arhiva-poruka">' + e(pogled.napomene.arhiva || "") + "</p></section>" +
      Z.povijest.prikaz(procitajPohranu().omotnica, e, predmet) +
      sacuvaneKopije(kopije(), true) +
      '<section class="stupac g12"><h2>Novi predmet</h2><p class="tekst16">Sadašnji predmet možete poslije vratiti iz sačuvanih kopija.</p>' +
      '<div><button type="button" class="gumb" data-a="novi-predmet">Započni prazan predmet uz kopiju</button></div></section>' +
      '<div><a href="#pocetak">Natrag na moje podatke</a></div>';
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
  function primijeniUvezeniPredmet(k,radnja) {
    var imaloIzmjena = brojIzmjena() > 0;
    const prethodni = predmet, pocetni = dobrodoslica, prije = pogled;
    if (imaloIzmjena && !sacuvajKopiju("Prije učitavanja arhive", P.kopija(predmet), OTISAK)) return "Sadašnje stanje nije se moglo sačuvati, jer je pohrana preglednika puna ili nedostupna. Najprije preuzmite sigurnosnu kopiju sadašnjeg stanja.";
    P.dopuniIdentitete(k.predmet);
    predmet = k.predmet;
    pogled = {odgovori:null,uredi_rad:null,greske:{},napomene:{}};
    osigurajPut();
    if (!spremi(radnja)) {
      predmet = prethodni;
      dobrodoslica = pocetni;
      pogled = prije;
      odaberiPravila();
      return "Nema mjesta za spremanje kopije u pregledniku.";
    }
    return "";
  }
  function popunjenPredmet() {
    if (!brojIzmjena()) return false;
    const prazan = prazanPredmet(null);
    prazan.stanje_na_dan = predmet.stanje_na_dan;
    return !P.jednako(predmet,prazan);
  }
  function provjeraPrijeZamjene() {
    const pocetno = JSON.stringify(predmet), zapis = procitajPohranu(), popis = citajPohranu(KLJUC_KOPIJA);
    const zaslon = trenutni(), zastarjelo = zapis.stanje === "u_redu" && !P.jednako(zapis.omotnica.predmet,baza);
    return () => {
      if (neprimijenjeniOdgovori())
        throw new Error("Spremite ili odbacite izmjene postupka na Početku prije učitavanja kopije.");
      if (!iznova.aktivno() || zastarjelo || pocetno !== JSON.stringify(predmet) ||
          zapis.sirovo !== citajPohranu(KLJUC) || popis !== citajPohranu(KLJUC_KOPIJA) || trenutni() !== zaslon)
        throw new Error("Tijekom provjere promijenio se predmet, popis kopija ili zaslon. Ponovno odaberite kopiju.");
    };
  }
  function priloziKopije(p) {
    const potrebni = new Map();
    for (const x of D.priloziPredmeta(p)) {
      const prije = potrebni.get(x.id);
      if (prije?.sha256 && x.sha256 && prije.sha256 !== x.sha256)
        throw new Error("Provjerite oznake datoteka u arhivi.");
      if (!prije || x.sha256) potrebni.set(x.id,x);
    }
    return potrebni;
  }
  async function provjeriKopiju(kopija,vrsta,nepromijenjen,potrebni,ids) {
    const p = kopija.predmet, izvorno = P.kopija(p), nedostaje = [];
    for (const [id,x] of potrebni) {
      if (ids.has(id)) continue;
      const z = await D.dohvati(id).catch(() => null);
      if (!z || (x.sha256 && await Z.citanje.sha(z.podaci) !== x.sha256)) nedostaje.push(x);
    }
    await Z.dokazKriterija.provjeriUvoz(p,ids);
    const nedostupni=new Set(nedostaje.map(x=>x.id));
    for (const {d,nepotpuno} of Z.formulacije.izvori(p)) {
      if ((nepotpuno || nedostupni.has(d.prilog)) && d.nacrt_izvora?.uvrsti) d.nacrt_izvora.uvrsti=false;
    }
    nepromijenjen();
    if (popunjenPredmet() && !await Z.povijest.pregled({sada:predmet,kopija,izvorno,vrsta,
        ids,nedostaje,spremljeno:pohrana.spremljeno,ocijeni:ocjenaZaPovijest,e})) return null;
    nepromijenjen();
    return nedostaje;
  }
  async function uveziArhivu(datoteka, sPosluzitelja = false, sIzvjesca = false, provjeriVerziju) {
    const nepromijenjen = provjeraPrijeZamjene(), noviPrilozi = [];
    function javi(tekst) {
      if (sPosluzitelja) throw Error(tekst);
      pogled.napomene[sIzvjesca ? "kopija" : "arhiva"] = tekst;
      crtaj(true);
    }
    try {
      if (datoteka.size > D.NAJVECA_ARHIVA) throw new Error("Arhiva je veća od " + Math.round(D.NAJVECA_ARHIVA / 1048576) + " MB.");
      const u8 = new Uint8Array(await D.procitajDatoteku(datoteka));
      const zip = u8[0] === 0x50 && u8[1] === 0x4B;
      const stavke = zip ? await D.raspakiraj(u8) : [];
      const glavna = zip ? stavke.find(s => s.ime === "predmet.json") : {podaci:u8};
      if (!glavna) throw new Error("U arhivi nema datoteke predmet.json.");
      const r = predmetIzKopije(D.izUtf8(glavna.podaci));
      if (r.greska) throw new Error(r.greska);
      const kopija = r.kopija, potrebni = priloziKopije(kopija.predmet), ids = new Set(), zaSpremiti = [];
      // Prije odluke samo čitamo i provjeravamo izvornike, uključujući one dostupne lokalno.
      for (const s of stavke) {
        if (!/^prilozi\/[^/]+__/.test(s.ime)) continue;
        const id = s.ime.slice(8,s.ime.indexOf("__")), opis = potrebni.get(id);
        if (!opis) continue;
        if (!/^[\w-]{1,100}$/.test(id) || ids.has(id)) throw new Error("Provjerite oznake datoteka u arhivi.");
        if (!imaSpremiste()) throw new Error("Ovaj preglednik ne dopušta spremanje datoteka.");
        ids.add(id);
        const hash = await Z.citanje.sha(s.podaci);
        if (opis.sha256 && hash !== opis.sha256) throw new Error("Sadržaj datoteke ne odgovara zapisu. " + opis.naziv);
        const old = await D.dohvati(id);
        if (old && await Z.citanje.sha(old.podaci) !== hash) throw new Error("Oznaku isprave već koristi druga datoteka.");
        if (!old) zaSpremiti.push({id,opis,podaci:s.podaci});
      }
      if (sPosluzitelja && ids.size !== potrebni.size) throw new Error("Kopija nema sve priloge.");
      const vrsta = sPosluzitelja ? "Poslužitelj" : zip ? "ZIP" : "JSON";
      const nedostaje = await provjeriKopiju(kopija,vrsta,nepromijenjen,potrebni,ids);
      if (!nedostaje) {
        if (!sPosluzitelja) javi("Učitavanje je otkazano. Predmet nije promijenjen.");
        return false;
      }
      if (provjeriVerziju) await provjeriVerziju();
      nepromijenjen();
      for (const {id,opis,podaci} of zaSpremiti) {
        await D.spremi(ID,opis.naziv,D.vrsta(opis.naziv,opis.vrsta) || "application/octet-stream",
          podaci.buffer.slice(podaci.byteOffset,podaci.byteOffset+podaci.byteLength),id);
        noviPrilozi.push(id);
      }
      nepromijenjen();
      const greska = primijeniUvezeniPredmet(kopija,sPosluzitelja ? "Vraćena kopija s poslužitelja" : "Učitana arhiva");
      if (greska) throw new Error(greska);
      const tekst = (sIzvjesca ? "Sigurnosna kopija je učitana" : "Predmet je učitan") +
        (ids.size ? ", s datotekama: " + ids.size : "") + "." +
        (nedostaje.length ? " Nedostupnih priloga: " + nedostaje.length + ". Provjerite ih u Arhivi." : "");
      if (sIzvjesca) pogled.napomene.kopija = tekst;
      else pogled.napomene.pristupnik = tekst;
      if (sIzvjesca || trenutni() === "pocetak") crtaj(true); else location.hash = "#pocetak";
      return true;
    } catch (err) {
      if (noviPrilozi.length) {
        // Druga kartica mogla je u međuvremenu prihvatiti istu arhivu.
        const spremljeno = procitajPohranu();
        const povezani = new Set(D.priloziPredmeta(spremljeno.omotnica?.predmet || {}).map(x => x.id));
        for (const id of noviPrilozi) if (!povezani.has(id)) ocistiPrilog(id);
      }
      if (sPosluzitelja) throw err;
      javi("Arhiva nije učitana. " + (err?.message || "Datoteka se nije mogla pročitati.") + " Predmet nije promijenjen.");
    }
  }
  async function vratiSacuvanuKopiju(a,d) {
    const nepromijenjen = provjeraPrijeZamjene();
    var popis = kopije(), i = a === "vrati-kopiju" ? +d.i : popis.findIndex(prethodniPredmet);
    var k = popis[i];
    if (!k?.predmet || (d.kad && d.kad !== k.vrijeme)) throw Error("Popis kopija se promijenio. Ponovno odaberite kopiju.");
    var novo, sukoba = 0;
    if (istiPredlozak(k)) novo = P.kopija(k.predmet);
    else {
      var stariIzvor = citajPohranu(KLJUC + ":izvor:" + k.izvor_otisak); if (!stariIzvor) return;
      var s; try { var stariPredmet = JSON.parse(stariIzvor), izKopije = P.kopija(k.predmet); P.dopuniIdentitete(stariPredmet); P.dopuniIdentitete(izKopije); s = P.spoji(stariPredmet, izKopije, izvorniPredmet()); } catch (err) { return; }
      novo = s.rezultat; sukoba = s.sukobi.length;
    }
    var nedostaciKopije = provjeri(novo);
    if (!nedostaciKopije.length) nedostaciKopije = probniPrikaz(novo);
    if (nedostaciKopije.length) { pogled.napomene.kopija = "Kopija se ne može vratiti. " + nedostaciKopije[0] + " Predmet nije promijenjen."; crtaj(true); return; }
    const nedostaje = await provjeriKopiju({predmet:novo,izradjeno:k.vrijeme},"Sačuvana kopija",nepromijenjen,priloziKopije(novo),new Set());
    if (!nedostaje) { pogled.napomene.kopija = "Vraćanje je otkazano. Predmet nije promijenjen."; crtaj(true); return; }
    nepromijenjen();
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
    var prijeVracanja = predmet, pogledPrije = { dobrodoslica: dobrodoslica, odgovori: pogled.odgovori, uredi_rad: pogled.uredi_rad };
    predmet = novo; pogled.odgovori = null; pogled.uredi_rad = null;
    osigurajPut();
    if (!spremi("Vraćena sačuvana kopija")) {
      predmet = prijeVracanja; dobrodoslica = pogledPrije.dobrodoslica; pogled.odgovori = pogledPrije.odgovori; pogled.uredi_rad = pogledPrije.uredi_rad;
      pogled.napomene.kopija = "Kopija nije vraćena, jer se vraćeno stanje nije moglo upisati u preglednik. Predmet nije promijenjen, a kopija je ostala u popisu."; crtaj(true); return;
    }
    if (popisSad.length === 1) ["izvor", "zapis", "v1"].forEach(makniObavijest);
    pisiKopije(popisSad.filter(function (x) { return x !== k; }));
    pohrana.poruka = "Kopija je vraćena." + (sukoba ? " Na " + hrBroj(sukoba, "polju", "polja", "polja") + " nova se datoteka predmeta razlikovala od vaše izmjene, a zadržana je vaša vrijednost." : "");
    if (nedostaje.length) pohrana.poruka += " Nedostupnih priloga: " + nedostaje.length + ". Provjerite ih u Arhivi.";
    pogled.napomene.kopija = pohrana.poruka;
    if (trenutni()==="arhiva") {
      pogled.napomene.pristupnik=pohrana.poruka;
      location.hash="#pocetak";
    } else crtaj(true);
  }
  function sloziArhivu(word, snimka, potpuna) {
    var zapisPredmeta = snimka || P.kopija(predmet);
    var svi = D.priloziPredmeta(zapisPredmeta), jedinstveni = jedinstveniPrilozi(svi);
    var stavke = [{ ime: "predmet.json", podaci: D.utf8(JSON.stringify(P.sigurnosnaKopija(zapisPredmeta, izvorniSirovi(), null, GRADNJA), null, 2)) }], nedostaje = [], imena = {};
    if (word) stavke.push({ ime: "Dokaz III izvjesce nacrt.docx", podaci: word });
    return jedinstveni.reduce(function (red, x) {
      return red.then(function () { return D.dohvati(x.id); }).then(async function (z) {
        if (!z) { nedostaje.push(x.naziv); return; }
        if (!/^[\w-]{1,100}$/.test(x.id) || (x.sha256 && await Z.citanje.sha(z.podaci) !== x.sha256))
          throw new Error("Provjerite ispravu " + x.naziv + ".");
        var ime = "prilozi/" + x.id + "__" + D.sigurnoIme(z.naziv);
        if (imena[ime]) return;
        imena[ime] = true; stavke.push({ ime: ime, podaci: new Uint8Array(z.podaci) });
      });
    }, Promise.resolve()).then(function () {
      var popis = ["Predmet: " + zapisPredmeta.pristupnik.ime, "Izrađeno: " + new Date().toISOString(), "Aplikacija: " + GRADNJA.kratko, "",
        "Pri prvom posjetu odaberite Nastavi na unos. Polja možete ostaviti prazna.", "U izborniku Arhiva odaberite Učitaj predmet iz arhive.",
        "Za povrat svih priloga učitajte cijeli ZIP. Datoteka predmet.json sadrži samo podatke predmeta.",
        "Mapa prilozi sadrži učitane isprave. Ime svake počinje identifikatorom po kojem je predmet pronalazi."];
      if(zapisPredmeta.dorade?.length)popis.push("", "Privatna rasprava o doradama spremljena je u predmet.json. Otvorite Izvješće → Pregled povjerenstva.");
      if(nedostaje.length)popis.push("", "Predmet navodi i datoteke koje nisu u ovom pregledniku:", ...nedostaje);
      if(svi.length)popis.push("", "Prilozi u predmetu · datum dodavanja, naziv, mjesto u predmetu, oznaka i SHA-256",
        ...svi.map(x=>[M.jeDatum(x.dodano)?x.dodano:"bez datuma",x.naziv,x.uz,x.id,x.sha256||"nema otiska"].join(" · ")));
      stavke.push({ ime: "PROCITAJ.txt", podaci: D.utf8(popis.join("\r\n")) });
      if ((word || potpuna) && nedostaje.length) throw new Error("Ponovno priložite isprave koje nedostaju. " + nedostaje.join(", "));
      if (stavke.reduce((a,x)=>a+x.podaci.length,0)>D.NAJVECA_ARHIVA - 2048 - stavke.length*1024)
        throw new Error("Arhiva bi premašila ograničenje od 400 MB.");
      var naziv = "zvanje_" + (M.normNaziv(zapisPredmeta.pristupnik.ime).replace(/\s+/g, "_") || "predmet") + "_" + danas + ".zip";
      return { blob: new Blob([D.sloziZip(stavke)], { type: "application/zip" }), naziv, broj: stavke.length - (word ? 3 : 2), nedostaje };
    });
  }
  function preuzmiArhivu(word, snimka) {
    function javi(tekst) { pogled.napomene.arhiva = tekst; var m = document.getElementById(word ? "izvjesce-poruka" : "arhiva-poruka"); if (m) m.textContent = tekst; else { dodajObavijest("arhiva", "info", tekst); crtaj(true); } }
    return sloziArhivu(word, snimka).then(async function ({blob,naziv,broj,nedostaje}) {
      await preuzmi(blob,naziv);
      javi("Arhiva je preuzeta, s datotekama: " + broj + "." + (nedostaje.length ? " Nedostaje datoteka: " + nedostaje.length + ", jer nisu u ovom pregledniku." : ""));
    }).catch(function (err) { javi(err && err.code ? porukaPreuzimanja(err) : "Arhiva se nije mogla složiti. " + (err && err.message ? err.message : "")); });
  }

  /* ---------- Crtanje ---------- */
  var CRTAJ = { pocetak: pocetak, pregled: pregled, radovi: radovi, doprinosi: doprinosi, opci: opci, dopune: dopune, izvjesce: izvjesce, kako: kako, arhiva: arhiva };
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
    Z.stol.osvjezi?.();
    danas = danasnji();
    const vratiUnos = zadrziPomak ? Z.razdoblja?.sacuvajUnos?.(predmet) : null;
    const vratiRad = zadrziPomak ? Z.radUvoz?.sacuvajUnos?.(predmet) : null;
    const tekstOtvoren=zadrziPomak && document.querySelector("#uredjivac .tr-pregled[open]")?.dataset.trRad;
    const otvoreni = zadrziPomak ? Array.from(document.querySelectorAll("#izd-provjera[open], #knjiga-pregled[open], #dorade[open], #dr-zatvorene[open], #fi-pregled[open], #pocetak-zaposlenje[open], #opci-norme[open], #ev-otvoreno[open], #radovi-bodovi[open], #radovi-ranije[open], #radovi-ranije details[open][id], #ru-pravila[open], #cb-dodatno[open], #cb-google[open], #cb-bibliografija[open], #rad-kako[open], #rad-stanja[open], #rad-skupine[open]"), d=>d.id) : [];
    const dodatni = zadrziPomak && document.getElementById("dodatni-podaci")?.open;
    var t = trenutni(), y = window.scrollY, fokus = zadrziPomak ? izbornikFokusa(document.activeElement) : null;
    var o, sadrzaj, vodicDostupan = true;
    try { o = ocjena(); sadrzaj = CRTAJ[t](); }
    catch (err) {
      vodicDostupan = false;
      /* Zaslon se nije mogao nacrtati. Aplikacija ne ostaje u slijepoj ulici: nudi povratak i kopiju. */
      o = o || { putovi: [] };
      sadrzaj = zaglavlje("Greška", "Ovaj se zaslon nije mogao prikazati", e("Predmet sadrži podatak koji aplikacija ne zna prikazati. " + (err && err.message ? err.message : ""))) + '<div class="gumbi"><button type="button" class="gumb puni" data-a="vrati-izvorno">Vrati izvorni predmet</button><button type="button" class="gumb" data-a="preuzmi-kopiju">Preuzmi sigurnosnu kopiju</button></div><p class="tekst" id="kopija-poruka" role="status"></p>';
    }
    if (t !== "pocetak" && neprimijenjeniOdgovori()) {
      sadrzaj = '<p class="obavijest biljeska" role="status"><span>Izmjene postupka još nisu primijenjene. <a href="#pocetak-postupak">Spremite ih ili odbacite na Početku.</a></span></p>' + sadrzaj;
    }
    document.getElementById("app").innerHTML = '<button type="button" class="preskoci" data-a="preskoci">Preskoči na sadržaj</button><div class="app' + (dobrodoslica ? " ulaz" : "") + '">' + nav(t, o) + '<main class="main" id="sadrzaj"><div class="wrap">' + obavijestiHtml() + sadrzaj + "</div></main></div>";
    const tr=document.querySelector("#uredjivac .tr-pregled");
    if(tr && tekstOtvoren===tr.dataset.trRad)tr.open=true;
    for (const id of otvoreni) { const el=document.getElementById(id); if(el)el.open=true; }
    if(t==="doprinosi") {
      poveziKatalog(zadrziPomak);
      Z.recenzije.povezi({predmet,dan:danas,spremi:spremiRecenzije});
      if(pogled.doA1) requestAnimationFrame(()=>document.querySelector('[data-kriterij="A1"]')?.focus());
      delete pogled.doA1;
    }
    if(t==="radovi") { poveziPopis(); vratiUnos?.(); vratiRad?.(); }
    if(t==="opci") koraciUvjeta(document.getElementById("opci-odabir"));
    if(t==="arhiva") Z.povijest.provjeri(predmet,e);
    if (vodicDostupan && !dobrodoslica) Z.sljedeci.prikazi(o);
    if (dodatni && document.getElementById("dodatni-podaci")) document.getElementById("dodatni-podaci").open = true;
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
  /* Broj se u polju piše s decimalnim zarezom, kao u tekstu. Čitanje prima i točku. */
  function brojUPolju(v) { return v == null || v === "" ? "" : String(v).replace(".", ","); }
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
  async function pripremiWord(snimka,o,kratki,meta,pravila=pravilaZa(snimka)) {
    if(!kratki && Z.obrada.opseg(snimka,!!o.odabrani)==="povjerenstvo")snimka=Z.knjiga.zaDijeljenje(snimka);
    for(const red of Z.formulacije.izvori(snimka)){
      if(!Z.formulacije.ukljucen(red,o.odabrani?.rezim)) continue;
      const {d}=red;
      const izvor=await D.dohvati(d.prilog);
      if(!izvor || d.sha256 && await Z.citanje.sha(izvor.podaci)!==d.sha256)
        throw Error("Za uvrštenu formulaciju nedostaje izvornik. Vratite ZIP ili isključite uvrštavanje uz "+d.naziv+".");
    }
    meta.otvoreno=Z.evidencija.otvoreno(snimka,o);
    if (kratki) return Z.izvjesce.izradi(snimka,o,pravila,meta);
    Z.list.ensure(snimka);
    const scope=Z.obrada.opseg(snimka,!!o.odabrani);
    meta.opsirno = scope!=="osnovno";
    meta.povjerenstvo = scope==="povjerenstvo";
    // Povezane stavke ranije inačice prikazuju provjeru sadržaja, ne predaju.
    if (snimka.vlastiti) snimka.dopune.forEach(d=>{
      if(d.broj)return;
      const item=snimka.odbor.stavke.find(x=>x.id===Z.evidencija.stare[d.oznaka]);
      if(item && item.stanje!=="otvoreno")d.stanje=item.stanje;
    });
    meta.evidencija = Z.evidencija.popis(snimka, o, pravila);
    return o.odabrani ? Z.odbor.izradi(snimka,o,pravila,meta) : Z.odbor.rucno(snimka,meta);
  }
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
      predmet = kandidat; pogled = { odgovori: null, uredi_rad: null, greske: {}, napomene: {} };
      Object.keys(CRTAJ).forEach(function (z) { CRTAJ[z](); });
      kandidat.radovi.forEach(function (r) { var o = ocjena(); if (o.odabrani) uredjivacRada(r, o.odabrani); });
    } catch (err) { nedostaci.push("Predmet sadrži podatak koji se ne može prikazati. " + (err && err.message ? err.message : "")); }
    predmet = stariPredmet; pogled = stariPogled;
    return nedostaci;
  }
  document.addEventListener("change", function (ev) {
    if (ev.target.matches?.(".izbor-unos input")) {
      const polje=ev.target.closest(".izbor-unos").querySelector("input[type=text]");
      if (ev.target!==polje) polje.value=ev.target.value;
      promijeniDatum(polje,true);
      return;
    }
    var el = ev.target, a = el.getAttribute && el.getAttribute("data-a"); if (!a) return;
    var d = el.dataset, r, v, br;
    if(a==="samo-provjera") return;
    if (a === "opseg") {
      const od=Z.list.ensure(predmet);
      od.povjerenstvo=el.value==="povjerenstvo";
      od.opsirno=el.value!=="osnovno";
    }
    else if (a === "ubroji-rad") {
      r=rad(d.o); if(!r)return;
      if(r.crosbi?.ceka) {
        el.checked=false;
        Z.radUvoz.provjeriCroRIS(r,true);
        return;
      }
      r.ubrojen=el.checked;
    }
    else if (a === "skupina-rada") {
      r = rad(d.o); if (!r) return; v = el.value.split("|");
      if(r.crosbi?.ceka) {
        r.crosbi.odabir=el.value;
        r.ubrojen=false;
        izmjena();
        return;
      }
      var prije = razvrstavanje(r), bezSkupine = !r.skupina;
      r.skupina = v[0] || null; r.kvartil = v[1] || null; delete r.kvartil_procjena;
      if (!r.skupina) r.ubrojen = false;
      // Razvrstavanje je prijedlog. Rad se uključuje tek na izričit odabir.
      else if (bezSkupine && (r.crosbi || r.dodan_u_aplikaciji)) r.stanje="za_potvrdu";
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
      else if (d.k === "bodovni_limit") {
        br = procitajBroj(el.value, "Ograničenje bodova", false, 0);
        if (!zabiljezi(gk, br)) { nacrtajUskoro(); return; }
        if (br.vrijednost == null) delete r.bodovni_limit; else r.bodovni_limit = br.vrijednost;
        razvrstavanjeNaProvjeru(r);
      }
      else if (d.k === "godina") { br = procitajBroj(el.value, "Godina", true, 1950, 2100); if (!zabiljezi(gk, br)) { nacrtajUskoro(); return; } r.godina = br.vrijednost; }
      else if (d.k === "datum_objave" || d.k === "datum_prihvata") { if (el.value && !M.jeDatum(el.value)) { pogled.greske[gk] = "Datum nije ispravan."; nacrtajUskoro(); return; } delete pogled.greske[gk]; r[d.k] = el.value || null; }
      else if (d.k === "baza") {
        r.baza=el.value;
        r.wos_scopus=Z.propisi.jeWS(r.baza);
        razvrstavanjeNaProvjeru(r);
      }
      else if (d.k === "recenziran") { r.recenziran = el.value === "nepoznato" ? null : el.value === "da"; if (r.recenziran!==true) r.ubrojen = false; }
      else if (d.k === "ranije_bodovan") {
        r.ranije_bodovan = el.value === "da" ? true : (el.value === "ne" ? false : null);
        if (r.ranije_bodovan || (r.ranije_bodovan==null && r.dodan_u_aplikaciji && predmet.postupak.sadasnje!=="nema")) r.ubrojen = false;
      }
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
    else if (a === "dodaj-doprinos") {
      const put=ocjena().odabrani, kat=put && izKataloga(put.rezim,d.o);
      if(!el.checked || !kat || !M.primjenjivostDoprinosa(d.o,put,predmet.postupak).primjenjivo || predmet.doprinosi.some(x=>x.rezim===put.rezim && x.oznaka===d.o))return;
      predmet.doprinosi.push(noviDoprinos(kat,put.rezim));
      spremi(); crtaj(true);
      document.querySelector('[data-kriterij="'+CSS.escape(d.o)+'"] [data-a="ubroji-doprinos"]')?.focus({preventScroll:true});
      return;
    }
    else if (a === "ubroji-doprinos") predmet.doprinosi[+d.i].ubrojen = el.checked;
    /* Kad korisnik sam odabere stanje, tvrdnja je ponovno pregledana, pa oznaka provjere razdoblja nestaje. */
    else if (a === "stanje-doprinosa") { predmet.doprinosi[+d.i].stanje = el.value; delete predmet.doprinosi[+d.i].razdoblje_provjera; }
    else if (a === "raniji") {
      br = procitajBroj(el.value, d.k === "glavni_autor" ? "Broj radova" : "Broj bodova", d.k === "glavni_autor");
      if (!zabiljezi("raniji:" + d.k, br)) { nacrtajUskoro(); return; }
      if(d.k!=="glavni_autor" && predmet.raniji_bodovi[d.k]!==br.vrijednost) {
        delete predmet.raniji_bodovi.izracun_iz_popisa;
        predmet.raniji_bodovi.stanje="za_potvrdu";
      }
      predmet.raniji_bodovi[d.k] = br.vrijednost;
    }
    else if (a === "raniji-stanje") {
      predmet.raniji_bodovi.stanje = el.value;
      // Iznosi iz odluke mogu odgovarati procjeni bez promjene ijednog broja.
      if(el.value==="dokumentirano") delete predmet.raniji_bodovi.izracun_iz_popisa;
    }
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
      var ispis = predmet.odbor?.stavke?.find(x=>x.id==="13");
      if (ispis && ispis.stanje==="dokumentirano" && !ispis.dokazi.some(x=>x.presjek && x.presjek===el.value)) ispis.stanje="za_potvrdu";
      osigurajPut();
    }
    else if (a === "stanje-dopune") predmet.dopune[+d.i].stanje = el.value;
    else if (a === "vrsta-puta" || a === "kriteriji-puta") {
      promijeniPostupak(pogled.odgovori, a, el.value);
      nacrtajUskoro(); return;
    }
    else if (a === "odgovor") {
      if (el.type === "text") return;
      if (d.k === "sadasnje" && !pogled.odgovori.ciljno) pogled.odgovori.ciljno = M.sljedeceMjesto(el.value) || "";
      pogled.odgovori[d.k] = el.type === "checkbox" ? el.checked : el.value;
      if (d.k === "podrucje") pogled.odgovori.polje = "";
      /* Povratak s odgovora "bez prethodnog izbora" nudi datum koji je bio upisan prije. */
      if (d.k === "sadasnje" && el.value !== "nema" && !pogled.odgovori.datum_posljednjeg_izbora) pogled.odgovori.datum_posljednjeg_izbora = M.sacuvanaPovijest(predmet.postupak).datum || "";
      delete pogled.greske["odgovor:datum_posljednjeg_izbora"]; delete pogled.greske.odgovori;
      nacrtajUskoro(); return;
    }
    else if (a === "brza") {
      /* Odgovori brze provjere žive samo na zaslonu. U novi predmet ulaze tek na zahtjev korisnika. */
      var bz = brza();
      if (d.k === "vrsta" && ["izbor","reizbor","natjecaj"].includes(el.value)) bz.vrsta=el.value;
      else if (d.k === "sadasnje" && (!el.value || MJESTA_BRZE.some(m => m[0] === el.value))) bz.sadasnje = el.value;
      else if (d.k === "polje" && (!el.value || REG.polja().some(x => x.podrucje + "|" + x.sifra === el.value))) bz.polje = el.value;
      else if (d.k === "rezim" && ["redovni","prijelazni"].includes(el.value)) bz.rezim=el.value;
      if (d.k!=="rezim" && bz.rezim) {
        const od=odgovoriBrze();
        if (!M.brzaProvjera(od,pravilaBrze(),danas).putovi.some(p=>p.vrsta===od.vrsta && p.rezim===bz.rezim)) delete bz.rezim;
      }
      if (d.k === "sadasnje" && (!bz.sadasnje || bz.sadasnje === "nema")) delete bz.vrsta;
      nacrtajUskoro(); return;
    }
    else if (a === "pristupnik") {
      /* Podaci o pristupniku i ustanovi. Ime je obvezno, jer ga nose zasloni, dopisi i izvješće. */
      if (POLJA_PRISTUPNIKA.indexOf(d.k) < 0) return;
      var vrP = String(el.value == null ? "" : el.value).replace(/\s+/g, " ").trim();
      if (d.k === "croris") {
        const greska=document.getElementById("croris-greska");
        if (vrP && !Z.crosbi.osoba(vrP)) {
          greska.textContent="Provjerite poveznicu ili broj CroRIS profila. Promjena nije spremljena.";
          el.setAttribute("aria-invalid","true");
          return;
        }
        greska.textContent="";
        el.removeAttribute("aria-invalid");
      }
      if (d.k === "ime" && !vrP) { pogled.napomene.pristupnik = "Ime i prezime ne može ostati prazno. Podatak nije promijenjen."; crtaj(true); return; }
      predmet.pristupnik[d.k] = vrP; el.value = vrP; pogled.napomene.pristupnik = "";
      spremiPristupnika(); return;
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
    else if (a === "doprinos-polje") { var dp = predmet.doprinosi[+d.i]; if (!dp || ["ostvareno", "napomena"].indexOf(d.k) < 0) return; if (d.k==="ostvareno") delete dp.opis_iz_potvrde; dp[d.k] = el.value.replace(/\s+/g, " ").trim(); spremi(); return; }
    else if (a === "doprinos-kvacica") { var dkv = predmet.doprinosi[+d.i]; if (!dkv || d.k !== "nakon_izbora") return; dkv.nakon_izbora = el.checked; }
    else if (a === "opci-polje") {
      if (!/^[a-z_]+$/.test(String(d.k)) || ["vrijednost", "napomena"].indexOf(d.p) < 0) return;
      predmet.opci_uvjeti[d.k] = predmet.opci_uvjeti[d.k] || { stanje: "otvoreno", vrijednost: "", napomena: "", dokazi: [] };
      predmet.opci_uvjeti[d.k][d.p] = d.k==="anketa" ? el.value.trim() : el.value.replace(/\s+/g, " ").trim();
    }
    else if (a === "mentorstvo-izvan-a1") {
      const obrana=predmet.mentorstva?.[+d.i];
      if(!obrana)return;
      if(el.checked)obrana.izvan_a1=true;
      else delete obrana.izvan_a1;
    }
    else if (a === "mentorstvo-polje") {
      var mm = (predmet.mentorstva || [])[+d.i]; if (!mm || !mm.dodan_u_aplikaciji || ["student", "naslov", "vrsta", "datum", "ustanova", "uloga"].indexOf(d.k) < 0) return;
      if (d.k === "datum") { if (el.value && !M.jeDatum(el.value)) return; mm.datum = el.value || null; }
      else mm[d.k] = el.value.replace(/\s+/g, " ").trim();
    }
    else if (a === "uvoz-kopije") {
      const dat = el.files && el.files[0]; if (!dat) return;
      uveziArhivu(dat,false,true);
      el.value = "";
      return;
    } else return;
    // Uređeni podatak ima prednost nad starijom kopijom tog polja u nedovršenoj provjeri.
    if ((a==="rad-polje" || a==="rad-kvacica") && r?.crosbi?.ceka && r.crosbi.nacrt) {
      const nacrt=r.crosbi.nacrt;
      delete nacrt[d.k];
      if(d.k==="autori") delete nacrt.broj_autora;
      if(["autori","broj_autora","samostalni","glavni_autor"].includes(d.k)) delete nacrt.uloga;
    }
    izmjena();
  });

  document.addEventListener("click", function (ev) {
    if(ev.target.closest?.("[data-do-obrana]")) pogled.doObrana=true;
    if(ev.target.closest?.("[data-do-a1]")) pogled.doA1=true;
    var el = ev.target.closest ? ev.target.closest("button[data-a]") : null; if (!el) return;
    var a = el.getAttribute("data-a"), v = el.getAttribute("data-v"), d = el.dataset, o, r;
    if (a === "preskoci") { var h = document.getElementById("naslov"); if (h) { h.focus(); h.scrollIntoView(); } }
    else if (a === "zatvori-obavijest") { obavijesti = obavijesti.filter(function (x) { return x.id !== v; }); crtaj(true); }
    else if (a === "otvori-prilog") {
      /* Prozor se otvara odmah, dok traje klik, jer ga preglednik inače zaustavlja. Datoteka se u njega upisuje kad stigne iz spremišta. */
      if (!imaSpremiste()) return;
      var prozor = null; try { prozor = window.open("", "_blank"); } catch (err) { prozor = null; }
      D.dohvati(d.id).then(async function (z) {
        if (z && d.sha && await Z.citanje.sha(z.podaci)!==d.sha) {
          if (prozor) prozor.close();
          dodajObavijest("prilog","upozorenje","Datoteka se razlikuje od spremljenog zapisa. Provjerite izvornik u arhivi.");
          crtaj(true); return;
        }
        if (!z) { if (prozor) prozor.close(); dodajObavijest("prilog", "upozorenje", "Datoteka " + (d.n || "") + " nije u ovom pregledniku. Učitana je na drugom računalu ili je pohrana preglednika obrisana. Učitajte arhivu predmeta ili datoteku ponovno."); crtaj(true); return; }
        /* Vrsta se određuje iznova i samo s popisa dopuštenih. Sve drugo se preuzima, a ne otvara, da uvezena arhiva ne može podmetnuti stranicu. */
        var vrstaZaPrikaz = D.vrsta(z.naziv, z.vrsta);
        var adresa = URL.createObjectURL(new Blob([z.podaci], { type: vrstaZaPrikaz || "application/octet-stream" }));
        if (!vrstaZaPrikaz && prozor) { prozor.close(); prozor = null; }
        if (prozor) prozor.location.href = adresa;
        else { var veza = document.createElement("a"); veza.href = adresa; veza.download = z.naziv; document.body.appendChild(veza); veza.click(); veza.remove(); }
        setTimeout(function () { URL.revokeObjectURL(adresa); }, 120000);
      }).catch(function () { if (prozor) prozor.close(); });
    }
    else if (a === "ukloni-prilog") {
      var tU = ciljDokaza(d.cilj, d.o); if (!tU) return;
      var zaU = tU.dokazi.filter(function (x) { return x.id === d.id; })[0]; if (!zaU) return;
      var polozajU=tU.dokazi.indexOf(zaU);
      tU.dokazi.splice(polozajU, 1);
      if (d.cilj === "odbor") tU.stanje = tU.dokazi.length ? "za_potvrdu" : "otvoreno";
      pogled.napomene[kljucPriloga(d.cilj, d.o)] = "";
      if (spremi()) ocistiPrilog(zaU.prilog);
      else if (["doprinos","mentorstvo","opci","horizontalni"].includes(d.cilj)) tU.dokazi.splice(polozajU,0,zaU);
      crtaj(true);
    }
    else if (a === "ukloni-doprinos") {
      var zaUkl = predmet.doprinosi[+d.i]; if (!zaUkl || !zaUkl.dodan_u_aplikaciji) return;
      if (zaUkl.dokazi?.length && !confirm("Ukloniti "+zaUkl.oznaka+" i sve priloge uz taj kriterij? Za isključenje iz zbroja dovoljno je skinuti kvačicu.")) return;
      predmet.doprinosi.splice(+d.i, 1); pogled.napomene = {};
      if (spremi()) (zaUkl.dokazi || []).forEach(function (x) { ocistiPrilog(x.prilog); });
      else predmet.doprinosi.splice(+d.i,0,zaUkl);
      crtaj(true);
    }
    else if (a === "dodaj-mentorstvo" || a === "uredi-mentorstvo") {
      let i = +d.i;
      if (a === "dodaj-mentorstvo") {
        predmet.mentorstva = predmet.mentorstva || [];
        i = predmet.mentorstva.length;
        predmet.mentorstva.push({ uid: P.noviId(), student: "", ustanova: predmet.pristupnik.ustanova_kratko || predmet.pristupnik.ustanova || "", datum: null, naslov: "", vrsta: "diplomski rad", uloga: "mentor", dokazi: [], dodan_u_aplikaciji: true });
        spremi(); crtaj(true);
      }
      const red = document.querySelector('[data-uvjet="mentorstvo-' + i + '"]');
      prikaziObranu(red);
      red?.querySelector('[data-k="student"]').focus();
    }
    else if (a === "zatvori-mentorstvo") {
      prikaziObranu(null);
      document.querySelector('[data-a="uredi-mentorstvo"][data-i="' + (+d.i) + '"]')?.focus();
    }
    else if (a === "ukloni-mentorstvo") {
      var mU = (predmet.mentorstva || [])[+d.i]; if (!mU || !mU.dodan_u_aplikaciji) return;
      predmet.mentorstva.splice(+d.i, 1); pogled.napomene = {};
      if (spremi()) {
        prikaziObranu(null);
        (mU.dokazi || []).forEach(function (x) { ocistiPrilog(x.prilog); });
      }
      else predmet.mentorstva.splice(+d.i,0,mU);
      crtaj(true);
      document.querySelector('[data-a="dodaj-mentorstvo"]')?.focus();
    }
    else if (a === "pocni-iznova") {
      iznova.otvori({
        ime:vlastitiPredmet() && predmet.pristupnik.ime!=="Ime i prezime" ? predmet.pristupnik.ime : "Zvanje · lokalni podaci",
        preuzmi:brojIzmjena() && imaSpremiste() ? async()=>{
          const paket=await sloziArhivu(null,null,true);
          await preuzmi(paket.blob,paket.naziv);
        }:null
      });
    }
    else if (a === "preuzmi-arhivu") { if (imaSpremiste()) preuzmiArhivu(); }
    else if (a === "novi-predmet") {
      if (dobrodoslica && brza().sadasnje && brza().sadasnje !== "nema" && pogled.greske["brza:datum"]) {
        document.getElementById("izbor-brza").focus();
        return;
      }
      zapocniPredmet(dobrodoslica ? odgovoriBrze() : null);
    }
    else if (a === "pokretanje-iz-odluke") {
      // Isti put kao kod ručnog odabira u kalendaru, s istom provjerom datuma.
      var poljeP = document.querySelector('.izbor-kalendar[data-a="postupak"][data-k="datum_pokretanja"]');
      if (poljeP && M.jeDatum(d.d)) { poljeP.value = d.d; poljeP.dispatchEvent(new Event("change", { bubbles: true })); }
    }
    else if (a === "kalendar") {
      var kal = M.kalendar(predmet, pravila, danas);
      var reciK = function (t) { var m = document.getElementById("kalendar-poruka"); if (m) m.textContent = t; };
      if (!kal.dogadjaji.length) { reciK("Nema rokova koji tek dolaze."); return; }
      preuzmi(new Blob([kal.tekst], { type: "text/calendar;charset=utf-8" }), "zvanje_rokovi.ics").then(function () { reciK("Rokovi su preuzeti u datoteci zvanje_rokovi.ics."); }).catch(function (err) { reciK(porukaPreuzimanja(err)); });
    }
    else if (a === "dohvati-doi") { Z.radUvoz.dohvatiDoi(el, rad(d.o)); }
    else if (a === "provjeri-doi") { Z.radUvoz.provjeriObavijesti(el, rad(d.o)); }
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
      predmet = prazanPredmet(); pogled.odgovori = null; pogled.uredi_rad = null; pogled.greske = {}; pogled.napomene = {};
      obavijesti = obavijesti.filter(function (x) { return x.id === "pohrana" || x.id === "nesacuvano"; });
      osigurajPut();
      var vracenoSpremljeno = spremi();
      pohrana.poruka = "Otvoren je prazan predmet." + (sacuvano ? " Prethodno stanje je sačuvano." : (imaIzmjena ? " Prethodno stanje nije sačuvano." : "")) + (vracenoSpremljeno || !pohrana.radi ? "" : " Promjena se nije mogla upisati u preglednik, pa će se pri idućem otvaranju prikazati ranije spremljeno stanje.");
      crtaj(true);
    }
    else if (a === "ponisti-vracanje" || a === "vrati-kopiju") {
      vratiSacuvanuKopiju(a,d).catch(err => {
        pogled.napomene.kopija = "Kopija nije vraćena. " + err.message;
        crtaj(true);
      });
    }
    else if (a === "preuzmi-spremljenu-kopiju") {
      var kk = kopije()[+d.i]; if (!kk) return;
      var sadrzaj = kk.predmet ? JSON.stringify(P.sigurnosnaKopija(kk.predmet, null, kk.vrijeme, GRADNJA), null, 2) : String(kk.sirovo || "");
      preuzmi(new Blob([sadrzaj], { type: "application/json" }), "zvanje_kopija_" + String(kk.vrijeme).slice(0, 10) + ".json").catch(function (err) { pogled.napomene.kopija = porukaPreuzimanja(err); crtaj(true); });
    }
    else if (a === "primijeni-odgovore") {
      var od = pogled.odgovori, po = predmet.postupak;
      const ponuda = ponudaPutova(od), rucno = !ponuda.n.pravila_unesena;
      if (!rucno && !ponuda.odabrani) return;
      if (od.sadasnje && od.sadasnje !== "nema" && (!rucno || od.datum_posljednjeg_izbora)) {
        const pdi = M.provjeriDatum("datum_posljednjeg_izbora", od.datum_posljednjeg_izbora, predmet, ponuda.propis, danas);
        if (!pdi.ok) {
          pogled.greske["odgovor:datum_posljednjeg_izbora"] = pdi.poruka;
          pogled.greske.odgovori = "Odgovori nisu primijenjeni. Provjerite datum posljednjeg izbora u koraku 05.";
          crtaj(true);
          document.querySelector('[data-a="odgovor"][data-k="datum_posljednjeg_izbora"]').focus();
          return;
        }
      }
      po.odabrani_put = rucno ? null : ponuda.odabrani.oznaka;
      obavijesti = obavijesti.filter(x => x.id !== "put");
      var izborPrije = M.djelatniIzbor(po);
      var zapis = zapisPolja(od.podrucje, od.polje);
      if (po.polje_sifra !== od.polje || po.podrucje_sifra !== od.podrucje) {
        predmet.pristupnik.podrucje = zapis ? zapis.podrucje_naziv.toLowerCase() : "";
        predmet.pristupnik.polje = zapis?.sifra ? zapis.naziv.toLowerCase() : "";
      }
      po.vrsta_mjesta = od.vrsta_mjesta; po.sadasnje = od.sadasnje; po.ciljno = od.ciljno; po.podrucje_sifra = od.podrucje; po.polje_sifra = od.polje; po.zaposlenik = od.zaposlenik; po.natjecaj_otvoren = od.natjecaj_otvoren;
      if (ponuda.n.nepotpun) po.nepotpun = true;
      else delete po.nepotpun;
      if (od.sadasnje !== "nema") {
        po.datum_posljednjeg_izbora = od.datum_posljednjeg_izbora || null;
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
      osigurajPut(); spremi();
      location.hash = "#radovi";
    }
    else if (a === "odbaci-odgovore") {
      pogled.odgovori = null; pogled.greske = {};
      if (cekaOsvjezenje) preuzmiIzPohrane();
      crtaj(true);
    }
    else if (a === "izvan-vrednovanja") {
      const zapis=rad(d.o);
      if (zapis) promijeniObuhvat(zapis,!!el.closest("#sljedeci"));
    }
    else if (a === "tekst-rada") {
      pogled.uredi_rad=d.o;
      crtaj(true);
      const box=document.querySelector("#uredjivac .tr-pregled");
      if(box){
        box.open=true;
        box.querySelector("summary").focus({preventScroll:true});
        box.scrollIntoView({block:"start"});
      }
    }
    else if (a === "uredi-rad") { pogled.uredi_rad = d.o; crtaj(true); var ur = document.getElementById("uredjivac"); if (ur) { ur.scrollIntoView({ block: "start" }); var prvo = ur.querySelector("input"); if (prvo) prvo.focus({ preventScroll: true }); } }
    else if (a === "zatvori-uredjivanje") { var bio = pogled.uredi_rad; pogled.uredi_rad = null; crtaj(true); var g = [].slice.call(document.querySelectorAll('button[data-a="uredi-rad"]')).filter(function (x) { return x.getAttribute("data-o") === bio; })[0]; if (g) g.focus(); }
    else if (a === "do-prijenosa") Z.razdoblja.slijedi(Z.razdoblja.korak(predmet));
    else if (a === "do-iznosa" || a === "do-razdoblja") {
      Z.razdoblja.slijedi({selector:a==="do-razdoblja" ? '[data-rz-polje="granica"]' : '[data-a="raniji"][data-k="'+d.k+'"]'});
    }
    else if (a === "dodaj-rad") {
      var oz = novaOznaka();
      predmet.radovi.push({ uid: P.noviId(), oznaka: oz, godina: +danas.slice(0, 4), kratki_naslov: "Novi rad " + oz, naslov: "", autori: [], broj_autora: 1, casopis: "", izdanje: "", casopis_kljuc: "", vrsta: "clanak", skupina: null, kvartil: null, samostalni: false, glavni_autor: false, hrvatski: false, baza: "", wos_scopus: false, urednik: false, zbornik: false, ubrojen: false, stanje: "otvoreno", dopune: [], pitanja: [], doi: null, datoteka: null, url: null, razdoblje: "nakon", autorstvo_dokumentirano: false, status_objave: "objavljen", recenziran: null, datum_objave: null, datum_prihvata: null, ranije_bodovan: null, razlog_iskljucenja: "", dokazi: [], dodan_u_aplikaciji: true, prikaz: {} });
      /* Ako je druga kartica u međuvremenu dodala rad s istom oznakom, spajanje je ovom radu dalo novu. Uređivač prati rad, a ne oznaku. */
      prikaziRad(); pogled.uredi_rad = oz; spremi(); crtaj(true);
      var nu = document.getElementById("uredjivac"); if (nu) { nu.scrollIntoView({ block: "start" }); var pi = nu.querySelector('[data-k="naslov"]'); if (pi) pi.focus({ preventScroll: true }); }
    }
    else if (a === "ukloni-rad") {
      r=rad(d.o);
      if (!r?.dodan_u_aplikaciji) return;
      const naziv=r.naslov || r.kratki_naslov || "";
      if(!window.confirm("Ukloniti zapis "+r.oznaka+" iz predmeta?\n"+naziv+
        "\n\nBrišete zapis i njegove poveznice na dokaze. Prilozi koji se koriste drugdje ostaju spremljeni."+
        (M.izvanVrednovanja(r)?"":"\n\nAko rad samo želite preskočiti, odaberite „Odustani” pa „Izdvoji”."))) return;
      const i=predmet.radovi.indexOf(r);
      predmet.radovi.splice(i,1);
      if(spremi()) {
        if(pogled.uredi_rad===r.oznaka) pogled.uredi_rad=null;
        if(predmet.radovi.length) pogled.porukaRadova=r.oznaka+" je uklonjen iz predmeta.";
        (r.dokazi||[]).forEach(d=>ocistiPrilog(d.prilog));
        for (const zapis of [pogled.greske,pogled.napomene])
          for (const k of Object.keys(zapis)) if(k.startsWith("rad:"+r.oznaka+":")) delete zapis[k];
      } else predmet.radovi.splice(i,0,r);
      crtaj(true);
      fokusPorukeRada();
    }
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
    else if (["izradi-izvjesce","kratki-nacrt","paket-izvjesca","ispis-izvjesca","pregled-word","knjiga-pdf","predaja-zip"].includes(a)) {
      var poruka = document.getElementById("izvjesce-poruka");
      if (!Z.izvjesce || !window.docx) { poruka.textContent = "Knjižnica koja piše Word datoteke nije se učitala. U mapi Aplikacija provjerite postoji li datoteka sustav/docx.min.js. U objavljenoj inačici provjerite vezu s internetom i osvježite stranicu."; return; }
      o = ocjena();
      if (!o.odabrani && o.pravila_unesena) { poruka.textContent = "Odaberite put prije izrade izvješća."; return; }
      var snimka = P.kopija(predmet), meta = { izmjena: vlastitiPredmet() ? 0 : brojIzmjena(), otisak: OTISAK, danas: danas };
      var kratki = a === "kratki-nacrt", paketWord = a === "paket-izvjesca";
      var izlaz = kratki ? "Sazeti prikaz.docx" : "Dokaz III izvjesce nacrt.docx";
      var putOpisa = o.odabrani ? o.odabrani.naziv : "Nacrt bez bodovanja";
      el.disabled = true; poruka.textContent = "Pripremam dokument…";
      const vrsta=Z.obrada.opseg(snimka,!!o.odabrani);
      if(vrsta==="povjerenstvo"&&!kratki)izlaz="Izvjesce_povjerenstva.docx";
      const sklop=async()=>{
        if(a==="knjiga-pdf"||a==="predaja-zip"){
          await Z.izdavanje.paket(a,snimka,o,meta,pripremiWord,preuzmi,poruka);
          return;
        }
        const blob=await pripremiWord(snimka,o,kratki,meta);
        if (a === "ispis-izvjesca" || a==="pregled-word") {
          await Z.ispis.open(blob);
          poruka.textContent = "Za PDF odaberite spremanje u dijalogu za ispis. Prijelom stranica može se razlikovati od Worda.";
          return;
        }
        if (paketWord) return preuzmiArhivu(new Uint8Array(await blob.arrayBuffer()),snimka);
        await preuzmi(blob,izlaz);
        poruka.textContent = "Pokrenuto je preuzimanje datoteke „" + izlaz + "”. " + putOpisa +
          ". Otvorite je u Wordu i provjerite sadržaj. Za nastavak rada s ispravama sačuvajte i ZIP.";
        if (poruka.isConnected) {
          if(!kratki) {
            poruka.dataset.word="true";
            Z.sljedeci.uskoro();
          }
          poruka.scrollIntoView({block:"nearest"});
        }

      };
      sklop().catch(function (err) {
        poruka.textContent = (err && err.code ? "" : "Izvješće nije izrađeno. ") + porukaPreuzimanja(err).replace(/^Datoteka nije izrađena\. /, "");
      }).then(function () { el.disabled = false; });
    }
  });

  function primijeniAdresu() {
    var d = dijeloviAdrese();
    if (d[0] === "dopune") Z.dopisi.select(d[1]);
    if (d[0] === "izvjesce" && d[1]) Z.list.select(d[1]);
    if (d[0] === "radovi" && (!d[1] || d[1] === "popis")) prikaziRad();
    if (d[0] === "radovi" && d[1] === "izvan") { prikaziRad(); pogled.karticaRadova="izvan"; }
    if (d[0] === "radovi" && d[1] && rad(d[1])) {
      pogled.uredi_rad = d[1];
      prikaziRad(rad(d[1]));
    }
    return d;
  }
  var sekcijeIzvjesca = { isprave: "#rl-odabir", formulacije:"#fi-pregled > summary", dorade:"#dorade > summary", tekst: '[data-odbor="zivotopis"]', izvoz: "#izvjesce-izvoz", podaci: "#izvjesce-podaci input", pregled: "#pregled-nacrta" };
  function nakonAdrese(d) {
    if(d[0]==="doprinosi" && d[1]==="recenzije") { Z.recenzije.prikazi();return; }
    if(d[0]==="opci" && ["nastava","mentorstva"].includes(d[1])) {
      const odabir=document.querySelector("#opci-odabir");
      if(odabir){odabir.value=d[1];prikaziOpciOdjeljak(odabir);}
      const popis=document.getElementById(d[1]==="nastava"?"nt-popis":"mentorstva");
      popis?.focus({preventScroll:true});
      popis?.scrollIntoView({block:"start"});
      return;
    }
    if(d[0]==="doprinosi" && /^[ABC]\d{1,3}$/.test(d[1])) {
      document.getElementById("katalog")?.dispatchEvent(new Event("otkrij-kriterij"));
      const okvir=document.querySelector('[data-kod="'+d[1]+'"]');
      okvir?.focus({preventScroll:true});
      okvir?.scrollIntoView({block:"center"});
      return;
    }
    if(d[0]==="pocetak" && d[1]==="zaposlenje"){
      const podaci=document.getElementById("pocetak-zaposlenje");
      if(podaci){podaci.open=true;podaci.querySelector("summary").focus();podaci.scrollIntoView({block:"start"});}
      return;
    }
    if (["pocetak","arhiva"].includes(d[0]) && d[1] === "kopije") {
      const odjeljak = document.getElementById("pocetak-kopije");
      if (odjeljak) {
        odjeljak.open = true;
        odjeljak.querySelector("summary").focus();
      }
      return;
    }
    if ((d[0] === "radovi" && ["popis","bodovi","izvan"].includes(d[1])) || (d[0] === "pregled" && d[1] === "rokovi")) {
      const dio = document.getElementById(d[1]==="izvan"?"radovi-popis":d.join("-"));
      if (dio) {
        if (dio.tagName==="DETAILS") dio.open=true;
        (dio.querySelector(":scope > summary") || dio).focus({preventScroll:true});
        dio.scrollIntoView({block:"start"});
      }
      return;
    }
    if(d[0]==="kako" && d[1]==="propisi") {
      const izvori=document.getElementById("propisi");
      izvori?.focus({preventScroll:true});
      izvori?.scrollIntoView({block:"start"});
      return;
    }
    if(d[0]==="pocetak" && d[1]==="izbor") {
      const polje=document.querySelector("#izbor-odgovor")||document.querySelector("#izbor-brza");
      if(polje) {polje.focus({preventScroll:true});polje.scrollIntoView({block:"center"});}
      return;
    }
    if (d[0] === "pocetak" && ["brza","podaci","postupak"].includes(d[1])) {
      const odjeljak = document.getElementById("pocetak-" + d[1]) || document.getElementById("pocetak-brza");
      if (odjeljak) {
        const fokus = d[1] === "postupak" ? odjeljak : odjeljak.querySelector('input[data-k="ime"]') || odjeljak;
        fokus.focus({preventScroll:true});
        odjeljak.scrollIntoView({block:"start"});
      }
      return;
    }
    if (d[0] === "izvjesce" && Object.hasOwn(sekcijeIzvjesca, d[1])) {
      var fokusIzvjesca = document.querySelector(sekcijeIzvjesca[d[1]]);
      if (fokusIzvjesca) {
        var detalji = fokusIzvjesca.closest("details");
        if (detalji) detalji.open = true;
        fokusIzvjesca.focus({preventScroll:true});
        var odjeljakIzvjesca = d[1] === "isprave" ? document.getElementById("radni-list") : detalji || fokusIzvjesca;
        odjeljakIzvjesca.scrollIntoView({block:"start"});
      }
      return;
    }
    var cilj = d[0] === "dopune" && d[1] ? document.getElementById("ev-detalji") : (d[0] === "izvjesce" && d[1]) ? document.getElementById("radni-list") : (d[0] === "radovi" && d[1] ? document.getElementById("uredjivac") : null);
    if (cilj) cilj.scrollIntoView({ block: "start" });
  }
  /* Unutar istog izvješća sačuvaj otvoreni prijepis i nepotvrđeni odabir pri skoku. */
  document.addEventListener("click", function (ev) {
    if (ev.defaultPrevented || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    var veza = ev.target.closest('a[href^="#izvjesce-"]');
    if (!veza || trenutni() !== "izvjesce") return;
    var dio = veza.hash.slice("#izvjesce-".length);
    if (!Object.hasOwn(sekcijeIzvjesca, dio)) return;
    ev.preventDefault();
    nakonAdrese(["izvjesce", dio]);
  });
  window.addEventListener("beforeunload", function (ev) {
    if (!iznova.odlazak() && neprimijenjeniOdgovori()) {
      ev.preventDefault();
      ev.returnValue = true;
    }
  });
  window.addEventListener("hashchange", function () { var d = primijeniAdresu(); crtaj(false, true); nakonAdrese(d); Z.sljedeci.nakonAdrese(); });
  // Bez spremljenog predmeta ni izravna poveznica ne otvara tuđe podatke.
  var dobrodoslica = !pohrana.redni;
  Z.knjigaUI.povezi({get:()=>predmet,save:(redraw=true)=>{const ok=spremi("Raspored dokaznih isprava");if(redraw)crtaj(true);return ok;}});
  Z.izdavanje.povezi({get:()=>predmet,primijeni:next=>{
    const issues=provjeri(next);
    if(issues.length)throw Error(issues[0]);
    const old=predmet;
    predmet=next;
    if(!spremi("Prenesena polja iz odabranih obrazaca")){predmet=old;throw Error(pohrana.poruka);}
    crtaj(true);
  }});
  Z.stol.povezi({
    get:()=>predmet,aktivan:()=>!dobrodoslica,ocjena,izracun:ocjenaZaPovijest,
    rezim:o=>pravila.rezimi[o.odabrani?.rezim],stavke:o=>Z.evidencija.pregled(predmet,o),
    ponovi:()=>nakonAdrese(primijeniAdresu()),preuzmi,
    nakonZatvaranja:()=>{if(cekaOsvjezenje&&!neprimijenjeniOdgovori())preuzmiIzPohrane()},
    word:()=>pripremiWord(P.kopija(predmet),ocjena(),false,{izmjena:vlastitiPredmet()?0:brojIzmjena(),otisak:OTISAK,danas}),
    spremiPortfelj(p,novo){
      const r=procitajPohranu(), sada=r.stanje==="u_redu"?r.omotnica.predmet:r.stanje==="nema"?izvorniPredmet():null;
      if(p!==predmet||!sada||!P.jednako(sada,baza))throw Error("Predmet se promijenio. Kopirajte unos pa ponovno otvorite portfelj.");
      const prije=p.portfelj;
      if(Z.stol.provjeriPortfelj({portfelj:novo}).length)throw Error("Provjerite duljinu teksta i godinu.");
      p.portfelj=novo;
      if(!spremi("Akademski portfelj")){
        if(prije)p.portfelj=prije;else delete p.portfelj;
        throw Error(pohrana.poruka);
      }
    }
  });
  Z.dorade.povezi({
    get:()=>predmet,stavke:()=>Z.evidencija.pregled(predmet,ocjena()),rezim:()=>ocjena().odabrani?.rezim,
    spremi(novo){
      const r=procitajPohranu(), sada=r.stanje==="u_redu"?r.omotnica.predmet:r.stanje==="nema"?izvorniPredmet():null;
      if(!sada || !P.jednako(sada,baza))throw Error("Druga kartica promijenila je predmet. Kopirajte tekst pa ponovite unos.");
      const prije=predmet.dorade;
      predmet.dorade=novo;
      if(!spremi("Pregled povjerenstva")){
        if(prije)predmet.dorade=prije;else delete predmet.dorade;
        throw Error(pohrana.poruka);
      }
    }
  });
  Z.formulacijeUI.povezi({
    get:()=>predmet,rezim:()=>ocjena().odabrani?.rezim,veza:vezaPriloga,
    field:()=>predmet.pristupnik.polje || zapisPolja(predmet.postupak.podrucje_sifra,predmet.postupak.polje_sifra)?.naziv || "",
    dodaj:(k,file)=>ucitajPriloge([file],"odbor",k),
    spremi(d,n){
      const r=procitajPohranu(), sada=r.stanje==="u_redu"?r.omotnica.predmet:r.stanje==="nema"?izvorniPredmet():null;
      if(!sada || !P.jednako(sada,baza)) throw Error("Predmet se promijenio. Kopirajte tekst pa ponovno otvorite izvor.");
      if(!Z.formulacije.valjan(n))throw Error("Provjerite duljinu teksta i sva polja za uvrštavanje.");
      const stari=d.nacrt_izvora;
      d.nacrt_izvora=n;
      if(!spremi("Uređena formulacija uz izvor")){
        if(stari)d.nacrt_izvora=stari;else delete d.nacrt_izvora;
        throw Error(pohrana.poruka);
      }
      Z.dorade.osvjeziNavode(predmet,ocjena().odabrani?.rezim);
      Z.uputnice.upozori(predmet);
    }
  });
  racun?.bind({
    get:()=>predmet, started:()=>vlastitiPredmet() && !dobrodoslica,
    manual:()=>!ocjena().pravila_unesena,
    field:()=>predmet.pristupnik.polje || zapisPolja(predmet.postupak.podrucje_sifra,predmet.postupak.polje_sifra)?.naziv || "",
    archive:async()=>(await sloziArhivu(null,null,true)).blob,
    populated:popunjenPredmet,
    restore:(blob,provjeriVerziju)=>uveziArhivu(blob,true,false,provjeriVerziju),
    apply:fn=>{
      const next=P.kopija(predmet);
      fn(next);
      const issues=provjeri(next);
      if (issues.length) throw Error(issues[0]);
      predmet=next;
      const saved=spremi();
      crtaj(true);
      return saved;
    }
  });
  Z.nastava.bind({get:()=>predmet,save:nova=>{
    const stara=predmet.opci_uvjeti.nastava;
    primijeniDokaz(stara,nova,{podrucje:"opci",k:"nastava",stara,nova});
    crtaj(true);
  }});
  Z.analiza.bind({get:()=>predmet,preview:p=>M.ocijeniPredmet(p,pravilaZa(p),danas).odabrani,apply:next=>{
    const issues=provjeri(next);
    if(!issues.length) issues.push(...probniPrikaz(next));
    if(issues.length) throw Error(issues[0]);
    predmet=next;
    const saved=spremi();
    crtaj(true);
    return saved;
  }});
  Z.zaposlenje.povezi({get:()=>predmet,save:spremi,today:danasnji});
  Z.tekstRadaUI.povezi({get:()=>predmet,save:spremi,kontekst:r=>kontekstTeksta(r,ocjena().odabrani)});
  Z.list.bind({get:()=>predmet, free:()=>!ocjena().pravila_unesena, save:spremi, draw:()=>crtaj(true),
    refresh:()=>{
      const box=document.getElementById("izvjesce-otvoreno");
      if(!box)return;
      const open=box.querySelector("details")?.open;
      box.innerHTML=Z.dopisi.otvoreno(predmet,ocjena());
      if(open&&box.firstElementChild)box.firstElementChild.open=true;
    },
    upload:ucitajGumb,note:napomenaPriloga,list:popisPriloga});
  Z.dopisi.bind({get:()=>predmet,score:ocjena,rules:()=>pravila,save:spremi,draw:()=>crtaj(true),upload:ucitajGumb,
    note:napomenaPriloga,list:popisPriloga,link:vezaPriloga,download:preuzmi,today:danasnji});
  // Pohrana izvornika ne stvara potvrdu, obranu ni odluku o ispunjenosti kriterija.
  function kljucDokaza(nova,promjena) {
    if (!promjena) return kljucPriloga("doprinos",predmet.doprinosi.indexOf(nova));
    return kljucPriloga(promjena.podrucje,promjena.podrucje==="mentorstvo"?promjena.indeks:promjena.k);
  }
  // Cijeli odabir ulazi u predmet odjednom, nakon provjere svih novih privitaka.
  async function priloziIzvore({ctx,odabir,indeks,izvori,opis,aktivno}) {
    const {predmet:p,rezim}=ctx;
    const bezObrane=odabir.podrucje==="mentorstvo" && indeks==null;
    const podrucje=bezObrane?null:odabir.podrucje;
    const k=bezObrane?"A1":odabir.oznaka;
    const kat=!podrucje && izKataloga(rezim,k);
    if(!podrucje && !kat) throw Error("Odaberite kriterij uz koji želite spremiti dokaze.");
    const stara=podrucje?Z.opciDokaz.red(p,podrucje,k,indeks):p.doprinosi.find(x=>x.rezim===rezim && x.oznaka===k);
    if(podrucje==="mentorstvo" && !stara) throw Error("Odaberite postojeću obranu.");
    const nova=stara?{...stara}:!podrucje?{...noviDoprinos(kat,rezim),ubrojen:false}:
      podrucje==="horizontalni"?{oznaka:k,naziv:odabir.naziv,ubrojen:false,ostvareno:"",stanje:"otvoreno"}:
      {stanje:"otvoreno",vrijednost:""};
    nova.dokazi=[...(stara?.dokazi||[])];
    const novi=[], postojeci=D.priloziPredmeta(p);
    const provjeri=()=>{
      if(!aktivno() || p!==predmet || ocjena().odabrani?.rezim!==rezim)
        throw Error("Predmet ili postupak se promijenio. Ponovno otvorite dokaz.");
    };
    try {
      provjeri();
      let broj=0;
      for(const izvor of izvori) {
        const {file,bajtovi,sha256}=izvor;
        if(nova.dokazi.some(x=>x.sha256===sha256)) continue;
        const ime=izvor.vrsta==="web" || izvor.vrsta==="tekst" ? "Izvadak-"+k+"-"+sha256.slice(0,8)+".txt":D.sigurnoIme(file.name);
        const tip=D.vrsta(ime,file.type);
        const valja=D.provjeri(ime,tip,file.size);
        if(!valja.ok) throw Error(valja.poruka);
        let z=await D.zajednickiIzvor(postojeci,sha256,Z.citanje.sha);
        if(!z) {
          z=await D.spremi(ctx.id,ime,tip,bajtovi);
          novi.push(z.id);
        }
        const podrijetlo=izvor.vrsta==="datoteka"?{}:{
          ...(izvor.url?{url:izvor.url}:{}),
          izvor_dokaza:{vrsta:izvor.vrsta,naslov:izvor.naslov,dohvaceno:izvor.dohvaceno}
        };
        nova.dokazi.push({id:P.noviId(),naziv:ime,prilog:z.id,vrsta:z.vrsta,velicina:z.velicina,sha256,dodano:ctx.dan,...podrijetlo});
        broj++;
        provjeri();
      }
      if(!broj) throw Error("Odabrani su dokumenti već priloženi uz ovu stavku.");
      if(!podrucje && opis && !nova.ostvareno) nova.ostvareno=opis;
      const promjena=podrucje?{podrucje,k,indeks,stara,nova}:null;
      primijeniDokaz(stara,nova,promjena);
      Z.formulacijeUI.pripremi(predmet,nova.dokazi.slice(stara?.dokazi?.length||0),izvori);
      const poruka="Spremljeno priloga · "+broj+(broj<izvori.length?" · preskočeni duplikati "+(izvori.length-broj):"")+
        (k==="nastava"?". Norme se upisuju tek nakon potvrde izračuna.":". Za pregled odaberite „Provjeri” uz prilog.");
      pogled.napomene[kljucDokaza(nova,promjena)]=poruka;
      if(bezObrane) {
        pogled.napomene.priloziObrana="Izvornici su uz A1 u Doprinosima. Odaberite „Provjeri” uz prilog za unos obrana.";
        return {podrucje:"izvoriObrana"};
      }
      return promjena;
    } catch(err) {
      novi.forEach(ocistiPrilog);
      throw err;
    }
  }

  function spremiRecenzije(recenzije,primijeni) {
    const r=procitajPohranu(), sada=r.stanje==="u_redu"?r.omotnica.predmet:r.stanje==="nema"?izvorniPredmet():null;
    if(!sada || !P.jednako(sada,baza)) throw Error("Predmet se promijenio. Ponovno otvorite popis.");
    const ranije=predmet;
    predmet={...predmet,recenzije,recenzije_primijeni:primijeni};
    try {
      if(!spremi("Uređen popis recenzija")) throw Error(pohrana.poruka);
    } catch (err) {predmet=ranije;throw err;}
    crtaj(true);
  }
  function primijeniDokaz(stara,nova,promjena,obrane) {
      const r=procitajPohranu(), sada=r.stanje==="u_redu"?r.omotnica.predmet:r.stanje==="nema"?izvorniPredmet():null;
      const lista=predmet.doprinosi;
      if (!pohrana.radi) throw Error("Pohrana preglednika nije dostupna. Omogućite spremanje podataka pa pokušajte ponovno.");
      if (!sada || !P.jednako(sada,baza) || (!promjena && stara && !lista.includes(stara))) throw Error("Predmet se promijenio. Ponovno otvorite dokaz.");
      const promjene=promjena?Z.opciDokaz.izmjene(predmet,promjena):
        {doprinosi:stara ? lista.map(x=>x===stara?nova:x) : lista.concat(nova)};
      if (obrane?.length && !promjena) Object.assign(promjene,Z.mentorstvaUvoz.izmjene(predmet,obrane,nova.dokazi));
      const ranije=predmet;
      predmet={...predmet,...promjene};
      try {
        if (promjena?.k==="datum_pokretanja" && promjena.v && !ocjena().odabrani)
          throw Error("Za ovaj datum odabrani postupak nije dostupan. Provjerite odabir na Početku.");
        if (!spremi()) throw Error(pohrana.poruka);
      } catch (err) {
        predmet=ranije;
        throw err;
      }
      delete pogled.napomene[kljucDokaza(nova,promjena)];
      if (nova?.oznaka==="A1" || obrane?.length) delete pogled.napomene.priloziObrana;
      if (promjena?.k==="nastava") ["nastava:normi_kumulativno","nastava:normi_nakon_izbora","postupak:udio"].forEach(x=>delete pogled.greske[x]);
      if (promjena?.k==="datum_pokretanja") delete pogled.greske["postupak:datum_pokretanja"];
    }

  Z.dokazKriterija.povezi({
    prilozi:priloziIzvore, primijeni:primijeniDokaz,
    predmet:()=>predmet, rezim:()=>ocjena().odabrani?.rezim,
    novi:noviDoprinos, stavka:izKataloga, ocisti:ocistiPrilog, veza:vezaPriloga, preuzmi,
    kontekst(opci) {
      const put=ocjena().odabrani, rezim=put?.rezim;
      if (!rezim) return null;
      const pr=pravila.rezimi[rezim], pravilo=pr.doprinosi;
      const ctx={predmet,rezim,razina:put.razina,vrste:VRSTE_OBRANE,id:ID,dan:danas,ime:predmet.pristupnik.ime==="Ime i prezime"?"":predmet.pristupnik.ime};
      if (opci) return {...ctx,pravila,katalog:Z.opciDokaz.katalog(put,pr)};
      return {...ctx,katalog:Object.values(pravilo.popis || {}).flat(),izPopisa:pravilo.iz_popisa || {}};
    },
    gotovo(kod,promjena) {
      crtaj(true);
      const attr=promjena?"data-uvjet":"data-kriterij";
      if (promjena?.podrucje==="mentorstvo") kod="mentorstvo-"+predmet.mentorstva.indexOf(promjena.nova);
      const red=promjena?.podrucje==="izvoriObrana"?document.getElementById("mentorstva"):
        Array.from(document.querySelectorAll("["+attr+"]")).find(el=>el.getAttribute(attr)===kod);
      if(red?.hidden)red.dispatchEvent(new Event("otkrij-kriterij",{bubbles:true}));
      const grupa=red?.closest("[data-opci-odjeljak]");
      if (grupa) {
        if (promjena?.podrucje==="mentorstvo") prikaziObranu(red);
        const izbor=document.getElementById("opci-odabir");
        izbor.value=grupa.dataset.opciOdjeljak;
        prikaziOpciOdjeljak(izbor);
      }
      if (red) {red.focus({preventScroll:true}); red.scrollIntoView({block:"start"});}
    }
  });
  Z.razdoblja.povezi({predmet:()=>predmet,spremi,crtaj});
  Z.ranijeIzvjesce?.povezi({
    predmet:()=>predmet, preuzmi, spremi, crtaj, danas, prilozi:f=>ucitajPriloge([f],"raniji",""),
    rezim:()=>pravila.rezimi[ocjena().odabrani?.rezim],
    kumulativno:()=>!!ocjena().odabrani?.uvjet("bodovi_kumulativno"),
    osvjeziDatum:(prije,novi)=>{
      razdobljeNaProvjeru(prije,novi);
      if (pogled.odgovori) pogled.odgovori.datum_posljednjeg_izbora=novi;
    }
  });
  Z.profil.povezi({
    predmet:()=>predmet,
    mjesto:()=>pogled.odgovori?.sadasnje || predmet.postupak.sadasnje,
    prihvati:polja=>{
      if (!vlastitiPredmet() || trenutni() !== "pocetak") return;
      const od=pogled.odgovori || (pogled.odgovori=odgovoriIzPredmeta());
      for (const [k,v] of Object.entries(polja)) {
        if (k === "sadasnje" && v !== od.sadasnje) {
          const sljedece = {nema:"docent",docent:"izvanredni",izvanredni:"redoviti",redoviti:"trajni"};
          if (!od.ciljno || sljedece[od.sadasnje] === od.ciljno) od.ciljno = sljedece[v] || v;
          od.sadasnje = v;
          if (!od.datum_posljednjeg_izbora) od.datum_posljednjeg_izbora = M.sacuvanaPovijest(predmet.postupak).datum || "";
        } else if (POLJA_PRISTUPNIKA.includes(k)) {
          predmet.pristupnik[k] = v;
        }
      }
      const ok=spremi();
      pogled.napomene.pristupnik = (ok ? "Označeni podaci preneseni su u obrazac." : statusPohrane()) +
        (neprimijenjeniOdgovori() ? " Provjerite radno mjesto i spremite postupak." : "");
      crtaj(true);
      if(ok && document.querySelector("#sljedeci:not([hidden])")) Z.sljedeci.prikaziKorak();
      else {
        const poruka=document.getElementById("pocetak-poruka");
        poruka.tabIndex=-1;
        poruka.focus({preventScroll:true});
        poruka.scrollIntoView({block:"center"});
      }
    }
  });
  Z.sljedeci.povezi({crtaj,koraci:KORACI,ctx:(o=ocjena())=>{
    const izmjena=neprimijenjeniOdgovori()?pogled.odgovori:null;
    const ponuda=izmjena?ponudaPutova(izmjena):null;
    const rucno=!(ponuda?ponuda.n.pravila_unesena:o.pravila_unesena);
    const od=izmjena||predmet.postupak, put=ponuda?ponuda.odabrani:o.odabrani;
    const polje=izmjena?zapisPolja(od.podrucje,od.polje):zapisPolja(od.podrucje_sifra,od.polje_sifra);
    const vrsta={izbor:"napredovanje",reizbor:"reizbor",natjecaj:"natječaj"};
    const odabir=[polje?.naziv || polje?.podrucje_naziv,put && vrsta[put.vrsta],
      put && razina(put.vrsta==="reizbor"?od.sadasnje:od.ciljno).naziv,put && pravila.rezimi[put.rezim]?.naziv.toLowerCase()].filter(Boolean).join(" · ");
    return {predmet,ocjena:o,put:o.odabrani,pravila,rucno,izmjena,odabir,ekran:trenutni(),
      get stanjeRadova(){return stanjeRadova(o.odabrani);},hrBroj,
      bezPuta:!rucno && !(ponuda?ponuda.odabrani:o.odabrani),
      pogreskaDatuma:pogled.greske["odgovor:datum_posljednjeg_izbora"],
      vlastiti:vlastitiPredmet() && !dobrodoslica};
  }});
  if (osigurajPut() || popravljeno) spremi();
  var pocetna = primijeniAdresu();
  crtaj(false);
  nakonAdrese(pocetna);
})();
