/* Izolirani prijelom kopije nacrta. Paged.js i svi podaci ostaju u pregledniku. */
(function(Z) {
  "use strict";
  const oznaka = s => typeof s === "string" && /^[A-Za-z_][A-Za-z_0-9]{0,80}$/.test(s);
  const polje = s => /^\s*PAGEREF\s+([A-Za-z_][A-Za-z_0-9]{0,80})(?:\s+\\h)?\s*$/i.exec(s)?.[1] || "";
  const cilj = id => "odlomak-" + id;
  const ime = s => s.replace(/\s+/g," ").trim();
  const savTekst = s => s.replace(/[\s\u00ad]/g,"");
  function kazalo(redci) {
    const brojevi = new Map();
    for (const [i,red] of redci.entries())
      for (const id of red) if (!brojevi.has(id)) brojevi.set(id,i+1);
    return brojevi;
  }
  // Razmak stoji iznad bloka. Uz razmak ispod bloka Paged.js je na duljem nacrtu prekidao slaganje
  // iza odlomka kojem je na dnu stranice ostao samo donji razmak, pa je ostatak teksta izostao.
  const stil = `
    @page { size:A4; margin:21mm 21mm 20mm; }
    body { margin:0; color:#151515; font:12pt/1.38 "Times New Roman",serif; overflow-wrap:anywhere; }
    p { margin:6pt 0 0; white-space:pre-wrap; orphans:2; widows:2; }
    h1,h2,h3,h4 { font:bold 12pt/1.25 "Times New Roman",serif; margin:12pt 0 0; break-after:avoid; }
    h1 { font-size:15pt; }
    h2 { font-size:13pt; }
    a { color:#203f61; text-decoration:underline; text-underline-offset:2px; }
    .ispis-vezi { break-after:avoid; }
    .ispis-nova { break-before:page; margin-top:0; }
    .ispis-dopuna { background:#fff0a8; }
    .ispis-sadrzaj { font-size:11pt; margin-top:3pt; line-height:1.25; break-inside:avoid; }
    .kazalo { padding-right:11mm; position:relative; border-bottom:.4pt dotted #c4c9cf; }
    .kazalo a { text-decoration:none; }
    .kazalo .broj { position:absolute; bottom:0; right:0; }
    .broj { display:inline-block; width:10mm; text-align:right; font-variant-numeric:tabular-nums; }
    table { width:100%; table-layout:fixed; border-collapse:collapse; margin:6pt 0 0; font-size:10pt; line-height:1.24; }
    th,td { text-align:left; vertical-align:top; border:.6pt solid #767676; padding:3pt 4pt; }
    thead { background:#eef1f4; }
    table + p, table + h1, table + h2, table + h3, table + h4 { margin-top:10pt; }
    table p { margin:0; }
    .ispis-cijeli { break-inside:avoid; }
  `;
  // Stil zaslona primjenjuje se nakon mjerenja da širina telefona ne mijenja prijelom.
  const zavrsniStil = `
    .zaglavlje,.podnozje {
      position:absolute; left:21mm; right:21mm; color:#384959; font:9pt/1.2 Arial,sans-serif;
      display:flex; align-items:center; justify-content:space-between; gap:5mm; font-variant-numeric:tabular-nums;
    }
    .zaglavlje { top:9mm; border-bottom:.5pt solid #c0c9d1; padding-bottom:2mm; }
    .zaglavlje span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .podnozje { bottom:9mm; border-top:.5pt solid #c0c9d1; padding-top:2mm; }
    @media screen {
      html { background:#e6e5df; }
      #okvir { position:relative; overflow:hidden; margin:auto; }
      .pagedjs_pages { position:absolute; left:0; top:0; transform-origin:top left; transform:scale(var(--mjera,1)); }
      .pagedjs_page { margin:12px auto; background:white; box-shadow:0 1px 5px #0002; }
      a:hover { text-decoration:underline; }
    }
    @media print {
      @page { size:A4; margin:0; }
      #okvir { width:auto!important; height:auto!important; }
      .pagedjs_page:last-child { break-after:auto; }
    }
  `;

  function pripremi(doc,list) {
    const fragment = doc.createDocumentFragment();
    for (const child of list.children) fragment.append(doc.importNode(child,true));
    const naslovi = [...fragment.querySelectorAll("h1,h2")];
    // Ručni nacrt nema Wordovo kazalo. Izvedi ga iz naslova samo za ovaj ispis.
    if (!fragment.querySelector("p[data-stranica]") && naslovi.length) {
      const naslov = doc.createElement("h1");
      naslov.textContent="SADRŽAJ";
      naslov.className="ispis-nova";
      const sadrzaj = doc.createDocumentFragment();
      sadrzaj.append(naslov);
      naslovi.forEach((h,i)=>{
        const id="rucno_"+i;
        h.dataset.oznake=id;
        const p=doc.createElement("p");
        p.dataset.stranica=id;
        p.className="ispis-sadrzaj";
        const span=doc.createElement("span");
        span.dataset.veza=id;
        span.textContent=h.textContent;
        if (h.tagName==="H2") p.style.paddingLeft="12pt";
        p.append(span);
        sadrzaj.append(p);
      });
      naslovi[0].before(sadrzaj);
      naslovi[0].classList.add("ispis-nova");
    }
    for (const h of fragment.querySelectorAll("[data-oznake]")) {
      const [id,...drugi]=h.dataset.oznake.split(" ");
      h.id=cilj(id);
      for (const d of drugi) {
        const span=doc.createElement("span");
        span.id=cilj(d);
        h.prepend(span);
      }
    }
    for (const span of fragment.querySelectorAll("span[data-veza]")) {
      const a=doc.createElement("a");
      a.setAttribute("href","#"+cilj(span.dataset.veza));
      span.replaceWith(a);
      a.append(span);
    }
    const refs = fragment.querySelectorAll("[data-stranica]");
    for (const p of refs) {
      if (!p.closest("table")) p.classList.add("kazalo");
      const a=doc.createElement("a");
      a.className="broj";
      a.setAttribute("href","#"+cilj(p.dataset.stranica));
      // Prije prijeloma rezerviraj širinu i visinu oznake.
      a.textContent="000";
      p.append(a);
    }
    return fragment;
  }

  function oznaci(doc,pages) {
    // Paged.js pri prijelomu može zamijeniti id s data-id. Poveži prvi dio naslova.
    const oznaceni=new Set();
    const brojevi=kazalo(pages.map(page=>[...page.querySelectorAll("[data-id^='odlomak-']")].map(el=>{
      const id=el.dataset.id;
      if (oznaceni.has(id)) el.removeAttribute("id");
      else { el.id=id; oznaceni.add(id); }
      return id;
    })));
    let naslov="Izvješće stručnog povjerenstva";
    const naslovi = [];
    pages.forEach((page,i)=>{
      const prvi=page.querySelector("h1,h2");
      if (prvi) naslov=ime(prvi.textContent);
      else if (page.querySelector(".kazalo")) naslov="Sadržaj";
      const list=page.querySelector(".pagedjs_sheet");
      const traka=(klasa,lijevo,desno)=>{
        const div=doc.createElement("div");
        div.className=klasa;
        for (const s of [lijevo,desno]) {
          const span=doc.createElement("span");
          span.textContent=s;
          div.append(span);
        }
        list.append(div);
      };
      traka("zaglavlje",naslov,"ZVANJE");
      traka("podnozje","Nacrt izvješća",(i+1)+" / "+pages.length);
      for (const h of page.querySelectorAll("h1,h2,p.ispis-nova")) {
        if (h.tagName==="P" && ime(h.textContent)!=="SADRŽAJ") continue;
        if (h.hasAttribute("data-split-from")) continue;
        naslovi.push({node:h,page:i+1,text:ime(h.textContent)});
      }
    });
    for (const link of doc.querySelectorAll("a[href^='#odlomak-']")) {
      const broj=brojevi.get(link.getAttribute("href").slice(1));
      if (!broj) throw Error("Nedostaje cilj poveznice.");
      // Okvir inače nasljeđuje adresu privatne lokalne mape iz prozora aplikacije.
      link.dataset.cilj=link.getAttribute("href").slice(1);
      link.setAttribute("href",doc.URL+"#"+link.dataset.cilj);
      if(link.classList.contains("broj")) {
        link.textContent=broj;
        link.setAttribute("aria-label","Stranica "+broj);
      }
    }
    return naslovi;
  }

  function ucitaj(doc) {
    return new Promise((ok,fail)=>{
      const script=doc.createElement("script");
      script.src=new URL("sustav/paged.min.js?v=0.5.0",document.baseURI).href;
      script.onload=ok;
      script.onerror=()=>fail(Error("Nije učitan Paged.js."));
      doc.head.append(script);
    });
  }
  async function izradi(frame,list,javi) {
    const doc=frame.contentDocument, w=frame.contentWindow;
    doc.documentElement.lang="hr";
    doc.title="Zvanje · nacrt izvješća";
    await ucitaj(doc);
    const fragment=pripremi(doc,list);
    const izvor=Array.from(fragment.querySelectorAll("p,h1,h2,h3,h4,h5,h6"),(p,i)=>{
      p.dataset.redni=i;
      return savTekst(p.textContent);
    });
    const prikaz=doc.createElement("div");
    prikaz.id="okvir";
    doc.body.append(prikaz);
    const pregled=new w.PagedModule.Previewer();
    let n=0;
    const prekid=new Promise((_,fail)=>pregled.on("page",()=>{
      if (!frame.isConnected || ++n>500) return fail(Error("Prijelom je zaustavljen."));
      if(n===1 || n%5===0) javi("Priprema stranice "+n+"…");
    }));
    const flow=await Promise.race([prekid,pregled.preview(fragment,[{[document.baseURI]:stil}],prikaz)]);
    // Kopija za ispis ostaje nepromijenjena pri povećavanju i zakretanju zaslona.
    for (const page of flow.pages) page.removeListeners();
    const pages=[...prikaz.querySelectorAll(".pagedjs_page")];
    // Paged.js ponavlja zaglavlja tablica i može rastaviti više ćelija istog retka.
    // Usporedi svaki odlomak zasebno kako se izgubljeni tekst ne bi prešutio.
    const preslika=izvor.map(()=>"");
    for (const p of prikaz.querySelectorAll(".pagedjs_page_content [data-redni]")) {
      const i=+p.dataset.redni;
      if (p.closest("thead") && preslika[i]===izvor[i]) continue;
      preslika[i]+=savTekst(p.textContent);
    }
    if (!pages.length || izvor.some((s,i)=>s!==preslika[i])) throw Error("Prijelom se ne podudara s nacrtom.");
    const naslovi=oznaci(doc,pages);
    const css=doc.createElement("style");
    css.textContent=zavrsniStil;
    doc.head.append(css);
    const listovi=prikaz.querySelector(".pagedjs_pages");
    listovi.style.width="210mm";
    let uvecano=false, mjera=1;
    function velicina() {
      const y=w.scrollY/mjera;
      const sirina=listovi.offsetWidth;
      const prostor=doc.documentElement.clientWidth-12;
      mjera=uvecano ? Math.max(1,prostor/sirina*1.25) : Math.min(1,prostor/sirina);
      prikaz.style.setProperty("--mjera",mjera);
      prikaz.style.width=Math.floor(sirina*mjera)+"px";
      prikaz.style.height=Math.ceil(listovi.offsetHeight*mjera)+"px";
      w.scrollTo(0,y*mjera);
    }
    w.addEventListener("resize",velicina);
    velicina();
    function idi(el) {
      el.scrollIntoView({block:"start",inline:"nearest"});
      el.tabIndex=-1;
      el.focus({preventScroll:true});
    }
    doc.addEventListener("click",ev=>{
      const a=ev.target.closest("a[data-cilj]");
      if (!a) return;
      ev.preventDefault();
      idi(doc.getElementById(a.dataset.cilj));
    });
    doc.addEventListener("keydown",ev=>{
      if (ev.key==="Escape") frame.closest("dialog")?.close();
    });
    return {naslovi,broj:pages.length,
      idi:i=>idi(i<0 ? pages[0] : naslovi[i].node),
      povecaj:da=>{ uvecano=da; velicina(); }};
  }

  function povezi(dialog,list) {
    const el=id=>dialog.querySelector("#ispis-"+id);
    const gumb=el("a4"), pdf=el("pdf"), poruka=el("poruka"), izbor=el("skok"), mjera=el("mjera");
    let frame=null, cekanje;
    function zatvori() {
      clearTimeout(cekanje);
      frame?.remove();
      frame=null;
      dialog.classList.remove("a4");
      gumb.textContent="Pregled A4";
      pdf.textContent="Ispiši ili spremi PDF";
      gumb.setAttribute("aria-pressed","false");
      el("kretanje").hidden=true;
      izbor.replaceChildren();
      izbor.onchange=mjera.onclick=null;
      poruka.textContent="";
      pdf.disabled=false;
    }
    pdf.onclick=()=>frame ? frame.contentWindow.print() : window.print();
    gumb.onclick=async()=>{
      if (frame) {zatvori();return;}
      frame=document.createElement("iframe");
      frame.title="Nacrt izvješća na stranicama A4";
      frame.id="ispis-okvir";
      frame.style.visibility="hidden";
      dialog.append(frame);
      dialog.classList.add("a4");
      gumb.textContent="Obični prikaz";
      pdf.textContent="Ispis A4 ili PDF";
      gumb.setAttribute("aria-pressed","true");
      pdf.disabled=true;
      poruka.textContent="Priprema prijeloma na listove A4…";
      const trenutni=frame;
      const neuspjeh=()=>{
        if (frame!==trenutni || !trenutni.isConnected) return;
        zatvori();
        poruka.textContent="Prijelom na A4 nije uspio. Sačuvan je obični prikaz. Ispis je dostupan i u Wordu.";
      };
      const sat=cekanje=setTimeout(neuspjeh,90000);
      try {
        const rezultat=await izradi(frame,list,s=>{ if(frame===trenutni) poruka.textContent=s; });
        if (frame!==trenutni || !trenutni.isConnected) return;
        izbor.append(new Option("Naslovnica · str. 1","-1"));
        rezultat.naslovi.forEach(({text,page},i)=>izbor.append(new Option("Str. "+page+" · "+text,String(i))));
        izbor.selectedIndex=-1;
        izbor.prepend(new Option("Idi na odjeljak","",true,true));
        izbor.onchange=()=>{
          if (izbor.value!=="") rezultat.idi(+izbor.value);
          izbor.value="";
        };
        mjera.textContent="Povećaj";
        mjera.setAttribute("aria-pressed","false");
        mjera.onclick=()=>{
          const da=mjera.getAttribute("aria-pressed")!=="true";
          rezultat.povecaj(da);
          mjera.textContent=da ? "Uklopi" : "Povećaj";
          mjera.setAttribute("aria-pressed",String(da));
        };
        poruka.textContent="A4 · "+rezultat.broj+" str. Prijelom u Wordu može se razlikovati.";
        el("kretanje").hidden=false;
        frame.style.visibility="visible";
        pdf.disabled=false;
      } catch {neuspjeh();}
      finally {clearTimeout(sat);}
    };
    dialog.addEventListener("close",zatvori,{once:true});
  }
  const api={oznaka,polje,kazalo,povezi,stil};
  if(typeof module!=="undefined"&&module.exports) module.exports=api;
  else Z.stranice=api;
})(typeof window==="undefined" ? null : window.ZVANJE);
