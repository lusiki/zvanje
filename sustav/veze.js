/* Uvoz samo na izričit zahtjev korisnika. Učitani HTML se nikad ne prikazuje. */
(function (Z) {
  "use strict";
  const MAX_BYTES=6*1024*1024;
  const invalid="Unesite javnu HTTPS poveznicu bez korisničkog imena i lozinke.";
  function adresa(value) {
    if (typeof value!=="string" || value.length>4096 || /[\u0000-\u001f\\]/.test(value)) throw Error(invalid);
    let url;
    const trimmed=value.trim();
    try { url=new URL(/^[a-z][\w+.-]*:/i.test(trimmed) ? trimmed : "https://"+trimmed); }
    catch { throw Error(invalid); }
    const host=url.hostname;
    if (url.protocol!=="https:" || url.port || url.username || url.password ||
        !host.includes(".") || host.length>253 || !/[a-z]/i.test(host.split(".").pop()) ||
        host.split(".").some(label=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) ||
        /\.(localhost|local|internal|onion|intranet|lan|home|private|corp|arpa)$/i.test(host)) {
      throw Error(invalid);
    }
    url.hash="";
    if (url.href.length>4096) throw Error(invalid);
    return url.href;
  }
  if (typeof module!=="undefined" && module.exports) {
    module.exports={adresa,MAX_BYTES};
    return;
  }

  const tooBig="Dokument je prevelik za dohvat. Kopirajte samo relevantan tekst.";
  const fallback="Kopirajte tekst stranice i zalijepite ga u obrazac.";
  const escape=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  const clean=s=>String(s||"").replace(/\s+/g," ").trim();
  async function bytes(response) {
    if (Number(response.headers.get("content-length"))>MAX_BYTES) {
      await response.body?.cancel();
      throw Error(tooBig);
    }
    const reader=response.body?.getReader();
    if (!reader) throw Error("Stranica je prazna. "+fallback);
    const parts=[];
    let size=0;
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      size+=value.length;
      if (size>MAX_BYTES) {
        await reader.cancel();
        throw Error(tooBig);
      }
      parts.push(value);
    }
    return new Blob(parts);
  }

  const stranicaProjekta=()=>location.origin==="https://lusiki.github.io" && location.pathname.startsWith("/zvanje/");
  const javniCitac="https://zvanje-profili.luxxio.chatgpt.site";
  let lokalniOdabir;
  const koristiLokalni=()=>stranicaProjekta() && (lokalniOdabir ?? (new URLSearchParams(location.search).get("citac")==="lokalni"));
  function postaviLokalni(da){
    lokalniOdabir=!!da;
    for (const izbor of document.querySelectorAll(".profil-lokalno,#cb-lokalno,#ru-lokalno"))
      izbor.checked=lokalniOdabir;
  }
  document.addEventListener("change",ev=>{
    if(ev.target.matches?.("#cb-lokalno,#ru-lokalno"))postaviLokalni(ev.target.checked);
  });
  function citac(lokalniCitac){
    const cfg=document.documentElement.dataset;
    const most=lokalniCitac && cfg.veze===undefined && stranicaProjekta();
    const desktop=most || cfg.lokalno==="true", server=most || cfg.veze!==undefined;
    if (!most && server && cfg.veze!=="true") throw Error("Dohvat stranica na ovom poslužitelju nije uključen.");
    if (server && !desktop && !cfg.racun) throw Error("Za dohvat na poslužitelju prijavite se u svoj račun.");
    const post=(route,data,signal)=>fetch((most?"http://127.0.0.1:41763":"")+"/api/"+route,{
      method:"POST",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal,
      headers:{"Content-Type":"application/json","X-Zvanje-User":desktop?"desktop":cfg.racun},
      body:JSON.stringify(data),credentials:desktop?"omit":"same-origin",mode:most?"cors":"same-origin"});
    return {most,server,post};
  }
  let sljedeciDohvat=0;
  async function crosbi({osoba,publikacija},signal,lokalni=koristiLokalni()) {
    const api=citac(lokalni), javni=!api.server && stranicaProjekta();
    if(!api.server && !javni) throw Error("Za skupni uvoz otvorite Zvanje na GitHub Pages ili na poslužitelju.");
    const id=n=>Number.isSafeInteger(n) && n>0 && n<=2147483647;
    if(!id(osoba) || (publikacija!==undefined && !id(publikacija))) throw Error("Provjerite oznaku osobe ili rada u CroRIS-u.");
    const data={osoba,publikacija};
    // Zahtjevi jedne kartice mogu stići na različite primjerke javnog čitača.
    if(javni) {
      while(performance.now()<sljedeciDohvat)
        await new Promise(resolve=>setTimeout(resolve,sljedeciDohvat-performance.now()));
      signal.throwIfAborted();
      sljedeciDohvat=performance.now()+700;
    }
    const timeout=AbortSignal.timeout(25000);
    try {
      const stop=AbortSignal.any([signal,timeout]);
      const res=javni?await fetch(javniCitac+"/crosbi",{method:"POST",mode:"cors",cache:"no-store",
        credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:stop,
        headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}):await api.post("crosbi",data,stop);
      if(!res.ok){
        const msg={401:"Ponovno se prijavite.",404:"CroRIS nije pronašao zapis. Provjerite poveznicu ili ID.",
          429:"CroRIS je ograničio broj dohvata. Pokušajte ponovno za minutu."};
        throw Object.assign(Error(msg[res.status] || "CroRIS trenutačno nije dostupan. Pokušajte ponovno."),{status:res.status});
      }
      const result=await res.json();
      if(publikacija===undefined && (!Array.isArray(result?.radovi) || !result.radovi.every(row=>id(row?.id))))
        throw Error("Čitač nije vratio ispravan popis radova.");
      return result;
    } catch(err) {
      if (timeout.aborted) throw Error("CroRIS nije odgovorio na vrijeme.");
      if (err instanceof TypeError || err instanceof SyntaxError) {
        if(api.most) throw Error("Čitač na ovom računalu nije dostupan.");
        throw Error("Dohvat iz CroRIS-a nije uspio. Provjerite vezu ili pokušajte kasnije.");
      }
      throw err;
    }
  }
  async function tekstStranice(file,type="") {
    if(file.size>MAX_BYTES)throw Error(tooBig);
    const data=await file.arrayBuffer();
    const charset=type.match(/charset\s*=\s*["']?([\w.-]+)/i)?.[1] ||
      new TextDecoder().decode(data.slice(0,2048)).match(/<meta[^>]+charset\s*=\s*["']?([\w.-]+)/i)?.[1];
    let decoder;
    try { decoder=new TextDecoder(charset); } catch { decoder=new TextDecoder(); }
    return decoder.decode(data);
  }
  async function dohvati(input, {izvorniPdf=false,lokalniCitac=false}={}) {
    const url=adresa(input), {most,server,post}=citac(lokalniCitac);
    const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),16000);
    try {
      const options={cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:ctrl.signal};
      const response=server ? await post("link",{url},ctrl.signal) :
        await fetch(url,{...options,mode:"cors",credentials:"omit"});
      if (!response.ok) {
        if (response.status===413) throw Error(tooBig);
        if (response.status===429) throw Error("Dosegnut je broj dopuštenih dohvata. Pokušajte kasnije ili zalijepite tekst.");
        if (server && response.status===401) throw Error("Prijava je istekla ili se račun promijenio. Ponovno se prijavite.");
        if (server && response.status===400) throw Error(invalid);
        throw Object.assign(Error("Stranica nije dostupna za uvoz. "+fallback),{status:response.status});
      }
      const finalUrl=adresa(server?response.headers.get("X-Zvanje-URL"):(response.url||url));
      const type=response.headers.get(server?"X-Zvanje-Type":"Content-Type") || "";
      const file=await bytes(response);
      if (/^application\/pdf\b/i.test(type) || await file.slice(0,5).text()==="%PDF-") {
        if (izvorniPdf) return {url:finalUrl,pdf:file};
        const text=await Z.citanje.readPdf(file,{maxPages:4}).catch(()=>"");
        if (!text.trim()) throw Error("Nije pronađen čitljiv tekst PDF-a. "+fallback);
        return {url:finalUrl, html:"<pre data-pdf>"+escape(text)+"</pre>"};
      }
      if (!/^(text\/(?:html|plain)|application\/xhtml\+xml)(?:;|$)/i.test(type)) throw Error("Odaberite web-stranicu, tekst ili PDF.");
      const text=await tekstStranice(file,type);
      return {url:finalUrl,html:/^text\/plain/i.test(type) ? "<pre>"+escape(text)+"</pre>" : text};
    } catch (error) {
      if (ctrl.signal.aborted) throw Error("Dohvat je predugo trajao. "+fallback);
      if (error instanceof TypeError && most) throw Error("Ne mogu se povezati s lokalnim čitačem. Provjerite je li pokrenut i ima li preglednik dopuštenje za pristup lokalnoj mreži.");
      if (error instanceof TypeError) throw Error("Preglednik ne može pročitati stranicu. "+fallback);
      throw error;
    } finally { clearTimeout(timer); }
  }

  // Sačuvaj redoslijed odlomaka bez učitavanja stilova ili prikazivanja stranice.
  function bodyText(root) {
    const parts=[];
    const blocks=/^(?:BR|P|DIV|SECTION|MAIN|ARTICLE|HEADER|ADDRESS|LI|DT|DD|TR|H[1-6]|PRE|BLOCKQUOTE)$/;
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
    let node;
    while ((node=walker.nextNode())) {
      if (node.nodeType===3) {
        parts.push(node.parentElement?.closest("pre")?node.data:node.data.replace(/\s+/g," "));
        let current=node;
        while (current && !current.nextSibling && current!==root) {
          current=current.parentNode;
          if (current && blocks.test(current.nodeName)) { parts.push("\n"); break; }
        }
      } else if (blocks.test(node.nodeName)) parts.push("\n");
      else if (/^(TD|TH)$/.test(node.nodeName)) parts.push(" ");
    }
    return parts.join("").slice(0,320000).split(/\r?\n/).map(clean).filter(Boolean).join("\n").slice(0,240000);
  }

  function findDoi(meta,jsonld,text,url) {
    const first=text.slice(0,2500).split(/^\s*(references|bibliography|literatura|popis literature|izvori)\s*[:.]?\s*$/im)[0];
    const candidates=[...meta("citation_doi"), ...meta("prism.doi"), ...meta("dc.identifier"),
      ...meta("dc.identifier.doi"), ...meta("doi")];
    for (const object of jsonld) {
      for (const entry of [].concat(object.doi||[],object.identifier||[],object.sameAs||[])) {
        const value=typeof entry==="string" ? entry : entry?.value || entry?.["@id"];
        if (typeof value==="string") candidates.push(value);
      }
    }
    const inUrl=Z.uvoz?.doiIzPoveznice?.(url);
    if (inUrl) candidates.push(inUrl);
    const label=first.match(/\b(?:doi\s*:\s*|doi\.org\/|doi\s+)(10\.\d{4,9}\/[^\s"'<>]+)/i);
    if (label) candidates.push(label[1].replace(/[.,;]+$/,""));
    for (let value of candidates) {
      try { value=decodeURIComponent(value); } catch { /* djelomično kodirana oznaka */ }
      const match=value.match(/\b10\.\d{4,9}\/[^\s"'<>?#]+/i);
      if (match) return match[0].slice(0,256);
    }
    return "";
  }

  function procitaj(input,url="") {
    const html=String(input ?? "");
    if (html.length>MAX_BYTES || html.split("<",80001).length>80000) throw Error(tooBig);
    // Detached HTML template contents belong to an inert document. Do not mount
    // this tree or return any of its nodes to the caller.
    const template=document.createElement("template");
    template.innerHTML=/<[a-z][^<>]*>/i.test(html) ? html : "<pre>"+escape(html)+"</pre>";
    const root=template.content, fields=new Map(), jsonld=[], links=[];
    const meta=key=>fields.get(key.toLowerCase()) || [];
    function add(key,value) {
      const field=key?.toLowerCase().trim(), normal=clean(value);
      if (!field || !normal) return;
      if (!fields.has(field)) fields.set(field,[]);
      fields.get(field).push(normal.slice(0,16000));
    }
    function collect(value,depth=0) {
      if (!value || typeof value!=="object" || depth>8 || jsonld.length>=300) return;
      if (Array.isArray(value)) {
        for (const item of value.slice(0,300)) collect(item,depth+1);
        return;
      }
      jsonld.push(value);
      collect(value["@graph"],depth+1);
      collect(value.mainEntity,depth+1);
    }
    for (const script of root.querySelectorAll("script[type]")) {
      if (script.getAttribute("type").split(";")[0].trim().toLowerCase()!=="application/ld+json") continue;
      const data=script.textContent;
      if (data.length<=1024*1024) {
        try { collect(JSON.parse(data)); } catch { /* nekim stranicama nedostaje uredan JSON-LD */ }
      }
    }
    const title=clean(root.querySelector("title")?.textContent);
    for (const el of root.querySelectorAll("script,style,title,noscript,svg,iframe,canvas,object,input,textarea,select,button,template,nav,[hidden],[aria-hidden=true]")) el.remove();
    for (const el of root.querySelectorAll("meta, [itemprop]")) {
      const content=el.getAttribute("content") || el.getAttribute("datetime") || el.textContent.slice(0,16000);
      if (el.tagName==="META") add(el.getAttribute("name")||el.getAttribute("property"),content);
      for (const prop of (el.getAttribute("itemprop")||"").split(/\s+/)) {
        if (prop) add(prop,content || el.getAttribute("href"));
      }
    }
    for (const a of root.querySelectorAll("a[href],link[rel=canonical]")) {
      if (links.length>=500) break;
      try {
        const href=new URL(a.getAttribute("href"),url||undefined);
        if (!/^https?:$/.test(href.protocol) || href.username || href.password) continue;
        links.push({href:href.href,text:clean(a.textContent).slice(0,800)});
      } catch { /* zanemari neispravnu poveznicu */ }
    }
    const h1=clean((root.querySelector("main h1, article h1") || root.querySelector("h1"))?.textContent);
    const podnaslovi=Array.from(root.querySelectorAll("h2")).slice(0,40).map(n=>clean(n.textContent));
    const text=bodyText(root);
    return {url,meta,jsonld,text,title:title.slice(0,1200),h1:h1.slice(0,1200),podnaslovi,links,doi:findDoi(meta,jsonld,text,url)};
  }
  Z.veze={adresa,dohvati,procitaj,tekstStranice,stranicaProjekta,javniCitac,koristiLokalni,postaviLokalni,crosbi};
})(typeof window!=="undefined" ? window.ZVANJE : null);
