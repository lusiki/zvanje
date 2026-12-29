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
  // Pri kopiranju stranice često se izgube naslov i metapodaci. Poveži samo
  // zaseban redak s imenom i izričitu tvrdnju o sadašnjem poslu odmah ispod.
  function izPrvogLica(redci) {
    const posao = /^I(?: am|['’]m) (?:currently )?(?:an? )?((?:assistant|associate|(?:tenured )?full) professor)(?: (?:in|of) [\p{L} &/'’-]{1,80}?)? at (?:the )?([^.!?;,]{3,120})(?:\.|$)/iu;
    const skola = /^((?:\p{Lu}[\p{L}’'-]+ ){1,6}University|University of \p{Lu}[\p{L}’'-]+(?: \p{Lu}[\p{L}’'-]+){0,4})(?: in (\p{Lu}[\p{L}’'-]+(?: \p{Lu}[\p{L}’'-]+){0,3}))?$/u;
    let prijedlog;
    for (let i=0; i<redci.length; i++) {
      const m = redci[i].match(posao);
      if (!m) continue;
      const ime = imeOsobe(redci[i-1],true), gdje = m[2].match(skola);
      const prethodno = imeOsobe(redci[i-2],true);
      if (prijedlog || !gdje || !ime || ime !== redci[i-1] || (prethodno && prethodno !== ime) ||
          /\b(?:about|biography|navigation|home|welcome|research|teaching|publications|contact|menu|people|team)\b/i.test(ime)) return {};
      prijedlog = {ime, sadasnje:radnoMjesto(m[1]), ustanova:gdje[1], mjesto:gdje[2]};
    }
    return prijedlog || {};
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
    // CroRIS ime i prezime prikazuje u dva uzastopna označena polja.
    const parovi = redci.flatMap((r,i)=>/^ime\s*:?$/i.test(r) && /^prezime\s*:?$/i.test(redci[i+2]) && redci[i+3]
      ? [imeOsobe(redci[i+1]+" "+redci[i+3],true)] : []);
    const punaImena = [naziv(osoba), [osoba.givenName,osoba.familyName].map(cisto).filter(Boolean).join(" "),
      saOznakom(/^(?:ime i prezime|full name|name)\s*[:–-]\s*/i), jedini(parovi),
      [meta("profile:first_name"),meta("profile:last_name")].filter(Boolean).join(" "), meta("name"), podnaslov, h,
      jedini(osobe.map(o=>o.ime)), jedini(imena.filter(n=>naslovi.has(n))), jedini(imena), meta("og:title"), info.title];
    const opis = ljudi.length > 1 && !glavni ? {} : izPrvogLica(redci);
    const ime = punaImena.map(n=>imeOsobe(n)).find(Boolean) || opis.ime || "";
    const vlastitiOpis = ime === opis.ime ? opis : {};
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
    const sadasnje = zaglavlja.map(r=>radnoMjesto(r||"")).find(Boolean) || vlastitiOpis.sadasnje;
    const veze = [...niz(osoba.worksFor), ...niz(osoba.affiliation)].map(ref);
    const poslodavac = jedini(zaposlenje.map(o=>izLokativa(o.gdje)));
    const potpis = redci.map(r=>r.match(/^©\s*(?:\d{4}(?:\s*[-–]\s*\d{4})?)?\s*[|·–-]?\s*(.{3,120})$/)?.[1])
      .find(r=>r && r.toLowerCase()===poslodavac.toLowerCase());
    const ustanova = prvi(...veze.map(naziv), meta("affiliation"), meta("worksfor"), meta("citation_author_institution"),
      saOznakom(/^(?:ustanova(?: zaposlenja)?|institucija|poslodavac|affiliation|employer|institution)\s*[:–-]\s*/i),
      potpis, poslodavac, vlastitiOpis.ustanova,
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
    const mjesto = prvi(veze[0]?.address?.addressLocality,saOznakom(/^(?:sjedište ustanove|grad ustanove)\s*:\s*/i),jedini(gradovi),
      ustanova === vlastitiOpis.ustanova ? vlastitiOpis.mjesto : "");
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
  // Odabir vrijedi samo u ovoj kartici. Čitaču se ne šalje sadržaj obrasca.
  let automatski=true, mrezni=true;
  async function javniProfil(url) {
    const u=new URL(url);
    if ([...u.searchParams.keys()].some(k=>/(?:token|auth|pass|key|sess|secret|sign|^code$|cred)/i.test(k))) {
      throw Error("Upotrijebite javnu adresu profila bez pristupnih podataka.");
    }
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),18000);
    try {
      const r=await fetch(Z.veze.javniCitac+"/profil",{method:"POST",mode:"cors",cache:"no-store",credentials:"omit",
        referrerPolicy:"no-referrer",redirect:"error",signal:controller.signal,
        headers:{"Content-Type":"application/json"},body:JSON.stringify({url})});
      if(!r.ok || !r.headers.get("content-type")?.includes("application/json"))throw Error();
      const data=await r.json(), profil={};
      for(const k of Object.keys(oznake)) {
        const v=cisto(data.profil?.[k]);
        if(!v || (k==="sadasnje" && !Object.hasOwn(razine,v)))continue;
        if(k==="croris" && !poveznicaOsobe(v) && !/^\d{1,15}$/.test(v))continue;
        profil[k]=v;
      }
      if(!Object.keys(profil).length)throw Error();
      return {url:Z.veze.adresa(data.url),profil,citac:"Čitač Zvanja"};
    } catch {
      return Z.veze.dohvati(url);
    } finally {clearTimeout(timer);}
  }
  document.addEventListener("change",ev=>{
    if(ev.target.id==="profil-auto")automatski=ev.target.checked;
    if(ev.target.id==="profil-mrezni")mrezni=ev.target.checked;
  });
  document.addEventListener("keydown",ev=>{
    if(ev.key!=="Enter" || ev.isComposing || ev.repeat || !ev.target.matches?.("#profil input[type=url]"))return;
    ev.preventDefault();
    ev.target.closest("#profil").querySelector('[data-profil="link"]').click();
  });
  document.addEventListener("input",ev=>{
    if(ev.target.closest?.("#profil-rucno")) {
      // Ručna izmjena može promijeniti koja su polja sigurna za preuzimanje.
      const profil=document.getElementById("profil");
      profil.querySelector("#profil-prijedlog").replaceChildren();
      profil.querySelector("#profil-stanje").textContent="";
      if(profil.dohvat) {
        profil.dohvat=null;
        profil.querySelectorAll("[data-profil],input,textarea").forEach(x=>x.disabled=false);
      }
      return;
    }
    if(ev.target.matches?.("#profil-croris, [data-prijedlog=croris] + label input")) {
      ev.target.removeAttribute("aria-invalid");
      document.getElementById("profil-croris-greska").textContent="";
    }
    if (!ev.target.matches?.("#profil input[type=url], #profil textarea, #profil .profil-lokalno")) return;
    const okvir=ev.target.closest("#profil");
    if(ev.target.matches(".profil-lokalno")) Z.veze.postaviLokalni(ev.target.checked);
    if(ev.target.matches("input[type=url]")) okvir.querySelector("#profil-otvori").removeAttribute("href");
    okvir.querySelector("input[type=url]").removeAttribute("aria-invalid");
    okvir.querySelector("#profil-prijedlog").replaceChildren();
    okvir.querySelector('[role="status"]').textContent="";
  });
  // Automatski čitaj samo cijelu javnu adresu zalijepljenu u za to označeno polje.
  document.addEventListener("paste",ev=>{
    if (!ui || ev.defaultPrevented || !ev.clipboardData || ev.target.disabled ||
        !ev.target.matches?.("#profil input[type=url], #profil textarea")) return;
    const okvir=ev.target.closest("#profil"), polje=okvir.querySelector("textarea");
    const tekst=ev.clipboardData.getData("text/plain").trim();
    if (!tekst) return;
    if (ev.target!==polje && !/\s/.test(tekst)) {
      if (!okvir.querySelector("#profil-auto:checked") || !/^(?:https:\/\/|www\.)/i.test(tekst) ||
          ev.target.selectionEnd-ev.target.selectionStart!==ev.target.value.length || tekst.length>ev.target.maxLength) return;
      ev.preventDefault();
      ev.target.value=tekst;
      ev.target.dispatchEvent(new Event("input",{bubbles:true}));
      procitajProfil(okvir,"link");
      return;
    }
    // Dopušteno je i ručno ispravljati postojeći tekst prije ponovne provjere.
    if (ev.target===polje && polje.selectionEnd-polje.selectionStart!==polje.value.length) return;
    ev.preventDefault();
    const stanje=okvir.querySelector("#profil-stanje");
    okvir.querySelector(".profil-tekst").open=true;
    if (/^https?:\/\/\S+$/i.test(tekst) && !poveznicaOsobe(tekst)) {
      try {
        const adresa=Z.veze.adresa(tekst);
        okvir.querySelector("input[type=url]").value=adresa;
        okvir.querySelector("#profil-otvori").href=adresa;
      } catch(err) {
        stanje.textContent=err.message;
        pokazi(stanje);
        return;
      }
      stanje.textContent="Kopirali ste adresu. Otvorite profil pa kopirajte tekst s imenom i ustanovom.";
      pokazi(stanje);
      return;
    }
    if (tekst.length>polje.maxLength) {
      stanje.textContent="Kopirajte kraći dio stranice s imenom, ustanovom i poveznicom na CroRIS.";
      pokazi(stanje);
      return;
    }
    polje.value=tekst;
    polje.dispatchEvent(new Event("input",{bubbles:true}));
    procitajProfil(okvir,"tekst",null,ev.clipboardData.getData("text/html"));
  });
  function nacin(id,tekst,crtez) {
    return '<button type="button" aria-controls="'+id+'" aria-pressed="'+(id==="profil-rucno")+'">'+
      '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+crtez+'"/></svg>'+tekst+'</button>';
  }
  Z.profil.prikaz = () =>
    '<div class="profil-izbor" role="group" aria-labelledby="nacin-naslov">' +
      nacin("profil-rucno","Unesi ručno","M15 5l4 4M3 21l5-1 13-13a2.83 2.83 0 0 0-4-4L4 16z") +
      nacin("profil","Preuzmi s poveznice","M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2") +
    '</div><div id="profil" hidden>' +
    '<p class="tekst16">Zalijepite adresu svoje stranice na sveučilištu ili drugog javnog profila. Zvanje će potražiti ime, ustanovu i poveznicu na CroRIS.</p>' +
    '<div class="profil-adresa"><label class="polje">Poveznica na profil<input type="url" autocomplete="off" placeholder="https://…" maxlength="2048" aria-describedby="profil-stanje profil-izvor"></label>' +
    '<button class="gumb puni" type="button" data-profil="link">Dohvati podatke</button></div>' +
    (naGithubu()?'<p class="tekst" id="profil-izvor"><span class="profil-mrezni">Mrežni čitač Zvanja prima samo javnu poveznicu<span class="profil-auto"> čim je zalijepite</span>.</span><span class="profil-izravan">Preglednik izravno otvara poveznicu.</span><span class="profil-racunalo">Poveznicu čita čitač na vašem računalu.</span> Vi birate što ćete spremiti.</p>':
      '<p class="tekst" id="profil-izvor">Odaberite „Dohvati podatke” pa provjerite što želite spremiti.</p>') +
    '<p class="tekst" role="status" id="profil-stanje" tabindex="-1"></p><div id="profil-prijedlog"></div>' +
    '<div class="profil-opcije">' +
    '<details class="profil-tekst"><summary>Zalijepi tekst stranice ili učitaj HTML</summary>' +
    '<a id="profil-otvori" target="_blank" rel="noopener noreferrer">Otvori profil u novoj kartici ↗</a>' +
    '<p class="tekst">Kopirajte ime, ustanovu i poveznicu na CroRIS ako je dostupna. Zalijepite ih ispod za pregled prijedloga. Sadržaj ostaje u pregledniku.</p>' +
    '<label class="polje">Sadržaj profila<textarea autocomplete="off" rows="4" maxlength="90000" placeholder="Ovdje zalijepite kopirani tekst ili upišite podatke."></textarea></label>' +
    '<div class="gumbi"><button class="gumb mali" type="button" data-profil="tekst">Pročitaj tekst</button>' +
    '<label class="gumb mali ucitaj">Učitaj HTML do 6 MB<input type="file" class="vh" accept=".htm,.html" id="profil-html"></label></div></details>' +
    (naGithubu()?'<details class="profil-nacini"><summary>Postavke dohvata profila</summary>'+
      '<label class="kvacica"><input type="checkbox" id="profil-auto"'+(automatski?' checked':'')+'>Automatski dohvati nakon lijepljenja adrese</label>' +
      '<label class="kvacica profil-mrezni"><input type="checkbox" id="profil-mrezni"'+(mrezni?' checked':'')+'>Koristi mrežni čitač Zvanja</label>'+
      '<p class="tekst profil-mrezni">Isključite za izravan dohvat u pregledniku. Neke stranice to ne dopuštaju.</p>'+
      '<div class="profil-citac"><label class="kvacica"><input type="checkbox" class="profil-lokalno"'+
      (Z.veze.koristiLokalni()?" checked":"")+'>Koristi čitač pokrenut na ovom računalu</label>'+
      '<button class="gumb mali" type="button" data-profil="lokalno">Dohvati lokalnim čitačem</button></div>'+
      '<p class="tekst profil-dozvola">Preglednik može zatražiti dopuštenje za pristup lokalnoj mreži radi povezivanja s čitačem.</p>'+
      '<details class="profil-upute"><summary>Kako pokrenuti čitač za profil i radove?</summary>' +
      '<p class="tekst">Za dohvat profila i provjeru starog CROSBI profila čitaču se šalju samo javne poveznice.</p>' +
      '<p class="tekst">Na računalu s Node.js 22.14 ili novijim <a href="https://github.com/lusiki/zvanje/archive/refs/heads/main.zip" rel="noopener noreferrer" target="_blank">preuzmite Zvanje</a> i raspakirajte ZIP. U mapi pokrenite <b>Pokreni-Zvanje.cmd</b> (Windows) ili <code>npm run desktop</code> (macOS, Linux). Ostavite prozor otvoren i vratite se ovdje.</p>' +
      '<p class="tekst">Dopustite pristup lokalnoj mreži ako preglednik to zatraži. Odabir čitača vrijedi i za uvoz radova u ovoj kartici. <a href="https://github.com/lusiki/zvanje#local-profile-reader" target="_blank" rel="noopener noreferrer">Detaljne upute</a></p></details></details>':"")+
    '</div></div>';
  function prijedlog(novo, p) {
    return '<fieldset><legend>Koje podatke želite preuzeti?</legend>' +
      Object.entries(novo).map(([k,v])=>{
        const ranije = k === "sadasnje" ? ui.mjesto() : p.pristupnik[k];
        const postoji = ranije && ranije !== "Ime i prezime" && ranije !== v;
        const unos = k === "sadasnje" ? '<select>' + Object.entries(razine).map(([kod,n]) =>
          '<option value="' + kod + '"' + (kod===v ? " selected" : "") + '>' + n + '</option>').join("") + '</select>' :
          '<input type="text" maxlength="300" value="' + e(v) + '">';
        return '<div class="profil-red"><input type="checkbox" data-prijedlog="' + k + '" aria-label="Preuzmi polje ' + oznake[k] + '"' +
          (postoji || k==="croris" && !Z.crosbi.osoba(v) ? "" : " checked") + '><label class="polje">' + oznake[k] + unos +
          (k==="croris"?'<span role="alert" id="profil-croris-greska"></span>':"") +
          (k==="ustanova"?'<span>Provjerite provodi li ova ustanova izbor.</span>':"") +
          (k==="croris" && poveznicaOsobe(v)?'<a href="'+e(poveznicaOsobe(v))+'" target="_blank" rel="noopener noreferrer">Provjerite osobu na pronađenoj poveznici</a>':"") +
          (k==="croris" && v.startsWith(pretvornik)?'<span>Ovo je stara poveznica CROSBI. Za uvoz radova otvorite je pa u polje iznad zalijepite konačnu adresu profila na CroRIS-u.</span>':"") +
          (postoji ? '<span class="profil-razlika">U obrascu je „' + e(k==="sadasnje" ? razine[ranije] || "bez prethodnog izbora" : ranije) + '”. <span>Za zamjenu označite polje.</span><span>Preuzimanjem ćete zamijeniti taj podatak.</span></span>' : "") + '</label></div>';
      }).join("") + '</fieldset>' +
      (!novo.croris && !Z.crosbi.osoba(p.pristupnik.croris) ? '<label class="polje profil-dopuna">CroRIS profil (neobavezno)'+
        '<span>Nismo pronašli CroRIS profil. Za uvoz radova ovdje zalijepite poveznicu na svoj profil ili upišite njegov broj.</span>'+
        (p.pristupnik.croris?'<span>Unosom ćete zamijeniti „'+e(p.pristupnik.croris)+'”.</span>':"")+
        '<input type="text" id="profil-croris" aria-describedby="profil-croris-greska" autocomplete="off" maxlength="2048" placeholder="Poveznica ili broj profila">'+
        '<span role="alert" id="profil-croris-greska"></span></label>' : "") +
      (novo.sadasnje?'<p class="tekst">Promjenu radnog mjesta potvrdite u odjeljku Postupak i kriteriji.</p>':'') +
      '<div class="gumbi"><button class="gumb puni" type="button" data-profil="prihvati">Preuzmi označeno</button>' +
      '<button class="gumb" type="button" data-profil="odustani">Odustani</button></div>';
  }
  document.addEventListener("click", ev => {
    const izbor=ev.target.closest?.(".profil-izbor button");
    if(izbor) {
      for (const gumb of izbor.parentElement.querySelectorAll("button")) {
        gumb.setAttribute("aria-pressed",String(gumb===izbor));
        document.getElementById(gumb.getAttribute("aria-controls")).hidden=gumb!==izbor;
      }
      Z.sljedeci.uskoro();
      return;
    }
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
  function izKopiranogTeksta(text,html) {
    if (/<(?:html|head|meta|script|h1|p|div)\b/i.test(text)) return Z.veze.procitaj(text);
    if (!html) return {text};
    // Zadrži vidljivi tekst. Iz neaktivnog HTML-a uzmi samo naslove i odredišta
    // poveznica. HTML ne spremamo i ne koristimo ga nakon ručne izmjene.
    try {
      const {links,h1,podnaslovi}=Z.veze.procitaj(html);
      const naslovi=[h1,...podnaslovi].filter(n=>n && text.includes(n) && imeOsobe(n,true));
      return {text,links,h1:jedini(naslovi)};
    } catch { return {text}; }
  }
  async function procitajProfil(korijen,akcija,file,html) {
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
      const dopuna=prikaz.querySelector("#profil-croris, [data-prijedlog=croris]:checked + label input");
      if(dopuna?.value.trim()) {
        const v=dopuna.value.trim();
        if(!Z.crosbi.osoba(v)) {
          prikaz.querySelector("#profil-croris-greska").textContent="Provjerite poveznicu ili broj CroRIS profila. Polje možete ostaviti prazno.";
          dopuna.setAttribute("aria-invalid","true");
          pokazi(dopuna);
          return;
        }
        odabir.croris=poveznicaOsobe(v)||v;
      }
      if (!Object.keys(odabir).length) { stanje.textContent="Označite polja koja želite preuzeti."; pokazi(stanje); return; }
      ui.prihvati(odabir);
      return;
    }
    let url;
    if(akcija==="link" || akcija==="lokalno"){
      try { url=Z.veze.adresa(unos.value); } catch(err) {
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
    const prekoRacunala=akcija==="link" && naGithubu() && Z.veze.koristiLokalni();
    const kontrole=korijen.querySelectorAll("[data-profil],input,textarea");
    const dohvat=korijen.dohvat=Symbol();
    const vrijedi=()=>korijen.isConnected && korijen.dohvat===dohvat && ui.predmet()===p;
    kontrole.forEach(x=>x.disabled=true);
    prikaz.replaceChildren();
    stanje.textContent="Čitam profil…";
    let izvorPodataka="Iz zalijepljenog teksta";
    try {
      let info, prijedlozi;
      if (akcija==="link") {
        const r=naGithubu() && !prekoRacunala && mrezni ? await javniProfil(url) : await Z.veze.dohvati(url,{lokalniCitac:prekoRacunala});
        if(r.profil)prijedlozi=r.profil;
        else info=Z.veze.procitaj(r.html,r.url);
        izvorPodataka="Sa stranice "+new URL(r.url).hostname+(r.citac?" · "+r.citac:"");
      } else if (akcija==="html") {
        if(!/\.html?$/i.test(file.name))throw Error("Odaberite spremljenu stranicu u obliku HTML (.html ili .htm).");
        info=Z.veze.procitaj(await Z.veze.tekstStranice(file));
        izvorPodataka="Iz datoteke „"+file.name+"”";
      } else {
        const text=korijen.querySelector("textarea").value.trim();
        info=izKopiranogTeksta(text,html);
      }
      if (!vrijedi()) return;
      const novo=prijedlozi || izvor(info);
      if (akcija==="link" && novo.croris?.startsWith(pretvornik) &&
          (prekoRacunala || document.documentElement.dataset.veze==="true")) {
        stanje.textContent="Provjeravam poveznicu na CroRIS…";
        try {
          const r=await Z.veze.dohvati(novo.croris,{lokalniCitac:prekoRacunala});
          const osobni=poveznicaOsobe(r.url);
          if (osobaUrl.test(osobni)) novo.croris=osobni;
        } catch { /* Službena poveznica za preusmjeravanje i dalje je upotrebljiva. */ }
        if (!vrijedi()) return;
      }
      if (!Object.keys(novo).length) throw Error(akcija==="tekst"
        ? "Nisam prepoznao podatke. Upišite ime s titulom u jedan redak, a naziv ustanove u sljedeći."
        : "Nisam pronašao podatke za obrazac.");
      prikaz.innerHTML=prijedlog(novo,p);
      stanje.textContent=izvorPodataka+" · Provjerite prijedloge prije spremanja.";
    } catch (err) {
      if(!vrijedi())return;
      const poruka=err?.message || "Profil nije dostupan.";
      if (akcija==="link") korijen.querySelector("#profil-otvori").href=url;
      stanje.textContent=akcija==="link" && poruka.startsWith("Preglednik ne može")
        ? "Profil nije dostupan za izravno čitanje. Provjerite adresu ili zalijepite tekst s imenom i ustanovom."
        : poruka;
      korijen.querySelector(".profil-tekst").open=true;
    } finally {
      if(korijen.dohvat===dohvat)kontrole.forEach(x=>x.disabled=false);
      if(vrijedi() && !korijen.hidden &&
          (document.activeElement===document.body || korijen.contains(document.activeElement))) pokazi(stanje);
      if(korijen.dohvat===dohvat)korijen.dohvat=null;
    }
  }
})(typeof window !== "undefined" ? window.ZVANJE : module.exports);
