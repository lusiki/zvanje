/* Vodič je pogled na postojeći predmet. Ne sprema zasebne oznake napretka,
   ne donosi odluke i ne računa bodove. Koraci se obnavljaju iz aktivnog puta. */
(function (Z) {
  "use strict";
  const M=Z.motor;
  const nazivi={pocetak:"Početak",radovi:"Radovi",doprinosi:"Doprinosi",opci:"Nastava i opći uvjeti",
    dopune:"Dopune",pregled:"Pregled",izvjesce:"Izvješće"};
  const ima=v=>v!=null && String(v).trim()!=="";
  const korak=(ekran,id,naslov,razlog,akcija,cilj,klik=false)=>({ekran,id,naslov,razlog,akcija,cilj,klik});
  const start=(...args)=>korak("pocetak",...args);
  const papers=(...args)=>korak("radovi",...args);
  const odluka=(greska)=>start("datum",greska?"Provjerite datum odluke":"Kada ste izabrani na sadašnje radno mjesto?",
    (greska?greska+" ":"")+"Za rokove i radove vrijedi datum iz odluke o radnom mjestu. Datum izvješća može biti drukčiji. Ako je ovo prvi izbor, pod Sadašnje odaberite Bez prethodnog izbora.",
    "Upišite datum","#izbor-odgovor");

  function pocetak(ctx) {
    const {predmet:p, izmjena, pogreskaDatuma, rucno, bezPuta}=ctx;
    const od=izmjena||p.postupak, osoba=p.pristupnik;
    const izbor=!rucno && od.sadasnje!=="nema" && !M.jeDatum(od.datum_posljednjeg_izbora);
    if(izmjena) {
      if(bezPuta) return [postupak(true)];
      if(pogreskaDatuma || izbor)return [odluka(pogreskaDatuma)];
      return [start("primijeni","Spremite odabrani postupak","Izmjene još nisu primijenjene. Provjerite odabir prije nego što ga upotrijebite za izvješće.",
        "Pregledajte odabir",'[data-a="primijeni-odgovore"]')];
    }
    const result=[];
    const ime=!ima(osoba.ime)||osoba.ime==="Ime i prezime";
    if(ime && !ima(osoba.ustanova))result.push(start("profil","Preuzmite podatke s profila",
      "Poveznica može popuniti ime, ustanovu i CroRIS. Prije spremanja birate što želite preuzeti. Možete i sami upisati podatke.",
      "Unesite poveznicu","#profil input[type=url]"));
    if(ime || !ima(osoba.ustanova))result.push(start("osoba",ime?"Upišite ime i prezime":"Dopunite naziv ustanove",
      "Naslovnica i dopisi koriste podatke o pristupniku i ustanovi koja provodi izbor.",ime?"Upišite ime":"Upišite ustanovu",
      '[data-a="pristupnik"][data-k="'+(ime?"ime":"ustanova")+'"]'));
    if(bezPuta)result.push(postupak(true));
    else if(izbor || pogreskaDatuma)result.push(odluka(pogreskaDatuma));
    return result;
  }
  function postupak(problem) {
    return start("postupak",problem?"Uskladite sadašnje i ciljno mjesto":"Provjerite postupak i polje",
      problem?"Za ta radna mjesta nema dostupnog postupka. Provjerite i zaposlenje na ustanovi.":"Odabir određuje koji se uvjeti provjeravaju i što ulazi u izvješće.",
      "Pregledajte postupak","#pocetak-postupak");
  }
  function radovi({predmet:p,put, rucno}) {
    const steps=[], rows=p.radovi, rb=p.raniji_bodovi;
    const ranije=p.postupak.sadasnje!=="nema", datum=M.djelatniIzbor(p.postupak);
    const zbir=ranije && put?.uvjet("bodovi_kumulativno");
    const hasList=!!p.raniji_radovi.length;
    const group=["a1","a2","a3"].find(k=>!ima(rb[k]));
    const raniji=zbir && datum && hasList && Z.razdoblja.korak(p);
    const add=papers("doi","Dodajte rad poveznicom ili datotekom","DOI, poveznica ili PDF mogu popuniti bibliografske podatke. Pregledajte ih prije spremanja.",
      "Dodajte pojedini rad","#ru-url");
    const cro=Z.crosbi.osoba(p.pristupnik.croris);
    if(!rows.length)steps.push(papers("uvoz",cro?"Pronađite svoje radove u CroRIS-u":"Dodajte popis radova",
      cro?"Profil je već upisan. Odaberite zapise za uvoz. Pregledat ćete ih prije uključivanja u izvješće.":"Unesite CroRIS profil za skupni uvoz ili dodajte pojedini rad putem DOI-ja ili datoteke.",
      cro?"Pripremite uvoz":"Unesite CroRIS profil",cro?"#cb-pokreni":"#cb-profil"),add);
    if(raniji)steps.push({...raniji,ekran:"radovi",cilj:raniji.selector,klik:raniji.id==="raniji-bodovi",povijest:true});
    const pending=rows.filter(r=>r.crosbi?.ceka && !r.ranije_bodovan);
    const draft=pending.find(r=>r.crosbi.nacrt)||pending[0];
    const review=draft && papers("nacrt", (draft.crosbi.nacrt?"Nastavite provjeru rada ":"Pregledajte rad ")+draft.oznaka,
      "Iz CroRIS-a za provjeru · "+pending.length+". "+(rucno?"Dopunite podatke za nacrt izvješća.":"Za zbroj potvrdite podatke i označite Ubroji.")+" Možete spremiti i nedovršen nacrt.",
      "Otvorite "+draft.oznaka,'#radovi-popis [data-cb-rad="'+CSS.escape(String(draft.oznaka))+'"]',true);
    if(draft?.crosbi.nacrt)steps.unshift(review);
    const previous=papers("izvjesce-radova","Usporedite popis s prethodnim izvješćem",
      "Ako imate izvješće, učitajte ga za prijedlog skupina i prepoznavanje već vrednovanih radova. Tako izbjegavate dvostruko bodovanje.",
      "Do uvoza izvješća",'#ranije-izvjesce [data-ri="file"]');
    if(zbir && !hasList && group && datum)steps.push(previous);
    if(review && !draft.crosbi.nacrt)steps.push(review);
    if(put) {
      const current=rows.filter(r=>!r.crosbi?.ceka && !r.ranije_bodovan);
      const missing=current.find(r=>r.ubrojen && (!r.skupina||r.kvartil_procjena)) ||
        current.find(r=>!r.skupina && r.vrsta!=="ostalo" && r.status_objave!=="u_postupku" && !r.razlog_iskljucenja);
      const open=put.izvan_zbroja?.find(x=>current.some(r=>r.oznaka===x.oznaka && r.ubrojen));
      if(open)steps.push(papers("izvan","Provjerite zašto "+open.oznaka+" nije u zbroju",open.razlog,
        "Otvorite rad "+open.oznaka,'[data-a="uredi-rad"][data-o="'+CSS.escape(String(open.oznaka))+'"]',true));
      if(missing)steps.push(papers("skupina","Provjerite skupinu rada "+missing.oznaka,
        "Za bodovanje odaberite potvrđenu skupinu i, za članak a1, kvartil. Ostavite rad izvan zbroja ako ga ne prijavljujete.",
        "Do skupine rada "+missing.oznaka,'select[data-a="skupina-rada"][data-o="'+CSS.escape(String(missing.oznaka))+'"]'));
      const choice=current.find(r=>r.skupina && !r.ubrojen && put.radovi[r.oznaka]?.prihvatljiv);
      if(choice && !current.some(r=>r.ubrojen))steps.push(papers("ukljuci","Odaberite radove za zbroj",
        "Potvrda podataka i uključivanje u zbroj su odvojeni. Za odabrane radove označite Ubroji.",
        "Do odabira radova",'[data-a="ubroji-rad"][data-o="'+CSS.escape(String(choice.oznaka))+'"]'));
      if(zbir && datum && group) steps.push({...papers("raniji-rucno","Imate ukupne bodove iz odluke?",
        "Ako su u odluci navedeni zbrojevi, prepišite ih po skupinama. Za nepoznat iznos ostavite prazno polje.",
        "Do ranijih bodova",'[data-a="raniji"][data-k="'+group+'"]'),povijest:true});
      if(zbir && !group && rb.izracun_iz_popisa && !raniji)steps.push(papers("procjena","Usporedite procjenu s odlukom",
        "Raniji zbroj uključuje procjenu. Provjerite iznose i stanje prema izvornoj odluci.",
        "Do ranijeg zbroja",'[data-a="raniji"][data-k="a1"]'));
      if(zbir && !group && !ima(rb.glavni_autor) && put.uvjet("glavni_autor"))steps.push(papers("glavni","Provjerite ranije autorstvo",
        "Iz bodova se ne može zaključiti na koliko ste radova bili glavni ili samostalni autor. Provjerite podatak prema ranijem izvješću.",
        "Do broja radova",'[data-a="raniji"][data-k="glavni_autor"]'));
    }
    if(!hasList && ranije && !steps.includes(previous))steps.push({...previous,dodatno:true});
    if(rows.length)steps.push({...add,dodatno:true});
    return steps;
  }
  function plan(ctx) {
    const {ekran, vlastiti, put, rucno}=ctx;
    if(!vlastiti) return [start("primjer","Ovo je izmišljeni primjer.",
      "Svoj predmet možete otvoriti zasebno. Podaci iz primjera neće prijeći u vaše izvješće.",
      "Na početak","#dobrodoslica-korak [data-a=novi-predmet]")];
    const setup=pocetak(ctx);
    if(ctx.izmjena || ctx.bezPuta)return setup;
    const list=radovi(ctx), other=Z.vodicUvjeti(ctx);
    const sections={radovi:list,doprinosi:other.doprinosi,opci:other.opci,dopune:other.dopune,izvjesce:other.izvjesce};
    const exportStep=other.izvjesce.find(s=>s.id==="izvjesce-izvoz");
    // Na svakom zaslonu najprije njegov posao. Drugdje samo prvi korak po području.
    const order=rucno?["izvjesce","radovi","dopune"]:["radovi","doprinosi","opci","dopune","izvjesce"];
    const current=order.indexOf(ekran);
    const first=key=>sections[key].find(s=>!s.dodatno);
    const onward=order.slice(current+1).map(first).filter(Boolean);
    const local=sections[ekran]||[];
    const date=setup.find(s=>s.id==="datum");
    const priority=ekran==="radovi" && date && put?[date]:[];
    const overview=korak("pregled","pregled","Provjerite što još nedostaje",
      "Pregled razlikuje otvorene uvjete, radnu procjenu i dokumentirane rezultate za vaš postupak.",
      "Pregledajte uvjete","#nedostaje");
    const options=[...priority,...local.filter(s=>!s.dodatno),
      ...(current<0?setup:[]),...onward,...local.filter(s=>s.dodatno),...setup,
      ...order.slice(0,Math.max(0,current)).map(first).filter(Boolean),exportStep,
      ...(put && ekran!=="pregled"?[overview]:[]),...(ekran==="pocetak"?[postupak(false)]:[])];
    const seen=new Set();
    return options.filter(s=>{
      if(!s || seen.has(s.id) || (s.id==="izvjesce-naslovnica" && ekran!=="izvjesce"))return false;
      seen.add(s.id);
      return true;
    });
  }
  // Ne napuštaj započeti uvoz ni lokalni obrazac zbog preporuke.
  const q=selector=>document.querySelector(selector);
  function uTijeku(ctx) {
    if(ctx.ekran==="radovi") {
      if(q('[data-ri="preview"] > .stupac'))return papers("pregled-uvoza","Dovršite pregled ranijeg izvješća",
        "Označeni radovi još nisu spremljeni. Pregledajte podudaranja i odaberite što želite zadržati.",
        "Nastavite pregled",q('[data-ri=overview]')?.getClientRects().length?'[data-ri=overview]':'[data-ri=summary]');
      if(q('[data-ri="file"]:disabled'))return papers("citanje","Čitanje izvješća je u tijeku",
        "Pričekajte završetak čitanja kako biste pregledali prijedloge prije spremanja.","Prikaži tijek","[data-ri=status]");
      if(Z.razdoblja.izmijenjeno(ctx.predmet))return papers("datumi","Spremite izmjene razdoblja i popisa",
        "Izmjene još nisu spremljene. Možete ih sačuvati bez prijenosa bodova i nastaviti poslije.",
        "Do spremanja",'[data-rz-gumb="spremi"]');
    }
    if(q("#profil-prijedlog [data-profil=prihvati]"))return start("odabir-profila","Provjerite prijedloge s profila",
      "Preuzet ćete samo označena polja. Postojeće podatke možete zadržati.","Do prijedloga","#profil-prijedlog");
    const preview=["#analiza-izbor","#rl-prijepis","#rl-rad"].find(s=>q(s)?.childElementCount);
    if(preview)return korak("izvjesce","prijepis","Nastavite pregled isprave",
      "Pregled je još otvoren. Provjerite što želite prenijeti prije odlaska s ovog zaslona.","Nastavite pregled",preview);
    if(q("#ev-predaja") && [...document.querySelectorAll("#ev-predaja input")].some(el=>el.type==="checkbox"?el.checked:el.value!==el.defaultValue))
      return korak("dopune","predaja","Dovršite zapis o predaji","Uneseni podaci još nisu spremljeni. Zapis spremite samo za već predane isprave.",
        "Do zapisa o predaji","[data-ev=predaj]");
    return null;
  }

  const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  let app, targets=[], pending, anchor, prevCase, refreshTimer, pointerDown=false, waiting=false;
  const visibility=window.IntersectionObserver && new IntersectionObserver(records=>{
    for (const record of records) {
      if(record.target.isConnected && q(".sk-precac"))q(".sk-precac").hidden=record.isIntersecting || record.boundingClientRect.top>0;
    }
  });
  const observer=new MutationObserver(()=>uskoro());
  function osvjezi(ocjena) {
    const panel=q("#sljedeci");
    if(!panel || !app)return;
    const ctx=app.ctx(ocjena);
    if(ctx.predmet!==prevCase) {prevCase=ctx.predmet; pending=null;}
    const unsaved=uTijeku(ctx);
    targets=unsaved?[unsaved]:plan(ctx);
    const [main,...rest]=targets;
    panel.hidden=!main;
    if(!main)return;
    const shortcut=q(".sk-precac");
    if(shortcut)shortcut.querySelector("span").textContent=main.naslov;
    const block=s=>'<div class="sk-opis"><b>'+esc(s.naslov)+'</b><p>'+esc(s.razlog)+'</p></div>';
    const go=(s,i)=>'<button type="button" class="gumb '+(i?'mali':'puni')+'" data-sk="'+esc(s.id)+'">'+esc(s.akcija)+'</button>';
    const alternatives=rest.length ? '<details class="sk-vise"><summary>Ostali koraci</summary><div>'+
      rest.map((s,i)=>'<div class="sk-stavka"><div><span class="sk-naziv">'+esc(nazivi[s.ekran])+'</span><div>'+esc(s.naslov)+'</div></div>'+go(s,i+1)+'</div>').join("")+'</div></details>':"";
    const html='<div class="sk-red"><div><div class="sk-naziv">Sljedeći korak'+(main.ekran!==ctx.ekran?' · '+esc(nazivi[main.ekran]):'')+'</div>'+
      block(main)+'</div>'+go(main,0)+'</div>'+alternatives+'<p class="tekst" role="status" hidden></p>';
    if(panel._zadnje!==html) {
      const expanded=panel.querySelector("details")?.open;
      const active=panel.contains(document.activeElement), selected=document.activeElement?.dataset.sk;
      panel.innerHTML=html; panel._zadnje=html;
      if(expanded && panel.querySelector("details"))panel.querySelector("details").open=true;
      if(active)([...panel.querySelectorAll("[data-sk]")].find(b=>b.dataset.sk===selected)||panel.querySelector("button")).focus({preventScroll:true});
    }
    const aside=q("#sk-zbroj");
    if(aside) {
      const s=targets.find(s=>s.povijest||s.id==="datum"||s.id==="izvjesce-radova"||s===unsaved);
      aside.hidden=!s;
      if(s)aside.innerHTML='<span>'+esc(s.razlog)+'</span>'+go(s,1);
    }
  }
  function uskoro() {
    clearTimeout(refreshTimer);
    refreshTimer=setTimeout(()=>{
      if(pointerDown)waiting=true;
      else osvjezi();
    },60);
  }
  function prikazi(ocjena) {
    observer.disconnect();
    visibility?.disconnect();
    clearTimeout(refreshTimer);
    const header=q("#sadrzaj header");
    if(!header || q("#dobrodoslica-korak") || q('[data-a="preuzmi-nesacuvano"]'))return;
    header.insertAdjacentHTML("afterend",'<section id="sljedeci" tabindex="-1" aria-label="Sljedeći korak"></section>');
    if(visibility && app.ctx(ocjena).vlastiti) {
      q(".nav").insertAdjacentHTML("beforeend",'<button type="button" class="sk-precac" hidden>↑ Sljedeći korak<span></span></button>');
      visibility.observe(q("#sljedeci"));
    }
    osvjezi(ocjena);
    for(const node of document.querySelectorAll('#profil-prijedlog,[data-ri="preview"],[data-rz-popis],#analiza-izbor,#rl-prijepis,#rl-rad')) {
      observer.observe(node,{childList:true});
    }
    if(!q("#sljedeci").hidden)q(".wrap").insertAdjacentHTML("beforeend",'<button type="button" class="sk-povratak">↑ Što je sljedeće?</button>');
  }
  function prikaziCilj(el) {
    for(let n=el.parentElement;n;n=n.parentElement)if(n.tagName==="DETAILS")n.open=true;
    if(!el.hasAttribute("tabindex") && !el.matches("button, input, select, textarea, a, summary"))el.tabIndex=-1;
    const blok=el.closest("label")||el;
    el.focus({preventScroll:true});
    blok.scrollIntoView({block:blok.offsetHeight>innerHeight*.65?"start":"center",inline:"nearest"});
    anchor?.classList.remove("sk-cilj");
    anchor=blok;
    blok.classList.add("sk-cilj");
    setTimeout(()=>blok.classList.remove("sk-cilj"),3800);
  }
  function idi(s) {
    const el=q(s.cilj);
    if(el?.closest(".radovi-tablica") && !el.getClientRects().length) {
      const filter=q('[data-a="samo-provjera"]');
      if(filter?.checked)filter.click();
    }
    if(!el || el.disabled || el.closest("[hidden]")) {
      const info=q("#sljedeci [role=status]");
      if(info) {
        info.hidden=false;
        info.textContent="Ovaj korak više nije dostupan. Provjerite trenutačni odabir ili otvorite druge korake.";
        prikaziCilj(info);
      }
      return;
    }
    if(s.klik && el.matches('button[data-cb-rad],button[data-ri=score],button[data-dk],button[data-opci-dokaz],button[data-a=uredi-rad]')) {
      el.focus({preventScroll:true});
      el.click();
      return;
    }
    prikaziCilj(el);
  }
  function nakonAdrese() {
    const skok=pending;
    pending=null;
    if(skok && skok.hash===location.hash && skok.predmet===app.ctx().predmet)idi(skok.korak);
  }
  function uvjet(link,ctx) {
    const k=link.dataset.skUvjet, ekran=link.hash.slice(1);
    if(ekran==="opci") {
      const u={nastupno:"nastupno_predavanje",dodatni:"dodatni_uvjeti"};
      return {ekran,cilj:k==="horizontalni"?"#horizontalni":'[data-uvjet="'+CSS.escape(u[k]||k)+'"]'};
    }
    if(ekran==="doprinosi")return {ekran,cilj:'[data-dk=""]'};
    if(k==="bodovi_kumulativno" && ctx.predmet.postupak.sadasnje!=="nema" && ctx.put?.uvjet(k)?.ostvareno_broj==null) {
      if(!M.djelatniIzbor(ctx.predmet.postupak))return odluka("");
      return {ekran,cilj:"#sk-zbroj"};
    }
    if(k==="glavni_autor" && ctx.predmet.postupak.sadasnje!=="nema" &&
       ctx.put?.uvjet("bodovi_kumulativno") && !ima(ctx.predmet.raniji_bodovi.glavni_autor))
      return {ekran,cilj:'[data-a=raniji][data-k=glavni_autor]'};
    return {ekran,cilj:ctx.predmet.radovi.length?"#radovi-popis":"#cb-panel"};
  }
  function povezi(a) {
    app=a;
    // Izlazak iz polja sprema podatak. Ne pomiči poveznicu pod prstom prije klika.
    document.addEventListener("pointerdown",()=>{pointerDown=true;},true);
    function release() {
      pointerDown=false;
      if(waiting) {waiting=false;uskoro();}
    }
    window.addEventListener("pointerup",release,true);
    window.addEventListener("pointercancel",release,true);
    window.addEventListener("blur",release);
    document.addEventListener("input",ev=>{
      if(ev.target.closest("[data-rz], #ev-predaja, .izbor-unos"))uskoro();
    });
    document.addEventListener("change",ev=>{if(!ev.target.closest("dialog"))uskoro();});
    document.addEventListener("click",ev=>{
      if(ev.target.closest(".sk-povratak,.sk-precac"))return prikaziCilj(q("#sljedeci"));
      const button=ev.target.closest("[data-sk]"), link=ev.target.closest("[data-sk-uvjet]");
      if(!button && !link)return;
      if(link && (ev.defaultPrevented || ev.button!==0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey))return;
      const ctx=app.ctx(), current=uTijeku(ctx);
      if(link && !ctx.vlastiti)return;
      if(link)ev.preventDefault();
      const s=link?uvjet(link,ctx):targets.find(k=>k.id===button.dataset.sk);
      if(current) {osvjezi(); idi(current); return;}
      if(!s)return;
      const hash="#"+s.ekran+(s.dopuna?"-"+s.dopuna:"");
      if(ctx.ekran===s.ekran && !s.dopuna)return idi(s);
      if(ctx.ekran===s.ekran && s.dopuna) {
        Z.dopisi.select(s.dopuna);
        app.crtaj(true);
        return idi(s);
      }
      pending={hash,predmet:ctx.predmet,korak:s};
      location.hash=hash;
    });
  }
  Z.sljedeci={plan,povezi,prikazi,nakonAdrese,uskoro};
})(window.ZVANJE);
