/*
  SPREMIŠTE · jedno mjesto kroz koje aplikacija čita i piše svoje zapise
  ----------------------------------------------------------------------------
  Sučelje ne zove pohranu preglednika izravno, nego ovaj modul. Danas iza njega stoji pohrana preglednika
  (localStorage). Kad aplikacija dobije korisničke račune, ovdje se postavlja drugo spremište, a zasloni,
  spajanje kartica i sigurnosne kopije ostaju isti.

  Ugovor spremišta
    citaj(kljuc)          vraća tekst ili null
    pisi(kljuc, tekst)    vraća true samo ako je zapis stvarno upisan
    brisi(kljuc)          vraća true ako zapisa više nema
    izbrisiPredmet(kljuc, kopije, stari)   neobavezno, provjerava brisanje zapisa i povijesti jednog predmeta
    dostupno(kljuc)       vraća true ako se u spremište može pisati (probni upis i brisanje)
    naziv                 kratak opis za poruke
  Sve je sinkrono, jer je takva i pohrana preglednika. Spremište s poslužiteljem zato radi kao lokalna
  pohrana koja se u pozadini usklađuje s računom: čita i piše odmah, a šalje kad može. Omotnica zapisa
  (pohrana.js: redni broj, otisak izvora, spajanje triju stanja) već nosi sve što takvo usklađivanje treba.

  Učitane datoteke imaju svoje spremište u modulu datoteke.js (spremi, dohvati, obrisi, popis), koje je
  već asinkrono, pa se na isti način može zamijeniti spremištem na poslužitelju.
*/
(function (root) {
  var S = {};

  /* Prefiks računa jednak je za predmet, njegove kopije i naslijeđeni zapis.
     Prvo prikupimo sve otiske izvora jer se redoslijed ključeva mijenja brisanjem.
     Aktivni zapis brišemo zadnji. Ne tražimo slobodno mjesto za probni upis. */
  function izbrisiPredmet(kljuc, kopije, stari, popis, ukloni, procitaj) {
    if (typeof kljuc !== "string" || kopije !== kljuc + ":kopije") return false;
    var prefiks = kljuc.match(/^((?:racun:[^:]+:)?)zvanje_predmet_v2:.+$/);
    if (!prefiks || stari !== prefiks[1] + "zvanje_predmet_v1") return false;
    function izvori() { return popis().filter(function (k) { return k.startsWith(kljuc + ":izvor:"); }); }
    var kljucevi = [stari, kljuc + ":v1"].concat(izvori(), kopije, kljuc);
    for (var k of kljucevi) {
      ukloni(k);
      if (procitaj(k) !== null) return false;
    }
    return !izvori().length && kljucevi.every(function (k) { return procitaj(k) === null; });
  }

  /* Spremište nad pohranom preglednika. daj je funkcija koja vraća localStorage, jer i sam pristup može baciti grešku. */
  S.lokalno = function (daj) {
    function ls() { return daj(); }
    return {
      naziv: "preglednik",
      citaj: function (k) { try { return ls().getItem(k); } catch (err) { return null; } },
      pisi: function (k, v) { try { ls().setItem(k, v); return true; } catch (err) { return false; } },
      brisi: function (k) { try { ls().removeItem(k); return true; } catch (err) { return false; } },
      izbrisiPredmet: function (k, kopije, stari) {
        try {
          var s = ls();
          function popis() { return Array.from({ length: s.length }, function (_, i) { return s.key(i); }); }
          return izbrisiPredmet(k, kopije, stari, popis, x => s.removeItem(x), x => s.getItem(x));
        } catch (err) { return false; }
      },
      dostupno: function (k) { try { var p = (k || "zvanje") + ":proba"; ls().setItem(p, "1"); ls().removeItem(p); return true; } catch (err) { return false; } }
    };
  };
  /* Spremište u memoriji. Služi provjerama i kao zamjena kad preglednik ne dopušta pohranu. granica je najveći broj znakova. */
  S.memorija = function (granica) {
    var zapisi = {};
    function velicina() { return Object.keys(zapisi).reduce(function (z, k) { return z + k.length + zapisi[k].length; }, 0); }
    return {
      naziv: "memorija",
      citaj: function (k) { return Object.prototype.hasOwnProperty.call(zapisi, k) ? zapisi[k] : null; },
      pisi: function (k, v) {
        v = String(v);
        var prije = Object.prototype.hasOwnProperty.call(zapisi, k) ? zapisi[k] : null;
        zapisi[k] = v;
        if (granica != null && velicina() > granica) { if (prije === null) delete zapisi[k]; else zapisi[k] = prije; return false; }
        return true;
      },
      brisi: function (k) { delete zapisi[k]; return true; },
      izbrisiPredmet: function (k, kopije, stari) {
        return izbrisiPredmet(k, kopije, stari, () => Object.keys(zapisi), x => delete zapisi[x], x => zapisi[x] ?? null);
      },
      dostupno: function () { return true; }
    };
  };
  S.jeSpremiste = function (a) {
    return !!a && ["citaj", "pisi", "brisi", "dostupno"].every(function (f) { return typeof a[f] === "function"; });
  };
  /* Spremište koje aplikacija upravo koristi. Postavlja se prije nego što se učita sučelje. */
  S.trenutno = S.lokalno(function () { return root.localStorage; });
  S.postavi = function (a) { if (!S.jeSpremiste(a)) throw new Error("Spremište ne ispunjava ugovor: citaj, pisi, brisi, dostupno."); S.trenutno = a; return a; };

  if (typeof module !== "undefined" && module.exports) { module.exports = S; }
  else { root.ZVANJE = root.ZVANJE || {}; root.ZVANJE.spremiste = S; }
})(typeof window !== "undefined" ? window : globalThis);
