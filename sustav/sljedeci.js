/* Vodič je pogled na postojeći predmet. Ne sprema zasebne oznake napretka,
   ne donosi odluke i ne računa bodove. Koraci se obnavljaju iz aktivnog puta. */
(function (Z) {
  "use strict";
  const M=Z.motor;
  const ima=v=>v!=null && String(v).trim()!=="";
  const korak=(ekran,id,naslov,razlog,akcija,cilj,klik=false)=>({ekran,id,naslov,razlog,akcija,cilj,klik});
  const start=(...args)=>korak("pocetak",...args);
  const papers=(...args)=>korak("radovi",...args);
  const odluka=(greska,odabir)=>start("datum",greska?"Provjerite datum odluke":"Kada ste izabrani na sadašnje radno mjesto?",
    (greska?greska+" ":odabir?odabir+". ":"")+"Upišite datum iz odluke o radnom mjestu. Za prvi izbor pod „Sadašnje” odaberite „Bez prethodnog izbora”.",
    "Upišite datum","#izbor-odgovor");

  function pocetak(ctx) {
    const {predmet:p, izmjena, pogreskaDatuma, rucno, bezPuta}=ctx;
    const od=izmjena||p.postupak;
    const izbor=!rucno && od.sadasnje!=="nema" && !M.jeDatum(od.datum_posljednjeg_izbora);
    if(bezPuta) return [postupak(true)];
    if(izbor || pogreskaDatuma)return [odluka(pogreskaDatuma,ctx.odabir)];
    return [];
  }
  function postupak(problem) {
    return start("postupak",problem?"Uskladite sadašnje i ciljno mjesto":"Provjerite postupak i polje",
      problem?"Za ta radna mjesta nema dostupnog postupka. Provjerite i zaposlenje na ustanovi.":"Odaberite radno mjesto i polje za provjeru dostupnih kriterija. Datum posljednjeg izbora određuje rokove.",
      "Provjeri polje i postupak","#pocetak-postupak");
  }
  function radovi({predmet:p,put, rucno}) {
    const steps=[], rows=M.radoviZaVrednovanje(p), rb=p.raniji_bodovi;
    const ranije=!!p.postupak.sadasnje && p.postupak.sadasnje!=="nema", datum=M.djelatniIzbor(p.postupak);
    const zbir=ranije && put?.uvjet("bodovi_kumulativno");
    const hasList=!!p.raniji_radovi.length;
    const group=["a1","a2","a3"].find(k=>!ima(rb[k]));
    const raniji=zbir && datum && hasList && Z.razdoblja.korak(p);
    if(raniji)steps.push({...raniji,ekran:"radovi",cilj:raniji.selector,klik:raniji.id==="raniji-bodovi",povijest:true});
    const pending=rows.filter(r=>r.crosbi?.ceka && !r.ranije_bodovan);
    const draft=Z.crosbi.sljedeci(pending);
    const izvor=pending.some(r=>r.crosbi.izvor) ? "" : " iz CroRIS-a";
    const review=draft && papers("nacrt", (draft.crosbi.nacrt?"Nastavite provjeru rada ":"Pregledajte rad ")+draft.oznaka,
      "Za provjeru"+izvor+" · "+pending.length+". "+(rucno?"Provjerite naslov, autore i godinu.":"Odaberite skupinu i za članak a1 provjerite kvartil. Za bodovanje označite „Ubroji u zbroj” i potvrdite rad.")+" Ako vam podatak nedostaje, spremite nacrt.",
      "Provjeri rad "+draft.oznaka,'#radovi-popis [data-cb-rad="'+CSS.escape(String(draft.oznaka))+'"]',true);
    if(review)steps.unshift({...review,rad:draft.oznaka,naslovRada:draft.crosbi.nacrt?.naslov||draft.naslov||draft.kratki_naslov});
    if(draft?.crosbi.nacrt && pending.length>1) {
      const next=pending.find(r=>!r.crosbi.nacrt) || pending.find(r=>r!==draft);
      steps.push({...papers("drugi-rad","Pregledajte drugi uvezeni rad","Spremljeni nacrt ostaje za provjeru.",
        "Otvori "+next.oznaka,'#radovi-popis [data-cb-rad="'+CSS.escape(String(next.oznaka))+'"]',true),dodatno:true});
    }
    const previous={...papers("izvjesce-radova",pending.length?"Nacrti"+izvor+" · "+pending.length:"Izdvojite već vrednovane radove",
      "Učitajte izvješće iz prošlog izbora da biste izdvojili već vrednovane radove. Ako ga nemate, pregledajte radove jedan po jedan.",
      "Učitaj prethodno izvješće",'#ranije-izvjesce [data-ri="file"]'),povijest:true};
    const prazan=rows.find(r=>r.dodan_u_aplikaciji && !r.crosbi && !r.naslov && !r.skupina &&
      !r.ranije_bodovan && !r.doi && r.kratki_naslov==="Novi rad "+r.oznaka);
    if(prazan)steps.push({...papers("prazan-rad","Nedovršen zapis "+prazan.oznaka,
      "Upišite naslov ili DOI. Ako ste slučajno dodali ovaj zapis, možete ga ukloniti.",
      "Dovrši zapis "+prazan.oznaka,'[data-a="uredi-rad"][data-o="'+CSS.escape(String(prazan.oznaka))+'"]',true),rad:prazan.oznaka});
    if(put) {
      const current=rows.filter(r=>!r.crosbi?.ceka && !r.ranije_bodovan);
      const missing=current.find(r=>r.ubrojen && (!r.skupina||r.kvartil_procjena)) ||
        // Rad za koji je upisano da nije recenziran ne može dobiti skupinu, pa ne traži odluku.
        current.find(r=>!r.skupina && r.vrsta!=="ostalo" && r.status_objave!=="u_postupku" && !r.razlog_iskljucenja && r.recenziran!==false);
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
        "Do ranijih bodova",'[data-a="raniji"][data-k="'+group+'"]'),povijest:true,dodatno:!!raniji || !hasList});
      if(zbir && !group && rb.izracun_iz_popisa && !raniji)steps.push({...papers("procjena","Usporedite procjenu s odlukom",
        "Iznose provjerite prema odluci prije nego ih označite kao dokumentirane.",
        "Provjeri ranije bodove",'[data-a="raniji"][data-k="a1"]'),povijest:true});
      if(zbir && !group && !ima(rb.glavni_autor) && put.uvjet("glavni_autor"))steps.push({...papers("glavni","Provjerite ranije autorstvo",
        "Iz bodova se ne može zaključiti na koliko ste radova bili glavni ili samostalni autor. Provjerite podatak prema ranijem izvješću.",
        "Do broja radova",'[data-a="raniji"][data-k="glavni_autor"]'),povijest:true});
    }
    if(zbir && !hasList && group && datum) {
      if(draft && pending.length===p.radovi.length && !draft.crosbi.nacrt && !["a1","a2","a3"].some(k=>ima(rb[k]))) {
        previous.povijest=false;
        steps.unshift(previous);
      }
      else steps.push(previous);
    }
    if(!hasList && ranije && !steps.includes(previous))steps.push({...previous,dodatno:true});
    return steps;
  }
  function nakonRadova(ctx) {
    const {ubrojeno,ceka,prije,izdvojeno}=ctx.stanjeRadova;
    const naslov=ctx.put?"U radnom zbroju · "+ctx.hrBroj(ubrojeno,"rad","rada","radova"):"Radovi na popisu · "+ctx.predmet.radovi.length;
    const napomena=[ceka && "Za provjeru · "+ceka+". Nacrti ostaju na popisu bez bodova.",
      ctx.put?.uvjet("bodovi_kumulativno") && !ctx.put.bez_prethodnog && ctx.predmet.raniji_bodovi.izracun_iz_popisa &&
        "Raniji bodovi ostaju procjena. Možete ih provjeriti poslije."].filter(Boolean).join(" ") || "Radove možete naknadno dopuniti.";
    const sazetak=[prije && "Ranije vrednovano · "+prije,izdvojeno && "Izvan vrednovanja · "+izdvojeno].filter(Boolean);
    return papers("nastavak",naslov,[...sazetak,napomena].join(". "));
  }
  // Odabir bez izvješća vrijedi samo za otvoreni predmet u ovoj kartici.
  let bezIzvjesca=false;
  function plan(ctx) {
    if(!ctx.vlastiti)return [];
    if(ctx.ekran==="pocetak")return pocetak(ctx);
    if(ctx.ekran!=="radovi" || !ctx.predmet.radovi.length)return [];
    const list=radovi(ctx).filter(s=>!bezIzvjesca || s.id!=="izvjesce-radova");
    return [...list.filter(s=>!s.povijest && !s.dodatno),nakonRadova(ctx),...list.filter(s=>s.povijest || s.dodatno)];
  }
  // Ne napuštaj započeti uvoz ni lokalni obrazac zbog preporuke.
  const q=selector=>document.querySelector(selector);
  function uTijeku(ctx) {
    if(ctx.ekran==="pocetak") {
      if(q('#profil:not([hidden]) [data-profil=prihvati]'))return start("profil-pregled","Pregledajte prijedlog profila",
        "Preuzmite odabrane podatke ili odustanite.","Pregledaj profil","#profil-prijedlog");
      if(q('#profil:not([hidden]) input[type=url]:disabled'))return start("profil-citanje","Dohvat profila je u tijeku",
        "Pričekajte dohvat profila.","Prikaži tijek","#profil-stanje");
      if(q("#profil-rucno:not([hidden]) [aria-invalid=true]"))return start("profil-greska","Provjerite unos",
        "Ispravite podatak ili uklonite neispravnu poveznicu.","Ispravi unos","#profil-rucno [aria-invalid=true]");
    }
    if(ctx.ekran==="radovi") {
      if(q("#rl-rad #rl-sazetak:enabled, #rl-rad #rl-postavi-doi:enabled"))
        return papers("prijepis-rada","Dovršite pregled rada","Dodajte podatke iz rada ili zatvorite pregled.","Nastavi pregled","#rl-rad");
      if(q('[data-ri="preview"] > .stupac'))return papers("pregled-uvoza","Dovršite pregled ranijeg izvješća",
        "Označeni radovi još nisu spremljeni. Pregledajte podudaranja i odaberite što želite zadržati.",
        "Nastavite pregled",q('[data-ri=overview]')?.getClientRects().length?'[data-ri=overview]':'[data-ri=summary]');
      if(q('[data-ri="file"]:disabled'))return papers("citanje","Čitanje izvješća je u tijeku",
        "Pričekajte završetak čitanja kako biste pregledali prijedloge prije spremanja.","Prikaži tijek","[data-ri=status]");
      if(Z.razdoblja.izmijenjeno(ctx.predmet))return papers("datumi","Spremite izmjene razdoblja i popisa",
        "Izmjene još nisu spremljene. Možete ih sačuvati bez prijenosa bodova i nastaviti poslije.",
        "Do spremanja",'[data-rz-gumb="spremi-datume"]');
    }
    if(ctx.ekran==="izvjesce") {
      const tablica=q("#rl-redovi");
      if(tablica && tablica.value!==tablica.defaultValue)return korak("izvjesce","tablica","Spremite izmjene tablice",
        "Spremite tablicu ili odustanite od izmjena.","Do spremanja","#rl-spremi-retke");
      const preview=["#analiza-potvrdi","#analiza-start:disabled","#rl-prijepis > *"].map(q).find(Boolean);
      if(preview)return korak("izvjesce","prijepis","Dovršite pregled isprave",
        "Spremite odabrane podatke ili zatvorite pregled.","Nastavi pregled",
        preview.id==="analiza-start"?"#analiza-rezultat":preview.id==="analiza-potvrdi"?"#analiza-izbor":"#"+preview.parentElement.id);
    }
    if(ctx.ekran==="dopune" && Z.dopisi.nedovrsenaPredaja?.())
      return korak("dopune","predaja","Dovršite zapis o predaji","Uneseni podaci još nisu spremljeni. Zapis spremite samo za već predane isprave.",
        "Do zapisa o predaji","[data-ev=predaj]");
    return null;
  }

  const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  let app, targets=[], pending, anchor, prevCase, prevPath, refreshTimer;
  const observer=new MutationObserver(()=>uskoro());

  // Isti redoslijed i nazivi kao u glavnom izborniku. Kretanje ne potvrđuje podatke.
  function tijek(ctx,unsaved) {
    const bar=q("#tijek");
    if(!bar)return;
    const i=app.koraci.findIndex(([id])=>id===ctx.ekran);
    const next=app.koraci[i+1], back=app.koraci[i-1];
    const apply=ctx.ekran==="pocetak" && ctx.izmjena && !unsaved;
    const label=unsaved?.akcija || (apply ? "Primijeni i nastavi" : next?.[2]);
    const gumb=(tip,text,attr="")=>'<button type="button" class="gumb '+(tip==="dalje"?"puni":"")+'" data-tijek="'+tip+'" '+attr+'>'+text+'</button>';
    const html='<div class="tk-polozaj"><span>Korak '+(i+1)+' od '+app.koraci.length+'</span><b>'+esc(app.koraci[i][1])+'</b></div>'+
      (unsaved?'<span class="tk-opis">'+esc(unsaved.naslov)+'</span>':"")+
      (back && !unsaved?gumb("natrag",'<span aria-hidden="true">←</span> Natrag','aria-label="Natrag · '+esc(back[1])+'"'):"")+
      (label?gumb("dalje",esc(label)+' <span aria-hidden="true">→</span>',apply?'data-a="primijeni-odgovore"'+(ctx.bezPuta?' disabled':""):""):"");
    if(bar._html!==html){
      const fokus=bar.contains(document.activeElement) && document.activeElement.dataset.tijek;
      bar.innerHTML=html; bar._html=html;
      if(fokus)bar.querySelector('[data-tijek="'+fokus+'"]')?.focus({preventScroll:true});
    }
  }
  function osvjezi(ocjena) {
    const panel=q("#sljedeci");
    if(!panel || !app)return;
    const ctx=app.ctx(ocjena);
    // Adresa se može promijeniti prije nego što hashchange zamijeni stari zaslon.
    if(ctx.ekran!==panel.dataset.ekran)return;
    if(ctx.predmet!==prevCase || ctx.put?.oznaka!==prevPath) {
      prevCase=ctx.predmet;
      prevPath=ctx.put?.oznaka;
      pending=null;
      bezIzvjesca=false;
    }
    const unsaved=uTijeku(ctx);
    tijek(ctx,unsaved);
    targets=unsaved?[]:plan(ctx);
    const [main,...rest]=targets;
    panel.hidden=!main || ctx.ekran==="pocetak" && !!q("#profil:not([hidden])");
    const go=s=>'<button type="button" class="gumb" data-sk="'+esc(s.id)+'">'+esc(s.akcija)+'</button>';
    const draft=targets.find(s=>s.id==="nacrt");
    for(const node of document.querySelectorAll(".sk-nastavak")) {
      const tekst=draft?go(draft):"";
      if(node._zadnje!==tekst) { node.innerHTML=tekst; node._zadnje=tekst; }
    }
    panel.dataset.korak=main?.id||"";
    if(panel.hidden)return;
    const alat=(oznaka,tekst)=>'<button type="button" class="sk-veza" '+oznaka+'>'+esc(tekst)+'</button>';
    const drugi=rest.find(s=>s.id==="drugi-rad");
    const raniji=main.id==="nastavak" && rest.find(s=>s.povijest && !s.dodatno);
    const izdvoji=main.id==="nacrt"?alat('data-a="izvan-vrednovanja" data-o="'+esc(main.rad)+'"',"Izdvoji "+main.rad+" iz vrednovanja"):"";
    const ukloni=main.id==="prazan-rad"?alat('data-a="ukloni-rad" data-o="'+esc(main.rad)+'"',"Ukloni zapis "+main.rad):"";
    const alati=izdvoji+ukloni+(main.id==="izvjesce-radova"?alat("data-odgodi","Nastavi bez izvješća"):"")+
      (drugi?alat('data-sk="drugi-rad"',drugi.akcija):"")+
      (ctx.ekran==="radovi"?alat("data-cb-popis","Prikaži moje radove"):"")+
      (raniji?alat('data-sk="'+esc(raniji.id)+'"',raniji.akcija):"");
    const html='<div class="sk-red"><div class="sk-opis"><b>'+esc(main.naslov)+'</b>'+(main.naslovRada?'<p class="sk-naslov-rada">'+esc(main.naslovRada)+'</p>':"")+'<p>'+esc(main.razlog)+'</p></div>'+
      (main.akcija?go(main):"")+'</div>'+(alati?'<div class="sk-alati">'+alati+'</div>':"")+'<p class="tekst" role="status" hidden></p>';
    if(panel._zadnje!==html) {
      panel.innerHTML=html; panel._zadnje=html;
    }
  }
  function uskoro() {
    clearTimeout(refreshTimer);
    refreshTimer=setTimeout(()=>osvjezi(),40);
  }
  function prikazi(ocjena) {
    observer.disconnect();
    clearTimeout(refreshTimer);
    const header=q("#sadrzaj header");
    if(!header || q("#dobrodoslica-korak") || q('[data-a="preuzmi-nesacuvano"]'))return;
    const ekran=app.ctx(ocjena).ekran;
    if(!app.koraci.some(([id])=>id===ekran))return;
    (q("#pocetak-podaci") || header).insertAdjacentHTML("afterend",'<section id="sljedeci" data-ekran="'+esc(ekran)+'" tabindex="-1" aria-label="Upute za unos" hidden></section>');
    q("#sadrzaj").insertAdjacentHTML("beforeend",'<div id="tijek" role="navigation" aria-label="Koraci predmeta"></div>');
    osvjezi(ocjena);
    for(const node of document.querySelectorAll('#profil-prijedlog,#profil-stanje,[data-ri="preview"],[data-rz-popis],#analiza-izbor,#analiza-rezultat,#rl-prijepis,#rl-rad,#ev-predaja')) {
      observer.observe(node,{childList:true,subtree:node.id==="rl-rad",attributeFilter:["disabled"]});
    }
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
  function prikaziKorak() {
    const el=q("#sljedeci");
    if(!el || el.hidden)return;
    el.focus({preventScroll:true});
    el.scrollIntoView({block:"start"});
  }
  function nakonSpremanja(poruka) {
    const nastavak=poruka.closest("#radovi-ranije")?.querySelector(".sk-nastavak");
    if(nastavak)poruka.after(nastavak);
    poruka.scrollIntoView({block:"center"});
  }
  function idi(s) {
    const el=q(s.cilj);
    const grupa=el?.closest("[data-opci-odjeljak]");
    if(grupa){
      const izbor=q("#opci-odabir");
      izbor.value=grupa.dataset.opciOdjeljak;
      izbor.dispatchEvent(new Event("change",{bubbles:true}));
    }
    if (el?.closest("[data-kod][hidden]")) el.dispatchEvent(new Event("otkrij-kriterij",{bubbles:true}));
    if (el?.closest("[data-popis][hidden]")) el.dispatchEvent(new Event("otkrij-rad",{bubbles:true}));
    for(let n=el?.parentElement;n;n=n.parentElement)if(n.tagName==="DETAILS")n.open=true;
    if(!el || el.disabled || el.closest("[hidden]")) {
      const info=q("#sljedeci [role=status]");
      if(info) {
        info.hidden=false;
        info.textContent="Ovaj korak više nije dostupan. Provjerite trenutačni odabir.";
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
    if(s.id==="izvjesce-radova" && el.matches('input[type="file"]'))el.click();
  }
  function nakonAdrese() {
    const skok=pending;
    pending=null;
    if(skok && skok.hash===location.hash && skok.predmet===app.ctx().predmet)idi(skok.korak);
  }
  function uvjet(link,ctx) {
    const k=link.dataset.skUvjet, ekran=link.hash.slice(1);
    if(k==="nacrt")return radovi(ctx).find(s=>s.id==="nacrt");
    if(ekran==="opci") {
      if(k==="nastava"&&Z.nastava.cekaCitanje(ctx.predmet,ctx.put?.uvjet(k)))return {ekran,cilj:'[data-nt="izracun"]'};
      const u={nastupno:"nastupno_predavanje",dodatni:"dodatni_uvjeti"};
      return {ekran,cilj:k==="horizontalni"?"#horizontalni":'[data-uvjet="'+CSS.escape(u[k]||k)+'"]'};
    }
    if(ekran==="doprinosi")return {ekran,cilj:"#dk-trazi"};
    if(k==="bodovi_kumulativno" && ctx.predmet.postupak.sadasnje!=="nema" && ctx.put?.uvjet(k)?.ostvareno_broj==null) {
      if(!M.djelatniIzbor(ctx.predmet.postupak))return odluka("");
      return {ekran,cilj:"#radovi-ranije > summary"};
    }
    if(k==="glavni_autor" && ctx.predmet.postupak.sadasnje!=="nema" &&
       ctx.put?.uvjet("bodovi_kumulativno") && !ima(ctx.predmet.raniji_bodovi.glavni_autor))
      return {ekran,cilj:'[data-a=raniji][data-k=glavni_autor]'};
    return {ekran,cilj:ctx.predmet.radovi.length?"#radovi-popis":"#cb-panel"};
  }
  function povezi(a) {
    app=a;
    document.addEventListener("input",ev=>{
      if(ev.target.closest("[data-rz], #ev-predaja, .izbor-unos, #rl-redovi"))uskoro();
    });
    document.addEventListener("change",ev=>{
      if(!ev.target.closest("dialog"))uskoro();
    });
    // Promjena vrijednosti pri izlasku iz polja može ponovno nacrtati zaslon prije klika.
    document.addEventListener("mousedown",ev=>{
      if(ev.button===0 && ev.target.closest("#tijek button"))ev.preventDefault();
    });
    document.addEventListener("click",ev=>{
      const gumb=ev.target.closest("[data-tijek]");
      const odgodi=ev.target.closest("[data-odgodi]");
      const button=ev.target.closest("[data-sk]"), link=ev.target.closest("[data-sk-uvjet]");
      const skok=ev.target.closest('a[href^="#"]');
      if(!button && !skok && !odgodi && !gumb)return;
      if(skok && (ev.defaultPrevented || ev.button!==0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey))return;
      if(skok && !q("#tijek"))return;
      if(gumb)document.activeElement?.blur();
      const ctx=app.ctx();
      // Skok na drugi dio istog izvješća zadržava otvorene obrasce.
      if(skok && ctx.ekran==="izvjesce" && /^#izvjesce-(isprave|formulacije|tekst|izvoz|podaci|pregled)$/.test(skok.hash))return;
      if(link && !ctx.vlastiti)return;
      const current=uTijeku(ctx);
      if(current) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        osvjezi();
        idi(current);
        return;
      }
      if(skok && !link)return;
      if(link)ev.preventDefault();
      if(gumb) {
        if(gumb.dataset.a==="primijeni-odgovore")return;
        if(ctx.ekran==="pocetak" && ctx.izmjena) {osvjezi();return;}
        const i=app.koraci.findIndex(([id])=>id===ctx.ekran);
        const next=app.koraci[i+(gumb.dataset.tijek==="dalje"?1:-1)];
        if(next)location.hash="#"+next[0];
        return;
      }
      if(odgodi) {
        bezIzvjesca=true;
        osvjezi();
        prikaziKorak();
        return;
      }
      const s=link?uvjet(link,ctx):targets.find(k=>k.id===button.dataset.sk);
      if(!s)return;
      if(ctx.ekran===s.ekran)return idi(s);
      const hash="#"+s.ekran;
      pending={hash,predmet:ctx.predmet,korak:s};
      location.hash=hash;
    },true);
  }
  Z.sljedeci={plan,povezi,prikazi,nakonAdrese,uskoro,prikaziKorak,nakonSpremanja};
})(window.ZVANJE);
