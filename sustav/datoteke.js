/*
  DATOTEKE · učitani prilozi i arhiva predmeta
  ----------------------------------------------------------------------------
  Pristupnik uz rad, kriterij ili opći uvjet učitava rad, potvrdu ili fotografiju isprave.
  Datoteka se pohranjuje u pregledniku (IndexedDB). Slanje potpune kopije na račun zasebna je radnja.
  U predmetu se uz dokaz čuva samo njezin identifikator, naziv, vrsta i veličina.

  Arhiva predmeta je jedna zip datoteka: predmet.json i mapa prilozi sa svim učitanim datotekama.
  Njome se predmet seli na drugo računalo. Sadrži i privatne isprave. ZIP se slaže bez sažimanja,
  jer su PDF i fotografije već sažeti, a tako ne treba nikakva dodatna biblioteka.

  Ovdje nema crtanja ni pravila. Zip i imena datoteka čiste su funkcije i provjeravaju se u Nodeu.
*/
(function (root) {
  "use strict";
  var D = {};

  D.NAJVECA_DATOTEKA = 64 * 1024 * 1024;
  D.NAJVECA_ARHIVA = 400 * 1024 * 1024;
  D.BAZA = "zvanje-prilozi";
  D.SPREMISTE = "datoteke";
  D.PRIHVACA = "application/pdf,image/*,.docx,.txt,.xml";
  var VRSTE = /^(application\/pdf|image\/(jpeg|png|webp|gif|heic|heif|tiff|bmp))$/i;
  var PO_NASTAVKU = { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", txt: "text/plain", pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", heic: "image/heic", heif: "image/heif", tif: "image/tiff", tiff: "image/tiff", bmp: "image/bmp" };

  /* Vrsta datoteke: ono što javi preglednik, a ako ne javi ništa, prema nastavku imena. */
  D.vrsta = function (naziv, javljena) {
    // Pregled izvornog XML-a kao teksta sprječava pokretanje priloženog XSL-a.
    if (/\.xml$/i.test(String(naziv || ""))) return "text/plain";
    if (javljena && VRSTE.test(javljena)) return String(javljena).toLowerCase();
    var m = /\.([a-z0-9]+)$/i.exec(String(naziv || ""));
    return (m && PO_NASTAVKU[m[1].toLowerCase()]) || "";
  };
  D.provjeri = function (naziv, javljenaVrsta, velicina) {
    if (!D.vrsta(naziv, javljenaVrsta)) return { ok: false, poruka: "Datoteka " + naziv + " nije podržana. Učitati se mogu PDF, DOCX, TXT, XML, JPG, PNG, WEBP, HEIC i TIFF." };
    if (!(velicina > 0)) return { ok: false, poruka: "Datoteka " + naziv + " je prazna." };
    if (velicina > D.NAJVECA_DATOTEKA) return { ok: false, poruka: "Datoteka " + naziv + " veća je od " + Math.round(D.NAJVECA_DATOTEKA / 1048576) + " MB. Smanjite je ili učitajte poveznicu." };
    return { ok: true, poruka: "" };
  };
  D.velicinaTekst = function (b) {
    if (!(b >= 0)) return "";
    if (b < 1024) return b + " B";
    if (b < 1048576) return Math.round(b / 1024) + " kB";
    return (Math.round(b / 104857.6) / 10).toString().replace(".", ",") + " MB";
  };
  /* Ime datoteke u arhivi: bez kosih crta, upravljačkih znakova i točaka na početku, da se arhiva sigurno raspakira. */
  D.sigurnoIme = function (naziv) {
    var s = String(naziv == null ? "" : naziv).replace(/[\u0000-\u001f\u007f<>:"\/\\|?*]+/g, "_").replace(/^[.\s]+/, "").replace(/\s+/g, " ").trim();
    if (s.length > 120) { var m = /(\.[a-z0-9]{1,6})$/i.exec(s); s = s.slice(0, 120 - (m ? m[1].length : 0)) + (m ? m[1] : ""); }
    return s || "datoteka";
  };

  /* ---------- Zip bez sažimanja ---------- */
  var TABLICA = null;
  D.crc32 = function (u8) {
    if (!TABLICA) { TABLICA = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; TABLICA[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) crc = TABLICA[(crc ^ u8[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  };
  function utf8(s) { return new TextEncoder().encode(s); }
  function izUtf8(u8) { return new TextDecoder("utf-8").decode(u8); }
  D.utf8 = utf8; D.izUtf8 = izUtf8;

  /* stavke: [{ ime, podaci: Uint8Array }]. Vraća Uint8Array cijele arhive. Imena se ne smiju ponavljati. */
  D.sloziZip = function (stavke, sada) {
    var d = sada || new Date();
    var vrijeme = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() >> 1) & 31);
    var datum = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
    var imena = {}, dijelovi = [], sredisnji = [], pomak = 0;
    stavke.forEach(function (s) {
      if (imena[s.ime]) throw new Error("Dvije datoteke u arhivi imaju isto ime: " + s.ime);
      imena[s.ime] = true;
      var ime = utf8(s.ime), pod = s.podaci, crc = D.crc32(pod);
      var lok = new DataView(new ArrayBuffer(30));
      lok.setUint32(0, 0x04034b50, true); lok.setUint16(4, 20, true); lok.setUint16(6, 0x0800, true); lok.setUint16(8, 0, true);
      lok.setUint16(10, vrijeme, true); lok.setUint16(12, datum, true); lok.setUint32(14, crc, true); lok.setUint32(18, pod.length, true); lok.setUint32(22, pod.length, true);
      lok.setUint16(26, ime.length, true); lok.setUint16(28, 0, true);
      var sr = new DataView(new ArrayBuffer(46));
      sr.setUint32(0, 0x02014b50, true); sr.setUint16(4, 20, true); sr.setUint16(6, 20, true); sr.setUint16(8, 0x0800, true); sr.setUint16(10, 0, true);
      sr.setUint16(12, vrijeme, true); sr.setUint16(14, datum, true); sr.setUint32(16, crc, true); sr.setUint32(20, pod.length, true); sr.setUint32(24, pod.length, true);
      sr.setUint16(28, ime.length, true); sr.setUint32(42, pomak, true);
      dijelovi.push(new Uint8Array(lok.buffer), ime, pod);
      sredisnji.push(new Uint8Array(sr.buffer), ime);
      pomak += 30 + ime.length + pod.length;
    });
    var velicinaSredisnjeg = sredisnji.reduce(function (z, x) { return z + x.length; }, 0);
    var kraj = new DataView(new ArrayBuffer(22));
    kraj.setUint32(0, 0x06054b50, true); kraj.setUint16(8, stavke.length, true); kraj.setUint16(10, stavke.length, true); kraj.setUint32(12, velicinaSredisnjeg, true); kraj.setUint32(16, pomak, true);
    var sve = dijelovi.concat(sredisnji, [new Uint8Array(kraj.buffer)]);
    var out = new Uint8Array(sve.reduce(function (z, x) { return z + x.length; }, 0)), p = 0;
    sve.forEach(function (x) { out.set(x, p); p += x.length; });
    return out;
  };

  /* Čita popis datoteka iz arhive. Za nesažetu datoteku vraća podatke, za sažetu sirove bajtove i metodu 8. */
  D.procitajZip = function (u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), kraj = u8.length - 22;
    while (kraj >= 0 && dv.getUint32(kraj, true) !== 0x06054b50) kraj -= 1;
    if (kraj < 0) throw new Error("Datoteka nije zip arhiva.");
    var broj = dv.getUint16(kraj + 10, true), pos = dv.getUint32(kraj + 16, true), out = [];
    for (var i = 0; i < broj; i++) {
      if (pos + 46 > u8.length || dv.getUint32(pos, true) !== 0x02014b50) throw new Error("Arhiva je oštećena.");
      var metoda = dv.getUint16(pos + 10, true), crc = dv.getUint32(pos + 16, true), stisnuto = dv.getUint32(pos + 20, true), velicina = dv.getUint32(pos + 24, true);
      var dIme = dv.getUint16(pos + 28, true), dDod = dv.getUint16(pos + 30, true), dKom = dv.getUint16(pos + 32, true), lok = dv.getUint32(pos + 42, true);
      var ime = izUtf8(u8.subarray(pos + 46, pos + 46 + dIme));
      if (lok + 30 > u8.length || dv.getUint32(lok, true) !== 0x04034b50) throw new Error("Arhiva je oštećena.");
      var pocetak = lok + 30 + dv.getUint16(lok + 26, true) + dv.getUint16(lok + 28, true);
      if (pocetak + stisnuto > u8.length) throw new Error("Arhiva je oštećena.");
      var sirovo = u8.subarray(pocetak, pocetak + stisnuto);
      if (metoda !== 0 && metoda !== 8) throw new Error("Arhiva je sažeta načinom koji aplikacija ne čita.");
      if (!/\/$/.test(ime)) out.push({ ime: ime, metoda: metoda, crc: crc, velicina: velicina, podaci: metoda === 0 ? sirovo : null, sirovo: sirovo });
      pos += 46 + dIme + dDod + dKom;
    }
    return out;
  };
  /* Kao procitajZip, uz raspakiravanje sažetih datoteka i provjeru zbroja. Vraća obećanje. */
  D.raspakiraj = function (u8) {
    var stavke;
    try { stavke = D.procitajZip(u8); } catch (e) { return Promise.reject(e); }
    if (stavke.length > 5000 || stavke.reduce((z,x) => z + x.velicina, 0) > D.NAJVECA_ARHIVA ||
        stavke.some(x => /^prilozi\//.test(x.ime) && x.velicina > D.NAJVECA_DATOTEKA))
      return Promise.reject(new Error("Raspakirana arhiva prelazi dopuštenu veličinu."));
    return Promise.all(stavke.map(function (s) {
      if (s.metoda === 0) return s;
      if (typeof DecompressionStream === "undefined" || typeof Response === "undefined") return Promise.reject(new Error("Arhiva je sažeta, a ovaj preglednik je ne može raspakirati. Koristite arhivu koju je izradila aplikacija."));
      return new Response(new Blob([s.sirovo]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer().then(function (b) { s.podaci = new Uint8Array(b); return s; });
    })).then(function (lista) {
      lista.forEach(function (s) { if (D.crc32(s.podaci) !== s.crc) throw new Error("Datoteka " + s.ime + " u arhivi je oštećena."); });
      return lista.map(function (s) { return { ime: s.ime, podaci: s.podaci }; });
    });
  };

  /* ---------- Spremište u pregledniku ---------- */
  D.dostupno = function () { try { return typeof indexedDB !== "undefined" && !!indexedDB; } catch (e) { return false; } };
  var veza = null;
  function otvori() {
    if (veza) return veza;
    veza = new Promise(function (ok, ne) {
      if (!D.dostupno()) { ne(new Error("Preglednik ne dopušta spremanje datoteka.")); return; }
      var z;
      try { z = indexedDB.open(D.BAZA, 1); } catch (e) { ne(e); return; }
      z.onupgradeneeded = function () { var db = z.result; if (!db.objectStoreNames.contains(D.SPREMISTE)) db.createObjectStore(D.SPREMISTE, { keyPath: "id" }); };
      z.onsuccess = function () { ok(z.result); };
      z.onerror = function () { ne(z.error || new Error("Spremište datoteka nije dostupno.")); };
      z.onblocked = function () { ne(new Error("Spremište datoteka zauzela je druga kartica.")); };
    });
    veza.catch(function () { veza = null; });
    return veza;
  }
  var provjeriUpis = null;
  D.postaviProvjeruUpisa = function (fn) {
    if (typeof fn !== "function") throw new TypeError("Nedostaje provjera upisa.");
    provjeriUpis = fn;
  };
  function provjeriZapis(zapis) {
    if (zapis && provjeriUpis && provjeriUpis(zapis.predmet) !== true)
      throw new Error("Predmet je obrisan ili promijenjen. Ponovno otvorite aplikaciju.");
  }
  function posao(nacin, radnja, zapisZaUpis) {
    return otvori().then(function (db) {
      return new Promise(function (ok, ne) {
        /* Dok čekamo otvaranje baze druga kartica može obrisati predmet. */
        provjeriZapis(zapisZaUpis);
        var t = db.transaction(D.SPREMISTE, nacin), rezultat, razlog;
        function prekini(err) { razlog = err; t.abort(); }
        t.oncomplete = function () { ok(rezultat); };
        t.onerror = t.onabort = function () { ne(razlog || t.error || new Error("Datoteka se nije mogla spremiti. Pohrana preglednika možda je puna.")); };
        var s = t.objectStore(D.SPREMISTE);
        function izvrsi() {
          var z = radnja(s, prekini);
          if (z) z.onsuccess = function () { rezultat = z.result; };
        }
        if (zapisZaUpis && provjeriUpis) {
          /* Ranija transakcija brisanja možda još traje. Tek je nakon prve operacije
             sigurno da se naša transakcija izvršava i da smijemo provjeriti stanje. */
          s.getKey(zapisZaUpis.id).onsuccess = function () {
            try { provjeriZapis(zapisZaUpis); izvrsi(); }
            catch (err) { prekini(err); }
          };
        } else izvrsi();
      });
    });
  }
  function noviId() { try { if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID(); } catch (e) { /* dalje */ } return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }

  /* Sprema bajtove datoteke. Vraća opis bez podataka: { id, naziv, vrsta, velicina }. */
  D.spremi = function (predmetId, naziv, vrsta, bajtovi, id) {
    var zapis = { id: id || noviId(), predmet: predmetId, naziv: String(naziv), vrsta: vrsta, velicina: bajtovi.byteLength, dodano: new Date().toISOString(), podaci: bajtovi };
    return posao("readwrite", function (s) { return s.put(zapis); }, zapis).then(function () { return { id: zapis.id, naziv: zapis.naziv, vrsta: zapis.vrsta, velicina: zapis.velicina }; });
  };
  /* Jedna transakcija obuhvaća i datoteke bez preostale veze u predmetu.
     Prolaz pokazivačem izbjegava učitavanje svih isprava odjednom. Prije potvrde
     transakcije zavrsi sinkrono briše zapis predmeta i mora prijaviti neuspjeh. */
  D.izbrisiPredmet = function (predmetId, zavrsi) {
    if (typeof predmetId !== "string" || !predmetId.trim()) return Promise.reject(new Error("Nedostaje oznaka predmeta."));
    return posao("readwrite", function (s, prekini) {
      var zahtjev = s.openCursor();
      zahtjev.onsuccess = function () {
        var red = zahtjev.result;
        if (!red) {
          if (zavrsi) {
            try {
              var potvrda = zavrsi();
              if (potvrda === false || potvrda?.then) throw new Error("Zapis predmeta nije obrisan. Prilozi su sačuvani.");
            } catch (err) { prekini(err); }
          }
          return;
        }
        if (red.value.predmet === predmetId) red.delete();
        red.continue();
      };
    }).then(function () { return true; });
  };
  D.dohvati = function (id) { return posao("readonly", function (s) { return s.get(id); }).then(function (z) { return z || null; }); };
  D.obrisi = function (id) { return posao("readwrite", function (s) { return s.delete(id); }); };
  D.popis = function (predmetId) {
    return posao("readonly", function (s) { return s.getAll(); }).then(function (svi) { return (svi || []).filter(function (z) { return !predmetId || z.predmet === predmetId; }).map(function (z) { return { id: z.id, naziv: z.naziv, vrsta: z.vrsta, velicina: z.velicina }; }); });
  };
  /* Čita odabranu datoteku u bajtove. */
  D.procitajDatoteku = function (datoteka) {
    if (datoteka.arrayBuffer) return datoteka.arrayBuffer();
    return new Promise(function (ok, ne) { var c = new FileReader(); c.onload = function () { ok(c.result); }; c.onerror = function () { ne(c.error || new Error("Datoteka se nije mogla pročitati.")); }; c.readAsArrayBuffer(datoteka); });
  };

  // Arhiva, čitanje teksta, Word i knjiga dijele popis veza. Ograničenja za
  // predaju primjenjuju se tek pri izradi dijeljene kopije, nikad pri obnovi.
  D.izvoriPredmeta = function (p) {
    const out=[], list=a=>Array.isArray(a)?a:[];
    function veza(obj,vrsta,k,uz) {
      if(!obj || typeof obj!=="object")return;
      const add=d=>{if(d && typeof d==="object")out.push({obj,d,vrsta,k,uz});};
      for(const d of [...list(obj.dokazi),...list(obj.datoteke)])add(d);
      if(obj.datoteka)add({datoteka:obj.datoteka,naziv:String(obj.datoteka).split(/[\\/]/).pop()});
    }
    for(const r of list(p.radovi))veza(r,"rad",r.oznaka,"rad "+r.oznaka);
    for(const x of list(p.doprinosi))veza(x,"doprinos",x.oznaka,"kriterij "+x.oznaka+(x.rezim==="prijelazni"?", prijelazni":""));
    for(const [k,x] of Object.entries(p.opci_uvjeti||{}))veza(x,"opci",k,"opći uvjet "+k);
    for(const h of list(p.horizontalni))veza(h,"horizontalni",h.oznaka,"horizontalni kriterij "+h.oznaka);
    for(const m of list(p.mentorstva))veza(m,"mentorstvo","A1","mentorstvo "+(m.student||""));
    for(const x of list(p.odbor?.stavke))veza(x,"odbor",x.id,"izvješće · "+x.naziv);
    for(const [k,x] of Object.entries(p.evidencija||{}))veza(x,"evidencija",k,"isprave · "+k);
    veza(p.raniji_bodovi,"raniji","6","raniji bodovi");
    for(const r of list(p.raniji_radovi))veza(r,"raniji_rad",r.oznaka,"raniji rad "+r.oznaka);
    for(const c of list(p.citiranost))veza(c,"citiranost",c.baza,"citiranost · "+c.baza);
    for(const x of list(p.postupak?.prethodni_izbori))veza(x,"izbor",x.datum,"prethodni izbor · "+(x.datum||""));
    for(const x of list(p.dopune))veza(x,"dopuna",x.broj||x.id||x.oznaka,"dopuna "+(x.oznaka||x.broj||""));
    for(const x of list(p.recenzije))veza(x,"recenzija",x.oznaka,"recenzija "+(x.oznaka||""));
    return out;
  };
  D.priloziPredmeta = p=>D.izvoriPredmeta(p).filter(({d})=>d.prilog).map(({d,uz})=>({
    id:d.prilog,naziv:d.naziv,vrsta:d.vrsta,velicina:d.velicina,sha256:d.sha256,dodano:d.dodano,uz
  }));
  // Provjeravamo stvarne bajtove u ovom predmetu. Poveznica iz JSON kopije
  // može postojati i kad odgovarajućeg izvornika više nema u pregledniku.
  D.zajednickiIzvor = async function (prilozi, sha256, sha, id) {
    const pregledani = new Set();
    for (const x of prilozi) {
      if (x.sha256 !== sha256 || (id && x.id !== id) || pregledani.has(x.id)) continue;
      pregledani.add(x.id);
      const z = await D.dohvati(x.id);
      if (z && await sha(z.podaci) === sha256)
        return {id:z.id, naziv:z.naziv, velicina:z.velicina, vrsta:z.vrsta, sha256};
    }
    return null;
  };

  root.ZVANJE = root.ZVANJE || {};
  root.ZVANJE.datoteke = D;
  if (typeof module !== "undefined" && module.exports) module.exports = D;
})(typeof window !== "undefined" ? window : globalThis);
