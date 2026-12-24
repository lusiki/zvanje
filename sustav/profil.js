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
  // Stari broj CROSBI nije oznaka osobe u CroRIS-u. Koristi službeni pretvornik.
  const pretvornik="https://www.croris.hr/osobe/profil/resolve/irb/crosbi/";
  const osobaUrl=/^https:\/\/(?:www\.)?croris\.hr\/osobe\/profil\/\d{1,15}$/i;
  function poveznicaOsobe(s) {
    if (typeof s!=="string" || !/^https?:\/\//i.test(s)) return "";
    let url;
    try {url=new URL(s);} catch {return "";}
    if (url.username || url.password) return "";
    const host=url.hostname.replace(/^www\./,""), put=url.pathname.replace(/\/$/,"");
    if (host==="bib.irb.hr" && (!url.port || url.port==="8443")) {
      const stari=put.match(/^\/pregled\/profil\/(\d{1,15})$/i);
      return stari?pretvornik+stari[1]:"";
    }
    if (host!=="croris.hr" || url.port) return "";
    const id=put.match(/^\/osobe\/profil\/resolve\/irb\/crosbi\/(\d{1,15})$/i);
    if (id) return pretvornik+id[1];
    if (!/^\/(?:crosbi\/searchByContext\/2|osobe(?:\/profil)?|profile)\/\d{1,15}$/i.test(put)) return "";
    return "https://"+url.hostname+put;
  }
  function pronadiProfil(adrese) {
    const urlovi=adrese.map(poveznicaOsobe).filter(Boolean);
    const osobni=urlovi.filter(u=>osobaUrl.test(u));
    return jedini(osobni.length?osobni:urlovi);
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
    const podnaslov=(info.podnaslovi||[]).find(n=>imeOsobe(n,true) &&
      [info.title,meta("og:title")].some(t=>t && t.includes(n)));
    const osobe = izBiografije(tekst);
    const kartice = redci.filter(r=>r.length < 110 && prefiksTitule.test(r))
      .map(puno=>({puno,ime:imeOsobe(puno,true)})).filter(o=>o.ime);
    const imena = kartice.map(o=>o.ime);
    const naslovi = new Set(redci.filter(r=>!prefiksTitule.test(r) && r.length < 80));
    const punaImena = [naziv(osoba), [osoba.givenName,osoba.familyName].map(cisto).filter(Boolean).join(" "),
      saOznakom(/^(?:ime i prezime|full name|name)\s*[:–-]\s*/i),
      [meta("profile:first_name"),meta("profile:last_name")].filter(Boolean).join(" "), meta("name"), podnaslov, h,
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
    const ustanova = prvi(...veze.map(naziv), meta("affiliation"), meta("worksfor"), meta("citation_author_institution"),
      saOznakom(/^(?:ustanova(?: zaposlenja)?|institucija|poslodavac|affiliation|employer|institution)\s*[:–-]\s*/i),
      potpis, poslodavac,
      redci.find(r=>r.length < 110 && (/^(?:Sveučilište\b|Veleučilište\b|[\p{L}-]+ fakultet\b|Fakultet\b|Akademija\b|University of\b|Faculty of\b|Institut za\b)/iu.test(r) ||
        /^\p{Lu}[\p{L}-]+(?: [\p{L}-]+){0,4} (?:sveučilište|veleučilište|University)$/u.test(r))),
      [meta("og:site_name"), ...cisto(info.title).split(/\s+[—–|-]\s+/)].find(r=>/(fakultet|sveučilište|university|faculty|institut )/i.test(r) && (!ime || !r.includes(ime))));
    const odjel = saOznakom(/^(?:sveučilišni\s+)?odjel\s*\/\s*fakultet\s*(?:[:–-]\s*|$)/i);
    const jedinica = prvi(naziv(osoba.department), naziv(veze[0]?.department), meta("department"),
      saOznakom(/^(?:odsjek|odjel|katedra|sastavnica|department)\s*[:–-]\s*/i),
      odjel.length<120 && !/^(?:e-pošta|telefon|ured|kontakt)|@/i.test(odjel) ? odjel : "",
      redci.find(r=>/^(?:sveučilišni )?(?:odsjek|odjel|katedra) za /i.test(r) && r.length < 100),
      jedini(redci.filter(r=>/^Department of [\p{L} &’-]{2,100}$/u.test(r))),
      tekst.match(/\b(Sveučilišni odjel za [\p{L} -]{2,80}?)\s+(?:E-pošta|Telefon|Ured)\b/iu)?.[1]);
    const gradovi = ustanova ? Array.from(tekst.matchAll(/\bHR\s*[-–—]?\s*\d{2} ?\d{3} +(\p{Lu}[\p{L}-]+(?: +\p{Lu}[\p{L}-]+){0,3}?)(?= *\n| +IBAN\b| *$)/gu),m=>m[1]) : [];
    const mjesto = prvi(veze[0]?.address?.addressLocality,saOznakom(/^(?:sjedište ustanove|grad ustanove)\s*:\s*/i),jedini(gradovi));
    const profilUrl = /https?:\/\/(?:www\.)?(?:croris\.hr|bib\.irb\.hr(?::8443)?)\/[a-z\d/]+/gi;
    const croris = prvi(pronadiProfil(niz(osoba.sameAs)), poveznicaOsobe(info.url),
      saOznakom(/^croris(?:\s+(?:id|profil))?\s*:\s*/i).match(/^\d{1,15}$/)?.[0],
      pronadiProfil([...(info.links||[]).map(o=>o.href), ...(tekst.match(profilUrl)||[])]));
    const mbz = saOznakom(/^(?:matični broj znanstvenika|mbz)\s*:\s*/i).match(/^\d{3,12}$/)?.[0];
    return Object.fromEntries(Object.entries({ime, titula, ustanova, jedinica, mjesto, sadasnje, croris, mbz}).filter(([,v])=>v));
  }
  Z.profil = {izvor, radnoMjesto, poveznicaOsobe};
  if (typeof document === "undefined") return;
  const oznake = {ime:"Ime i prezime",titula:"Titula",ustanova:"Ustanova",jedinica:"Sastavnica ili odjel",
    mjesto:"Mjesto ustanove",sadasnje:"Sadašnje radno mjesto",croris:"CroRIS profil",mbz:"Matični broj znanstvenika"};
  const razine = {docent:"Docent",izvanredni:"Izvanredni profesor",redoviti:"Redoviti profesor",trajni:"Redoviti profesor u trajnom izboru"};
  const e = s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  let ui;
  Z.profil.povezi = argumenti => { ui = argumenti; };
  const naGithubu=()=>Z.veze.stranicaProjekta() && document.documentElement.dataset.veze===undefined;
  document.addEventListener("keydown",ev=>{
    if(ev.key!=="Enter" || ev.isComposing || ev.repeat || !ev.target.matches?.("#profil input[type=url]"))return;
    ev.preventDefault();
    ev.target.closest("#profil").querySelector('[data-profil="link"]').click();
  });
  document.addEventListener("input",ev=>{
    if (!ev.target.matches?.("#profil input[type=url], #profil textarea, #profil .profil-lokalno")) return;
    const okvir=ev.target.closest("#profil");
    if(ev.target.matches(".profil-lokalno")) Z.veze.postaviLokalni(ev.target.checked);
    okvir.querySelector("input[type=url]").removeAttribute("aria-invalid");
    okvir.querySelector("#profil-prijedlog").replaceChildren();
    okvir.querySelector('[role="status"]').textContent="";
  });
  Z.profil.prikaz = () =>
    '<details id="profil" class="uvoz-profila"><summary>Popuni podatke s osobne ili sveučilišne stranice</summary>' +
    '<p class="tekst">Unesite javnu poveznicu na profil jedne osobe. Za dohvat i provjeru starog CROSBI profila šalju se samo javne poveznice.</p>' +
    '<div class="profil-adresa"><label class="polje">Poveznica na profil<input type="url" autocomplete="off" placeholder="https://…" maxlength="2048" aria-describedby="profil-stanje"></label>' +
    '<button class="gumb puni" type="button" data-profil="link">Dohvati podatke</button></div>' +
    '<p class="tekst" role="status" id="profil-stanje" tabindex="-1"></p><div id="profil-prijedlog"></div>' +
    '<div class="profil-opcije">' +
    (naGithubu()?'<label class="kvacica"><input type="checkbox" class="profil-lokalno"'+
      (Z.veze.koristiLokalni()?" checked":"")+'>Koristi čitač pokrenut na ovom računalu</label>'+
      '<p class="tekst profil-dozvola">Preglednik može zatražiti dopuštenje za pristup lokalnoj mreži radi povezivanja s čitačem.</p>'+
      '<details class="profil-upute"><summary>Kako pokrenuti čitač za profil i radove?</summary>' +
      '<p class="tekst">Na računalu s Node.js 22.14 ili novijim <a href="https://github.com/lusiki/zvanje/archive/refs/heads/main.zip" rel="noopener noreferrer" target="_blank">preuzmite Zvanje</a> i raspakirajte ZIP. U mapi pokrenite <b>Pokreni-Zvanje.cmd</b> (Windows) ili <code>npm run desktop</code> (macOS, Linux). Ostavite prozor otvoren i vratite se ovdje.</p>' +
      '<p class="tekst">Dopustite pristup lokalnoj mreži ako preglednik to zatraži. Odabir čitača vrijedi i za uvoz radova u ovoj kartici. <a href="https://github.com/lusiki/zvanje#local-profile-reader" target="_blank" rel="noopener noreferrer">Detaljne upute</a></p>' +
      '<button class="gumb mali" type="button" data-profil="lokalno">Dohvati lokalnim čitačem</button></details>':"")+
    '<details class="profil-tekst"><summary>Učitajte spremljenu stranicu ili zalijepite tekst</summary>' +
    '<p class="tekst">Na profilu odaberite „Spremi kao” u pregledniku i spremite stranicu kao HTML. Tako možete sačuvati i poveznicu na CroRIS. Datoteka se čita samo u pregledniku.</p>' +
    '<label class="gumb mali ucitaj">Učitaj HTML do 6 MB<input type="file" class="vh" accept=".htm,.html" id="profil-html"></label>' +
    '<label class="polje">Ili zalijepite tekst profila<textarea rows="5" maxlength="90000" placeholder="Zalijepite cijeli profil ili samo biografiju."></textarea></label>' +
    '<button class="gumb mali" type="button" data-profil="tekst">Pročitaj tekst</button></details></div></details>';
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
          (k==="croris" && poveznicaOsobe(v)?'<a href="'+e(poveznicaOsobe(v))+'" target="_blank" rel="noopener noreferrer">Provjerite osobu na pronađenoj poveznici</a>':"") +
          (postoji ? '<span class="profil-razlika">U obrascu je „' + e(k==="sadasnje" ? razine[ranije] || "bez prethodnog izbora" : ranije) + '”. <span>Za zamjenu označite polje.</span><span>Preuzimanjem ćete zamijeniti taj podatak.</span></span>' : "") + '</label></div>';
      }).join("") + '</fieldset>' +
      (!novo.croris && !p.pristupnik.croris ? '<p class="tekst">Nismo pronašli CroRIS profil. Možete naknadno unijeti njegovu poveznicu u odjeljku Radovi.</p>' : "") +
      '<p class="tekst">Osobni podaci spremit će se odmah.' + (novo.sadasnje?' Promjenu radnog mjesta potvrdite u odjeljku Postupak i kriteriji.':'') + '</p>' +
      '<div class="gumbi"><button class="gumb puni" type="button" data-profil="prihvati">Preuzmi označeno</button>' +
      '<button class="gumb" type="button" data-profil="odustani">Odustani</button></div>';
  }
  document.addEventListener("click", ev => {
    const b = ev.target.closest?.("[data-profil]");
    if(b && ui)procitajProfil(b.closest("#profil"),b.dataset.profil);
  });
  document.addEventListener("change",ev=>{
    if(!ev.target.matches?.("#profil-html") || !ui)return;
    const file=ev.target.files[0];
    ev.target.value="";
    if(file)procitajProfil(ev.target.closest("#profil"),"html",file);
  });
  function pokazi(el) {
    el.focus({preventScroll:true});
    el.scrollIntoView({block:"start",inline:"nearest"});
  }
  async function procitajProfil(korijen,akcija,file) {
    const p=ui.predmet(), unos=korijen.querySelector("input[type=url]");
    const stanje=korijen.querySelector('[role="status"]'), prikaz=korijen.querySelector('#profil-prijedlog');
    if (akcija==="odustani") { prikaz.replaceChildren(); stanje.textContent=""; pokazi(unos); return; }
    if (akcija==="prihvati") {
      const odabir={};
      for(const check of prikaz.querySelectorAll("[data-prijedlog]:checked")) {
        const k=check.dataset.prijedlog;
        if(!Object.hasOwn(oznake,k)) continue;
        const v=cisto(check.parentElement.querySelector("label input, label select").value);
        if (v && (k!=="sadasnje" || Object.hasOwn(razine,v))) odabir[k]=v;
      }
      if (!Object.keys(odabir).length) { stanje.textContent="Označite polja koja želite preuzeti."; pokazi(stanje); return; }
      ui.prihvati(odabir);
      return;
    }
    if(akcija==="link" || akcija==="lokalno"){
      try { Z.veze.adresa(unos.value); } catch(err) {
        stanje.textContent=err.message;
        unos.setAttribute("aria-invalid","true");
        pokazi(unos);
        return;
      }
      if(akcija==="lokalno"){
        Z.veze.postaviLokalni(true);
        akcija="link";
      }
    }
    const prekoRacunala=!!korijen.querySelector(".profil-lokalno")?.checked;
    const kontrole=korijen.querySelectorAll("[data-profil],input,textarea");
    kontrole.forEach(x=>x.disabled=true);
    prikaz.replaceChildren();
    stanje.textContent="Čitam profil…";
    let izvorPodataka="Iz zalijepljenog teksta";
    try {
      let info;
      if (akcija==="link") {
        const r=await Z.veze.dohvati(unos.value.trim(),{lokalniCitac:prekoRacunala});
        info=Z.veze.procitaj(r.html,r.url);
        izvorPodataka="Sa stranice "+new URL(r.url).hostname;
      } else if (akcija==="html") {
        if(!/\.html?$/i.test(file.name))throw Error("Odaberite spremljenu stranicu u obliku HTML (.html ili .htm).");
        info=Z.veze.procitaj(await Z.veze.tekstStranice(file));
        izvorPodataka="Iz datoteke „"+file.name+"”";
      } else {
        const text=korijen.querySelector("textarea").value.trim();
        info = /<(?:html|head|meta|script|h1|p|div)\b/i.test(text) ? Z.veze.procitaj(text,"") : {text};
      }
      if (!korijen.isConnected || ui.predmet()!==p) return;
      const novo=izvor(info);
      if (akcija==="link" && novo.croris?.startsWith(pretvornik) &&
          (prekoRacunala || document.documentElement.dataset.veze==="true")) {
        stanje.textContent="Provjeravam poveznicu na CroRIS…";
        try {
          const r=await Z.veze.dohvati(novo.croris,{lokalniCitac:prekoRacunala});
          const osobni=poveznicaOsobe(r.url);
          if (osobaUrl.test(osobni)) novo.croris=osobni;
        } catch { /* Službena poveznica za preusmjeravanje i dalje je upotrebljiva. */ }
        if (!korijen.isConnected || ui.predmet()!==p) return;
      }
      if (!Object.keys(novo).length) throw Error(akcija==="tekst"
        ? "Nisam prepoznao podatke. Upišite ime s titulom u jedan redak, primjerice „doc. dr. sc. Ana Primjer”, a naziv ustanove u sljedeći."
        : "Nisam pronašao podatke za obrazac.");
      prikaz.innerHTML=prijedlog(novo,p);
      stanje.textContent=izvorPodataka+" · Provjerite ili ispravite prijedloge. Preuzet ćete samo označena polja.";
    } catch (err) {
      const poruka=err?.message || "Profil nije dostupan.";
      if (akcija==="link" && naGithubu() && (prekoRacunala || poruka.startsWith("Preglednik ne može"))) {
        korijen.querySelector(".profil-upute").open=true;
        stanje.textContent=prekoRacunala?poruka:"Preglednik ne može otvoriti profil izravno. Pokrenite čitač ili učitajte spremljenu stranicu.";
      } else {
        stanje.textContent=poruka + (akcija!=="link" || /zalijepite/i.test(poruka) ? "" : " Učitajte spremljenu stranicu ili unesite podatke ručno.");
        korijen.querySelector(".profil-tekst").open=true;
      }
    } finally {
      kontrole.forEach(x=>x.disabled=false);
      if(korijen.isConnected && korijen.open && ui.predmet()===p && document.activeElement===document.body) pokazi(stanje);
    }
  }
})(typeof window !== "undefined" ? window.ZVANJE : module.exports);
