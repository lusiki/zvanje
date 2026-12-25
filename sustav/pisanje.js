/* Jedan odlomak po zahtjevu. Mrežu i spremanje predmeta vodi domaćin. */
(function (Z) {
  "use strict";
  const paperSections = {
    opis: "Opis rada", doprinos_polju: "Doprinos polju",
    metoda: "Metodološka ocjena", doprinos_pristupnika: "Osobni doprinos radu"
  };
  const summaries = {
    misljenje2: "Mišljenje o znanstvenom radu", misljenje3: "Mišljenje o nastavi i doprinosima",
    zakljucak: "Prijedlog zaključka"
  };
  const labels = {...paperSections, ...summaries};
  const join = parts => parts.filter(Boolean).join("\n\n");

  // Iz lokalnog nacrta izdvoji samo navode iz izvora. Tumačenje metode može biti pogrešno.
  function paperSource(paper) {
    if (paper?.sazetak) return paper.sazetak;
    const x = paper?.prikaz || {};
    if (!paper?.procjena) return x.opis || "";
    return join([/Izvadak iz izvora – „(.+?)”/u.exec(x.opis)?.[1],
      /U sažetku se navodi – „(.+?)”/u.exec(x.doprinos_polju)?.[1]]);
  }

  // Predloži samo tekst za odabrani odlomak. Osobni doprinos uvijek traži zaseban izvor.
  function excerpt(p, section, paper) {
    const c = p.odbor || {};
    switch (section) {
      case "doprinos_pristupnika": return "";
      case "misljenje2": return c.analize?.znanost || c.radovi || join(Z.motor.radoviZaVrednovanje(p)
        .filter(r => r.ubrojen)
        .map(r => {
          const text = r.procjena ? paperSource(r) : r.prikaz?.doprinos_polju || paperSource(r);
          return text && [r.oznaka, text].filter(Boolean).join(" · ");
        }));
      case "misljenje3": return join([c.nastava || c.analize?.nastava, c.ankete, c.doprinosi, c.analize?.doprinosi]);
      case "zakljucak": return join([c.misljenje2, c.misljenje3]);
      default: return paperSource(paper);
    }
  }

  function open({predmet, field, request, apply, get = () => predmet,
    manual = predmet.postupak?.polje_sifra !== "5.01"}) {
    if (document.getElementById("ai-pisanje")) return;
    const papers = Z.motor.radoviZaVrednovanje(predmet), snapshot = JSON.stringify(predmet);
    const dialog = document.createElement("dialog");
    dialog.id = "ai-pisanje";
    dialog.lang = "hr";
    dialog.setAttribute("aria-labelledby","ai-heading");
    dialog.innerHTML = `
      <header>
        <div><p class="oznaka">Izvješće · pomoć AI-ja</p><h2 id="ai-heading">Pripremite odlomak</h2></div>
        <button type="button" class="gumb mali" id="ai-close">Zatvori</button>
      </header>
      <section id="ai-input" class="stupac g16">
        <p class="tekst16">Izvješće možete izraditi i bez AI-ja. Ako želite pomoć, provjerite podatke za slanje servisu OpenAI preko poslužitelja aplikacije. Uklonite imena, identifikatore i povjerljive podatke. Prilozi se ne šalju.</p>
        <fieldset id="ai-controls" class="stupac g12">
          <div class="ai-pair">
            <label class="polje">Dio izvješća<select id="ai-section" autofocus></select></label>
            <label class="polje" id="ai-which">Rad u predmetu · ostaje ovdje<select id="ai-paper"></select></label>
          </div>
          <div class="ai-pair">
            <label class="polje">Znanstveno polje za ovaj nacrt<input id="ai-field" maxlength="120" required></label>
            <label class="polje" id="ai-what">Naslov rada za slanje · po želji<input id="ai-title" maxlength="500"></label>
          </div>
          <label class="polje">Izvadak za slanje
            <textarea id="ai-evidence" rows="6" required aria-describedby="ai-hint ai-count"></textarea>
          </label>
          <div class="ai-info">
            <p class="tekst" id="ai-hint"></p><span class="sitno broj" id="ai-count"></span>
          </div>
          <label class="ai-check"><input type="checkbox" id="ai-consent">Dopuštam da se odabrani dio izvješća, polje, naslov i prikazani izvadak pošalju servisu OpenAI za ovaj nacrt.</label>
          <div class="gumbi"><button type="button" id="ai-send" class="gumb puni" disabled>Pošalji i izradi nacrt</button></div>
        </fieldset>
      </section>
      <section id="ai-review" class="stupac g16" hidden>
        <p class="tekst16" id="ai-target"></p>
        <details><summary>Poslani podaci</summary><p class="tekst" id="ai-sent"></p></details>
        <div class="stupac g8">
          <h3>Uporišta u izvatku</h3>
          <ul id="ai-sources" class="tekst16"></ul>
          <p class="sitno">Usporedite svaku tvrdnju s izvornikom. AI može pogriješiti. Konačnu ocjenu daje povjerenstvo.</p>
        </div>
        <label class="polje">Uredite nacrt<textarea id="ai-draft" rows="7" maxlength="16000"></textarea></label>
        <div class="stupac g8" id="ai-prior" hidden>
          <details><summary>Postojeći tekst u predmetu</summary><p class="tekst" id="ai-old"></p></details>
          <label class="ai-check"><input type="checkbox" id="ai-replace">Zamijeni postojeći tekst umjesto dodavanja na kraj</label>
        </div>
        <label class="ai-check"><input type="checkbox" id="ai-reviewed">Potvrđujem da tekst odgovara provjerenim izvorima.</label>
        <div class="gumbi">
          <button type="button" class="gumb puni" id="ai-accept" disabled>Uvrsti u nacrt</button>
          <button type="button" class="gumb" id="ai-back">Odbaci i vrati se</button>
        </div>
      </section>
      <p class="tekst16" id="ai-status" role="status"></p>`;
    const el = key => dialog.querySelector("#ai-" + key);
    const section = el("section"), paper = el("paper"), title = el("title"), evidence = el("evidence");
    const consent = el("consent"), draft = el("draft"), reviewed = el("reviewed"), replace = el("replace");
    const status = el("status"), controller = new AbortController();
    const stale = "Predmet se promijenio. Ponovno otvorite pomoć za pisanje i provjerite podatke.";
    let changed = false, current, previous, selection, initial, ready = false;
    const prefix = Z.racun?.username ? "racun:" + Z.racun.username + ":" : "";
    const storageKey = prefix + Z.pohrana?.kljuc(Z.predmet?.id);
    window.addEventListener("storage", event => {
      if (!event.key || event.key === storageKey) changed = true;
    }, {signal: controller.signal});
    function check(p) {
      if (changed || JSON.stringify(p) !== snapshot) throw Error(stale);
    }

    Object.entries(papers.length || manual ? labels : summaries).forEach(([key,name]) => section.add(new Option(name,key)));
    papers.forEach((r,i) => paper.add(new Option([r.oznaka, r.naslov || r.kratki_naslov].filter(Boolean).join(" · "),i)));
    if (manual) paper.add(new Option("Ručni unos u popis radova","manual"));
    el("field").value = field || "";
    function authorize() {
      const n = evidence.value.length, valid = el("field").value.trim() && evidence.value.trim() &&
        el("field").value.length <= 120 && title.value.length <= 500 && n <= 12000;
      el("count").textContent = n + " / 12 000";
      el("count").classList.toggle("ai-limit", n > 12000);
      el("send").disabled = !valid || !consent.checked;
    }
    function edit() {
      consent.checked = false;
      status.textContent = title.value.length > 500 ? "Skratite naslov na 500 znakova." :
        el("field").value.length > 120 ? "Skratite naziv polja na 120 znakova." :
        evidence.value.length > 12000 ? "Skratite izvadak na 12 000 znakova." : "";
      authorize();
    }
    function select() {
      if (initial && (title.value !== initial.title || evidence.value !== initial.evidence) &&
          !confirm("Promjena odabira izbrisat će vaše izmjene naslova i izvatka. Nastaviti?")) {
        section.value = selection.section;
        paper.value = selection.paper;
        return;
      }
      selection = {section: section.value, paper: paper.value};
      const single = Object.hasOwn(paperSections, section.value);
      current = single ? papers[paper.value] : null;
      const key = single && !current ? "radovi" : section.value === "metoda" ? "opis" : section.value;
      selection.key = key;
      previous = (current ? current.prikaz : predmet.odbor)?.[key] || "";
      el("which").hidden = !single || !papers.length;
      el("what").hidden = !single;
      title.value = current?.naslov || "";
      evidence.value = excerpt(predmet, section.value, current);
      initial = {title: title.value, evidence: evidence.value};
      el("hint").textContent = section.value === "doprinos_pristupnika" ?
        "Unesite dio izjave koji potvrđuje osobni doprinos. Redoslijed autora nije dovoljan." :
        "Usporedite predloženi tekst s izvorom ili zalijepite provjereni izvadak. Ostavite samo nužne podatke.";
      edit();
    }
    section.onchange = paper.onchange = select;
    title.oninput = evidence.oninput = el("field").oninput = edit;
    consent.onchange = authorize;
    select();

    function result() {
      return replace.checked ? draft.value.trim() : join([previous, draft.value.trim()]);
    }
    function verify() {
      const long = result().length > 16000;
      status.textContent = long ? "Skratite tekst na ukupno 16 000 znakova." : "";
      el("accept").textContent = replace.checked ? "Zamijeni tekst" : previous ? "Dodaj na kraj" : "Uvrsti u nacrt";
      el("accept").disabled = !ready || !draft.value.trim() || !reviewed.checked || long;
    }
    replace.onchange = draft.oninput = () => { reviewed.checked = false; verify(); };
    reviewed.onchange = verify;
    el("send").onclick = async () => {
      if (el("controls").disabled || el("send").disabled || !consent.checked || ready) return;
      const input = {section: section.value, field: el("field").value, title: title.value, evidence: evidence.value};
      el("controls").disabled = true;
      status.textContent = "Pripremam nacrt…";
      try {
        check(get());
        const answer = await request(input, controller.signal);
        if (!dialog.open || controller.signal.aborted) return;
        check(get());
        if (!answer?.text?.trim() || !Array.isArray(answer.sources) || !answer.sources.length ||
            !answer.sources.every(s => typeof s === "string" && s.trim() && input.evidence.includes(s)))
          throw Error("Odgovor nema provjerljive izvore. Provjerite izvadak i pokušajte ponovno.");
        el("sources").replaceChildren(...answer.sources.map(source => {
          const li = document.createElement("li");
          li.textContent = source;
          return li;
        }));
        el("sent").textContent = join([labels[input.section],input.field,input.title,input.evidence]);
        const target = selection.key === "radovi" ? "Radovi i bibliografski podaci" : labels[selection.key];
        el("target").textContent = [current?.oznaka, current?.naslov, target].filter(Boolean).join(" · ");
        el("old").textContent = previous;
        el("prior").hidden = !previous;
        replace.checked = reviewed.checked = false;
        draft.value = answer.text;
        ready = true;
        verify();
        el("input").hidden = true;
        el("review").hidden = false;
        el("heading").textContent = "Provjerite odlomak";
        draft.focus({preventScroll:true});
        dialog.scrollTop = 0;
      } catch (error) {
        status.textContent = error.message || "Nacrt nije izrađen. Pokušajte ponovno.";
      } finally {
        el("controls").disabled = false;
        consent.checked = false;
        authorize();
      }
    };
    el("back").onclick = () => {
      if (!confirm("Odbaciti ovaj nacrt i vratiti se na odabir?")) return;
      ready = false;
      el("review").hidden = true;
      el("input").hidden = false;
      el("heading").textContent = "Pripremite odlomak";
      status.textContent = "";
      section.focus();
    };
    el("accept").onclick = () => {
      if (!ready || el("accept").disabled || !reviewed.checked) return;
      try {
        const saved = apply(p => {
          check(p);
          const target = current ? (Z.motor.radoviZaVrednovanje(p)[selection.paper].prikaz ??= {}) : (p.odbor ??= {});
          target[selection.key] = result();
        });
        ready = false;
        if (saved === false) {
          el("accept").disabled = el("back").disabled = reviewed.disabled = replace.disabled = true;
          draft.readOnly = true;
          status.textContent = "Preglednik nije spremio izmjenu. Kopirajte tekst ili preuzmite ZIP prije zatvaranja stranice.";
          return;
        }
        dialog.close();
      } catch (error) {
        status.textContent = error.message || "Tekst nije spremljen.";
      }
    };
    function leave() {
      if (!ready || confirm("Zatvoriti bez spremanja nacrta?")) dialog.close();
    }
    el("close").onclick = leave;
    dialog.oncancel = event => { event.preventDefault(); leave(); };
    dialog.onclose = () => { controller.abort(); dialog.remove(); };
    document.body.append(dialog);
    dialog.showModal();
  }
  Z.pisanje = {open};
})(window.ZVANJE);
