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
  const odluka=(greska,odabir)=>start("datum",greska?"Provjerite datum odluke":"Kada ste izabrani na sadašnje radno mjesto?",
    (greska?greska+" ":odabir?odabir+". ":"")+"Upišite datum iz odluke o radnom mjestu. Za prvi izbor pod „Sadašnje” odaberite „Bez prethodnog izbora”.",
    "Upišite datum","#izbor-odgovor");

  function pocetak(ctx) {
    const {predmet:p, izmjena, pogreskaDatuma, rucno, bezPuta}=ctx;
    const od=izmjena||p.postupak, osoba=p.pristupnik;
    const izbor=!rucno && od.sadasnje!=="nema" && !M.jeDatum(od.datum_posljednjeg_izbora);
    if(izmjena) {
      if(bezPuta) return [postupak(true)];
      if(pogreskaDatuma || izbor)return [odluka(pogreskaDatuma,ctx.odabir),postupak(false)];
      return [start("primijeni","Spremite odabrani postupak",(ctx.odabir?ctx.odabir+". ":"")+"Ako odabir odgovara vašem postupku, odaberite „Primijeni na predmet”.",
        "Do spremanja",'[data-a="primijeni-odgovore"]'),postupak(false)];
    }
    const result=[];
    const ime=!ima(osoba.ime)||osoba.ime==="Ime i prezime";
    if(ime && !ima(osoba.ustanova))result.push(start("profil","Unesite svoje podatke",
      "Upišite ih ručno ili ih preuzmite s javne stranice.",
      "Odaberi način unosa",".profil-izbor button"));
    else if(ime || !ima(osoba.ustanova))result.push(start("osoba",ime?"Upišite ime i prezime":"Dopunite naziv ustanove",
      "Provjerite svoje podatke i naziv ustanove koja provodi izbor.",ime?"Upišite ime":"Upišite ustanovu",
      '[data-a="pristupnik"][data-k="'+(ime?"ime":"ustanova")+'"]'));
    if(ctx.ocjena.nadjeno.nepotpun)result.push(postupak(false));
    else if(bezPuta)result.push(postupak(true));
    else if(izbor || pogreskaDatuma)result.push(odluka(pogreskaDatuma,ctx.odabir));
    return result;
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
    const add=papers("doi","Dodajte rad poveznicom ili datotekom","DOI, poveznica ili PDF mogu popuniti bibliografske podatke. Pregledajte ih prije spremanja.",
      "Dodajte pojedini rad","#ru-url");
    const cro=Z.crosbi.osoba(p.pristupnik.croris);
    if(!p.radovi.length)steps.push(papers("uvoz",cro?"Preuzmite radove iz CroRIS-a":"Dodajte radove",
      cro?"Poveznica je spremljena. U Radovima odaberite „Dohvati radove” pa provjerite popis.":"Radove možete dodati ručno, iz datoteke ili s CroRIS profila.",
      "Otvori radove",cro?"#cb-pokreni":"#cb-profil"),add);
    if(raniji)steps.push({...raniji,ekran:"radovi",cilj:raniji.selector,klik:raniji.id==="raniji-bodovi",povijest:true});
    const pending=rows.filter(r=>r.crosbi?.ceka && !r.ranije_bodovan);
    const draft=Z.crosbi.sljedeci(pending);
    const review=draft && papers("nacrt", (draft.crosbi.nacrt?"Nastavite provjeru rada ":"Pregledajte rad ")+draft.oznaka,
      "Za provjeru iz CroRIS-a · "+pending.length+". "+(rucno?"Provjerite naslov, autore i godinu.":"Provjerite podatke i skupinu rada. Za bodovanje označite „Ubroji u zbroj” i potvrdite rad.")+" Ako vam nešto nedostaje, spremite nacrt.",
      "Provjeri rad "+draft.oznaka,'#radovi-popis [data-cb-rad="'+CSS.escape(String(draft.oznaka))+'"]',true);
    if(review)steps.unshift(review);
    if(draft?.crosbi.nacrt && pending.length>1) {
      const next=pending.find(r=>!r.crosbi.nacrt) || pending.find(r=>r!==draft);
      steps.push({...papers("drugi-rad","Pregledajte drugi rad iz CroRIS-a","Spremljeni nacrt ostaje za provjeru.",
        "Otvori "+next.oznaka,'#radovi-popis [data-cb-rad="'+CSS.escape(String(next.oznaka))+'"]',true),dodatno:true});
    }
    const previous={...papers("izvjesce-radova",pending.length?"Nacrti iz CroRIS-a · "+pending.length:"Izdvojite već vrednovane radove",
      "Učitajte izvješće iz prošlog izbora da biste izdvojili već vrednovane radove. Ako ga nemate, pregledajte radove jedan po jedan.",
      "Učitaj prethodno izvješće",'#ranije-izvjesce [data-ri="file"]'),povijest:true};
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
    if(p.radovi.length)steps.push({...add,dodatno:true});
    return steps;
  }
  function nakonRadova(ctx,onward) {
    const ekran=onward[0]?.ekran || (ctx.rucno?"izvjesce":"pregled");
    const kamo={doprinosi:"na doprinose",opci:"na nastavu i opće uvjete",dopune:"na dopune",izvjesce:"na izvješće",pregled:"na pregled"};
    const {ubrojeno,ceka,prije,izdvojeno}=ctx.stanjeRadova;
    const naslov=ctx.put?"U radnom zbroju · "+ctx.hrBroj(ubrojeno,"rad","rada","radova"):"Radovi na popisu · "+ctx.predmet.radovi.length;
    const napomena=[ceka && "Za provjeru · "+ceka+". Nacrti ostaju na popisu bez bodova.",
      ctx.put?.uvjet("bodovi_kumulativno") && !ctx.put.bez_prethodnog && ctx.predmet.raniji_bodovi.izracun_iz_popisa &&
        "Raniji bodovi ostaju procjena. Možete ih provjeriti poslije."].filter(Boolean).join(" ") || "Radove možete naknadno dopuniti.";
    const sazetak=[prije && "Ranije vrednovano · "+prije,izdvojeno && "Izvan vrednovanja · "+izdvojeno].filter(Boolean);
    return korak(ekran,"nastavak",naslov,[...sazetak,napomena].join(". "),"Nastavi "+kamo[ekran],"#naslov");
  }
  // Odgoda mijenja samo redoslijed u otvorenoj kartici. Ne zapisuje se u predmet.
  const kljuc=s=>s.id+"|"+s.cilj;
  const odgode=new Set();
  const odgodeno=s=>odgode.has(kljuc(s));
  function plan(ctx) {
    const {ekran, vlastiti, put, rucno}=ctx;
    if(!vlastiti) return [];
    const setup=pocetak(ctx);
    if(ctx.izmjena || ctx.bezPuta)return setup;
    const list=radovi(ctx), other=Z.vodicUvjeti(ctx);
    const sections={radovi:list,doprinosi:other.doprinosi,opci:other.opci,dopune:other.dopune,izvjesce:other.izvjesce};
    const exportStep=other.izvjesce.find(s=>s.id==="izvjesce-izvoz");
    // Na svakom zaslonu najprije njegov posao. Drugdje samo prvi korak po području.
    const order=rucno?["radovi","dopune","izvjesce"]:["radovi","doprinosi","opci","dopune","izvjesce"];
    const current=order.indexOf(ekran);
    const first=key=>sections[key].find(s=>!s.dodatno && !odgodeno(s) && !(s.povijest && ctx.predmet.radovi.length));
    const onward=order.slice(current+1).map(first).filter(Boolean);
    let local=sections[ekran]||[];
    if(ekran==="radovi" && ctx.predmet.radovi.length) {
      // Usporedba s odlukom može pričekati. Provjeru nacrta ponudimo prije nastavka.
      local=[...list.filter(s=>!s.povijest),nakonRadova(ctx,onward),...list.filter(s=>s.povijest)];
    }
    const date=setup.find(s=>s.id==="datum");
    const priority=ekran==="radovi" && date && put?[date]:[];
    if(ekran==="pocetak" && !date && Z.crosbi.osoba(ctx.predmet.pristupnik.croris))
      priority.push(...list.filter(s=>s.id==="uvoz"));
    const overview=korak("pregled","pregled","Provjerite što još nedostaje",
      "Pregled razlikuje otvorene uvjete, radnu procjenu i dokumentirane rezultate za vaš postupak.",
      "Pregledajte uvjete","#nedostaje");
    const sve=[...setup,...Object.values(sections).flat()];
    const options=[...priority,...local.filter(s=>!s.dodatno),
      ...(put && ekran==="dopune"?[overview]:[]),
      ...(current<0?setup:[]),...onward,exportStep,...local.filter(s=>s.dodatno),...setup,
      ...order.slice(0,Math.max(0,current)).map(first).filter(Boolean),
      ...(put && ekran!=="pregled"?[overview]:[]),...(ekran==="pocetak"?[postupak(false)]:[]),
      ...sve.filter(odgodeno)];
    const seen=new Set();
    return options.filter(s=>{
      if(!s || seen.has(s.id) || (s.id==="izvjesce-naslovnica" && ekran!=="izvjesce"))return false;
      if((ekran==="pocetak" || (ekran==="pregled" && rucno)) && s.ekran==="izvjesce")return false;
      seen.add(s.id);
      return true;
    }).sort((a,b)=>Number(odgodeno(a))-Number(odgodeno(b)));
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
        "Do spremanja",'[data-rz-gumb="spremi-datume"]');
    }
    const preview=["#analiza-izbor","#rl-prijepis","#rl-rad"].find(s=>q(s)?.childElementCount);
    if(preview)return korak("izvjesce","prijepis","Nastavite pregled isprave",
      "Pregled je još otvoren. Provjerite što želite prenijeti prije odlaska s ovog zaslona.","Nastavite pregled",preview);
    if(q("#ev-predaja") && [...document.querySelectorAll("#ev-predaja input")].some(el=>el.type==="checkbox"?el.checked:el.value!==el.defaultValue))
      return korak("dopune","predaja","Dovršite zapis o predaji","Uneseni podaci još nisu spremljeni. Zapis spremite samo za već predane isprave.",
        "Do zapisa o predaji","[data-ev=predaj]");
    return null;
  }

  const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  let app, targets=[], pending, anchor, prevCase, prevPath, refreshTimer, pointerDown=false, waiting=false;
  const visibility=window.IntersectionObserver && new IntersectionObserver(records=>{
    for (const record of records) {
      if(record.target.isConnected && q(".sk-precac"))q(".sk-precac").hidden=record.target.hidden || record.isIntersecting || record.boundingClientRect.top>0;
    }
  });
  const observer=new MutationObserver(()=>uskoro());
  function osvjezi(ocjena) {
    const panel=q("#sljedeci");
    if(!panel || !app)return;
    const ctx=app.ctx(ocjena);
    if(ctx.predmet!==prevCase || ctx.put?.oznaka!==prevPath) {
      prevCase=ctx.predmet;
      prevPath=ctx.put?.oznaka;
      pending=null;
      odgode.clear();
    }
    const unsaved=uTijeku(ctx);
    targets=unsaved?[unsaved]:plan(ctx);
    if(ctx.vlastiti && ctx.ekran==="izvjesce" && !unsaved && !ctx.izmjena && q("#izvjesce-poruka[data-word]")) {
      const treba=ctx.put?.uvjeti.some(u=>u.stanje==="otvoreno" || u.stanje==="za_potvrdu");
      const kor=treba?korak("pregled","nakon-izvoza","Otvorite nacrt u Wordu",
        "Usporedite sadržaj s ispravama. Pregled pokazuje što još čeka provjeru. Nakon dopune izradite novi nacrt.",
        "Provjeri otvorene uvjete","#nedostaje"):
        korak("izvjesce","nakon-izvoza","Otvorite nacrt u Wordu",
          "Provjerite tekst i priloge. Za nastavak rada na drugom uređaju možete zasebno sačuvati ZIP s predmetom i ispravama.",
          "Do sigurnosne kopije",'[data-a="paket-izvjesca"]');
      targets=[kor,...targets.filter(s=>!treba || s.id!=="pregled")];
    }
    const [main,...rest]=targets;
    // Unos i provjera prijedloga već su otvoreni pred korisnikom.
    panel.hidden=!main || ctx.ekran==="pocetak" && (q("#profil:not([hidden]), #profil-rucno [aria-invalid=true]") || ["profil","osoba"].includes(main.id))
      || ctx.ekran==="radovi" && main.id==="uvoz";
    if(q(".sk-povratak"))q(".sk-povratak").hidden=panel.hidden;
    if(panel.hidden) {
      if(q(".sk-precac"))q(".sk-precac").hidden=true;
      return;
    }
    const shortcut=q(".sk-precac");
    if(shortcut)shortcut.querySelector("span").textContent=main.naslov;
    const block=s=>'<div class="sk-opis"><b>'+esc(s.naslov)+'</b><p>'+esc(s.razlog)+'</p></div>';
    const go=(s,i)=>'<button type="button" class="gumb '+(i?'mali':'puni')+'" data-sk="'+esc(s.id)+'">'+esc(s.akcija)+'</button>';
    const kasnije=rest.filter(odgodeno);
    const nastavak=ctx.ekran==="radovi" && ["izvan","skupina","ukljuci"].includes(main.id) && rest.find(s=>s.id==="nastavak");
    const odgodi=!nastavak && !unsaved && !ctx.izmjena && !ctx.bezPuta && !["primijeni","izvjesce-izvoz","nakon-izvoza","nastavak"].includes(main.id)
      && rest.some(s=>!s.dodatno && !odgodeno(s));
    const preskoci={"izvjesce-radova":"Nastavi bez izvješća",nacrt:"Provjeru radova ostavi za poslije"};
    const drugi=main.id==="datum"||main.id==="primijeni"?"postupak":main.id==="nacrt"?"drugi-rad":"";
    const popis=ctx.ekran==="radovi" && ctx.predmet.radovi.length && !unsaved;
    const raniji=main.id==="nastavak" && rest.find(s=>s.povijest && !s.dodatno && !odgodeno(s));
    const brzi=rest.filter(s=>s.id===drugi || s===raniji || s===nastavak || (!popis && s.id==="izvjesce-izvoz" && main.ekran!=="pocetak" && main.id!=="izvjesce-naslovnica"));
    const alat=(oznaka,tekst)=>'<button type="button" class="sk-veza" '+oznaka+'>'+esc(tekst)+'</button>';
    const alati=(odgodi?alat('data-odgodi="'+esc(main.id)+'"',preskoci[main.id]||"Ostavi za poslije"):"")+
      (popis?alat("data-cb-popis","Prikaži moje radove"):"")+
      brzi.map(s=>alat('data-sk="'+esc(s.id)+'"',s.id==="izvjesce-izvoz"?"Do nacrta":s.akcija)).join("");
    const ostalo=rest.filter(s=>!brzi.includes(s));
    const alternatives=ostalo.length ? '<details class="sk-vise"><summary>Ostali koraci'+(kasnije.length?" · za poslije "+kasnije.length:"")+'</summary><div>'+
      (kasnije.length?'<p class="tekst">Odgođeni koraci ostaju otvoreni. Vratite im se ovdje ili osvježite stranicu za izvorni redoslijed.</p>':"")+
      ostalo.map((s,i)=>'<div class="sk-stavka"><div><span class="sk-naziv">'+esc(nazivi[s.ekran])+(odgodeno(s)?" · za poslije":"")+'</span><div>'+esc(s.naslov)+'</div></div>'+go(s,i+1)+'</div>').join("")+'</div></details>':"";
    const html='<div class="sk-red"><div><div class="sk-naziv">Sljedeći korak'+(main.ekran!==ctx.ekran?' · '+esc(nazivi[main.ekran]):'')+'</div>'+
      block(main)+'</div>'+go(main,0)+'</div>'+(alati||alternatives?'<div class="sk-alati">'+alati+alternatives+'</div>':"")+'<p class="tekst" role="status" hidden></p>';
    if(panel._zadnje!==html) {
      const expanded=panel.querySelector("details")?.open;
      const active=panel.contains(document.activeElement), selected=document.activeElement?.dataset.sk;
      panel.innerHTML=html; panel._zadnje=html;
      if(expanded && panel.querySelector("details"))panel.querySelector("details").open=true;
      if(active)([...panel.querySelectorAll("[data-sk]")].find(b=>b.dataset.sk===selected && b.getClientRects().length)||panel.querySelector("button")).focus({preventScroll:true});
    }
    const aside=q("#sk-zbroj");
    if(aside) {
      const s=targets.find(s=>s!==main && !odgodeno(s) && (s.povijest || s.id==="datum") && s!==raniji);
      aside.hidden=!s || !!popis;
      if(s)aside.innerHTML='<span>'+esc(s.razlog)+'</span>'+go(s,1);
    }
    const dalje=popis && targets.find(s=>s.id==="nastavak");
    const iduci=dalje && (targets.find(s=>s.id==="nacrt" && !odgodeno(s)) || dalje);
    const tekst=iduci?'<span>'+esc(iduci===dalje?"Nastavak ne mijenja bodove.":iduci.naslov)+'</span>'+go(iduci,0):"";
    for(const node of document.querySelectorAll(".sk-nastavak")) {
      if(node._zadnje!==tekst) { node.innerHTML=tekst; node._zadnje=tekst; }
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
    (q("#pocetak-podaci") || q(".moji-radovi") || q(".napredovanje") || header).insertAdjacentHTML("afterend",'<section id="sljedeci" tabindex="-1" aria-label="Sljedeći korak"></section>');
    if(visibility && app.ctx(ocjena).vlastiti) {
      q(".nav").insertAdjacentHTML("beforeend",'<button type="button" class="sk-precac" hidden>↑ Sljedeći korak<span></span></button>');
      visibility.observe(q("#sljedeci"));
    }
    osvjezi(ocjena);
    for(const node of document.querySelectorAll('[data-ri="preview"],[data-rz-popis],#analiza-izbor,#rl-prijepis,#rl-rad')) {
      observer.observe(node,{childList:true});
    }
    q(".wrap").insertAdjacentHTML("beforeend",'<button type="button" class="sk-povratak"'+(q("#sljedeci").hidden?" hidden":"")+'>↑ Što je sljedeće?</button>');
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
    if (el?.closest("[data-popis][hidden]")) el.dispatchEvent(new Event("otkrij-rad",{bubbles:true}));
    for(let n=el?.parentElement;n;n=n.parentElement)if(n.tagName==="DETAILS")n.open=true;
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
    if(s.id==="nastavak") {
      el.focus({preventScroll:true});
      window.scrollTo(0,0);
      return;
    }
    prikaziCilj(el);
    if(s.id==="izvjesce-radova" && el.matches('input[type="file"]'))el.click();
    if(s.id==="izvjesce-izvoz") {
      const izvoz=q("#izvjesce-izvoz");
      if(izvoz && el.getBoundingClientRect().bottom-izvoz.getBoundingClientRect().top<innerHeight-90)
        izvoz.scrollIntoView({block:"start"});
    }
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
      const u={nastupno:"nastupno_predavanje",dodatni:"dodatni_uvjeti"};
      return {ekran,cilj:k==="horizontalni"?"#horizontalni":'[data-uvjet="'+CSS.escape(u[k]||k)+'"]'};
    }
    if(ekran==="doprinosi")return {ekran,cilj:'[data-dk=""]'};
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
    document.addEventListener("change",ev=>{
      if(ev.target.closest("dialog"))return;
      q("#izvjesce-poruka[data-word]")?.removeAttribute("data-word");
      uskoro();
    });
    document.addEventListener("click",ev=>{
      if(ev.target.closest(".sk-povratak,.sk-precac"))return prikaziKorak();
      const odgodi=ev.target.closest("[data-odgodi]");
      const button=ev.target.closest("[data-sk]"), link=ev.target.closest("[data-sk-uvjet]");
      if(!button && !link && !odgodi)return;
      if(link && (ev.defaultPrevented || ev.button!==0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey))return;
      const ctx=app.ctx(), current=uTijeku(ctx);
      if(link && !ctx.vlastiti)return;
      if(link)ev.preventDefault();
      if(current) {osvjezi(); idi(current); return;}
      if(odgodi) {
        const s=targets[0];
        if(!s || s.id!==odgodi.dataset.odgodi || ctx.izmjena || ctx.bezPuta)return osvjezi();
        odgode.add(kljuc(s));
        osvjezi();
        const panel=q("#sljedeci");
        panel.querySelector("details")?.removeAttribute("open");
        prikaziKorak();
        return;
      }
      const s=link?uvjet(link,ctx):targets.find(k=>k.id===button.dataset.sk);
      if(!s)return;
      if(button && odgode.delete(kljuc(s)))osvjezi();
      if(button)q("#sljedeci details")?.removeAttribute("open");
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
  Z.sljedeci={plan,povezi,prikazi,nakonAdrese,uskoro,prikaziKorak,nakonSpremanja};
})(window.ZVANJE);
