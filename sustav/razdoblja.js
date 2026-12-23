/* Razdoblje za znanstvene radove i provjera prijenosa iz ranijih izbora. */
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const M = node ? require("./motor.js") : root.ZVANJE.motor;
  const skupine = ["a1", "a2", "a3"];
  const opisi = { zvanje: "Izbor u znanstveno zvanje", mjesto: "Izbor na radno mjesto" };

  function granica(po, rb) {
    if (rb.datum_izbora) return rb.datum_izbora;
    const imaUnosa = skupine.concat("glavni_autor").some(k => rb[k] != null && rb[k] !== "");
    return imaUnosa ? po.datum_znanstvenog_izbora || M.djelatniIzbor(po) : null;
  }

  /* Ispravljaju se samo datumi uneseni ovim obrascem. Ranije odluke i prilozi ostaju u predmetu. */
  function odluke(po, zvanje, mjesto, potvrdjeno) {
    const datumi = { zvanje, mjesto: zvanje ? mjesto : null };
    const popis = po.prethodni_izbori.filter(x => {
      const vrsta = x.unos_razdoblja;
      return !vrsta || x.datum === datumi[vrsta] || x.opis !== opisi[vrsta] ||
        Object.keys(x).some(k => !["datum", "opis", "unos_razdoblja"].includes(k));
    });
    if (zvanje) {
      for (const vrsta of ["zvanje", "mjesto"]) {
        const datum = datumi[vrsta];
        if (popis.some(x => !x.neaktivan && x.datum === datum)) continue;
        if (!potvrdjeno) throw new Error("Potvrdite datume obiju odluka prije primjene zasebnog razdoblja.");
        popis.push({ datum, opis: opisi[vrsta], unos_razdoblja: vrsta });
      }
    }
    return popis;
  }

  /* Svi se unosi provjeravaju prije spremanja kako pogreška ne bi ostavila djelomičan obračun. */
  function pripremi(predmet, unos) {
    const po = predmet.postupak, rb = predmet.raniji_bodovi;
    const mjesto = M.djelatniIzbor(po), zvanje = unos.zvanje || null;
    if (!mjesto) throw new Error("Na Početku najprije upišite datum izbora na radno mjesto.");
    if (zvanje && (!M.jeDatum(zvanje) || zvanje >= mjesto))
      throw new Error("Zasebni datum izbora u zvanje mora biti prije izbora na radno mjesto.");
    const doIzbora = unos.granica || null;
    if (doIzbora && (!M.jeDatum(doIzbora) || doIzbora > mjesto))
      throw new Error("Provjerite do kojeg su datuma raniji bodovi priznati.");
    if (!doIzbora && (unos.prenesi || granica(po, rb)))
      throw new Error("Upišite do kojeg se datuma odnose raniji bodovi.");
    const postupak = Object.assign({}, po, {
      datum_znanstvenog_izbora: zvanje,
      prethodni_izbori: odluke(po, zvanje, mjesto, unos.potvrdjeno)
    });
    const oznake = new Set(predmet.radovi.map(r => r.oznaka));
    const radovi = unos.radovi.map((r, i) => {
      const oznaka = (r.oznaka || "").trim();
      if (!oznaka) throw new Error("Upišite oznaku ranijeg rada u retku " + (i + 1) + ".");
      if (oznake.has(oznaka) || oznaka in Object.prototype)
        throw new Error("Odaberite drugu oznaku za rad " + oznaka + ". Svaki rad treba svoju oznaku.");
      oznake.add(oznaka);
      if (r.ubrojen === true && !skupine.includes(r.skupina))
        throw new Error("Odaberite skupinu za rad " + oznaka + ".");
      if (r.bodovi != null && (!Number.isFinite(r.bodovi) || r.bodovi < 0))
        throw new Error("Upišite nenegativan broj bodova za rad " + oznaka + ".");
      const saved=Object.assign({}, r, { oznaka, bodovi: r.bodovi ?? null });
      if(saved.procjena_bodova) {
        const prior=predmet.raniji_radovi.find(x=>x.oznaka===oznaka);
        if(!saved.ubrojen || saved.bodovi==null || !prior || prior.skupina!==saved.skupina ||
            prior.bodovi!==saved.bodovi)delete saved.procjena_bodova;
      }
      return saved;
    });
    const raniji = Object.assign({}, rb, { datum_izbora: doIzbora });
    if (unos.prenesi) {
      const nedostaju = radovi.filter(r => r.ubrojen && r.bodovi == null).map(r => r.oznaka);
      if (nedostaju.length)
        throw new Error("Za prijenos nedostaju bodovi za " + nedostaju.join(", ") + ". Popis možete spremiti bez prijenosa.");
      const z = M.bodoviRanijihRadova(radovi);
      if (!z || !z.broj || radovi.some(r => r.ubrojen == null))
        throw new Error("Za prijenos označite sve radove kao ubrojene ili izostavljene. Potreban je barem jedan ubrojeni rad.");
      if (doIzbora !== M.izborZaRadove(postupak))
        throw new Error("Prijenos čeka usklađivanje razdoblja. Popis možete spremiti zasebno.");
      skupine.forEach(k => { raniji[k] = z[k]; });
      if(radovi.some(r=>r.ubrojen && r.procjena_bodova)) {
        raniji.izracun_iz_popisa=true;
        raniji.stanje="za_potvrdu";
      } else delete raniji.izracun_iz_popisa;
    }
    if (granica(po, rb) !== doIzbora || skupine.some(k => raniji[k] !== rb[k])) raniji.stanje = "za_potvrdu";
    return { postupak, raniji_bodovi: raniji, raniji_radovi: radovi };
  }

  function prikaz(predmet, p, e) {
    const po = predmet.postupak, rb = predmet.raniji_bodovi, mjesto = M.djelatniIzbor(po);
    if (!mjesto) return "";
    const radovi = predmet.raniji_radovi, z = M.bodoviRanijihRadova(radovi);
    const od = M.izborZaRadove(po, p.oznaka);
    const polje = (k, naziv, v, tip = "text", dodatno = "") =>
      '<label class="polje">' + naziv + '<input data-rz-polje="' + k + '" type="' + tip +
      '" value="' + e(v == null ? "" : v) + '" ' + dodatno + '></label>';
    const gumb = (k, naziv, stil = "") =>
      '<button class="gumb' + stil + '" type="button" data-rz-gumb="' + k + '">' + naziv + '</button>';
    const izbor = (k, naziv, v, opcije) =>
      '<label class="polje">' + naziv + '<select data-rz-polje="' + k + '">' +
      opcije.map(([id, tekst]) => '<option value="' + id + '"' + (v === id ? ' selected' : '') + '>' + tekst + '</option>').join("") +
      '</select></label>';
    function redak(r, i) {
      const bodovi = r.bodovi == null ? "bodovi nisu navedeni" : (r.procjena_bodova?"procjena ":"")+M.broj(r.bodovi);
      const ime = [r.oznaka, r.naslov || r.referenca, r.ubrojen === true ? r.skupina + " · " + bodovi : r.ubrojen === false ? "izostavljen" : "čeka provjeru"];
      return '<details data-rz-redak="' + i + '"' + (i < 0 ? ' open' : '') + '><summary style="cursor:pointer;overflow-wrap:anywhere">' +
        e(i < 0 ? "Novi raniji rad" : ime.filter(Boolean).join(" · ")) + '</summary>' +
        '<div class="stupac g12" style="padding:12px 0">' +
        '<div class="red-dokaza">' + polje("oznaka", "Oznaka rada", r.oznaka) +
        polje("naslov", "Naslov rada", r.naslov) + polje("godina", "Godina objave", r.godina, "number", 'min="1900" max="2100"') + '</div>' +
        '<div class="red-dokaza">' + polje("autori", "Autori", r.autori) + polje("izvor", "Izvor", r.izvor) + '</div>' +
        (r.referenca ? polje("referenca", "Puna referenca u izvješću", r.referenca) : "") +
        '<div class="red-dokaza">' + izbor("skupina", "Skupina", r.skupina, [["", "Odaberite"], ...skupine.map(k => [k, k])]) +
        polje("bodovi", "Priznati bodovi", r.bodovi, "number", 'min="0" step="any" placeholder="ako su navedeni"') +
        izbor("ubrojen", "U ranijem zbroju", String(r.ubrojen), [["", "Čeka provjeru"], ["true", "Ubrojen"], ["false", "Izostavljen"]]) +
        '</div><div class="gumbi">' + gumb("ukloni", "Ukloni s popisa", " mali") + '</div></div></details>';
    }

    let provjera = "Popis služi za provjeru upisanih bodova po skupinama.";
    if (z) {
      const razlike = skupine.filter(k => rb[k] == null || Math.abs(z[k] - rb[k]) > 1e-9);
      provjera = "Zbroj s popisa iznosi " + M.broj(z.ukupno) + " (" + skupine.map(k => k + " · " + M.broj(z[k])).join(", ") + "). " +
        (razlike.length ? "Provjerite upis za " + razlike.join(", ") + "." : "Popis se slaže s upisanim bodovima.");
    } else if (radovi.some(r => r.ubrojen && r.bodovi == null)) {
      provjera = "Za izračun odaberite Provjeri bodove u odjeljku Radovi iz prethodnog izbora. Ako imate samo ukupne bodove po skupinama, upišite ih iznad.";
    }
    if(rb.izracun_iz_popisa)provjera="Raniji bodovi uključuju radnu procjenu. Provjerite je prema odluci. "+provjera;
    return '<div class="stupac g16" data-rz>' +
      '<h3>Razdoblje za znanstvene radove</h3>' +
      '<p class="tekst16">Radovi se na odabranom putu računaju nakon ' + M.hrDatum(od) + ' Za nastavu i rokove vrijedi izbor na radno mjesto od ' + M.hrDatum(mjesto) + '</p>' +
      '<p class="tekst">Ako redovni izbor na više mjesto dopušta raniji početak za radove, unesite datum izbora u znanstveno zvanje i potvrdite obje odluke. Inače prvo polje ostavite prazno.</p>' +
      '<div class="red-dokaza">' + polje("zvanje", "Raniji izbor u znanstveno zvanje", po.datum_znanstvenog_izbora, "date", 'max="' + M.dodajDane(mjesto, -1) + '"') +
      polje("granica", "Raniji bodovi priznati do", granica(po, rb), "date", 'max="' + mjesto + '"') + '</div>' +
      '<label class="kvacica"><input type="checkbox" data-rz-polje="potvrdjeno"' +
      (od !== mjesto ? " checked" : "") + '>Potvrđujem datume odluka o zvanju i radnom mjestu.</label>' +
      '<h3>Radovi iz prethodnih izbora</h3><p class="tekst16">' + e(provjera) + '</p>' +
      '<div class="stupac g12" data-rz-popis>' + radovi.map(redak).join("") + '</div>' +
      '<template data-rz-novi>' + redak({ ubrojen: true }, -1) + '</template>' +
      '<div class="gumbi">' + gumb("dodaj", "Dodaj raniji rad") + '</div>' +
      '<p class="tekst">Spremite datume i popis prije prelaska na drugi zaslon. Prijenos zamjenjuje upisane bodove a1, a2 i a3 zbrojem s popisa. Broj radova glavnog ili samostalnog autora unesite zasebno.</p>' +
      '<div class="gumbi">' + gumb("spremi", "Spremi datume i popis", " puni") + gumb("prenesi", "Spremi i prenesi bodove") + '</div>' +
      '<p class="greska" role="alert" data-rz-greska></p></div>';
  }

  const polje = (blok, k) => blok.querySelector('[data-rz-polje="' + k + '"]');

  function procitaj(blok, predmet, prenesi) {
    for (const unos of blok.querySelectorAll("input")) {
      if (!unos.checkValidity()) {
        const redak = unos.closest("details");
        if (redak) redak.open = true;
        unos.reportValidity();
        return null;
      }
    }
    const radovi = Array.from(blok.querySelectorAll("[data-rz-redak]"), redak => {
      const r = Object.assign({}, predmet.raniji_radovi[+redak.dataset.rzRedak]);
      redak.querySelectorAll("[data-rz-polje]").forEach(el => {
        const k = el.dataset.rzPolje, v = el.value.trim();
        if (k === "ubrojen") r[k] = v ? v === "true" : null;
        else if (k === "bodovi" || k === "godina") r[k] = v ? Number(v) : null;
        else r[k] = v;
      });
      return r;
    });
    return { zvanje: polje(blok, "zvanje").value, granica: polje(blok, "granica").value,
      potvrdjeno: polje(blok, "potvrdjeno").checked, radovi, prenesi };
  }

  function povezi(app) {
    document.addEventListener("input", function (ev) {
      const el = ev.target;
      if (el.dataset && el.dataset.rzPolje === "zvanje") polje(el.closest("[data-rz]"), "potvrdjeno").checked = false;
    });
    document.addEventListener("click", function (ev) {
      const gumb = ev.target.closest && ev.target.closest("[data-rz-gumb]");
      if (!gumb) return;
      const blok = gumb.closest("[data-rz]"), predmet = app.predmet(), akcija = gumb.dataset.rzGumb;
      const poruka = blok.querySelector("[data-rz-greska]");
      poruka.textContent = "";
      if (akcija === "dodaj") {
        const novi = blok.querySelector("[data-rz-novi]").content.cloneNode(true);
        const oznaka = polje(novi, "oznaka"), zauzete = new Set(predmet.radovi.map(r => r.oznaka));
        blok.querySelectorAll('[data-rz-polje="oznaka"]').forEach(el => zauzete.add(el.value.trim()));
        let i = 1;
        while (zauzete.has("R" + i)) i++;
        oznaka.value = "R" + i;
        blok.querySelector("[data-rz-popis]").appendChild(novi);
        oznaka.focus();
      } else if (akcija === "ukloni") {
        gumb.closest("[data-rz-redak]").remove();
      } else {
        const unos = procitaj(blok, predmet, akcija === "prenesi");
        if (!unos) return;
        try { Object.assign(predmet, pripremi(predmet, unos)); }
        catch (err) { poruka.textContent = err.message; return; }
        app.spremi();
      }
    });
  }

  if (node) module.exports = { prikaz, pripremi, povezi };
  else root.ZVANJE.razdoblja = { prikaz, pripremi, povezi };
})(typeof window !== "undefined" ? window : globalThis);
