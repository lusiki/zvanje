/* Prijedlozi s javnog profila. Izvor se ne sprema. Prenose se samo označena polja. */
(function (Z) {
  "use strict";
  const cisto = s => typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  const niz = x => Array.isArray(x) ? x : x == null ? [] : [x];
  const naziv = o => cisto(typeof o === "string" ? o : o?.name);
  const prvi = (...v) => v.map(cisto).find(Boolean) || "";
  const prefiksTitule = /^(?:(?:izv|asst|assoc|red|prof|mr|dr|sc|doc|art|univ|mag|emer)\.\s*|(?:izvanredn[ia]|redovit[ia]|redovn[ia]|docent(?:ica)?|profesor(?:ica)?|professor|assistant professor|associate professor|full professor)\s+)+/iu;
  function radnoMjesto(s) {
    if (/(?:u\s+trajnom\s+(?:izboru|zvanju)|tenured full professor)/i.test(s)) return "trajni";
    if (/(?:izvanredn[ia]\s+profesor|izv\.\s*prof\.|associate professor)/i.test(s)) return "izvanredni";
    if (/(?:redov(?:it|n)[ia]\s+profesor|red\.\s*prof\.|full professor)/i.test(s)) return "redoviti";
    if (/(?:\bdocent(?:ica)?\b|\bdoc\.|assistant professor)/i.test(s)) return "docent";
    return "";
  }
  // Kartica djelatnika često dolazi tek iza biografije, projekata i popisa kolegija.
  function imeOsobe(puno, strogo=false) {
    const ime = cisto(puno).split(/\s+[—–|-]\s+|[|,;]/)[0].replace(prefiksTitule,"").trim();
    if (ime.length > 78 || !/^\p{Lu}[\p{L}.'’\-]+(?:\s+[\p{L}.'’\-]+){1,5}$/u.test(ime) ||
      /sveučilišt|fakultet|akademij|osobn|profili?|nastavnici|kontakt|pretra[žz]i|university|faculty|institut|department|school|about us|homepage|professor|profesor|znanosti|odsjek|katedra|researcher|staff|ime i prezime|navigacija|početna/i.test(ime)) return "";
    if (strogo && ime.split(" ").some(s=>!/^(?:\p{Lu}|(?:de|da|di|van|von|der|del|al)$)/u.test(s))) return "";
    return ime;
  }
  function jedini(vrijednosti) {
    const skup = new Set(vrijednosti.filter(Boolean));
    return skup.size === 1 ? skup.values().next().value : "";
  }
  function izBiografije(tekst) {
    // Traži izričitu tvrdnju o zaposlenju. Studij i ranija radna mjesta nisu dokaz.
    const obrazac = /(?<!\p{L})((?:(?:izv|red|prof|doc|dr|sc)\.\s*){1,6}[\p{L}’'.-]+(?:\s+[\p{L}’'.-]+){1,5})\s+(?:zaposlen[ao]?\s+je|je\s+zaposlen[ao]?|radi)\s+(?:na|u)\s+([^.,;\n]{2,140})/giu;
    const osobe = [];
    for (const [, puno, gdje] of tekst.matchAll(obrazac)) {
      const ime = imeOsobe(puno,true);
      if (ime) osobe.push({ime,puno:cisto(puno),gdje:cisto(gdje)});
    }
    return osobe;
  }
  function izLokativa(s) {
    // Samo nazivi s prepoznatljivim oblikom, bez nastavka rečenice.
    const dio = s.match(/^((?:[\p{L}-]+ome?\s+){0,3})(sveučilišt|veleučilišt|fakultet|institut)u((?:\s+(?:u|za)\s+[\p{L} -]+)?)$/iu);
    if (!dio || /\s(?:i|kao|gdje|od|te|na|a)\s/i.test(dio[3])) return "";
    const srednji = /učilišt$/i.test(dio[2]);
    return dio[1].replace(/ome?(?=\s)/gi,srednji?"o":"i") + dio[2] + (srednji?"e":"") + dio[3];
  }
  function izvor(info) {
    const objekti = (info.jsonld || []).filter(x => x && typeof x === "object");
    const ref = o => o?.["@id"] ? objekti.find(t => t["@id"] === o["@id"] && t.name) || o : o;
    const vrsta = (o,k) => niz(o?.["@type"]).some(t => String(t).split("/").pop() === k);
    const ljudi = objekti.filter(o => vrsta(o,"Person"));
    const glavni = objekti.flatMap(o => niz(o.mainEntity)).map(ref).find(o => vrsta(o,"Person"));
    const osoba = glavni || (ljudi.length === 1 ? ljudi[0] : {});
    const meta = k => prvi(...(info.meta?.(k) || []));
    const tekst = String(info.text || "").slice(0,90000).normalize("NFC")
      .replace(/&(?:nbsp|#x20|#32|#160);/gi," ").replace(/[\u200b\u00ad]/g,"")
      .replace(/\\?\r\n?|\\\n/g,"\n").replace(/[^\S\n]+/g," ");
    const redci = tekst.split("\n").map(cisto).filter(Boolean);
    const saOznakom = oznaka => {
      const i = redci.findIndex(r => oznaka.test(r));
      return i < 0 ? "" : cisto(redci[i].replace(oznaka, "") || redci[i+1]);
    };
    const h = prvi(info.h1, meta("og:title"), info.title);
    const osobe = izBiografije(tekst);
    const kartice = redci.filter(r=>r.length < 110 && prefiksTitule.test(r))
      .map(puno=>({puno,ime:imeOsobe(puno,true)})).filter(o=>o.ime);
    const imena = kartice.map(o=>o.ime);
    const naslovi = new Set(redci.filter(r=>!prefiksTitule.test(r) && r.length < 80));
    const punaImena = [naziv(osoba), [osoba.givenName,osoba.familyName].map(cisto).filter(Boolean).join(" "),
      saOznakom(/^(?:ime i prezime|full name|name)\s*[:–-]\s*/i),
      [meta("profile:first_name"),meta("profile:last_name")].filter(Boolean).join(" "), meta("name"), h,
      jedini(osobe.map(o=>o.ime)), jedini(imena.filter(n=>naslovi.has(n))), jedini(imena), meta("og:title"), info.title];
    const ime = punaImena.map(n=>imeOsobe(n)).find(Boolean) || "";
    const zaposlenje = osobe.filter(o=>o.ime===ime);
    let titula = "";
    const funkcija = prvi(...niz(osoba.jobTitle).map(o=>naziv(o)), meta("jobtitle"),
      saOznakom(/^(?:trenutačno radno mjesto|radno mjesto|zvanje|pozicija|rank|position|job title)\s*[:–-]\s*/i));
    const zaglavlja = [funkcija, ...punaImena.filter(n=>ime && imeOsobe(n)===ime),
      ...zaposlenje.map(o=>o.puno), ...kartice.filter(o=>o.ime===ime).map(o=>o.puno),
      ...redci.filter(r=>/^(?:docent(?:ica)?|(?:izvanredn[ia]|redov(?:it|n)[ia]) profesor(?:ica)?(?: u trajnom (?:zvanju|izboru))?|(?:assistant|associate|full|tenured full) professor)$/i.test(r)
        || (prefiksTitule.test(r) && !r.replace(prefiksTitule,"").trim()))];
    for (const r of zaglavlja) {
      if (/dr\.\s*sc\./i.test(r) && (!ime || r.includes(ime) || r===funkcija || /^dr\.\s*sc\.$/i.test(r))) { titula="dr. sc."; break; }
    }
    const sadasnje = zaglavlja.map(r=>radnoMjesto(r||"")).find(Boolean);
    const veze = [...niz(osoba.worksFor), ...niz(osoba.affiliation)].map(ref);
    const poslodavac = jedini(zaposlenje.map(o=>izLokativa(o.gdje)));
    const potpis = redci.map(r=>r.match(/^©\s*(?:\d{4}(?:\s*[-–]\s*\d{4})?)?\s*[|·–-]?\s*(.{3,120})$/)?.[1])
      .find(r=>r && r.toLowerCase()===poslodavac.toLowerCase());
    const ustanova = prvi(...veze.map(naziv), meta("affiliation"), meta("worksfor"),
      saOznakom(/^(?:ustanova(?: zaposlenja)?|institucija|poslodavac|affiliation|employer|institution)\s*[:–-]\s*/i),
      potpis, poslodavac,
      redci.find(r=>r.length < 110 && (/^(?:Sveučilište\b|Veleučilište\b|[\p{L}-]+ fakultet\b|Fakultet\b|Akademija\b|University of\b|Faculty of\b|Institut za\b)/iu.test(r) ||
        /^\p{Lu}[\p{L}-]+(?: [\p{L}-]+){0,2} (?:sveučilište|veleučilište)$/u.test(r))),
      [meta("og:site_name"), ...cisto(info.title).split(/\s+[—–|-]\s+/)].find(r=>/(fakultet|sveučilište|university|faculty|institut )/i.test(r) && (!ime || !r.includes(ime))));
    const odjel = saOznakom(/^(?:sveučilišni\s+)?odjel\s*\/\s*fakultet\s*(?:[:–-]\s*|$)/i);
    const jedinica = prvi(naziv(osoba.department), naziv(veze[0]?.department), meta("department"),
      saOznakom(/^(?:odsjek|odjel|katedra|sastavnica|department)\s*[:–-]\s*/i),
      odjel.length<120 && !/^(?:e-pošta|telefon|ured|kontakt)|@/i.test(odjel) ? odjel : "",
      redci.find(r=>/^(?:sveučilišni )?(?:odsjek|odjel|katedra) za /i.test(r) && r.length < 100),
      tekst.match(/\b(Sveučilišni odjel za [\p{L} -]{2,80}?)\s+(?:E-pošta|Telefon|Ured)\b/iu)?.[1]);
    const gradovi = ustanova ? Array.from(tekst.matchAll(/\bHR\s*[-–—]?\s*\d{2} ?\d{3} +(\p{Lu}[\p{L}-]+(?: +\p{Lu}[\p{L}-]+){0,3}?)(?= *\n| +IBAN\b| *$)/gu),m=>m[1]) : [];
    const mjesto = prvi(veze[0]?.address?.addressLocality,saOznakom(/^(?:sjedište ustanove|grad ustanove)\s*:\s*/i),jedini(gradovi));
    const profilUrl = /https:\/\/(?:www\.)?croris\.hr\/(?:crosbi\/searchByContext\/2\/|osobe\/|profile\/)\d{1,15}\b/gi;
    const adresaProfila = s=>typeof s==="string" && s.match(profilUrl)?.find(url=>s.startsWith(url));
    const croris = prvi(jedini(niz(osoba.sameAs).map(adresaProfila)),
      saOznakom(/^croris(?:\s+(?:id|profil))?\s*:\s*/i).match(/^\d{1,15}$/)?.[0],
      jedini([...(info.links||[]).map(o=>adresaProfila(o.href)), ...(tekst.match(profilUrl)||[])]));
    const mbz = saOznakom(/^(?:matični broj znanstvenika|mbz)\s*:\s*/i).match(/^\d{3,12}$/)?.[0];
    return Object.fromEntries(Object.entries({ime, titula, ustanova, jedinica, mjesto, sadasnje, croris, mbz}).filter(([,v])=>v));
  }
  Z.profil = {izvor, radnoMjesto};
  if (typeof document === "undefined") return;
  const oznake = {ime:"Ime i prezime",titula:"Titula",ustanova:"Ustanova",jedinica:"Sastavnica ili odjel",
    mjesto:"Mjesto ustanove",sadasnje:"Sadašnje radno mjesto",croris:"CroRIS profil",mbz:"Matični broj znanstvenika"};
  const razine = {docent:"Docent",izvanredni:"Izvanredni profesor",redoviti:"Redoviti profesor",trajni:"Redoviti profesor u trajnom izboru"};
  const e = s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  let ui;
  Z.profil.povezi = argumenti => { ui = argumenti; };
  Z.profil.prikaz = () =>
    '<details id="profil" class="uvoz-profila"><summary>Popuni podatke s osobne ili sveučilišne stranice</summary>' +
    '<p class="tekst">Unesite javnu poveznicu na profil jedne osobe. Prije spremanja provjerite prijedloge. Za dohvat se šalje samo poveznica.</p>' +
    '<div class="profil-adresa"><label class="polje">Poveznica na profil<input type="url" autocomplete="off" placeholder="https://…" maxlength="2048"></label>' +
    '<button class="gumb" type="button" data-profil="link">Dohvati podatke</button></div>' +
    '<details class="profil-tekst"><summary>Ili zalijepite tekst profila</summary><label class="polje">Tekst sa stranice<textarea rows="5" maxlength="90000" placeholder="Zalijepite cijeli profil ili samo biografiju."></textarea></label>' +
    '<button class="gumb mali" type="button" data-profil="tekst">Pročitaj tekst</button></details>' +
    '<p class="tekst" role="status"></p><div id="profil-prijedlog"></div></details>';
  function prijedlog(novo, p) {
    return '<fieldset><legend>Koje podatke želite preuzeti?</legend>' +
      Object.entries(novo).map(([k,v])=>{
        const ranije = k === "sadasnje" ? ui.mjesto() : p.pristupnik[k];
        const postoji = ranije && ranije !== "Ime i prezime" && ranije !== v;
        const unos = k === "sadasnje" ? '<select>' + Object.entries(razine).map(([kod,n]) =>
          '<option value="' + kod + '"' + (kod===v ? " selected" : "") + '>' + n + '</option>').join("") + '</select>' :
          '<input type="text" maxlength="300" value="' + e(v) + '">';
        return '<div class="profil-red"><input type="checkbox" data-prijedlog="' + k + '" aria-label="Preuzmi polje ' + oznake[k] + '"' +
          (postoji ? "" : " checked") + '><label class="polje">' + oznake[k] + unos +
          (k==="ustanova"?'<span>Provjerite provodi li ova ustanova izbor.</span>':"") +
          (postoji ? '<span>U obrascu je već upisano ' + e(k==="sadasnje" ? razine[ranije] || "bez prethodnog izbora" : ranije) + '.</span>' : "") + '</label></div>';
      }).join("") + '</fieldset><p class="tekst">Osobni podaci spremit će se odmah. Promjenu radnog mjesta potvrdite u odjeljku Postupak i kriteriji.</p>' +
      '<div class="gumbi"><button class="gumb puni" type="button" data-profil="prihvati">Preuzmi označeno</button>' +
      '<button class="gumb" type="button" data-profil="odustani">Odustani</button></div>';
  }
  document.addEventListener("click", async ev => {
    const b = ev.target.closest?.("[data-profil]");
    if (!b || !ui) return;
    const korijen=b.closest("#profil"), p=ui.predmet(), akcija=b.dataset.profil;
    const stanje=korijen.querySelector('[role="status"]'), prikaz=korijen.querySelector('#profil-prijedlog');
    if (akcija==="odustani") { prikaz.replaceChildren(); stanje.textContent=""; return; }
    if (akcija==="prihvati") {
      const odabir={};
      for(const check of prikaz.querySelectorAll("[data-prijedlog]:checked")) {
        const k=check.dataset.prijedlog;
        if(!Object.hasOwn(oznake,k)) continue;
        const v=cisto(check.parentElement.querySelector("label input, label select").value);
        if (v && (k!=="sadasnje" || Object.hasOwn(razine,v))) odabir[k]=v;
      }
      if (!Object.keys(odabir).length) { stanje.textContent="Označite polja koja želite preuzeti."; return; }
      ui.prihvati(odabir);
      return;
    }
    const tipke=korijen.querySelectorAll("[data-profil]");
    tipke.forEach(x=>x.disabled=true);
    prikaz.replaceChildren();
    stanje.textContent="Čitam profil…";
    try {
      let info;
      if (akcija==="link") {
        const r=await Z.veze.dohvati(korijen.querySelector("input[type=url]").value.trim());
        info=Z.veze.procitaj(r.html,r.url);
      } else {
        const text=korijen.querySelector("textarea").value.trim();
        info = /<(?:html|head|meta|script|h1|p|div)\b/i.test(text) ? Z.veze.procitaj(text,"") : {text};
      }
      if (!korijen.isConnected || ui.predmet()!==p) return;
      const novo=izvor(info);
      if (!Object.keys(novo).length) throw Error(akcija==="tekst"
        ? "Nisam prepoznao podatke. Upišite ime s titulom u jedan redak, primjerice „doc. dr. sc. Ana Primjer”, a naziv ustanove u sljedeći."
        : "Nisam pronašao podatke za obrazac.");
      prikaz.innerHTML=prijedlog(novo,p);
      stanje.textContent="Provjerite prepoznate podatke. Označite samo ono što je točno.";
    } catch (err) {
      const poruka=err?.message || "Profil nije dostupan.";
      stanje.textContent=poruka + (akcija==="tekst" || /zalijepite/i.test(poruka) ? "" : " Zalijepite tekst profila ili unesite podatke ručno.");
      korijen.querySelector(".profil-tekst").open=true;
    } finally { tipke.forEach(x=>x.disabled=false); }
  });
})(typeof window !== "undefined" ? window.ZVANJE : module.exports);
