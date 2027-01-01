/* Usporedba je samo za čitanje. Dnevnik je dio lokalne omotnice, izvan predmeta i izvoza. */
(function (Z) {
  "use strict";
  const P = Z.pohrana, D = Z.datoteke;
  const granica = 20;
  const odjeljci = {
    pristupnik:"Podaci o pristupniku", postupak:"Postupak", zaposlenje:"Radni odnos",
    radovi:"Radovi", raniji_radovi:"Ranije vrednovani radovi", raniji_bodovi:"Raniji bodovi",
    dorade:"Dorade povjerenstva", tudji_radovi:"Pogrešno pripisani radovi", portfelj:"Akademski portfelj",
    doprinosi:"Doprinosi", horizontalni:"Horizontalni kriteriji", mentorstva:"Mentorstva",
    recenzije:"Recenzije", recenzije_primijeni:"Primjena popisa recenzija",
    citiranost:"Citiranost", dopune:"Dopune", evidencija:"Isprave i predaja", odbor:"Izvješće"
  };
  const uvjeti = {
    doktorat:"Doktorat", upisnik:"Upisnik", nastava:"Nastava", anketa:"Ankete", croris:"CroRIS",
    dodatni_uvjeti:"Dodatni uvjeti", nastupno_predavanje:"Nastupno predavanje"
  };
  const datum = iso => {
    const d = new Date(iso);
    return !iso || !Number.isFinite(d.getTime()) ? "nepoznat datum" :
      d.toLocaleString("hr-HR", {dateStyle:"medium", timeStyle:"medium"});
  };
  const prilozi = p => new Map(D.priloziPredmeta(p).map(x => [x.id,x]));
  function promjene(a,b) {
    const nazivi = Object.keys(odjeljci).filter(k => !P.jednako(a[k],b[k])).map(k => odjeljci[k]);
    if (a.odbor?.pocetakRada !== b.odbor?.pocetakRada) nazivi.push("Radni odnos");
    const kljucevi = new Set([...Object.keys(a.opci_uvjeti), ...Object.keys(b.opci_uvjeti)]);
    for (const k of kljucevi) {
      if (!P.jednako(a.opci_uvjeti[k],b.opci_uvjeti[k]))
        nazivi.push(Object.hasOwn(uvjeti,k) ? uvjeti[k] : "Opći uvjeti");
    }
    return [...new Set(nazivi)];
  }
  // Ne pohranjujemo tekst unosa, nazive datoteka ni starije osobne podatke.
  function mjere(p,ocijeni) {
    const o = ocijeni(p), put = o.odabrani;
    const nakon = put?.uvjet("bodovi_nakon"), karijera = put?.uvjet("bodovi_kumulativno");
    const iznos = u => u == null ? "bez izračuna" :
      u.ostvareno_broj == null ? "čeka podatke" : Z.motor.fmt(u.ostvareno_broj);
    const n = p.opci_uvjeti.nastava, t = Z.nastava.izracun(p), rec = put?.recenzije;
    const broj = x => Number.isFinite(x) ? Z.motor.broj(x) : "—";
    return {
      "Radovi":p.radovi.length, "Prilozi u zapisu":prilozi(p).size, "Mentorstva":p.mentorstva.length,
      "Recenzije u popisu":p.recenzije?.length || 0,
      "Otvorene dorade povjerenstva":Z.dorade.broj(p),
      "Stavke portfelja":p.portfelj?.length||0,
      "Pogrešno pripisani radovi":p.tudji_radovi?.length||0,
      "Potvrđene recenzije u razdoblju":rec?.aktivno ? rec.broj : "bez primjene popisa",
      "Radni sati po kolegijima":broj(t.work), "Radni sati nakon izbora":broj(t.after),
      "Izračun normi po kolegijima":broj(t.total), "Izračun normi nakon izbora":broj(t.later),
      "Upisane norme ukupno":broj(n?.normi_kumulativno), "Upisane norme nakon izbora":broj(n?.normi_nakon_izbora),
      "Dokumentirani doprinosi":p.doprinosi.filter(d => d.stanje === "dokumentirano").length,
      "Radni bodovi":iznos(nakon || karijera), "Karijerni zbroj":iznos(karijera),
      "Otvorene stavke":Z.evidencija.otvoreno(p,o).length
    };
  }
  function usporedba(a,b,ocijeni) {
    const prije = mjere(a,ocijeni), poslije = mjere(b,ocijeni);
    return Object.keys(prije).filter(k => prije[k] !== poslije[k])
      .map(k => k + " " + prije[k] + " → " + poslije[k]);
  }
  function zapisi(omotnica) {
    const niz = omotnica?.povijest;
    return Array.isArray(niz) ? niz.filter(x => x && typeof x.opis === "string" &&
      typeof x.vrijeme === "string" && typeof x.ucinak === "string").slice(0,granica) : [];
  }
  function zabiljezi(omotnica,stara,prethodni,radnja,ocijeni) {
    if (radnja === "novi") return;
    const niz = zapisi(stara);
    const a = prethodni, b = omotnica.predmet;
    if (!P.jednako(a,b) || radnja) {
      const opis = [radnja,promjene(a,b).join(", ")].filter(Boolean).join(" · ") || "Podaci o predmetu";
      const ucinak = usporedba(a,b,ocijeni).join(" · ");
      const vrijeme = omotnica.spremljeno;
      // Više upisa u istom odjeljku svodimo na jedan samo kad nema promjene iznosa ili broja.
      if (!radnja && !ucinak && niz[0]?.opis === opis && !niz[0].ucinak &&
          Math.abs(Date.parse(vrijeme) - Date.parse(niz[0].vrijeme)) < 30000) niz.shift();
      niz.unshift({vrijeme,opis,ucinak});
    }
    omotnica.povijest = niz.slice(0,granica);
  }
  function primici(p,e) {
    const veze = D.priloziPredmeta(p);
    if (!veze.length) return "";
    const popis = new Map();
    for (const x of veze) {
      if (!popis.has(x.id)) popis.set(x.id, []);
      popis.get(x.id).push(x);
    }
    return '<details id="pv-primici"><summary>Prilozi u predmetu (' + popis.size + ')</summary>' +
      '<p class="tekst16">Uz svaki izvornik vidite kada je dodan i gdje se koristi. Usporedite otiske SHA-256 za provjeru sadržaja.</p>' +
      '<ol>' + [...popis.values()].map(grupa => {
        const x = grupa[0];
        return '<li>' + grupa.map(y => '<p><b>' + e(y.naziv) + '</b> · ' + e(y.uz) + ' · ' +
          (Z.motor.jeDatum(y.dodano) ? e(Z.motor.hrDatum(y.dodano)) : 'bez datuma') + '</p>').join("") +
          '<p class="sitno">SHA-256 · <code>' + e(x.sha256 || "nema otiska") + '</code></p></li>';
      }).join("") + '</ol></details>';
  }
  function prikaz(omotnica,e,p) {
    const redovi = zapisi(omotnica);
    return '<section class="pv-pregled stupac g16" aria-labelledby="pv-naslov">' +
      '<h2 id="pv-naslov">Stanje u ovom pregledniku</h2>' +
      '<div class="pv-stanje"><div><h3>Zadnje spremanje</h3><p>' +
      (omotnica?.spremljeno ? e(datum(omotnica.spremljeno)) : "Nema spremljenog zapisa.") +
      '</p></div><div><h3>Zadnja provjera priloga</h3><div id="pv-provjera" role="status">Provjeravam…</div></div></div>' +
      primici(p,e) + '<details id="pv-povijest"><summary>Povijest izmjena (' + redovi.length + ')</summary>' +
      '<p class="tekst16">Ovdje se vidi do ' + granica + ' zadnjih izmjena u ovom pregledniku. Za povrat ranijeg stanja otvorite sačuvane kopije.</p>' +
      (redovi.length ? '<ol>' + redovi.map(x => '<li><time>' + e(datum(x.vrijeme)) + '</time><div>' +
        e(x.opis) + (x.ucinak ? '<p class="tekst16">' + e(x.ucinak) + '</p>' : '') + '</div></li>').join("") + '</ol>' :
        '<p>Još nema zabilježenih izmjena.</p>') + '</details></section>';
  }
  async function provjeri(p,e) {
    const cilj = document.getElementById("pv-provjera");
    if (!cilj) return;
    const svi = prilozi(p), problemi = [];
    let bezSazetka = 0;
    for (const x of svi.values()) {
      if (!cilj.isConnected) return;
      try {
        const z = await D.dohvati(x.id);
        if (!z) problemi.push("Nedostaje " + x.naziv + " · " + x.uz);
        else if (!x.sha256) bezSazetka++;
        else if (await Z.citanje.sha(z.podaci) !== x.sha256)
          problemi.push("Sadržaj se razlikuje · " + x.naziv + " · " + x.uz);
      } catch {
        problemi.push("Provjera nije uspjela · " + x.naziv + " · " + x.uz);
      }
    }
    cilj.innerHTML = e(datum(new Date())) + '<p class="tekst16">' +
      (svi.size ? "Sadržaj odgovara zapisu za " + (svi.size-problemi.length-bezSazetka) + " od " + svi.size + " priloga." : "Nema priloženih datoteka.") +
      (bezSazetka ? " Provjerena je samo dostupnost za " + bezSazetka + "." : "") + '</p>' +
      (problemi.length ? '<ul class="pv-paznja">' + problemi.map(t => '<li>' + e(t) + '</li>').join("") + '</ul>' : "");
  }
  function potvrde(p) {
    const popis = new Map();
    function dodaj(kljuc,naziv,x) {
      if (x?.stanje === "dokumentirano" || x?.ubrojen === true || x?.ranije_bodovan === true ||
          x?.predaje?.length || x?.stanje === "spremno" || x?.vrsta === "potvrda" ||
          x?.stanje === "zaprimljeno" || x?.dokazi?.some(d => d?.potvrda?.potvrdjeno && !d.nepotpuno))
        popis.set(kljuc,{naziv,x});
    }
    for (const [k,v] of Object.entries(p.opci_uvjeti)) dodaj("opci:"+k,uvjeti[k] || k,v);
    for (const k of ["radovi","doprinosi","horizontalni","mentorstva","dopune","recenzije"]) {
      (p[k] || []).forEach((x,i) => {
        const oznaka = x.oznaka || (i+1);
        dodaj(k+":"+(P.kljucZapisa(x) || x.id || i),odjeljci[k]+" · "+oznaka,x);
      });
    }
    dodaj("raniji_bodovi","Raniji bodovi",p.raniji_bodovi);
    for (const x of p.odbor?.stavke || []) dodaj("odbor:"+x.id,x.naziv,x);
    for (const [k,v] of Object.entries(p.evidencija || {})) dodaj("evidencija:"+k,"Isprave · "+k,v);
    return popis;
  }
  function utjecaj(a,b,nedostatni) {
    const prije = potvrde(a), poslije = potvrde(b);
    const popis = [];
    for (const [k,{naziv,x}] of prije) {
      if (!poslije.has(k)) popis.push(naziv + " · uklanja se potvrda ili odabir");
      else if (!P.jednako(x,poslije.get(k).x)) popis.push(naziv + " · promijenjen zapis");
    }
    for (const [k,{naziv,x}] of poslije) {
      if (!prije.has(k)) popis.push(naziv + " · preuzima se iz kopije");
      if (x.dokazi?.some(d => nedostatni.has(d.prilog))) popis.push(naziv + " · nedostaje prilog");
    }
    return popis;
  }
  function ponovnaProvjera(izvorno,novo) {
    const poslije = potvrde(novo), popis = [];
    for (const [k,{naziv}] of potvrde(izvorno)) {
      if (!poslije.has(k)) popis.push(naziv + " · za potvrdu");
    }
    for (const r of novo.recenzije || []) {
      if (r.vrsta === "potvrda" && r.nedostupni?.length)
        popis.push("Recenzija " + r.oznaka + " · nedostupni izvori uz stavku 15 (" + r.nedostupni.length + ")");
    }
    return popis;
  }
  function pregled({sada,kopija,izvorno,vrsta,ids,nedostaje,spremljeno,ocijeni,e}) {
    const novo = kopija.predmet, prilozeno = prilozi(novo);
    const nedostatni = new Set(nedostaje.map(x => x.id));
    const lokalni = prilozeno.size - ids.size - nedostaje.length;
    const interno = vrsta === "Sačuvana kopija";
    const izmjene = promjene(sada,novo);
    const povrat = ponovnaProvjera(izvorno,novo);
    const popis = (naslov,niz,paznja) => niz.length ? '<div' + (paznja ? ' class="pv-paznja"' : '') +
      '><h3>' + e(naslov) + '</h3><ul>' + niz.map(t => '<li>' + e(t) + '</li>').join("") + '</ul></div>' : "";
    const dialog = document.createElement("dialog");
    dialog.id = "pv-usporedba";
    dialog.setAttribute("aria-labelledby","pv-pitanje");
    dialog.innerHTML = '<header><span class="oznaka">Učitavanje kopije · ' + e(vrsta) + '</span>' +
      '<h2 id="pv-pitanje" tabindex="-1">Zamijeniti otvoreni predmet?</h2></header>' +
      '<div class="pv-sadrzaj stupac g16"><div class="pv-stanje"><div><h3>Sada u pregledniku</h3>' +
      '<p>' + e(sada.pristupnik.ime) + '</p><p class="tekst16">' + e(datum(spremljeno)) + '</p></div>' +
      '<div><h3>Odabrana kopija</h3><p>' + e(novo.pristupnik.ime) + '</p><p class="tekst16">' + e(datum(kopija.izradjeno)) + '</p></div></div>' +
      '<div><h3>' + (interno ? "Dostupni prilozi · " + lokalni : "Prilozi u kopiji · " + ids.size) +
      ' od ' + prilozeno.size + '</h3>' +
      (vrsta === "JSON" ? '<p class="tekst16">JSON sadrži podatke bez isprava.</p>' : "") +
      (lokalni && !interno ? '<p class="tekst16">Dostupno samo u ovom pregledniku · ' + lokalni + '</p>' : "") + '</div>' +
      popis("Potrebna je nova provjera dokaza",povrat,true) +
      (nedostaje.length ? '<details class="pv-paznja"><summary>Nedostaju prilozi (' + nedostaje.length +
        ')</summary><ul>' + nedostaje.map(x => '<li>' + e(x.naziv + " · " + x.uz) + '</li>').join("") + '</ul></details>' : "") +
      popis("Potvrde i odabiri koji se mijenjaju",utjecaj(sada,novo,nedostatni)) +
      popis("Učinak zamjene",usporedba(sada,novo,ocijeni)) +
      '<button class="gumb mali" id="pv-tekst" type="button">Usporedi tekst odlomaka</button><div class="stupac g8"></div>'+
      (izmjene.length ? '<div><h3>Izmijenjeni odjeljci</h3><p>' + e(izmjene.join(", ")) + '</p></div>' :
        '<p>Nema razlika u glavnim odjeljcima.</p>') +
      '<p class="tekst16">Ako nastavite, sadašnje stanje ostat će među sačuvanim kopijama u ovom pregledniku.</p></div>' +
      '<footer class="gumbi"><button type="button" class="gumb" id="pv-odustani">Odustani</button>' +
      '<button type="button" class="gumb puni" id="pv-primijeni">Vrati kopiju</button></footer>';
    return new Promise(resolve => {
      Z.stol.promjene(dialog,sada,novo,ocijeni);
      dialog.querySelector("#pv-odustani").onclick = () => dialog.close();
      dialog.querySelector("#pv-primijeni").onclick = () => dialog.close("vrati");
      dialog.onclose = () => { dialog.remove(); resolve(dialog.returnValue === "vrati"); };
      document.body.append(dialog);
      dialog.showModal();
      dialog.querySelector("h2").focus();
    });
  }
  Z.povijest = {zabiljezi,prikaz,provjeri,pregled};
})(window.ZVANJE);
