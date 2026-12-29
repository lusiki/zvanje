/* Uvoz s javnog popisa osobe. Katalog nije potvrda recenzije ili bodova. */
(function(Z){
  "use strict";
  const U=Z.uvoz;
  function osoba(value) {
    const s=String(value||"").trim();
    const m=s.match(/^(?:https?:\/\/(?:www\.)?croris\.hr\/(?:osobe\/(?:profil\/)?|profile\/|crosbi\/searchByContext\/2\/))?(\d{1,15})\/?(?:[?#].*)?$/i);
    return m && +m[1]>0 && +m[1]<=2147483647 ? +m[1]:null;
  }
  const norm=s=>String(s||"").normalize("NFD").toLowerCase().replace(/đ/g,"d")
    .replace(/[\u0300-\u036f]/g,"").replace(/[^\p{L}\d]+/gu," ").trim();
  const join=(xs,sep=", ")=>xs.filter(Boolean).join(sep);
  function poveznice(xs) {
    const links=[];
    for (const url of Array.isArray(xs)?xs:[]) {
      if (typeof url!=="string" || !/^https:\/\//i.test(url)) continue;
      try { links.push(Z.veze.adresa(url)); } catch { continue; }
      if(links.length===5)break;
    }
    return links;
  }
  function autori(s) {
    return String(s||"").split(/\s*;\s*/).map(v=>{
      const a=v.split(/\s*,\s*/);
      return (a.length===2?a.reverse().join(" "):v).trim();
    }).filter(Boolean);
  }
  function prijedlog(d) {
    const imena=autori(d.autori);
    const vrsta=norm(d.vrsta), tip=norm(d.tip), stanje=norm(d.status);
    const zbornik=vrsta.includes("zbornik");
    const kategorija=/knjizi/.test(vrsta)?"poglavlje":/^knjiga/.test(vrsta)?"knjiga":
      /radni materijal|working paper/.test(tip)?"radni_rad":
      (/casopis/.test(vrsta) || zbornik && !/^sazetak/.test(tip))?"clanak":"ostalo";
    const status=stanje==="objavljeno"?"objavljen":stanje.startsWith("prihvacen")?"prihvacen":
      stanje==="neobjavljeno"?"u_postupku":null;
    const publikacija=d.casopis || d.nadredenaPublikacija || d.skup || (kategorija==="knjiga"?d.izdavac:"") || "";
    const stranice=(d.stranice||join([d.pocetnaStranica,d.zavrsnaStranica],"–")).replace(/^str\.\s*/i,"");
    const god=Number(d.godina), godina=god>=1900 && god<=2100 && Number.isInteger(god)?god:null;
    const broj=join([d.volumen,d.svescic && "("+d.svescic+")",godina]," ");
    const izdanje=join([publikacija,broj,stranice && "str. "+stranice]);
    const vrsta_rada=join([d.vrsta,d.tip]," · ");
    const indeksi=join(d.indeksi||[]);
    const izvor="https://www.croris.hr/crosbi/publikacija/resolve/croris/"+d.id;
    const links=poveznice(d.poveznice), url=links[0] || izvor;
    const uloga=join(d.uloge||[]);
    const autor=(d.uloge||[]).some(v=>/^(?:autor|autorica|koautor|suautor)$/i.test(v));
    const opis=join([vrsta_rada,d.status,indeksi && "Baze prema zapisu: "+indeksi,uloga && "Uloga: "+uloga]," · ");
    return {naslov:d.naslov,autori:imena,broj_autora:imena.length||null,godina,casopis:publikacija,
      izdanje,vrsta:kategorija,zbornik,status_objave:status,doi:U.doi(d.doi)||null,url,
      samostalni:autor && imena.length===1,recenziran:null,ranije_bodovan:null,
      sazetak:d.sazetak||"",svezak_kljuc:(zbornik||kategorija==="poglavlje")?d.isbn||"":"",
      prikaz:{vrsta_rada,issn:join([d.issn,d.eissn]," / "),isbn:d.isbn||"",izdavac:d.izdavac||"",
        stranice,broj_godina:broj,dokaz:"CroRIS · CROSBI "+d.id+" · "+izvor},
      crosbi:{id:d.id,ceka:true,autor,opis,indeksi,uloga,status:d.status||"",skup:d.skup||"",
        poveznice:links,discipline:join(d.discipline||[]),
        mjesto:d.mjesto||"",kljucne:d.kljucne||"",jezik_naslova:d.jezikNaslova||""}};
  }
  function postojeci(r,radovi) {
    return radovi.find(x=>r.crosbi?.id && (x.crosbi?.id===r.crosbi.id ||
      x.url==="https://www.croris.hr/crosbi/publikacija/resolve/croris/"+r.crosbi.id)) || U.duplikat(r,radovi);
  }
  const cekaProvjeru=r=>r.crosbi?.ceka && !r.ranije_bodovan && !r.izvan_vrednovanja;
  const sljedeci=rows=>rows.find(r=>cekaProvjeru(r) && r.crosbi.nacrt)||rows.find(cekaProvjeru);
  const api=Z.crosbi={osoba,prijedlog,postojeci,sljedeci};
  if(typeof document==="undefined")return;
  const e=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  api.izvori=r=>{
    const v=r.crosbi;
    if(!Number.isSafeInteger(v?.id) || v.id<=0)return "";
    const izvor="https://www.croris.hr/crosbi/publikacija/resolve/croris/"+v.id;
    const links=[izvor,...poveznice(v.poveznice)];
    return '<div class="cb-izvori">'+links.map((url,i)=>'<a target="_blank" rel="noopener noreferrer" href="'+e(url)+'">'+
      e(i?new URL(url).hostname:"CroRIS · "+v.id)+'</a>').join("")+'</div>'+
      '<details class="ru-detalji"><summary>Dodatni podaci iz CroRIS-a</summary>'+
      [join([r.prikaz?.issn && "ISSN "+r.prikaz.issn,r.prikaz?.isbn && "ISBN "+r.prikaz.isbn]),
       join([r.prikaz?.izdavac,v.mjesto,v.skup]),v.discipline,v.kljucne && "Ključne riječi · "+v.kljucne,
       v.jezik_naslova && "Jezik izvornog naslova · "+v.jezik_naslova].filter(Boolean).map(s=>"<p>"+e(s)+"</p>").join("")+'</details>';
  };
  const potvrda=(r,naziv="Provjeri rad")=>cekaProvjeru(r)?'<button type="button" class="gumb mali cb-potvrdi" data-cb-rad="'+e(r.oznaka)+'">'+e(naziv)+'</button>':"";
  let ctx, poruka="";
  api.povezi=c=>{ctx=c;};
  api.potvrda=potvrda;
  api.panel=p=>{
    if(!p.vlastiti) return "";
    const link=p.pristupnik.croris||"", pending=p.radovi.filter(cekaProvjeru);
    const broj=osoba(link), prvi=sljedeci(pending);
    const earlier=p.radovi.filter(r=>r.ranije_bodovan && !r.izvan_vrednovanja).length;
    const ishod=poruka;
    poruka="";
    const naStranici=Z.veze.stranicaProjekta() && document.documentElement.dataset.veze===undefined;
    const unos='<label class="polje">'+(broj?'Drugi profil za ovaj dohvat':'Poveznica na vaš CroRIS profil ili ID osobe')+
      '<input id="cb-profil" type="text" autocomplete="off" maxlength="2048" placeholder="Zalijepite poveznicu ili upišite broj" value="'+e(link)+'"></label>';
    const postavke=(broj?unos:"")+(naStranici?'<label class="kvacica"><input type="checkbox" id="cb-lokalno"'+
      (Z.veze.koristiLokalni()?' checked':'')+'>Koristi čitač pokrenut na ovom računalu</label>':"");
    return '<section class="cb-panel stupac g12" id="cb-panel" aria-label="Uvoz radova iz CroRIS-a">'+
      (p.radovi.length?'<details id="cb-dodatno" class="ru-detalji"><summary>Uvezi još radova iz CroRIS-a</summary>':"")+
      '<div class="stupac g12">'+
      (broj?'<div class="cb-red"><div><h2>Radovi iz CroRIS-a</h2><p class="tekst">Spremljen je <a target="_blank" rel="noopener noreferrer" href="https://www.croris.hr/osobe/profil/'+broj+'">CroRIS profil '+broj+'</a>.</p></div>':
        '<h2>Radovi iz CroRIS-a</h2><div class="ru-traka">'+unos)+
      '<button type="button" id="cb-pokreni" class="gumb puni">Dohvati radove</button></div>'+
      '<div class="cb-red"><p class="sitno">'+(naStranici?
        '<a class="cb-mrezni" href="'+Z.veze.javniCitac+'/" target="_blank" rel="noopener noreferrer">Mrežni čitač Zvanja</a><span class="cb-lokalni">Čitač na ovom računalu</span> prima samo javne oznake osobe i radova.':
        'Za dohvat se šalju samo javne oznake osobe i radova.')+'</p>'+
      (postavke?'<details id="cb-postavke" class="ru-detalji"><summary>'+(broj?(naStranici?'Profil i način dohvata':'Promijeni profil'):'Način dohvata')+'</summary>'+postavke+'</details>':"")+
      '</div></div>'+
      (p.radovi.length?'</details>':"")+
      '<p role="status" id="cb-rezultat">'+e(ishod)+'</p>'+
      (p.radovi.length?'<div class="cb-red"><span>Spremljeni radovi · '+p.radovi.length+(earlier?' &nbsp; Ranije vrednovani · '+earlier:'')+
      (pending.length?' &nbsp; Za provjeru · '+pending.length:'')+'</span>'+
      (p.radovi.length?'<button type="button" class="gumb mali" data-cb-popis>Prikaži moje radove</button>':'')+
      (prvi?potvrda(prvi,(prvi.crosbi.nacrt?"Nastavi provjeru rada ":"Provjeri rad ")+prvi.oznaka):'')+'</div>':"")+'</section>';
  };
  function pregled(redak) {
    const r=redak.r, izvor=r.crosbi;
    return '<div class="cb-stavka"><input type="checkbox" aria-label="Dodaj '+e(r.naslov)+'" data-cb-id="'+izvor.id+'" '+(izvor.autor?"data-cb-autor ":"")+
      (redak.dupli?'disabled':(redak.odabran??izvor.autor)?'checked':'')+'><details><summary>'+e(join([r.godina,r.naslov]," · "))+'</summary>'+
      '<p>'+e(join(r.autori))+'</p><p>'+e(r.izdanje)+'</p><p>'+e(izvor.opis)+'</p>'+
      (r.doi?'<p>DOI '+e(r.doi)+'</p>':"")+(r.sazetak?'<p class="tekst">'+e(r.sazetak)+'</p>':"")+
      api.izvori(r)+'</details>'+
      '<small>'+e(redak.dupli||(!izvor.autor?"Provjerite ulogu · "+(izvor.uloga||"autorstvo nije potvrđeno"):
        redak.prije?"Ranije bodovan":join([r.prikaz.vrsta_rada,izvor.status]," · ")))+'</small></div>';
  }
  function razlogPodudaranja(r,drugi) {
    const izvor=drugi.oznaka?"U predmetu · "+drugi.oznaka:"U ovom uvozu · CROSBI "+drugi.crosbi.id;
    const razlog=r.crosbi.id===drugi.crosbi?.id || drugi.url==="https://www.croris.hr/crosbi/publikacija/resolve/croris/"+r.crosbi.id?"isti CROSBI ID":
      r.doi && U.doi(drugi.doi).toLowerCase()===r.doi.toLowerCase()?"isti DOI":
      r.godina && drugi.godina?"isti naslov i godina":"isti naslov, godina nedostaje";
    return izvor+" · "+razlog;
  }
  function pokreni(panel) {
    if(document.getElementById("cb-uvoz"))return;
    const p=ctx.predmet(), veza=panel.querySelector("#cb-profil").value.trim();
    const mjesto=panel.querySelector("#cb-rezultat");
    let lokalni=!!panel.querySelector("#cb-lokalno:checked");
    const broj=osoba(veza);
    if(!broj) {
      const unos=panel.querySelector("#cb-profil");
      unos.closest("details")?.setAttribute("open","");
      mjesto.textContent="Zalijepite poveznicu na svoj CroRIS profil ili upišite ID osobe.";
      unos.focus();
      return;
    }
    mjesto.textContent="";
    const dialog=document.createElement("dialog");
    dialog.id="cb-uvoz";
    dialog.setAttribute("aria-labelledby","cb-naslov");
    dialog.innerHTML='<header class="stupac g8"><div class="cb-red"><h2 id="cb-naslov">Uvoz iz CroRIS-a</h2>'+
      '<button class="gumb mali" id="cb-odustani" type="button">Odustani</button></div>'+
      '<div id="cb-osoba"></div><progress aria-label="Dohvat radova"></progress><p role="status"></p></header>'+
      '<div id="cb-popis"></div><footer class="cb-red" hidden><label class="kvacica"><input type="checkbox" id="cb-sve">Svi novi radovi s autorskom ulogom</label>'+
      '<button type="button" id="cb-dodaj" class="gumb puni">Dodaj u Radove</button></footer>';
    const el=s=>dialog.querySelector(s), stanje=el("[role=status]"), lista=el("#cb-popis"), napredak=el("progress");
    const cancel=new AbortController(), signal=cancel.signal;
    let autor, preostalo=[], redci=[], neuspjelo=[];
    const aktivno=()=>dialog.open && !signal.aborted && ctx.predmet()===p && panel.isConnected;
    const zatvori=()=>{cancel.abort();dialog.close();dialog.remove();};
    el("#cb-odustani").onclick=zatvori;
    dialog.oncancel=ev=>{ev.preventDefault();zatvori();};
    const observer=new MutationObserver(()=>{if(!aktivno())zatvori();});
    observer.observe(document.getElementById("app"),{childList:true});
    signal.addEventListener("abort",()=>observer.disconnect(),{once:true});
    document.body.append(dialog);
    dialog.showModal();
    const odabrani=()=>new Set([...lista.querySelectorAll("input:checked:not(:disabled)")].map(x=>+x.dataset.cbId));
    const autorski=()=>[...lista.querySelectorAll("[data-cb-autor]:enabled")];
    function osvjezi(){
      const n=odabrani().size, svi=el("#cb-sve"), radovi=autorski(), broj=radovi.filter(x=>x.checked).length;
      svi.closest("label").hidden=!radovi.length;
      svi.checked=broj>0&&broj===radovi.length;
      svi.indeterminate=broj>0&&broj<radovi.length;
      el("#cb-dodaj").disabled=!n;
      el("#cb-dodaj").textContent="Dodaj u Radove ("+n+")";
    }
    lista.onchange=osvjezi;
    el("#cb-sve").onchange=ev=>{
      for(const check of autorski())check.checked=ev.target.checked;
      osvjezi();
    };
    el("#cb-dodaj").onclick=()=>{
      if(!aktivno())return;
      const izbor=odabrani(), novi=[];
      for(const {r} of redci) {
        if(izbor.has(r.crosbi.id) && !postojeci(r,p.radovi) && !postojeci(r,novi)) novi.push(r);
      }
      if(!novi.length)return;
      zatvori();
      poruka=ctx.dodaj(novi)||"Dodano u Radove · "+novi.length+". "+
        (novi.some(cekaProvjeru)?"Nacrte pregledajte prije potvrde.":"Svi su već vrednovani u prethodnom izboru.");
      ctx.osvjezi();
    };
    function ponudiNastavak(ponovi,unos) {
      const blok=document.createElement("div");
      blok.className="cb-nastavak stupac g8";
      blok.innerHTML=(lokalni?'<p class="tekst">Za ovaj dohvat možete mrežnom čitaču Zvanja poslati samo javne oznake osobe i radova.</p>':"")+
        '<div class="cb-red">'+(lokalni?'<button type="button" class="gumb puni" id="cb-javno">Dohvati mrežnim čitačem</button>':"")+
        '<button type="button" class="gumb" id="cb-ponovi">'+(lokalni?"Ponovi lokalno":"Pokušaj ponovno")+'</button>'+
        (unos?'<button type="button" class="gumb" id="cb-pojedinacno">Prijeđi na unos pojedinog rada</button>':"")+'</div>';
      lista.prepend(blok);
      if(lokalni)el("#cb-javno").onclick=()=>{lokalni=false;ponovi();};
      el("#cb-ponovi").onclick=ponovi;
      if(unos)el("#cb-pojedinacno").onclick=()=>{
        zatvori();
        document.getElementById("ru-url")?.focus();
      };
    }
    function prikazi(greska) {
      napredak.hidden=true;
      const zauzeto=p.radovi.slice();
      for(const row of redci) {
        const dupli=postojeci(row.r,zauzeto);
        row.dupli=dupli?razlogPodudaranja(row.r,dupli):"";
        if(!dupli)zauzeto.push(row.r);
      }
      const novi=redci.filter(x=>!x.dupli), dupli=redci.filter(x=>x.dupli);
      el("#cb-odustani").textContent=novi.length?"Odustani":"Zatvori";
      stanje.textContent=join(["Dohvaćeno "+redci.length+" od "+autor.radovi.length+".",
        redci.length && greska?.status===502?"":greska?.message,
        dupli.length && novi.length?"Preskočeno zbog podudaranja · "+dupli.length+".":"",
        novi.length?"Odabrani radovi spremaju se kao nacrti bez bodova.":neuspjelo.length?"":"Nema novih radova. Spremljeni podaci ostaju isti."]," ");
      lista.innerHTML=(neuspjelo.length?'<details class="ru-detalji"><summary>Nedohvaćeno · '+neuspjelo.length+'</summary>'+
        neuspjelo.map(r=>'<p>'+e(join([r.godina,r.naslov,"CROSBI "+r.id]," · "))+'</p>').join("")+'</details>':"")+
        (novi.some(x=>!x.r.crosbi.autor)?'<p class="tekst">Zapise bez potvrđenog autorstva provjerite i označite pojedinačno.</p>':"")+
        novi.map(pregled).join("")+
        (dupli.length?'<details class="ru-detalji" id="cb-preskoceni"><summary>Zašto su neki zapisi preskočeni? ('+dupli.length+')</summary>'+
          dupli.map(pregled).join("")+'</details>':"");
      if(neuspjelo.length)ponudiNastavak(()=>{
        const izbor=odabrani();
        for(const row of redci)row.odabran=izbor.has(row.r.crosbi.id);
        preostalo=neuspjelo;
        neuspjelo=[];
        dohvati();
      },!novi.length);
      el("footer").hidden=!novi.length;
      osvjezi();
    }
    async function dohvati() {
      lista.replaceChildren();
      el("footer").hidden=true;
      el("#cb-odustani").textContent="Odustani";
      napredak.hidden=false;
      napredak.max=autor.radovi.length;
      let greska;
      for(const [i,popis] of preostalo.entries()) {
        if(!aktivno())return;
        napredak.value=redci.length;
        stanje.textContent="Dohvaćam podatke o radovima · "+redci.length+" od "+autor.radovi.length;
        try {
          const d=await Z.veze.crosbi({osoba:broj,publikacija:popis.id},signal,lokalni);
          if(!aktivno())return;
          if(d.id!==popis.id)throw Error("CroRIS je vratio drugi zapis.");
          const r=prijedlog({...d,naslov:d.naslov||popis.naslov,godina:d.godina||popis.godina});
          if(!r.naslov)throw Error("Zapis nema naslov.");
          const prije=Z.ranijeIzvjesce?.podudaranje(r,p.raniji_radovi||[])?.ubrojen===true;
          if(prije)r.ranije_bodovan=true;
          redci.push({r,prije});
        } catch(err) {
          if(!aktivno())return;
          neuspjelo.push(popis);
          greska=err;
          if(!err.status || [401,429].includes(err.status)) {
            neuspjelo.push(...preostalo.slice(i+1));
            break;
          }
        }
      }
      if(aktivno())prikazi(greska);
    }
    async function zapocni() {
      lista.replaceChildren();
      el("#cb-odustani").textContent="Odustani";
      napredak.hidden=false;
      stanje.textContent="Dohvaćam popis publikacija…";
      try {
        autor=await Z.veze.crosbi({osoba:broj},signal,lokalni);
        if(!aktivno())return;
        if(autor.id!==broj||!Array.isArray(autor.radovi))throw Error("Provjerite CroRIS profil.");
        el("#cb-osoba").textContent=autor.ime+" · CroRIS "+broj;
        if(!autor.radovi.length) {
          napredak.hidden=true;
          el("#cb-odustani").textContent="Zatvori";
          stanje.textContent="Na profilu nema publikacija. Zatvorite pregled i dodajte rad pomoću DOI-ja ili datoteke.";
          return;
        }
        preostalo=autor.radovi.sort((a,b)=>+b.godina- +a.godina||b.id-a.id);
        const ime=norm(p.pristupnik.ime);
        if(ime && ime!=="ime i prezime" && ime!==norm(autor.ime)) {
          napredak.hidden=true;
          stanje.textContent="Ime na profilu razlikuje se od imena u predmetu ("+p.pristupnik.ime+"). Provjerite radi li se o istoj osobi.";
          lista.innerHTML='<button class="gumb" type="button" id="cb-osoba-potvrda">Potvrđujem da je to ista osoba</button>';
          el("#cb-osoba-potvrda").onclick=dohvati;
        } else await dohvati();
      } catch(err) {
        if(!aktivno())return;
        napredak.hidden=true;
        stanje.textContent=err.message;
        el("#cb-odustani").textContent="Zatvori";
        ponudiNastavak(zapocni,true);
      }
    }
    zapocni();
  }
  document.addEventListener("keydown",ev=>{
    if(ctx && ev.target.id==="cb-profil" && ev.key==="Enter" && !ev.isComposing && !ev.repeat) {
      ev.preventDefault();
      document.getElementById("cb-pokreni").click();
    }
  });
  document.addEventListener("click",ev=>{
    if(!ctx)return;
    const cilj=ev.target.closest?.("[data-cb-popis],[data-izvjesce-radova]");
    if(cilj){
      const blok=document.getElementById(cilj.hasAttribute("data-cb-popis")?"radovi-popis":"ranije-izvjesce");
      if(blok){blok.scrollIntoView({block:"start"});(blok.querySelector("[data-ri=file]")||blok).focus({preventScroll:true});}
      return;
    }
    const button=ev.target.closest?.("#cb-pokreni,[data-cb-rad]");
    if(!button)return;
    if(button.id==="cb-pokreni"){poruka="";pokreni(button.closest("#cb-panel"));return;}
    const r=ctx.predmet().radovi.find(x=>x.oznaka===button.dataset.cbRad);
    if(r && cekaProvjeru(r))Z.radUvoz.provjeriCroRIS(r);
  });
})(typeof window!=="undefined"?window.ZVANJE:Object.assign(module.exports,{uvoz:require("./uvoz"),veze:require("./veze")}));
