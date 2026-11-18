/*
  POHRANA · čuva izmjene predmeta u pregledniku, tako da ih druga kartica ne može pregaziti
  ----------------------------------------------------------------------------
  Ova datoteka ne dira preglednik. Sadrži samo čiste funkcije koje sučelje zove,
  pa se mogu provjeriti i izvan preglednika (provjere/provjera.js).

  Omotnica u pohrani
    { oblik, verzija, id, izvor_otisak, revizija, redni, spremljeno, predmet }
    izvor_otisak  sažetak cijelog sadržaja datoteke predmet.js. Promjena jednog slova daje drugi otisak.
    redni         raste pri svakom spremanju, po njemu kartice vide da je netko drugi spremao

  Spajanje
    Kad dvije kartice spremaju, uspoređuju se tri stanja: zajedničko polazište, moje i tuđe.
    Polje koje sam promijenio ostaje moje. Polje koje nisam dirao preuzima se iz tuđeg stanja.
    Ako smo oboje promijenili isto polje, ostaje moja vrijednost, a polje se prijavljuje kao sukob,
    zajedno s obje vrijednosti, da se može pregledati.

  Novi zapisi
    Rad dodan u aplikaciji dobiva vlastiti, nepromjenjiv identifikator (uid) koji se ne može ponoviti.
    Po njemu se zapisi prepoznaju pri spajanju. Oznaka koju korisnik vidi (N11) dodjeljuje se odvojeno.
    Ako dvije kartice u isto vrijeme dodaju rad i obje mu daju oznaku N11, ostaju oba rada,
    a rad iz ove kartice dobiva sljedeću slobodnu oznaku. Ništa se ne prepisuje.

  Dokazi
    Svaki dokaz uz rad, doprinos ili opći uvjet ima vlastiti identifikator (id). Po njemu se dokazi
    prepoznaju pri spajanju, a ne po mjestu u popisu. Kad jedna kartica ukloni dokaz koji druga mijenja,
    izmijenjeni dokaz ostaje cijel i to se prijavljuje. Polja dvaju različitih dokaza nikad se ne miješaju.
*/
(function (root) {
  var P = {};
  P.OBLIK = "zvanje-predmet";
  P.OBLIK_KOPIJE = "zvanje-sigurnosna-kopija";
  P.VERZIJA = 2;
  P.NAJVISE_KOPIJA = 6;

  P.kljuc = function (id) { return "zvanje_predmet_v2:" + (id || "predmet"); };
  P.kljucKopija = function (id) { return P.kljuc(id) + ":kopije"; };

  /* Sažetak teksta (dva neovisna prolaza FNV-1a, 64 bita ukupno) i duljina. */
  P.otisak = function (tekst) {
    var h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0x5bd1e995;
    for (var i = 0; i < tekst.length; i++) {
      var c = tekst.charCodeAt(i);
      h1 ^= c; h1 = Math.imul(h1, 0x01000193);
      h2 ^= c + i; h2 = Math.imul(h2, 0x85ebca6b);
    }
    function hex(n) { return ("0000000" + (n >>> 0).toString(16)).slice(-8); }
    return hex(h1) + hex(h2) + ":" + tekst.length;
  };

  function jeObjekt(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function jednako(a, b) {
    if (a === b) return true;
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) {
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) if (!jednako(a[i], b[i])) return false;
      return true;
    }
    var ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (var j = 0; j < ka.length; j++) if (!Object.prototype.hasOwnProperty.call(b, ka[j]) || !jednako(a[ka[j]], b[ka[j]])) return false;
    return true;
  }
  P.jednako = jednako;
  P.kopija = function (x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); };

  /* Identifikator koji se ne ponavlja ni kad dvije kartice dodaju zapis u istom trenutku. */
  P.noviId = function () {
    var slucajno = "";
    try {
      var polje = new Uint32Array(2);
      (typeof crypto !== "undefined" ? crypto : root.crypto).getRandomValues(polje);
      slucajno = polje[0].toString(36) + polje[1].toString(36);
    } catch (err) { slucajno = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); }
    return "z" + Date.now().toString(36) + "-" + slucajno.slice(0, 12);
  };

  /* Popis zapisa (radovi, doprinosi, dopune, dokazi) spaja se po zapisu, a ne po mjestu u popisu.
     Zapis s vlastitim identifikatorom prepoznaje se po njemu, ostali po oznaci. */
  function vidljivaOznaka(x) { return (x.rezim ? x.rezim + ":" : "") + x.oznaka; }
  function kljucZapisa(x) {
    if (!jeObjekt(x)) return null;
    if (x.uid != null && x.uid !== "") return "uid:" + x.uid;
    if (x.oznaka != null) return vidljivaOznaka(x);
    return x.id != null && x.id !== "" ? "id:" + x.id : null;
  }
  P.kljucZapisa = kljucZapisa;

  /* Dokazi dobivaju identifikator. Dokaz koji ga još nema dobiva ga iz svojeg sadržaja, pa datoteka predmeta,
     zapis u pohrani i svaka kartica istom dokazu daju isti identifikator, bez dogovora. Dva jednaka dokaza
     u istom popisu razlikuju se rednim brojem. Dokaz dodan u aplikaciji dobiva slučajan identifikator (P.noviId).
     Mijenja zadani predmet i vraća je li što dodano. */
  P.dopuniIdentitete = function (predmet) {
    var promjena = false;
    function popis(lista) {
      if (!Array.isArray(lista)) return;
      var zauzeto = {};
      lista.forEach(function (d) { if (jeObjekt(d) && d.id != null && d.id !== "") zauzeto["#" + d.id] = 1; });
      lista.forEach(function (d) {
        if (!jeObjekt(d) || (d.id != null && d.id !== "")) return;
        var sadrzaj = [d.naziv, d.url, d.datoteka].map(function (x) { return x == null ? "" : String(x); }).join("\u0001");
        var osnova = "d" + P.otisak(sadrzaj).replace(":", "x"), id = osnova, n = 1;
        while (zauzeto["#" + id]) id = osnova + "-" + (++n);
        zauzeto["#" + id] = 1; d.id = id; promjena = true;
      });
    }
    (function hodaj(x) {
      if (Array.isArray(x)) { x.forEach(hodaj); return; }
      if (!jeObjekt(x)) return;
      Object.keys(x).forEach(function (k) { if (k === "dokazi") popis(x[k]); hodaj(x[k]); });
    })(predmet);
    return promjena;
  };
  /* Sljedeća slobodna oznaka istog oblika, npr. N12 nakon N11. */
  function slobodnaOznaka(lista, uzor) {
    var m = /^(.*?)(\d+)$/.exec(String(uzor)), pocetak = m ? m[1] : String(uzor) + "-", najveci = 0;
    lista.forEach(function (x) {
      if (!jeObjekt(x) || x.oznaka == null) return;
      var d = /^(.*?)(\d+)$/.exec(String(x.oznaka));
      if (d && d[1] === pocetak) najveci = Math.max(najveci, +d[2]);
    });
    return pocetak + (najveci + 1);
  }
  function poKljucu(lista) {
    if (!Array.isArray(lista)) return null;
    var mapa = {}, red = [];
    for (var i = 0; i < lista.length; i++) {
      var k = kljucZapisa(lista[i]);
      if (k == null || Object.prototype.hasOwnProperty.call(mapa, k)) return null;
      mapa[k] = lista[i]; red.push(k);
    }
    return { mapa: mapa, red: red };
  }

  function spoji(b, m, n, put, c) {
    if (jednako(m, n)) return m;
    if (jednako(m, b)) return P.kopija(n);            // promijenila je samo druga kartica
    if (jednako(n, b)) return m;                      // promijenio sam samo ja
    if (jeObjekt(m) && jeObjekt(n)) {
      var bo = jeObjekt(b) ? b : {}, out = {};
      Object.keys(m).concat(Object.keys(n).filter(function (k) { return !Object.prototype.hasOwnProperty.call(m, k); })).forEach(function (k) {
        var uM = Object.prototype.hasOwnProperty.call(m, k), uN = Object.prototype.hasOwnProperty.call(n, k), uB = Object.prototype.hasOwnProperty.call(bo, k);
        if (uM && uN) out[k] = spoji(bo[k], m[k], n[k], put + "." + k, c);
        else if (uM) { if (!uB || !jednako(m[k], bo[k])) out[k] = m[k]; }            // ja sam dodao ili mijenjao, inače je druga kartica obrisala
        else if (!uB || !jednako(n[k], bo[k])) out[k] = P.kopija(n[k]);              // dodala ili mijenjala druga kartica, inače sam obrisao ja
      });
      return out;
    }
    if (Array.isArray(m) && Array.isArray(n)) {
      var km = poKljucu(m), kn = poKljucu(n), kb = poKljucu(Array.isArray(b) ? b : []);
      if (km && kn && kb) {
        var lista = [], moji = [];
        km.red.forEach(function (k) {
          var uN = Object.prototype.hasOwnProperty.call(kn.mapa, k), uB = Object.prototype.hasOwnProperty.call(kb.mapa, k);
          if (uN) lista.push(spoji(kb.mapa[k], km.mapa[k], kn.mapa[k], put + "[" + k + "]", c));
          else if (!uB) { lista.push(km.mapa[k]); moji.push(km.mapa[k]); }           // moj novi zapis
          else if (!jednako(km.mapa[k], kb.mapa[k])) { lista.push(km.mapa[k]); c.zadrzano.push((put + "[" + k + "]").replace(/^\./, "")); }   // moj izmijenjeni koji je druga kartica obrisala
        });
        kn.red.forEach(function (k) {
          if (Object.prototype.hasOwnProperty.call(km.mapa, k)) return;
          var uB = Object.prototype.hasOwnProperty.call(kb.mapa, k);
          if (!uB) lista.push(P.kopija(kn.mapa[k]));                                  // novi zapis druge kartice
          else if (!jednako(kn.mapa[k], kb.mapa[k])) { lista.push(P.kopija(kn.mapa[k])); c.zadrzano.push((put + "[" + k + "]").replace(/^\./, "")); }   // njezin izmijenjeni koji sam ja obrisao
        });
        /* Obje su kartice dodale zapis i dale mu istu vidljivu oznaku. Ostaju oba zapisa.
           Onaj iz druge kartice već je spremljen pod tom oznakom, pa novu dobiva moj. */
        moji.forEach(function (z) {
          if (z.uid == null || z.oznaka == null) return;
          var zauzeto = lista.some(function (x) { return x !== z && jeObjekt(x) && x.oznaka != null && vidljivaOznaka(x) === vidljivaOznaka(z); });
          if (!zauzeto) return;
          var stara = z.oznaka; z.oznaka = slobodnaOznaka(lista, stara);
          c.preimenovano.push({ popis: put.replace(/^\./, ""), uid: z.uid, stara: stara, nova: z.oznaka });
          lista.push(lista.splice(lista.indexOf(z), 1)[0]);                          // iza zapisa koji je zadržao oznaku
        });
        return lista;
      }
      var bl = Array.isArray(b) ? b : null;
      if (bl && m.length === n.length && bl.length === m.length) {
        return m.map(function (x, i) { return spoji(bl[i], x, n[i], put + "[" + i + "]", c); });
      }
      /* Obje su kartice samo dodavale zapise na kraj popisa (npr. dokaze uz rad): ostaju svi. */
      if (bl && m.length >= bl.length && n.length >= bl.length && m.concat(n).every(jeObjekt)) {
        var zajednicko = bl.map(function (x, i) { return spoji(x, m[i], n[i], put + "[" + i + "]", c); });
        return zajednicko.concat(m.slice(bl.length), P.kopija(n.slice(bl.length)));
      }
    }
    c.sukobi.push(put.replace(/^\./, ""));
    c.detalji.push({ put: put.replace(/^\./, ""), moje: P.kopija(m), njihovo: P.kopija(n) });
    return m;
  }
  /* Vraća { rezultat, sukobi, detalji, preimenovano, zadrzano }.
     sukobi       putanje polja koja su obje kartice promijenile različito. Ostaje moja vrijednost.
     detalji      isti sukobi s obje vrijednosti, za pregled
     preimenovano novi zapisi koji su dobili drugu oznaku jer je istu u međuvremenu zauzela druga kartica
     zadrzano     zapisi koje je jedna kartica uklonila, a druga mijenjala. Izmijenjeni zapis ostaje. */
  P.spoji = function (baza, moje, njihovo) {
    var c = { sukobi: [], detalji: [], preimenovano: [], zadrzano: [] };
    /* Spajanje ne smije mijenjati ulazna stanja, a novi zapis može dobiti novu oznaku. */
    var rezultat = spoji(baza, P.kopija(moje), njihovo, "", c);
    return { rezultat: rezultat, sukobi: c.sukobi, detalji: c.detalji, preimenovano: c.preimenovano, zadrzano: c.zadrzano };
  };

  /* Koliko se polja razlikuje između dvaju stanja predmeta. Služi za poruku "izmjena u pregledniku". */
  P.brojRazlika = function (a, b) {
    if (jednako(a, b)) return 0;
    if (jeObjekt(a) && jeObjekt(b)) {
      var n = 0, kljucevi = {};
      Object.keys(a).concat(Object.keys(b)).forEach(function (k) { kljucevi[k] = 1; });
      Object.keys(kljucevi).forEach(function (k) { n += P.brojRazlika(a[k], b[k]); });
      return n;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      var ka = poKljucu(a), kb = poKljucu(b), m = 0;
      if (ka && kb) {
        var svi = {};
        ka.red.concat(kb.red).forEach(function (k) { svi[k] = 1; });
        Object.keys(svi).forEach(function (k) { m += P.brojRazlika(ka.mapa[k], kb.mapa[k]); });
        return m;
      }
      for (var i = 0; i < Math.max(a.length, b.length); i++) m += P.brojRazlika(a[i], b[i]);
      return m;
    }
    return 1;
  };

  /* gradnja je oznaka inačice aplikacije i pravila kojima je zapis spremljen (nije obvezna). */
  P.omotnica = function (id, izvorOtisak, revizija, redni, predmet, vrijeme, gradnja) {
    var o = { oblik: P.OBLIK, verzija: P.VERZIJA, id: id, izvor_otisak: izvorOtisak, revizija: revizija == null ? null : revizija, redni: redni, spremljeno: vrijeme || new Date().toISOString(), predmet: predmet };
    if (gradnja) o.gradnja = gradnja;
    return o;
  };

  /* Čita tekst iz pohrane. provjeri je motorova provjera predmeta (vraća popis nedostataka).
     Ishod: { stanje: "nema" | "u_redu" | "drugi_izvor" | "neispravno", omotnica, razlog } */
  P.procitaj = function (tekst, id, izvorOtisak, provjeri) {
    if (tekst == null || tekst === "") return { stanje: "nema" };
    var o;
    try { o = JSON.parse(tekst); } catch (err) { return { stanje: "neispravno", razlog: "Zapis nije čitljiv." }; }
    if (!o || typeof o !== "object" || o.oblik !== P.OBLIK || !o.predmet) return { stanje: "neispravno", razlog: "Zapis nema očekivani oblik." };
    if (o.id !== id) return { stanje: "neispravno", razlog: "Zapis pripada drugom predmetu." };
    var nedostaci = provjeri ? provjeri(o.predmet) : [];
    if (nedostaci.length) return { stanje: "neispravno", razlog: nedostaci[0], omotnica: o };
    if (o.izvor_otisak !== izvorOtisak) return { stanje: "drugi_izvor", omotnica: o, razlog: "Datoteka predmeta promijenila se otkad su izmjene spremljene." };
    return { stanje: "u_redu", omotnica: o };
  };

  /* Sigurnosna kopija samo podataka, za prijenos na drugo računalo ili vraćanje. */
  P.sigurnosnaKopija = function (predmet, izvorniPredmet, vrijeme, gradnja) {
    var k = { oblik: P.OBLIK_KOPIJE, verzija: 1, izradjeno: vrijeme || new Date().toISOString(), id: predmet.id || null, revizija: predmet.revizija == null ? null : predmet.revizija, izvor_otisak: izvorniPredmet ? P.otisak(JSON.stringify(izvorniPredmet)) : null, izvor: izvorniPredmet || null, predmet: predmet };
    if (gradnja) k.gradnja = gradnja;
    return k;
  };
  /* Čita uvezenu datoteku. Prihvaća sigurnosnu kopiju i omotnicu iz pohrane. Vraća { ok, predmet, izvor, poruka }. */
  P.procitajKopiju = function (tekst, provjeri) {
    var o;
    try { o = JSON.parse(tekst); } catch (err) { return { ok: false, poruka: "Datoteka nije čitljiva. Očekuje se sigurnosna kopija u obliku JSON." }; }
    if (!o || typeof o !== "object" || (o.oblik !== P.OBLIK_KOPIJE && o.oblik !== P.OBLIK) || !o.predmet) return { ok: false, poruka: "Datoteka nije sigurnosna kopija predmeta." };
    var nedostaci = provjeri ? provjeri(o.predmet) : [];
    if (nedostaci.length) return { ok: false, poruka: "Kopija nije potpuna. " + nedostaci[0] };
    return { ok: true, predmet: o.predmet, izvor: o.izvor || null, id: o.id || o.predmet.id || null, izradjeno: o.izradjeno || o.spremljeno || null, poruka: "" };
  };

  /* Dodaje zapis u popis sačuvanih kopija i odbacuje najstarije preko granice.
     zadrzi je zapis iz popisa koji se pritom ne smije odbaciti (kopija koja se upravo vraća). */
  P.dodajKopiju = function (popis, zapis, zadrzi) {
    var out = (Array.isArray(popis) ? popis : []).filter(function (k) { return k && (k.predmet || k.sirovo); });
    out.unshift(zapis);
    while (out.length > P.NAJVISE_KOPIJA) {
      var zadnji = out.length - 1;
      if (zadrzi && out[zadnji] === zadrzi) zadnji--;
      out.splice(zadnji, 1);
    }
    return out;
  };

  if (typeof module !== "undefined" && module.exports) { module.exports = P; }
  else { root.ZVANJE = root.ZVANJE || {}; root.ZVANJE.pohrana = P; }
})(typeof window !== "undefined" ? window : globalThis);
