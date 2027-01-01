/* Uvoz jednog rada. Nedovršena provjera uvezenog popisa ostaje u nacrtu bez bodovanja. */
(function (Z) {
  "use strict";
  const U = Z.uvoz, X=Z.uvozIzvora;
  let ctx, prikazaniRadovi;
  const e = v => String(v ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  function panel() {
    prikazaniRadovi=ctx.get().radovi;
    const prazno=!prikazaniRadovi.length;
    return '<details class="ru-detalji" id="cb-bibliografija"><summary>Zotero · BibTeX · RIS</summary>'+
      '<div class="stupac g12"><p class="tekst16">U Zotero označite radove pa ih izvezite u CSL JSON. Možete učitati i BibTeX ili RIS iz druge bibliografije.</p>'+
      '<label class="gumb ucitaj">Učitaj bibliografiju<input class="vh" type="file" id="cb-citati" accept=".json,.bib,.bibtex,.ris"></label>'+
      '<span class="sitno">Do 1 000 zapisa i 2 MB u kodiranju UTF-8. Datoteka se čita na uređaju. Sami birate nacrte bez bodova.</span>'+
      '<p class="tekst" role="status" id="cb-citati-rezultat"></p></div></details>'+
      '<details class="ru-detalji" id="ru-pojedinacno"'+(prazno?' data-prazno':'')+'>'+
      '<summary>DOI, poveznica ili datoteka</summary>'+
      '<section id="ru-uvoz" class="stupac g12" aria-label="Uvoz rada">' +
      '<form class="ru-traka" id="ru-pretraga"><label class="polje">DOI ili poveznica na rad' +
      '<input id="ru-url" type="text" autocomplete="off" placeholder="10.… ili https://…" required maxlength="2000"></label>' +
      '<button class="gumb puni" type="submit">Dohvati podatke</button>' +
      '<button class="gumb" type="button" data-ru="datoteka">Učitaj rad</button>' +
      '<input hidden type="file" id="ru-datoteka" accept=".pdf,.docx,.txt,.html,.htm,.xml">' +
      '</form>' +
      '<p role="status" class="ru-status tekst"></p>' +
      '<p class="sitno">Za <a href="https://hrcak.srce.hr/interoperabilnost" target="_blank" rel="noopener noreferrer">Hrčak</a> zalijepite poveznicu na članak. Za dohvat OAI-PMH šaljemo broj članka. Bez mreže učitajte zapis XML u obliku oai_dc.</p>'+
      '<p class="sitno" id="ru-registri">Potražite autora u <a href="https://orcid.org/orcid-search/search" target="_blank" rel="noopener noreferrer">ORCID-u</a> ili rad u '+
      '<a href="https://openalex.org/works" target="_blank" rel="noopener noreferrer">OpenAlexu</a> pa zalijepite DOI u gornje polje. Poveznice otvaraju praznu pretragu.</p>'+
      '<details class="ru-detalji"><summary>Zalijepi tekst rada</summary><label class="polje">Kopirajte početak rada s naslovom, autorima i sažetkom' +
      '<textarea id="ru-tekst" rows="5" maxlength="32000"></textarea></label>' +
      '<button class="gumb mali" type="button" data-ru="tekst">Prepoznaj podatke</button></details></section></details>';
  }

  // Pri osvježavanju popisa sačuvaj unos i dohvat u tijeku samo u istom predmetu.
  function sacuvajUnos(predmet) {
    const stari=document.getElementById("ru-pojedinacno");
    if(!stari || prikazaniRadovi!==predmet.radovi) return;
    const unos=stari.querySelector("#ru-uvoz");
    if(unos.hasAttribute("data-spremljeno")) return;
    const zapocet=unos.hasAttribute("aria-busy") || unos.querySelector("#ru-url").value || unos.querySelector("#ru-tekst").value;
    if(stari.hasAttribute("data-prazno")!==(predmet.radovi.length===0) && !zapocet) return;
    return ()=>{
      const novi=document.getElementById("ru-pojedinacno");
      if(!novi || novi===stari) return;
      novi.open=stari.open;
      novi.querySelector("#ru-uvoz").replaceWith(unos);
    };
  }

  async function registar(doi,samoObavijesti=false) {
    const signal = AbortSignal.timeout(14000);
    const response = await fetch(U.adresa(doi), { headers:{Accept:"application/json"},
      credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store", redirect:"error", signal });
    if (response.status===404) throw Error("Crossref ne poznaje ovaj DOI. Provjerite oznaku ili učitajte rad.");
    if (!response.ok) throw Error("Crossref nije dostupan. Učitajte rad ili pokušajte kasnije.");
    const raw=await response.json(),info=X.obavijesti(raw,doi);
    if(samoObavijesti){
      if(!info)throw Error("Crossref nije vratio čitljiv zapis za ovaj DOI.");
      return info;
    }
    const u = U.izCrossrefa(raw);
    if (!u.ok) throw Error(u.poruka);
    if (u.polja.doi && u.polja.doi.toLowerCase()!==doi.toLowerCase()) throw Error("DOI u registru ne odgovara upitu. Provjerite oznaku.");
    return {...u.polja,doi,...(info?{crossref_provjera:info}:{})};
  }
  function hrcakZapis(xml,id){
    const polja=X.hrcak(xml,id);
    return {polja,izvor:X.hrcakNaziv+" · OAI-PMH",izvorUrl:polja.url, lokalno:true};
  }
  function hrcakVeza(r){
    const id=r?.hrcak_id;
    return Number.isSafeInteger(id)&&id>0&&id<=2147483647?
      '<p class="sitno">Izvor metapodataka · <a target="_blank" rel="noopener noreferrer" href="'+X.hrcakUrl(id)+'">'+X.hrcakNaziv+' · '+id+'</a></p>':"";
  }
  const citajPdf=(file,status)=>Z.ocr.read(file,"rad.pdf",{maxPages:3,layout:true,progress:s=>{status.textContent=s;}});
  async function izdavac(url,status) {
    const options={izvorniPdf:true};
    // Hrčak uz PDF nudi stranicu istog priloga s potpunim bibliografskim podacima.
    const id=url.match(/^https:\/\/hrcak\.srce\.hr\/file\/(\d+)\/?$/)?.[1];
    if(id) {
      try {
        const zapis=await Z.veze.dohvati("https://hrcak.srce.hr/clanak/"+id,options);
        if(zapis.html) {
          const page=Z.veze.procitaj(zapis.html,zapis.url);
          if(page.meta("citation_pdf_url").includes("https://hrcak.srce.hr/file/"+id) && page.meta("citation_title").length)
            return {page};
        }
      } catch(err) {
        if(![404,410,415,502].includes(err.status))throw err;
      }
    }
    const zapis=await Z.veze.dohvati(url,options);
    if (zapis.pdf) return {tekst:await citajPdf(zapis.pdf,status),pdf:true};
    const page=Z.veze.procitaj(zapis.html,zapis.url);
    return /^<pre(?:\s|>)/i.test(zapis.html) ? {tekst:page.text} : {page};
  }
  async function izAdrese(value,status) {
    const input = value.trim(), lokator = /^https?:\/\/(?:dx\.)?doi\.org\//i.test(input);
    const doi = U.doi(input);
    if (doi) return {polja:await registar(doi), izvor:"Crossref"};
    if (lokator || !/^https:\/\//i.test(input)) throw Error("Upišite DOI ili javnu poveznicu koja počinje s https://. Ništa nije poslano.");
    const clanak=X.hrcakId(input);
    const url = clanak?X.hrcakUrl(clanak):Z.veze.adresa(input), doiIzAdrese = U.doiIzPoveznice(url);
    let podaci = {}, stranica = false, napomena = "", citat=false, izvor="Stranica izdavača", izvorUrl="";
    if(clanak) {
      status.textContent="Tražim zapis članka na Hrčku…";
      try{
        const odgovor=await Z.veze.crosbi({hrcak:clanak},AbortSignal.timeout(25000));
        return hrcakZapis(odgovor.xml,clanak);
      }catch{napomena="Zapis OAI-PMH nije dostupan. Provjerite podatke sa stranice.";}
    }
    try {
      const {page,tekst,pdf}=await izdavac(url,status);
      podaci = page?U.izStranice(page):U.izTeksta(tekst);
      citat=!!page?.meta("citation_title").length;
      if (page && new URL(page.url).hostname==="hrcak.srce.hr") {
        izvor=X.hrcakNaziv;
        izvorUrl=page.url;
        if(X.hrcakId(page.url))podaci.hrcak_id=X.hrcakId(page.url);
      }
      else if(pdf) izvor="PDF rada";
      stranica = true;
    } catch (err) {
      if (!doiIzAdrese) {
        if(clanak)throw Error("Zapis na Hrčku nije dostupan. Učitajte spremljeni XML (oai_dc), zalijepite tekst ili unesite DOI.");
        if(document.documentElement.dataset.veze!==undefined) throw err;
        throw Error("Stranica nije dostupna. Unesite DOI, učitajte PDF ili zalijepite tekst rada.");
      }
      napomena = "Stranica se nije otvorila. Prikazani su podaci za DOI iz poveznice.";
    }
    const oznaka = podaci.doi || doiIzAdrese;
    if (doiIzAdrese && podaci.doi && doiIzAdrese.toLowerCase()!==podaci.doi.toLowerCase())
      throw Error("DOI na stranici razlikuje se od onoga u adresi. Provjerite DOI i unesite ga izravno.");
    if (oznaka) {
      try {
        const dopuna = await registar(oznaka);
        const stranice=s=>/\d+\s*[-–—]\s*\d+/.test(s||"");
        const izvorni=podaci;
        podaci = citat?{...dopuna,...izvorni}:{...izvorni,...dopuna};
        const drugo=citat?dopuna:izvorni;
        if(podaci.obrazac && (!drugo.godina || drugo.godina===podaci.godina))
          podaci.obrazac={...drugo.obrazac,...podaci.obrazac};
        if ((!drugo.godina || drugo.godina===podaci.godina) && !stranice(podaci.izdanje) && stranice(drugo.izdanje))
          podaci.izdanje=drugo.izdanje;
        if(podaci.datum_objave && +podaci.datum_objave.slice(0,4)!==podaci.godina)delete podaci.datum_objave;
        izvor = stranica ? izvor+" i Crossref" : "Crossref";
      } catch (err) {
        if (!stranica || !podaci.naslov) throw err;
        napomena = "Crossref nije vratio podatke. Provjerite ono što je pronađeno na stranici.";
      }
    }
    if (!podaci.naslov && !podaci.autori && !oznaka) throw Error("Na stranici nisu pronađeni podaci o radu. Pokušajte s DOI-jem ili PDF-om.");
    return {polja:{...podaci,doi:oznaka,url},izvor,izvorUrl,napomena};
  }
  async function izDatoteke(file, status) {
    if(/\.xml$/i.test(file.name)){
      if(file.size>1024*1024)throw Error("Odaberite XML zapis Hrčka do 1 MB.");
      return hrcakZapis(await file.text());
    }
    if (!/\.(pdf|docx|txt|html?)$/i.test(file.name) || file.size>30*1024*1024)
      throw Error("Odaberite PDF, DOCX ili TXT do 30 MB ili HTML do 2 MB.");
    if (/\.html?$/i.test(file.name)) {
      if (file.size>2*1024*1024) throw Error("Za HTML odaberite datoteku do 2 MB.");
      const polja = U.izStranice(Z.veze.procitaj(await file.text()));
      if (!polja.naslov && !polja.doi) throw Error("Nije prepoznat rad. Zalijepite početak teksta ili dodajte rad ručno.");
      return {polja,izvor:file.name,lokalno:true};
    }
    let source;
    try {
      source = /\.pdf$/i.test(file.name) ?
        await citajPdf(file,status) :
        await Z.citanje.extract(file,file.name);
    } catch { throw Error("Datoteku nije moguće pročitati. Provjerite je li zaštićena ili zalijepite tekst."); }
    return izTeksta(source, file.name);
  }
  function izTeksta(value, izvor) {
    const polja = U.izTeksta(value);
    if (!polja.naslov && !polja.doi && !polja.autori) throw Error("Nije prepoznat početak rada. Upišite DOI ili dodajte rad ručno.");
    return {polja, izvor, lokalno:true};
  }
  function objasni(err) {
    return err instanceof TypeError || err instanceof DOMException || err instanceof SyntaxError ?
      "Dohvat nije uspio. Provjerite vezu ili učitajte datoteku rada." : err.message;
  }
  async function pokreni(box, task, r) {
    const stanje = box.querySelector(".ru-status");
    if (box.getAttribute("aria-busy")==="true") return;
    const predmet = ctx.get();
    box.setAttribute("aria-busy","true");
    stanje.textContent = "Tražim podatke o radu…";
    const elementi = box.querySelectorAll("button,input,textarea");
    elementi.forEach(el=>{el.disabled=true;});
    try {
      const prijedlog = await task(stanje);
      if (!box.isConnected || ctx.get()!==predmet) return;
      stanje.textContent = "";
      prikazi(box,prijedlog,r);
    } catch(err) { stanje.textContent = objasni(err); }
    finally {
      box.removeAttribute("aria-busy");
      elementi.forEach(el=>{el.disabled=false;});
    }
  }
  function dohvatiDoi(el,r) {
    if (!r) return;
    const box = el.closest(".uvoz-doi");
    const doi = U.doi(r.doi);
    pokreni(box,async()=>{
      if (!doi) throw Error("U polje DOI upišite oznaku oblika 10.1234/primjer. Ništa nije poslano.");
      return {polja:await registar(doi),izvor:"Crossref"};
    },r);
  }
  async function provjeriObavijesti(el,r){
    const p=ctx.get(),doi=U.doi(r?.doi),mjesto=el.closest(".uvoz-doi").querySelector(".ru-status");
    if(!doi){mjesto.textContent="Upišite DOI rada. Ništa nije poslano.";return;}
    mjesto.textContent="Provjeravam obavijesti uz DOI…";
    el.disabled=true;
    try{
      const info=await registar(doi,true);
      if(!el.isConnected||ctx.get()!==p||U.doi(r.doi)!==doi)return;
      const greska=ctx.spremiProvjeru(r,info);
      if(greska){mjesto.textContent=greska;return;}
      const box=document.getElementById("ru-pregled-obavijesti");
      if(box)box.innerHTML=X.upozorenje(info,doi);
      mjesto.textContent="Provjera je spremljena.";
    }catch(err){mjesto.textContent=objasni(err);}
    finally{el.disabled=false;}
  }
  function prikazi(box, prijedlog, r) {
    const {polja,izvor,izvorUrl,napomena,lokalno} = prijedlog;
    let metapodaci=polja;
    const data = {...(r||{}),...polja};
    if (!prijedlog.izCroRIS && !r?.naslov && !polja.godina) data.godina="";
    const predmet = ctx.get();
    const modal = document.createElement("dialog");
    modal.id = "ru-pregled";
    modal.setAttribute("aria-labelledby","ru-naslov");
    function unos(k,naziv,tip="text",attr="") {
      return '<label class="polje">'+naziv+(tip==="date"?Z.datum.polje('name="'+k+'" '+attr,data[k]):
        '<input type="'+tip+'" name="'+k+'" value="'+e(data[k])+'" '+attr+'>')+'</label>';
    }
    function odabir(k,naziv,parovi,vrijednost) {
      return '<label class="polje">'+naziv+'<select name="'+k+'" required>' +
        '<option value="">Odaberite…</option>'+parovi.map(([v,t])=>'<option value="'+v+'"'+(vrijednost===v?" selected":"")+'>'+t+'</option>').join("")+'</select></label>';
    }
    const bool = [["da","Da"],["ne","Ne"]];
    const cl = r?.naslov || prijedlog.izCroRIS ? r : null;
    const daNe = v=>v==null?"":(v?"da":"ne");
    const rezim=ctx.rezim();
    const izCroRIS=prijedlog.izCroRIS && cl?.crosbi?.ceka;
    const izbor=cl?.crosbi?.ceka?cl.crosbi.odabir:"";
    const info = r?.naslov ? "Provjerite podatke rada "+r.oznaka+"." :
      "Provjerite prepoznate podatke i dopunite prazna polja.";
    const nazivBaze = cl?.baza || (cl?.wos_scopus ? "ws" : "");
    const skupina = rezim ? '<label class="polje">Skupina i kvartil<select name="skupina">'+
      [['|','Bez skupine'],...ctx.skupine.filter(([v])=>v!=="|")].map(([v,t])=>'<option value="'+v+'"'+(izbor===v?' selected':'')+'>'+e(t)+'</option>').join("")+
      '</select></label>' : "";
    const uputa = rezim ? '<section class="stupac g8 ru-skupina"><h3>1. Provjerite skupinu rada</h3>'+
      '<div class="ru-grid">'+skupina+odabir("baza","Indeksiranost publikacije",Z.propisi.baze(rezim,nazivBaze),nazivBaze)+'</div>'+
      '<p class="tekst" id="ru-nesklad" role="status"></p>'+Z.propisi.skupine(rezim,"ru-skupine")+'</section>' : "";
    modal.innerHTML = '<form class="stupac g16" autocomplete="off" novalidate>' +
      '<div class="red-izmedju"><h2 id="ru-naslov">'+(izCroRIS&&rezim?"Provjera za bodovanje · "+e(r.oznaka):"Provjerite podatke o radu")+'</h2><button class="gumb mali" type="button" data-ru="odustani">Odustani</button></div>' +
      (izCroRIS?'<div class="stupac g4"><strong>'+e(cl.crosbi.nacrt?.naslov || cl.naslov || cl.kratki_naslov || cl.oznaka)+'</strong><p class="tekst">'+
        e([cl.casopis,cl.godina,izvor].filter(Boolean).join(" · "))+'</p></div>'+
        '<div class="ru-izdvoji"><button class="gumb mali" type="button" data-ru="izdvoji" aria-describedby="ru-izdvoji-opis">Izdvoji iz vrednovanja</button>'+
        '<p class="tekst" id="ru-izdvoji-opis">Preskočite provjeru i sačuvajte izmjene kao nacrt. Rad možete vratiti iz popisa „Izvan vrednovanja”.</p>'+
        '<p class="greska" role="alert"></p></div>':"")+
      '<div class="ru-provjera"><span id="ru-nedostaje" role="status"></span>'+
      '<button class="gumb mali" type="button" data-ru="prvo">Pokaži prvo polje</button></div>'+
      (izCroRIS?uputa+
        '<details class="ru-detalji" id="ru-podaci"><summary>Provjeri ili ispravi bibliografske podatke</summary><div class="stupac g12">'+
        (napomena?'<p class="tekst">'+e(napomena)+'</p>':"")+Z.crosbi.izvori(cl):
      '<p class="tekst">'+e(izvor)+(izvorUrl?' · <a href="'+e(izvorUrl)+'" target="_blank" rel="noopener noreferrer">Otvori zapis</a>':'')+
      ' · '+e(info)+' '+e(napomena)+(lokalno?" Datoteke se ovdje ne spremaju kao dokaz.":"")+'</p>' +
      (cl?.crosbi ? Z.crosbi.izvori(cl) : "")+
      (lokalno ? '<div class="ru-dopuna"><button class="gumb mali" type="button" data-ru="dopuni">Dopuni iz Crossrefa</button>' +
       '<span class="sitno">Registru se šalje samo DOI iz polja. Dopunit će se prazna polja.</span></div><p class="tekst ru-status" role="status"></p>' : "")) +
      '<div class="ru-grid">'+unos("doi","DOI")+unos("url","Javna poveznica na rad","url")+'</div>'+
      '<div id="ru-obavijesti" role="status"></div>'+
      '<div class="ru-dopuna"><button class="gumb mali" type="button" data-ru="obavijesti">Provjeri obavijesti</button>'+
      '<span class="sitno">Za ispravke i povlačenja šalje se samo DOI registru Crossref. Provjera ne mijenja bodove.</span></div>'+
      '<label class="polje">Naslov rada<textarea name="naslov" rows="2" required maxlength="1200">'+e(data.naslov)+'</textarea></label>' +
      '<div class="ru-grid"><label class="polje">Autori redoslijedom, svaki u svoj red<textarea name="autori" required rows="3">'+e((data.autori||[]).join("\n"))+'</textarea></label>' +
      unos("broj_autora","Ukupan broj autora","number",'min="1" step="1" required') + '</div>' +
      '<div class="ru-grid">'+unos("casopis","Časopis ili publikacija")+
      '<label class="polje">Izdanje i stranice<textarea name="izdanje" rows="3">'+e(data.izdanje)+'</textarea></label>'+
      unos("godina","Godina","number",'min="1900" max="2100" required')+
      unos("datum_objave","Datum objave, ako je poznat","date")+unos("datum_prihvata","Datum prihvata, ako je poznat","date")+'</div>' +
      '<label class="polje">Sažetak<textarea name="sazetak" rows="4" maxlength="12000">'+e(data.sazetak)+'</textarea></label>' +
      (izCroRIS?'</div></details>':uputa) +
      '<h3>'+(rezim?'2. Provjerite uvjete za bodovanje':'Provjerite podatke o objavi')+'</h3>'+
      (rezim?'<p class="tekst">Računaju se radovi s neovisnom recenzijom. Autorstvo utječe na uvjete izbora. Rad koji je već bodovan ne ulazi ponovno u zbroj.</p>':"")+
      '<div class="ru-grid">'+
      odabir("vrsta","Vrsta rada",cl?.crosbi?ctx.vrste.concat([["ostalo","Ostalo, izvan bodovanja"]]):ctx.vrste,polja.vrsta || cl?.vrsta) +
      odabir("status_objave","Status objave",cl?.crosbi ? ctx.statusi.slice(0,2).concat([["u_postupku","Nije objavljen ni prihvaćen"]]) : ctx.statusi,cl?.status_objave)+
      odabir("recenziran","Je li rad neovisno recenziran?",bool,daNe(cl?.recenziran))+
      (!rezim?odabir("baza","Indeksiranost publikacije",Z.propisi.baze(null,nazivBaze),nazivBaze):"")+
      odabir("uloga","Vaše autorstvo",[["samostalni","Samostalni autor"],["glavni","Glavni autor"],["koautor","Suautor"]],cl?.samostalni?"samostalni":cl?.glavni_autor?"glavni":"")+
      odabir("ranije_bodovan","Je li rad već bodovan?",bool,daNe(cl?.ranije_bodovan))+'</div>' +
      Z.obrazacRada.obiljezja(data,true) +
      '<p class="tekst" role="status" id="ru-upozorenje"></p>' +
      (rezim?'<section class="ru-bodovi stupac g8"><h3>3. Odlučite ulazi li rad u izračun</h3>'+
        '<label class="kvacica"><input type="checkbox" name="ubrojen" aria-describedby="ru-bodovanje">Ubroji u zbroj</label>'+
        '<p class="tekst" role="status" id="ru-bodovanje"></p></section>':
        '<p class="tekst">Rad se sprema u nacrt. Za ovaj postupak nema automatskog bodovanja.</p>')+
      '<p class="greska" role="alert" id="ru-poruka"></p>'+
      (izCroRIS?'<p class="tekst">Ako još nemate sve podatke, spremite nacrt. Do potvrde rad ostaje izvan zbroja.</p>':"")+
      '<div class="ru-spremi">'+
      (izCroRIS?'<button class="gumb" type="button" data-ru="nacrt">Spremi kao nacrt</button>':"")+
      '<button class="gumb puni" type="submit">Potvrdi i spremi rad</button></div></form>';
    // Pregled spremljenog rada mora biti dostupan i kad su izvori uvoza sklopljeni.
    (izCroRIS ? box.closest("main") || box : box).append(modal);
    const form = modal.querySelector("form"), f = form.elements;
    const obavijesti=modal.querySelector("#ru-obavijesti"), provjera=modal.querySelector('[data-ru="obavijesti"]');
    let provjereno=polja.crossref_provjera||cl?.crossref_provjera;
    const prikaziObavijesti=()=>{obavijesti.innerHTML=X.upozorenje(provjereno,f.doi.value);};
    f.doi.addEventListener("input",prikaziObavijesti);
    provjera.onclick=async()=>{
      const doi=U.doi(f.doi.value);
      if(!doi){obavijesti.textContent="Provjerite DOI u polju. Ništa nije poslano.";return;}
      provjera.disabled=true;
      obavijesti.textContent="Provjeravam obavijesti uz DOI…";
      try{
        const info=await registar(doi,true);
        if(modal.open&&doi===U.doi(f.doi.value)){provjereno=info;prikaziObavijesti();}
      }catch(err){
        if(doi===U.doi(f.doi.value)){prikaziObavijesti();obavijesti.append(objasni(err));}
      }finally{provjera.disabled=false;}
    };
    const upozorenje = modal.querySelector("#ru-upozorenje");
    const nacrtPolja=Array.from(f).filter(el=>el.name && !["skupina","ubrojen"].includes(el.name));
    if(izCroRIS) {
      const {indeksi,autor,nacrt}=cl.crosbi;
      const wos=/woscc|web of science core collection/i.test(indeksi), scopus=/\bscopus\b/i.test(indeksi);
      if(!nazivBaze && (wos||scopus)) f.baza.value=wos&&scopus?"obje":wos?"wos":"scopus";
      if(!autor) f.uloga.value="";
      for(const el of nacrtPolja) {
        const v=nacrt?.[el.name];
        if(el.type==="checkbox" && typeof v==="boolean") el.checked=v;
        else if(typeof v==="string" && el.type!=="checkbox") el.value=v;
      }
    }
    prikaziObavijesti();
    modal.querySelector('[data-ru="odustani"]').onclick = ()=>modal.close();
    modal.addEventListener("close",()=>modal.remove(),{once:true});
    const autori = ()=>f.autori.value.split(/[\n;]+/).map(s=>s.trim()).filter(Boolean);
    f.autori.oninput = ()=>{ f.broj_autora.value=autori().length || ""; };
    function bodovanje() {
      if (!rezim) return;
      const [skupina,kvartil]=f.skupina.value.split("|");
      const kandidat={...cl,skupina,kvartil,vrsta:f.vrsta.value,casopis:f.casopis.value,izdanje:f.izdanje.value,
        broj_autora:+f.broj_autora.value,
        crosbi:cl?.crosbi?{...cl.crosbi,ceka:false}:undefined,
        recenziran:f.recenziran.value==="ne"?false:f.recenziran.value==="da"?true:null,
        ranije_bodovan:f.ranije_bodovan.value==="da",status_objave:f.status_objave.value,
        zbornik:f.zbornik.checked,svezak_kljuc:polja.svezak_kljuc||cl?.svezak_kljuc};
      const nesklad=Z.propisi.provjeriBazu(rezim,{...kandidat,baza:f.baza.value});
      modal.querySelector("#ru-nesklad").textContent=nesklad;
      const provjera=Z.motor.prihvatljivost(kandidat,rezim);
      f.ubrojen.disabled=!provjera.moze;
      if(f.ubrojen.disabled)f.ubrojen.checked=false;
      const mozeProcjena=kandidat.vrsta && f.broj_autora.validity.valid && autori().length<=kandidat.broj_autora;
      const procjena=mozeProcjena?"Bodovi prije ograničenja · "+Z.motor.broj(Z.motor.bodoviRada(kandidat,rezim))+". ":"";
      modal.querySelector("#ru-bodovanje").textContent=kandidat.ranije_bodovan?"Ranije bodovan rad ne ulazi ponovno u zbroj.":
        !skupina?"Odaberite skupinu prema potvrdi knjižnice. Rad možete spremiti i bez bodovanja.":
        !provjera.moze?provjera.razlog:procjena+(f.ubrojen.checked?"Nakon potvrde Zvanje provjerava razdoblje i ograničenja. Bodovi ostaju za potvrdu.":"Bez kvačice rad ostaje na popisu bez bodova.");
    }
    let prijePodudaranja=null;
    function povijest() {
      const unos = {doi:f.doi.value,naslov:f.naslov.value.trim(),godina:f.godina.value};
      const dupli = U.duplikat(unos,predmet.radovi,r);
      const prije = Z.ranijeIzvjesce?.podudaranje(unos, predmet.raniji_radovi || []);
      if (prije?.ubrojen===true) {
        if(!f.ranije_bodovan.disabled) prijePodudaranja=f.ranije_bodovan.value;
        f.ranije_bodovan.value="da";
      } else if (f.ranije_bodovan.disabled) f.ranije_bodovan.value=prijePodudaranja||"";
      f.ranije_bodovan.disabled = prije?.ubrojen===true;
      bodovanje();
      upozorenje.textContent = dupli ? "Rad već postoji pod oznakom "+dupli.oznaka+". Uredite postojeći zapis." :
        prije?.ubrojen ? "Rad je već bodovan prema ranijem izvješću. Neće se ponovno bodovati." :
        prije ? "Rad se spominje u ranijem izvješću. Provjerite je li bio bodovan." : "";
      form.querySelector('button[type="submit"]').disabled = !!dupli;
      return !dupli;
    }
    povijest();
    if(rezim && prijedlog.ubroji && !f.ubrojen.disabled) {f.ubrojen.checked=true;bodovanje();}
    // Preglednik bi pri slanju izdvojio samo prvi prazan izbornik, na jeziku uređaja.
    // Ovdje su svi nedostajući podaci vidljivi od otvaranja obrasca.
    const upute={
      doi:["DOI","Provjerite DOI ili ostavite prazno."],
      url:["poveznicu","Upišite javnu poveznicu na rad koja počinje s https:// ili http://."],
      naslov:["naslov","Upišite naslov rada."],
      autori:["autore","Upišite svakog autora u zaseban red."],
      broj_autora:["broj autora","Upišite ukupan broj autora, uključujući sebe."],
      vrsta:["vrstu rada","Odaberite vrstu rada."],
      godina:["godinu","Upišite godinu od 1900. do 2100."],
      datum_objave:["datum objave","Provjerite datum objave ili ostavite prazno."],
      datum_prihvata:["datum prihvata","Provjerite datum prihvata ili ostavite prazno."],
      sazetak:["sažetak","Skratite sažetak na najviše 12 000 znakova."],
      status_objave:["status objave","Odaberite status objave rada."],
      recenziran:["recenziju","Potvrdite je li rad prošao recenziju."],
      baza:["indeksiranost","Odaberite bazu prema potvrdi knjižnice ili označite da nemate potvrdu."],
      uloga:["autorstvo","Odaberite svoje autorstvo na ovom radu."],
      ranije_bodovan:["ranije bodovanje","Označite je li rad već bodovan u prethodnom izboru."]
    };
    const napomene=new Map(), popis=modal.querySelector("#ru-nedostaje");
    const poruka=modal.querySelector("#ru-poruka"), prvo=modal.querySelector('[data-ru="prvo"]');
    let pokusaj=false;
    for (const el of nacrtPolja) {
      if(!Object.hasOwn(upute,el.name))continue;
      const k=el.name, opis=document.createElement("span");
      opis.id="ru-pomoc-"+k;
      opis.className="ru-pomoc";
      el.setAttribute("aria-label",el.closest("label").firstChild.textContent);
      (el.closest(".datum-unos")?.nextElementSibling || el).after(opis);
      napomene.set(el,opis);
    }
    function provjeri() {
      const problemi=new Map(), broj=+f.broj_autora.value;
      for (const [k,[,tekst]] of Object.entries(upute)) {
        const el=f[k];
        el.setCustomValidity("");
        if(!el.disabled && (!el.validity.valid || el.required && !el.value.trim())) problemi.set(el,tekst);
      }
      for (const k of ["datum_objave","datum_prihvata"]) {
        const upis=f[k].closest(".datum-unos")?.querySelector(".datum-tekst");
        if(upis && !upis.validity.valid) problemi.set(f[k],upute[k][1]);
      }
      if(f.naslov.value.length>1200) problemi.set(f.naslov,"Skratite naslov na najviše 1 200 znakova.");
      if(f.sazetak.value.length>12000) problemi.set(f.sazetak,upute.sazetak[1]);
      if(f.doi.value.trim()&&!U.doi(f.doi.value)) problemi.set(f.doi,upute.doi[1]);
      if(f.url.value&&!/^https?:\/\//i.test(f.url.value)) problemi.set(f.url,upute.url[1]);
      if(!autori().length) problemi.set(f.autori,upute.autori[1]);
      if(broj>0 && autori().length>broj) problemi.set(f.broj_autora,"Broj autora manji je od broja navedenih imena.");
      if(broj>0 && (!f.uloga.value || (broj===1)!==(f.uloga.value==="samostalni")))
        problemi.set(f.uloga,broj===1?"Za jednog autora odaberite Samostalni autor.":"Za više autora odaberite Suautor ili Glavni autor.");
      if(f.datum_objave.value && f.status_objave.value && f.status_objave.value!=="objavljen")
        problemi.set(f.datum_objave,"Uskladite datum i status objave.");
      if(f.datum_objave.value && f.godina.value && +f.datum_objave.value.slice(0,4)!==+f.godina.value)
        problemi.set(f.godina,"Uskladite godinu s datumom objave.");
      const lista=[];
      let prvaGreska;
      for (const [el,opis] of napomene) {
        const tekst=problemi.get(el)||"";
        el.setCustomValidity(tekst);
        if(opis.textContent!==tekst) opis.textContent=tekst;
        if(tekst) {
          prvaGreska ||= el;
          lista.push(el);
          el.setAttribute("aria-describedby",opis.id);
        } else el.removeAttribute("aria-describedby");
        if(pokusaj && tekst) el.setAttribute("aria-invalid","true");
        else el.removeAttribute("aria-invalid");
      }
      const stavke=lista.map((el,i)=>(i===0?"":i===lista.length-1?" i ":", ")+
        '<button type="button" data-ru-polje="'+el.name+'">'+upute[el.name][0]+'</button>').join("");
      const opis=stavke?"Još provjerite "+stavke+".":"";
      if(popis.innerHTML!==opis) popis.innerHTML=opis;
      popis.parentElement.hidden=!lista.length;
      if(poruka.textContent!==(pokusaj?popis.textContent:"")) poruka.textContent=pokusaj?popis.textContent:"";
      return prvaGreska;
    }
    function doPolja(el) {
      const odjeljak=el.closest("details");
      if(odjeljak)odjeljak.open=true;
      (el.closest(".datum-unos")?.querySelector(".datum-tekst") || el).focus({preventScroll:true});
      el.closest("label").scrollIntoView({block:"center"});
    }
    prvo.onclick=()=>{ const el=provjeri(); if(el) doPolja(el); };
    popis.onclick=ev=>{
      const kljuc=ev.target.dataset.ruPolje;
      if(kljuc)doPolja(f[kljuc]);
    };
    form.addEventListener("input",ev=>{
      if(["doi","naslov","godina"].includes(ev.target.name)) povijest();
      else if(ev.target.name!=="sazetak") bodovanje();
      provjeri();
    });
    provjeri();
    const meta=modal.querySelector("#ru-podaci");
    if(meta && meta.querySelector(":invalid"))meta.open=true;
    if(izCroRIS){
      const vrijednosti=()=>Object.fromEntries(nacrtPolja.map(el=>[el.name,el.type==="checkbox"?el.checked:el.value]));
      const otvoreno=vrijednosti(),skupinaNaPocetku=f.skupina?.value;
      modal.querySelector('[data-ru="izdvoji"]').onclick=()=>{
        if(predmet!==ctx.get() || !modal.open) return;
        const unos=vrijednosti();
        const izmjena=skupinaNaPocetku!==f.skupina?.value || Object.keys(unos).some(k=>unos[k]!==otvoreno[k]);
        if(!ctx.izdvoji(r,izmjena?unos:null,f.skupina?.value))
          modal.querySelector(".ru-izdvoji .greska").textContent="Rad nije izdvojen. Provjerite prostor za pohranu u pregledniku.";
      };
      modal.querySelector('[data-ru="nacrt"]').onclick=()=>{
        if(predmet!==ctx.get() || !modal.open) return;
        if(!ctx.spremiNacrt(r,vrijednosti(),f.skupina?.value))
          poruka.textContent="Nacrt nije spremljen. Provjerite prostor za pohranu u pregledniku.";
      };
    }
    if (lokalno) {
      const gumb = modal.querySelector('[data-ru="dopuni"]'), status = modal.querySelector(".ru-status");
      gumb.onclick = async ()=>{
        const doi = U.doi(f.doi.value);
        if (!doi) { status.textContent="Provjerite DOI u polju. Ništa nije poslano."; return; }
        gumb.disabled=true;
        status.textContent = "Tražim podatke…";
        try {
          const reg = await registar(doi);
          if (!modal.open || U.doi(f.doi.value)!==doi) return;
          metapodaci={...reg,obrazac:{...polja.obrazac,...reg.obrazac}};
          provjereno=reg.crossref_provjera;
          prikaziObavijesti();
          for (const [k,v] of Object.entries(reg)) {
            if (f[k] && !f[k].value) f[k].value = Array.isArray(v)?v.join("\n"):v;
          }
          status.textContent="Dopunjeno iz registra Crossref. Provjerite podatke.";
          povijest();
          provjeri();
        } catch(err) { status.textContent=objasni(err); }
        finally { gumb.disabled=false; }
      };
    }
    form.onsubmit = ev=>{
      ev.preventDefault();
      if (predmet!==ctx.get() || !modal.open || !povijest()) return;
      pokusaj=true;
      const problem=provjeri();
      if(problem) return doPolja(problem);
      const broj = +f.broj_autora.value;
      const rezultat = {naslov:f.naslov.value.trim(),autori:autori(),broj_autora:broj,
        godina:+f.godina.value,datum_objave:f.datum_objave.value||null,datum_prihvata:f.datum_prihvata.value||null,
        casopis:f.casopis.value.trim(),izdanje:f.izdanje.value.trim(),vrsta:f.vrsta.value,
        doi:U.doi(f.doi.value)||null,url:f.url.value.trim()||null,sazetak:f.sazetak.value.trim(),
        status_objave:f.status_objave.value,recenziran:f.recenziran.value==="da",ranije_bodovan:f.ranije_bodovan.value==="da",
        samostalni:f.uloga.value==="samostalni",glavni_autor:f.uloga.value==="glavni",
        baza:f.baza.value,wos_scopus:Z.propisi.jeWS(f.baza.value),
        hrvatski:f.hrvatski.checked,zbornik:f.zbornik.checked,urednik:f.urednik.checked,
        skupina:null,kvartil:null,ubrojen:false,stanje:"otvoreno",autorstvo_dokumentirano:false};
      if (polja.svezak_kljuc) rezultat.svezak_kljuc = polja.svezak_kljuc;
      if(polja.hrcak_id)rezultat.hrcak_id=polja.hrcak_id;
      if(rezultat.doi&&U.doi(provjereno?.doi).toLowerCase()===rezultat.doi.toLowerCase())rezultat.crossref_provjera=provjereno;
      else if(r?.crossref_provjera)rezultat.crossref_provjera=null;
      if(metapodaci.obrazac && ["doi","naslov","casopis","godina"].every(k=>!metapodaci[k] || metapodaci[k]===rezultat[k])){
        const {doi,naslov,casopis,godina}=rezultat;
        rezultat.prijedlog_obrasca={...metapodaci.obrazac,doi,naslov,casopis,godina};
      }
      if(rezim) {
        const [grupa,kvartil]=f.skupina.value.split("|");
        if(grupa && ctx.skupine.some(([v])=>v===f.skupina.value)) {
          rezultat.skupina=grupa;
          rezultat.kvartil=kvartil||null;
          rezultat.stanje="za_potvrdu";
          rezultat.ubrojen=f.ubrojen.checked && !f.ubrojen.disabled;
        }
      }
      modal.close();
      if(!r) box.setAttribute("data-spremljeno","");
      ctx.potvrdi(rezultat,r,izvor);
    };
    modal.showModal();
  }
  function bind(context) {
    ctx = context;
    document.addEventListener("submit", ev=>{
      if (ev.target.id!=="ru-pretraga") return;
      ev.preventDefault();
      const input = document.getElementById("ru-url");
      pokreni(ev.target.closest("#ru-uvoz"),status=>izAdrese(input.value,status));
    });
    document.addEventListener("click", ev=>{
      const g = ev.target.closest("#ru-uvoz [data-ru]");
      if (!g) return;
      if (g.dataset.ru==="datoteka") document.getElementById("ru-datoteka").click();
      if (g.dataset.ru==="tekst") pokreni(g.closest("#ru-uvoz"),()=>izTeksta(document.getElementById("ru-tekst").value,"Zalijepljeni tekst"));
    });
    document.addEventListener("change", ev=>{
      if (ev.target.id!=="ru-datoteka" || !ev.target.files.length) return;
      const file = ev.target.files[0];
      ev.target.value="";
      pokreni(ev.target.closest("#ru-uvoz"),status=>izDatoteke(file,status));
    });
  }
  function provjeriCroRIS(r,ubroji=false) {
    if (!r?.crosbi?.ceka || !ctx.get().radovi.includes(r)) return;
    const v=r.crosbi;
    prikazi(document.getElementById("cb-panel"),{polja:{},izCroRIS:true,izvor:v.izvor==="Google Scholar"?"Google Scholar · CSV":v.izvor||"CroRIS · CROSBI "+v.id,napomena:v.opis,ubroji},r);
  }
  Z.radUvoz = { bind, panel, sacuvajUnos, dohvatiDoi, provjeriCroRIS, provjeriObavijesti, hrcakVeza };
})(window.ZVANJE);
