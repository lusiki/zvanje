/* Razdoblje za znanstvene radove i provjera prijenosa iz ranijih izbora. */
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const M = node ? require("./motor.js") : root.ZVANJE.motor;
  const skupine = ["a1", "a2", "a3"];
  const opisi = { zvanje: "Izbor u znanstveno zvanje", mjesto: "Izbor na radno mjesto" };
  const imaBodove = rb => skupine.some(k => rb[k] != null && rb[k] !== "");
  const zasticeni = rb => rb.stanje === "dokumentirano" || !!rb.iz_izvjesca;
  const prikazDatuma = iso => M.hrDatum(iso);
  const fieldChanged = el => {
    if (el.type === "checkbox") return el.checked !== el.defaultChecked;
    if (el.tagName === "SELECT") return el.value !== (Array.from(el.options).find(o => o.defaultSelected) || el.options[0]).value;
    return el.validity.badInput || el.value !== el.defaultValue;
  };

  // Ista preporuka uz karijerni zbroj i u uređivaču razdoblja.
  function korak(predmet) {
    const { postupak: po, raniji_radovi: radovi, raniji_bodovi: rb } = predmet;
    if (!M.djelatniIzbor(po) || !radovi.length) return null;
    const od = M.izborZaRadove(po), doIzbora = granica(po, rb);
    if (doIzbora && doIzbora !== od) return {
      id: "raniji-granica", naslov: "Provjerite pokrivaju li bodovi isto razdoblje",
      razlog: "Raniji bodovi vrijede do " + M.hrDatum(doIzbora) + " Novi se radovi računaju nakon " + M.hrDatum(od) + " Usporedite odluke prije prijenosa.",
      akcija: "Usporedi datume", selector: '[data-rz-polje="granica"]'
    };
    if (zasticeni(rb)) return null;
    const i = radovi.findIndex(r => r.ubrojen == null || (r.ubrojen &&
      (!skupine.includes(r.skupina) || +r.godina > +od.slice(0, 4))));
    if (i >= 0) return {
      id: "raniji-popis", naslov: "Provjerite raniji rad " + radovi[i].oznaka,
      razlog: "Za prijenos treba potvrditi skupinu i pripada li rad razdoblju do " + M.hrDatum(od),
      akcija: "Otvori raniji rad", selector: '[data-rz-redak="' + i + '"] summary'
    };
    const broj = radovi.filter(r => r.ubrojen && r.bodovi == null).length;
    if (broj) return {
      id: "raniji-bodovi", naslov: "Provjerite bodove iz ranijeg izbora",
      razlog: "Broj radova bez upisanih bodova · " + broj + ". Za karijerni zbroj provjerite procjenu i potvrdite prijenos ili upišite iznose iz odluke.",
      akcija: "Provjeri bodove", selector: '#ranije-izvjesce [data-ri="score"]'
    };
    const z = M.bodoviRanijihRadova(radovi);
    if (!z?.broj || skupine.every(k => rb[k] != null && Math.abs(z[k] - rb[k]) < 1e-9)) return null;
    if (!doIzbora) return {
      id: "raniji-granica", naslov: "Do kada vrijede raniji bodovi?",
      razlog: "Na popisu je " + M.fmt(z.ukupno) + " bodova. Provjerite do kojeg je datuma odluka obuhvatila radove da se razdoblja ne preklapaju.",
      akcija: "Provjeri razdoblje", selector: '[data-rz-polje="granica"]'
    };
    return {
      id: "raniji-prijenos", naslov: "Provjerite prijenos ranijih bodova",
      razlog: "Zbroj s popisa do " + M.hrDatum(od) + " iznosi " + M.fmt(z.ukupno) + ". " +
        (imaBodove(rb) ? "Razlikuje se od upisanih bodova. Prije zamjene usporedite iznose." : "Prenesite ga ako je popis potpun ili ga ostavite za kasnije."),
      akcija: "Pregledaj prijenos", selector: '[data-rz-gumb="prenesi"]'
    };
  }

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
      throw new Error("Provjerite do kojeg su datuma radovi već vrednovani. Ako datum još ne znate, spremite samo popis bez prijenosa.");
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
        if(!saved.ubrojen || !prior || prior.skupina!==saved.skupina ||
            prior.bodovi!==saved.bodovi)delete saved.procjena_bodova;
      }
      return saved;
    });
    const raniji = Object.assign({}, rb, { datum_izbora: doIzbora });
    if (unos.prenesi) {
      if (zasticeni(rb)) throw new Error("Upisani zbroj iz odluke ostaje sačuvan. Spremite popis zasebno.");
      const prethodni = node ? require("./ranije-izvjesce.js") : root.ZVANJE.ranijeIzvjesce;
      const ponovljen = prethodni.provjeriPrijenos(radovi, predmet.radovi);
      if (ponovljen) throw new Error(ponovljen);
      const kasniji = radovi.find(r => r.ubrojen && +r.godina > +doIzbora.slice(0,4));
      if (kasniji) throw new Error("Rad " + kasniji.oznaka + " je iz godine nakon ranijeg izbora. Provjerite godinu ili ga izostavite iz ranijeg zbroja.");
      const nedostaju = radovi.filter(r => r.ubrojen && r.bodovi == null).map(r => r.oznaka);
      if (nedostaju.length)
        throw new Error("Za prijenos nedostaju bodovi za " + nedostaju.join(", ") + ". Popis možete spremiti bez prijenosa.");
      const z = M.bodoviRanijihRadova(radovi);
      if (!z || !z.broj || radovi.some(r => r.ubrojen == null))
        throw new Error("Za prijenos označite sve radove kao ubrojene ili izostavljene. Potreban je barem jedan ubrojeni rad.");
      if (doIzbora !== M.izborZaRadove(postupak))
        throw new Error("Novi se radovi računaju nakon " + M.hrDatum(M.izborZaRadove(postupak)) + " Raniji bodovi vrijede do " + M.hrDatum(doIzbora) + " Usporedite odluke ili spremite samo popis.");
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
    const datum = (k, naziv, iso, max) =>
      '<div class="polje datum-izbora"><label for="rz-unos-' + k + '">' + naziv + '</label>' +
      '<div class="rz-unos"><input data-rz-polje="' + k + '" id="rz-unos-' + k + '" type="text" inputmode="numeric" ' +
      'autocomplete="off" maxlength="24" placeholder="d. m. gggg." aria-describedby="rz-' + k + ' rz-greska-' + k + '" value="' + e(prikazDatuma(iso)) + '">' +
      '<input class="izbor-kalendar" data-rz-kalendar="' + k + '" type="date" aria-label="Odaberi u kalendaru · ' + naziv +
      '" title="Odaberi datum u kalendaru" max="' + e(max) + '" value="' + e(iso || "") + '"></div>' +
      '<span class="izbor-uputa" role="status" id="rz-greska-' + k + '"></span></div>';
    const izbor = (k, naziv, v, opcije) =>
      '<label class="polje">' + naziv + '<select data-rz-polje="' + k + '">' +
      opcije.map(([id, tekst]) => '<option value="' + id + '"' + (v === id ? ' selected' : '') + '>' + tekst + '</option>').join("") +
      '</select></label>';
    function redak(r, i) {
      const bodovi = r.bodovi == null ? "bodovi nisu navedeni" : (r.procjena_bodova?"procjena ":"")+M.broj(r.bodovi);
      const ime = [r.oznaka, r.naslov || r.referenca, r.ubrojen === true ? r.skupina + " · " + bodovi : r.ubrojen === false ? "izostavljen" : "čeka provjeru"];
      return '<details data-rz-redak="' + i + '"' + (i < 0 ? ' open' : '') + '><summary>' +
        e(i < 0 ? "Novi raniji rad" : ime.filter(Boolean).join(" · ")) + '</summary>' +
        '<div class="stupac g12" style="padding:12px 0">' +
        '<div class="red-dokaza">' + polje("oznaka", "Oznaka rada", r.oznaka) +
        polje("naslov", "Naslov rada", r.naslov) + polje("godina", "Godina objave", r.godina, "number", 'min="1900" max="2100"') + '</div>' +
        '<div class="red-dokaza">' + polje("autori", "Autori", r.autori) + polje("izvor", "Izvor", r.izvor) + '</div>' +
        (r.referenca ? polje("referenca", "Puna referenca u izvješću", r.referenca) : "") +
        '<div class="red-dokaza">' + izbor("skupina", "Skupina", r.skupina, [["", "Odaberite"], ...skupine.map(k => [k, k])]) +
        polje("bodovi", "Priznati bodovi", r.bodovi == null ? r.bodovi : String(r.bodovi).replace(".", ","), "text",
          'inputmode="decimal" autocomplete="off" maxlength="10" pattern="\\d{1,3}(?:[.,]\\d{1,6})?" placeholder="ako su navedeni"') +
        izbor("ubrojen", "U ranijem zbroju", String(r.ubrojen), [["", "Čeka provjeru"], ["true", "Ubrojen"], ["false", "Izostavljen"]]) +
        '</div><div class="gumbi">' + gumb("ukloni", "Ukloni s popisa", " mali") + '</div></div></details>';
    }

    const kor = korak(predmet), zvanje = po.datum_znanstvenog_izbora;
    const prijenos = kor?.id === "raniji-prijenos";
    let provjera = "";
    if (z?.broj && !radovi.some(r => r.ubrojen == null)) {
      const razlike = skupine.filter(k => rb[k] == null || Math.abs(z[k] - rb[k]) > 1e-9);
      const procjena = radovi.some(r => r.ubrojen && r.procjena_bodova);
      provjera = (procjena ? "Zbroj s procjenama" : "Zbroj s popisa") + " · " + M.broj(z.ukupno) +
        " (" + skupine.map(k => k + " · " + M.broj(z[k])).join(", ") + "). " +
        (!razlike.length ? "Popis se slaže s upisanim bodovima." : imaBodove(rb) ? "Provjerite upis za " + razlike.join(", ") + "." : "");
    }
    if (rb.izracun_iz_popisa) provjera = "Raniji bodovi uključuju radnu procjenu. Provjerite je prema odluci. " + provjera;
    return '<div class="stupac" data-rz tabindex="-1">' +
      '<details id="raniji-datumi"><summary>Razdoblje novih radova <span>nakon ' + M.hrDatum(od) + '</span></summary>' +
      '<div class="stupac g12"><p class="tekst16">Za nastavu i rokove vrijedi datum izbora na radno mjesto ' + M.hrDatum(mjesto) +
      ' Ovdje možete odrediti zasebno razdoblje za radove.</p>' +
      '<div class="rz-datumi"><div class="stupac g8">' +
      datum("zvanje", "Raniji izbor u znanstveno zvanje", zvanje, M.dodajDane(mjesto, -1)) +
      '<p class="tekst" id="rz-zvanje">Ostavite prazno osim ako se pri redovnom izboru na više mjesto radovi računaju od ranije odluke o zvanju.</p>' +
      '<label class="kvacica" data-rz-potvrda' + (zvanje ? '' : ' hidden') + '><input type="checkbox" data-rz-polje="potvrdjeno"' +
      (od !== mjesto ? " checked" : "") + '>Potvrđujem datume odluka o zvanju i radnom mjestu.</label></div>' +
      '<div class="stupac g8">' +
      datum("granica", "Raniji bodovi priznati do", granica(po, rb), mjesto) +
      '<p class="tekst" id="rz-granica">Za prijenos bodova provjerite do kojeg je datuma odluka obuhvatila radove. Datum izvješća može biti drukčiji.</p>' +
      '<div class="gumbi">' + gumb("mjesto", "Radno mjesto · " + M.hrDatum(mjesto), " mali") +
      '<button class="gumb mali" type="button" data-rz-gumb="zvanje"' + (zvanje ? '' : ' hidden') + '>Zvanje · ' + (zvanje ? M.hrDatum(zvanje) : "") + '</button></div></div></div>' +
      '</div></details>' +
      '<details id="raniji-popis"><summary>Radovi iz prethodnih izbora <span data-rz-broj>(' + radovi.length + ')</span></summary>' +
      '<div class="stupac g12"><p class="tekst16">Popis služi za provjeru ranijih bodova po skupinama. Ako znate ukupne iznose iz odluke, ne morate unositi svaki rad.</p>' +
      '<div data-rz-popis>' + radovi.map(redak).join("") + '</div>' +
      '<template data-rz-novi>' + redak({ ubrojen: true }, -1) + '</template>' +
      '<div class="gumbi">' + gumb("dodaj", "Dodaj raniji rad", " mali") + '</div>' +
      '<div class="stupac g8" data-rz-spremljeno>' +
      (provjera ? '<p class="tekst16">' + e(provjera) + '</p>' : '') +
      (prijenos ? '<p class="tekst">Ako je popis potpun, prenesite zbroj u a1, a2 i a3 za izračun karijernog zbroja. Broj radova glavnog ili samostalnog autora unosite zasebno.</p>' +
        '<div class="gumbi">' + gumb("prenesi", "Prenesi zbroj u ranije bodove") + '</div>' :
        zasticeni(rb) ? '<p class="tekst">Upisani iznosi iz odluke ostaju sačuvani.</p>' :
        kor ? '<p class="tekst">' + e(kor.razlog) + ' ' + gumb("korak", e(kor.akcija), " mali") + '</p>' : '') +
      '</div></div></details>' +
      '<div class="gumbi" data-rz-izmjene hidden>' + gumb("spremi-datume", "Spremi izmjene", " puni") +
      '<p class="tekst">Spremate promjene datuma i popisa. Iznosi a1, a2 i a3 ostaju isti.</p></div>' +
      '<p class="tekst16" role="status" tabindex="-1" data-rz-status></p>' +
      '<p class="greska" role="alert" data-rz-greska tabindex="-1"></p></div>';
  }

  const polje = (blok, k) => blok.querySelector('[data-rz-polje="' + k + '"]');
  const nacrti = new WeakMap();

  function izmijenjeno(predmet) {
    const form = document.querySelector("[data-rz]");
    if (!form) return false;
    if (form.querySelectorAll("[data-rz-redak]").length !== predmet.raniji_radovi.length ||
        form.querySelector('[data-rz-redak="-1"]')) return true;
    return Array.from(form.querySelectorAll("[data-rz-polje]")).some(fieldChanged);
  }

  function fokus(el) {
    for (let d = el.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
    el.focus({preventScroll:true});
    el.scrollIntoView({block:el.offsetHeight>innerHeight*.65 ? "start":"center"});
  }

  function slijedi(kor) {
    const cilj = kor && document.querySelector(kor.selector);
    if (!cilj) return;
    fokus(cilj);
    if (kor.id === "raniji-bodovi") cilj.click();
  }

  function dodajKorak(box, predmet) {
    const kor = korak(predmet);
    if (!kor || !document.querySelector(kor.selector)) return;
    const gumb = document.createElement("button");
    gumb.className = "gumb mali";
    gumb.type = "button";
    gumb.textContent = kor.akcija;
    gumb.onclick = () => slijedi(kor);
    box.append(" " + kor.razlog, gumb);
  }

  function provjeriDatum(el, zavrseno) {
    const okvir = el.closest(".datum-izbora"), kalendar = okvir.querySelector("[data-rz-kalendar]");
    const iso = root.ZVANJE.datum.procitaj(el.value);
    const greska = iso === null ? root.ZVANJE.datum.UPUTA :
      iso > kalendar.max ? (el.dataset.rzPolje === "zvanje" ? "Izbor u zvanje mora biti prije izbora na radno mjesto." :
        "Raniji bodovi mogu vrijediti najkasnije do " + M.hrDatum(kalendar.max)) : "";
    kalendar.value = greska ? "" : iso;
    el.setAttribute("aria-invalid", String(!!greska && zavrseno));
    okvir.querySelector(".izbor-uputa").textContent = zavrseno ? greska : "";
    return greska ? null : iso;
  }

  function procitaj(blok, predmet, prenesi) {
    const datumi = {};
    for (const k of ["zvanje", "granica"]) {
      const el = polje(blok, k);
      datumi[k] = provjeriDatum(el, true);
      if (datumi[k] === null) { fokus(el); return null; }
    }
    const potvrda = polje(blok, "potvrdjeno");
    if (datumi.zvanje && !potvrda.checked && (fieldChanged(polje(blok, "zvanje")) || fieldChanged(potvrda))) {
      blok.querySelector("[data-rz-status]").textContent = "Potvrdite datume obiju odluka prije primjene zasebnog razdoblja.";
      fokus(potvrda);
      return null;
    }
    for (const unos of blok.querySelectorAll("input[data-rz-polje]")) {
      if (!unos.checkValidity()) {
        fokus(unos);
        unos.reportValidity();
        return null;
      }
    }
    const radovi = Array.from(blok.querySelectorAll("[data-rz-redak]"), redak => {
      const r = Object.assign({}, predmet.raniji_radovi[+redak.dataset.rzRedak]);
      redak.querySelectorAll("[data-rz-polje]").forEach(el => {
        if (+redak.dataset.rzRedak >= 0 && !fieldChanged(el)) return;
        const k = el.dataset.rzPolje, v = el.value.trim();
        if (k === "ubrojen") r[k] = v ? v === "true" : null;
        else if (k === "bodovi" || k === "godina") r[k] = v ? Number(v.replace(",", ".")) : null;
        else r[k] = v;
      });
      return r;
    });
    return { ...datumi, potvrdjeno: potvrda.checked, radovi, prenesi };
  }

  function osvjezi(blok, predmet) {
    const izmjene = izmijenjeno(predmet);
    if (izmjene) nacrti.set(blok, { predmet, radovi: predmet.raniji_radovi });
    else nacrti.delete(blok);
    blok.querySelector("[data-rz-izmjene]").hidden = !izmjene;
    blok.querySelector("[data-rz-spremljeno]").hidden = izmjene;
    blok.querySelector("[data-rz-broj]").textContent = "(" + blok.querySelectorAll("[data-rz-redak]").length + ")";
    blok.querySelector("[data-rz-status]").textContent = "";
    blok.querySelector("[data-rz-greska]").textContent = "";
  }

  function prikaziZvanje(blok, iso) {
    const preuzmi = blok.querySelector('[data-rz-gumb="zvanje"]');
    preuzmi.hidden = !iso;
    preuzmi.textContent = iso ? "Zvanje · " + M.hrDatum(iso) : "";
    blok.querySelector("[data-rz-potvrda]").hidden = !iso;
  }

  // Ručni zbrojevi odmah osvježavaju zaslon. Datumi i popis čekaju zasebno spremanje.
  // Spremanje ili uvoz zamjenjuju popis pa se nacrt tada više ne vraća.
  function sacuvajUnos(predmet) {
    const stari = document.querySelector("[data-rz]"), nacrt = nacrti.get(stari);
    if (!nacrt || nacrt.predmet !== predmet || nacrt.radovi !== predmet.raniji_radovi) return null;
    return () => {
      const novi = document.querySelector("[data-rz]");
      if (!novi || novi === stari || predmet.raniji_radovi !== nacrt.radovi) return;
      novi.querySelector("[data-rz-popis]").replaceWith(stari.querySelector("[data-rz-popis]"));
      for (const k of ["zvanje", "granica"]) {
        const prije = polje(stari, k);
        if (!fieldChanged(prije)) continue;
        const el = polje(novi, k);
        el.value = prije.value;
        const iso = provjeriDatum(el, prije.getAttribute("aria-invalid") === "true");
        if (k === "zvanje") prikaziZvanje(novi, iso);
      }
      polje(novi, "potvrdjeno").checked = polje(stari, "potvrdjeno").checked;
      osvjezi(novi, predmet);
    };
  }

  function povezi(app) {
    document.addEventListener("change", function (ev) {
      const el = ev.target;
      if (el.dataset?.rzKalendar) {
        const unos = polje(el.closest("[data-rz]"), el.dataset.rzKalendar);
        unos.value = prikazDatuma(el.value);
        unos.dispatchEvent(new Event("input", {bubbles:true}));
        provjeriDatum(unos, true);
      } else if (el.matches?.(".rz-unos [data-rz-polje]")) provjeriDatum(el, true);
    });
    document.addEventListener("input", function (ev) {
      const el = ev.target;
      if (!el.dataset?.rzPolje) return;
      const blok = el.closest("[data-rz]");
      const iso = el.closest(".rz-unos") && provjeriDatum(el, false);
      if (el.dataset.rzPolje === "zvanje") {
        polje(blok, "potvrdjeno").checked = false;
        prikaziZvanje(blok, iso);
      }
      osvjezi(blok, app.predmet());
    });
    document.addEventListener("click", function (ev) {
      const gumb = ev.target.closest && ev.target.closest("[data-rz-gumb]");
      if (!gumb) return;
      const blok = gumb.closest("[data-rz]"), predmet = app.predmet(), akcija = gumb.dataset.rzGumb;
      const poruka = blok.querySelector("[data-rz-greska]");
      poruka.textContent = "";
      if (akcija === "korak") {
        slijedi(korak(predmet));
      } else if (akcija === "mjesto" || akcija === "zvanje") {
        const gran = polje(blok, "granica");
        gran.value = prikazDatuma(akcija === "mjesto" ? M.djelatniIzbor(predmet.postupak) : provjeriDatum(polje(blok, "zvanje"), true));
        gran.dispatchEvent(new Event("input", {bubbles:true}));
        fokus(gran);
      } else if (akcija === "dodaj") {
        const novi = blok.querySelector("[data-rz-novi]").content.cloneNode(true);
        const oznaka = polje(novi, "oznaka"), zauzete = new Set(predmet.radovi.map(r => r.oznaka));
        blok.querySelectorAll('[data-rz-polje="oznaka"]').forEach(el => zauzete.add(el.value.trim()));
        let i = 1;
        while (zauzete.has("R" + i)) i++;
        oznaka.value = "R" + i;
        blok.querySelector("[data-rz-popis]").appendChild(novi);
        oznaka.dispatchEvent(new Event("input", {bubbles:true}));
        oznaka.focus();
      } else if (akcija === "ukloni") {
        gumb.closest("[data-rz-redak]").remove();
        osvjezi(blok, predmet);
        fokus(blok.querySelector('[data-rz-gumb="dodaj"]'));
      } else {
        const uvoz = document.querySelector('[data-ri="preview"]:not(:empty), [data-ri="file"]:disabled');
        if (uvoz) {
          poruka.textContent = "Najprije dovršite ili zatvorite uvoz izvješća. Vaši unosi još nisu spremljeni.";
          fokus(poruka);
          return;
        }
        const unos = procitaj(blok, predmet, akcija === "prenesi");
        if (!unos) return;
        let patch;
        try { patch = pripremi(predmet, unos); }
        catch (err) {
          poruka.textContent = err.message;
          if (unos.zvanje && !unos.potvrdjeno && err.message.includes("Potvrdite datume")) {
            const potvrda = polje(blok, "potvrdjeno");
            blok.querySelector("[data-rz-status]").textContent = err.message;
            fokus(potvrda);
          } else if (unos.prenesi && !unos.granica) {
            blok.querySelector("[data-rz-status]").textContent = err.message;
            fokus(polje(blok, "granica"));
          } else {
            if (unos.prenesi && !izmijenjeno(predmet) && korak(predmet)?.id !== "raniji-prijenos") dodajKorak(poruka, predmet);
            fokus(poruka);
          }
          return;
        }
        const rb = predmet.raniji_bodovi;
        if (unos.prenesi && imaBodove(rb) && skupine.some(k => rb[k] !== patch.raniji_bodovi[k]) &&
            !window.confirm("Zamijeniti dosadašnje iznose a1, a2 i a3 zbrojem s popisa? " +
              skupine.map(k => k + " · " + M.fmt(patch.raniji_bodovi[k])).join(", "))) return;
        const before = {postupak:predmet.postupak, raniji_radovi:predmet.raniji_radovi, raniji_bodovi:rb};
        Object.assign(predmet, patch);
        if (!app.spremi()) {
          Object.assign(predmet, before);
          poruka.textContent = "Pohrana nije uspjela. Unosi su još u obrascu. Provjerite prostor u pregledniku.";
          fokus(poruka);
          return;
        }
        app.crtaj(true);
        const novi = document.querySelector("[data-rz]");
        if (!novi) return;
        const status = novi.querySelector("[data-rz-status]");
        status.textContent = unos.prenesi ? "Bodovi s popisa uneseni su u karijerni zbroj na provjeru." :
          "Datumi i popis su spremljeni. Iznosi a1, a2 i a3 ostaju isti.";
        dodajKorak(status, app.predmet());
        fokus(status);
      }
    });
  }

  const api = { prikaz, pripremi, povezi, korak, slijedi, dodajKorak, izmijenjeno, sacuvajUnos };
  if (node) module.exports = api;
  else root.ZVANJE.razdoblja = api;
})(typeof window !== "undefined" ? window : globalThis);
