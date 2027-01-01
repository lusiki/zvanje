/* Zajednički pregled javnog popisa CroRIS i lokalnih bibliografskih izvoza.
   Katalog nije potvrda recenzije ili bodova. */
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
  // Navodnici u CSV-u mogu obuhvatiti zarez, točku sa zarezom i prijelom retka.
  function csv(tekst) {
    tekst=tekst.trim().replace(/\r\n?/g,"\n");
    if(/[\0\uFFFD]/.test(tekst))throw Error("Odaberite CSV datoteku u kodiranju UTF-8.");
    const znak=tekst.split("\n",1)[0].includes(";")?";":",";
    const redci=[];
    let red=[], vrijednost="", citat=false, zatvoren=false;
    const greska=()=>Error("Provjerite navodnike i stupce u CSV datoteci. Redak "+(redci.length+1)+".");
    for(let i=0;i<=tekst.length;i++) {
      const c=tekst[i]??"\n";
      if(citat) {
        if(c!=='"')vrijednost+=c;
        else if(tekst[i+1]==='"'){vrijednost+='"'; i++;}
        else {citat=false; zatvoren=true;}
      } else if(c===znak || c==="\n") {
        red.push(vrijednost.trim().replace(/\s+/g," "));
        vrijednost=""; zatvoren=false;
        if(red.length>64)throw greska();
        if(c==="\n") {
          if(red.some(Boolean)) {
            if(redci.length && red.length!==redci[0].length)throw greska();
            if(redci.length>1000)throw Error("Izvezite do 1 000 radova odjednom.");
            redci.push(red);
          }
          red=[];
        }
      } else if(c==='"' && !zatvoren && !vrijednost.trim()) {
        citat=true; vrijednost="";
      } else if(c==='"' || zatvoren && !/\s/.test(c))throw greska();
      else vrijednost+=c;
    }
    if(citat)throw greska();
    return redci;
  }
  function scholar(tekst) {
    const [zaglavlje=[],...redci]=csv(tekst);
    const nazivi=zaglavlje.map(norm);
    const stupac=(...imena)=>nazivi.findIndex(s=>imena.includes(s));
    const naslov=stupac("title","naslov"), pisci=stupac("authors","author","autori","autor");
    if(naslov<0 || pisci<0)throw Error("Odaberite CSV iz profila Google Scholar sa stupcima Authors i Title.");
    if(!redci.length)throw Error("CSV sadrži samo zaglavlje. Izvezite i označene radove.");
    return redci.map((red,i)=>{
      if(!red[naslov])throw Error("Nedostaje naslov rada u retku "+(i+2)+".");
      const podatak=(...imena)=>red[stupac(...imena)]||"";
      const imena=autori(red[pisci]);
      const god=podatak("year","godina"), godina=/^\d{4}$/.test(god) && +god>=1900 && +god<=2100?+god:null;
      const casopis=podatak("publication","journal","publikacija","casopis");
      const svescic=podatak("number","issue","broj"), stranice=podatak("pages","stranice");
      const broj=join([podatak("volume","svezak","volumen"),svescic && "("+svescic+")",godina]," ");
      const izdanje=join([casopis,broj,stranice && "str. "+stranice]);
      // Isti postupak provjere kao za CroRIS, bez izmišljene oznake ili autorske uloge.
      return {naslov:red[naslov],autori:imena,broj_autora:imena.length||null,godina,casopis,izdanje,
        doi:U.doi(podatak("doi"))||null,vrsta:null,status_objave:null,recenziran:null,ranije_bodovan:null,
        prikaz:{izdavac:podatak("publisher","izdavac","nakladnik"),stranice,broj_godina:broj},
        crosbi:{izvor:"Google Scholar",ceka:true,autor:false,opis:"Provjerite vrstu rada i autorstvo."}};
    });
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
  // Pogrešna atribucija vrijedi samo za jedan par CroRIS osobe i CROSBI zapisa.
  // Ni naslov, DOI, redak CSV-a ni ranije izdvajanje ne znače da rad pripada drugome.
  const idJeBroj=n=>Number.isSafeInteger(n) && n>0 && n<=2147483647;
  function valjaniTudji(popis) {
    if(popis===undefined)return true;
    if(!Array.isArray(popis))return false;
    const parovi=new Set();
    for(const x of popis) {
      if(!idJeBroj(x?.osoba) || !idJeBroj(x.publikacija) || Object.keys(x).length!==2)return false;
      const par=x.osoba+"/"+x.publikacija;
      if(parovi.has(par))return false;
      parovi.add(par);
    }
    return true;
  }
  function tudjiZaProfil(popis=[],broj) {
    return new Set(popis.filter(x=>x.osoba===broj).map(x=>x.publikacija));
  }
  function izmjenaAutorstva(popis=[],broj,oznake) {
    if(!idJeBroj(broj))return;
    const prije=tudjiZaProfil(popis,broj);
    if(prije.size===oznake.size && [...oznake].every(id=>prije.has(id)))return;
    return popis.filter(x=>x.osoba!==broj).concat([...oznake].map(publikacija=>({osoba:broj,publikacija})));
  }
  const cekaProvjeru=r=>r.crosbi?.ceka && !r.ranije_bodovan && !r.izvan_vrednovanja;
  const sljedeci=rows=>rows.find(r=>cekaProvjeru(r) && r.crosbi.nacrt)||rows.find(cekaProvjeru);
  const api=Z.crosbi={osoba,prijedlog,scholar,postojeci,sljedeci,valjaniTudji,tudjiZaProfil,izmjenaAutorstva};
  if(typeof document==="undefined")return;
  const e=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  api.izvori=r=>{
    const v=r.crosbi;
    if(v?.izvor==="Google Scholar")return '<p class="tekst">Bibliografski podaci iz CSV datoteke Google Scholara. Indeksiranost provjerite prema potvrdi knjižnice.</p>';
    if(Z.uvozIzvora.formati.includes(v?.izvor))return '<p class="tekst">Izvor je lokalna datoteka '+e(v.izvor)+'. Autorstvo i indeksiranost provjerite zasebno.</p>';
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
  let ctx;
  api.povezi=c=>{ctx=c;};
  api.potvrda=potvrda;
  api.panel=p=>{
    if(!p.vlastiti) return "";
    const link=p.pristupnik.croris||"", broj=osoba(link);

    const unos='<label class="polje">'+(broj?'Poveznica ili ID osobe samo za ovaj dohvat':'Poveznica na vaš CroRIS profil ili ID osobe')+
      '<input id="cb-profil" type="text" autocomplete="off" maxlength="2048" placeholder="Zalijepite poveznicu ili upišite broj" value="'+e(link)+'"></label>';
    return '<section class="cb-panel stupac g12" id="cb-panel" aria-label="Uvoz radova iz CroRIS-a">'+
      '<div class="stupac g12">'+(p.radovi.length?'':'<h2>Radovi iz CroRIS-a</h2>')+
      '<div class="ru-traka">'+
      (broj?'<div class="cb-profil"><a target="_blank" rel="noopener noreferrer" href="https://www.croris.hr/osobe/profil/'+broj+'">CroRIS profil '+broj+'</a>'+
        '<details class="ru-detalji" id="cb-promjena"><summary>Promijeni profil</summary>'+unos+'</details></div>':unos)+
      '<button type="button" id="cb-pokreni" class="gumb puni">Dohvati radove</button></div></div>'+
      '<p role="status" id="cb-rezultat"></p></section>';
  };
  function pregled(redak) {
    const r=redak.r, izvor=r.crosbi;
    const oznaka=redak.tudji?(redak.spremljen?"Vrati u izbor":"Poništi oznaku"):"Nije moj rad";
    const gumb=idJeBroj(izvor.id) && !redak.dupli?'<button class="gumb mali cb-autor" type="button" data-cb-autorstvo="'+izvor.id+
      '" aria-label="'+oznaka+' · '+e(r.naslov)+'">'+oznaka+'</button>':"";
    return '<div class="cb-stavka"><input type="checkbox" aria-label="Dodaj '+e(r.naslov)+'" data-cb-id="'+redak.kljuc+'" '+(izvor.autor?"data-cb-autor ":"")+
      (redak.dupli||redak.tudji?'disabled':(redak.odabran??izvor.autor)?'checked':'')+'><details><summary>'+e(join([r.godina,r.naslov]," · "))+'</summary>'+
      '<p>'+e(join(r.autori))+'</p><p>'+e(r.izdanje)+'</p><p>'+e(izvor.opis)+'</p>'+
      (r.doi?'<p>DOI '+e(r.doi)+'</p>':"")+(r.sazetak?'<p class="tekst">'+e(r.sazetak)+'</p>':"")+
      api.izvori(r)+'</details>'+
      '<small>'+e(redak.dupli||(redak.tudji?"Nije moj rad":redak.prije?"Ranije bodovan":
        izvor.izvor?(r.casopis||r.prikaz.izdavac||""):
        !izvor.autor?"Provjerite ulogu · "+(izvor.uloga||"autorstvo nije potvrđeno"):
        join([r.prikaz.vrsta_rada,izvor.status]," · ")))+'</small>'+gumb+'</div>';
  }
  function razlogPodudaranja(r,drugi) {
    const izvor=drugi.oznaka?"U predmetu · "+drugi.oznaka:drugi.crosbi.id?"U ovom uvozu · CROSBI "+drugi.crosbi.id:
      drugi.crosbi.izvor==="Google Scholar"?"U istoj CSV datoteci":"U istoj datoteci";
    const razlog=r.crosbi.id && (r.crosbi.id===drugi.crosbi?.id || drugi.url==="https://www.croris.hr/crosbi/publikacija/resolve/croris/"+r.crosbi.id)?"isti CROSBI ID":
      r.doi && U.doi(drugi.doi).toLowerCase()===r.doi.toLowerCase()?"isti DOI":
      r.godina && drugi.godina?"isti naslov i godina":"isti naslov, godina nedostaje";
    return izvor+" · "+razlog;
  }
  function profil(panel) {
    const unos=panel.querySelector("#cb-profil");
    const veza=unos.closest("#cb-promjena:not([open])")?unos.defaultValue:unos.value.trim();
    const mjesto=panel.querySelector("#cb-rezultat");
    const broj=osoba(veza);
    if(!broj) {
      unos.closest("details")?.setAttribute("open","");
      mjesto.textContent="Zalijepite poveznicu na svoj CroRIS profil ili upišite ID osobe.";
      unos.focus();
      return;
    }
    mjesto.textContent="";
    pokreni(panel,broj);
  }
  function pokreni(panel,broj,izCsv) {
    if(document.getElementById("cb-uvoz"))return;
    const izvor=izCsv?.[0]?.crosbi.izvor;
    const p=ctx.predmet(), dialog=document.createElement("dialog");
    const oznake=tudjiZaProfil(p.tudji_radovi,broj);
    const promjene=()=>izmjenaAutorstva(p.tudji_radovi,broj,oznake);
    dialog.id="cb-uvoz";
    dialog.setAttribute("aria-labelledby","cb-naslov");
    dialog.innerHTML='<header class="stupac g8"><div class="cb-red"><h2 id="cb-naslov">'+(izCsv?izvor==="Google Scholar"?'Google Scholar · CSV':e(izvor):'Uvoz iz CroRIS-a')+'</h2>'+
      '<button class="gumb mali" id="cb-odustani" type="button">Odustani</button></div>'+
      '<div id="cb-osoba"></div><progress aria-label="Dohvat radova"></progress><p role="status"></p></header>'+
      '<div id="cb-popis"></div><footer class="cb-red" hidden><label class="kvacica"><input type="checkbox" id="cb-sve">'+(izCsv?'Svi novi radovi iz datoteke':'Svi novi radovi s autorskom ulogom')+'</label>'+
      '<button type="button" id="cb-samo-oznake" class="gumb" hidden>Spremi samo oznake</button>'+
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
    const zaOdabir=()=>[...lista.querySelectorAll(izCsv?"[data-cb-id]:enabled":"[data-cb-autor]:enabled")];
    function osvjezi(){
      const n=odabrani().size, svi=el("#cb-sve"), radovi=zaOdabir(), broj=radovi.filter(x=>x.checked).length;
      svi.closest("label").hidden=!radovi.length;
      svi.checked=broj>0&&broj===radovi.length;
      svi.indeterminate=broj>0&&broj<radovi.length;
      const izmjena=promjene()!==undefined;
      el("#cb-samo-oznake").hidden=!izmjena || !n;
      el("#cb-dodaj").disabled=!n && !izmjena;
      el("#cb-dodaj").textContent=izmjena? (n?"Spremi oznake i dodaj ("+n+")":"Spremi oznake"):"Dodaj u Radove ("+n+")";
    }
    lista.onchange=osvjezi;
    el("#cb-sve").onchange=ev=>{
      for(const check of zaOdabir())check.checked=ev.target.checked;
      osvjezi();
    };
    function spremi(samoOznake){
      if(!aktivno())return;
      const izbor=odabrani(), novi=[], tudji=promjene();
      for(const {r,kljuc,dupli} of redci) {
        if(!samoOznake && !dupli && !oznake.has(kljuc) && izbor.has(kljuc) && !postojeci(r,p.radovi) && !postojeci(r,novi)) novi.push(r);
      }
      if(!novi.length && tudji===undefined)return;
      const greska=ctx.dodaj(novi,tudji);
      if(greska){stanje.textContent=greska;return;}
      zatvori();
      const ishod=(tudji!==undefined?"Spremljen odabir autorstva za CroRIS "+broj+". ":"")+
        (novi.length?"Dodano u Radove · "+novi.length+(novi.some(cekaProvjeru)?"":" · svi su već vrednovani u prethodnom izboru."):
          "Popis radova i bodovi ostali su isti.");
      ctx.osvjezi((izCsv?izvor+" · ":"")+ishod);
    }
    el("#cb-dodaj").onclick=()=>spremi(false);
    el("#cb-samo-oznake").onclick=()=>spremi(true);
    function zapamtiOdabir() {
      const izbor=odabrani();
      for(const x of redci)if(!x.dupli && !x.tudji)x.odabran=izbor.has(x.kljuc);
    }
    lista.onclick=ev=>{
      const gumb=ev.target.closest("[data-cb-autorstvo]");
      if(!gumb || !aktivno() || izCsv)return;
      const id=+gumb.dataset.cbAutorstvo;
      const x=redci.find(r=>r.kljuc===id);
      if(!x || x.dupli || !idJeBroj(id))return;
      zapamtiOdabir();
      if(x.tudji)oznake.delete(id);else oznake.add(id);
      prikazi();
      const cilj=el('[data-cb-autorstvo="'+id+'"]') || el("#cb-preskoceni > summary");
      if(cilj?.closest("#cb-tudji"))el("#cb-tudji").open=true;
      cilj?.focus();
    };
    function ponudiNastavak(ponovi,unos) {
      const blok=document.createElement("div");
      blok.className="cb-nastavak stupac g8";
      blok.innerHTML='<div class="cb-red">'+
        (ponovi?'<button type="button" class="gumb" id="cb-ponovi">Pokušaj ponovno</button>':"")+
        (unos?'<button type="button" class="gumb" id="cb-pojedinacno">Dodaj pojedini rad</button>':"")+'</div>';
      lista.prepend(blok);
      if(ponovi)el("#cb-ponovi").onclick=ponovi;
      if(unos)el("#cb-pojedinacno").onclick=()=>{
        zatvori();
        document.getElementById("ru-pojedinacno")?.setAttribute("open","");
        document.getElementById("ru-url")?.focus();
      };
    }
    function pripremi(r) {
      const prije=Z.ranijeIzvjesce?.podudaranje(r,p.raniji_radovi||[])?.ubrojen===true;
      if(prije)r.ranije_bodovan=true;
      const spremljen=oznake.has(r.crosbi.id);
      redci.push({r,prije,kljuc:r.crosbi.id??redci.length+1,spremljen,odabran:spremljen?false:undefined});
    }
    function prikazi(greska) {
      napredak.hidden=true;
      const zauzeto=p.radovi.slice(), odbijeni=redci.filter(x=>oznake.has(x.kljuc)).map(x=>x.r);
      for(const row of redci) {
        row.tudji=oznake.has(row.kljuc);
        if(row.tudji){row.dupli="";continue;}
        // Drugi ID s istim DOI-jem ili naslovom ostaje dostupan za ručni odabir.
        if(row.odabran===undefined && odbijeni.length && postojeci(row.r,odbijeni))row.odabran=false;
        const dupli=postojeci(row.r,zauzeto);
        row.dupli=dupli?razlogPodudaranja(row.r,dupli):"";
        if(!dupli)zauzeto.push(row.r);
      }
      const novi=redci.filter(x=>!x.dupli && !x.tudji), dupli=redci.filter(x=>x.dupli);
      const tudji=redci.filter(x=>x.tudji && x.spremljen), izmjena=promjene()!==undefined;
      el("#cb-odustani").textContent=novi.length || izmjena?"Odustani":"Zatvori";
      stanje.textContent=join([izCsv?"Učitano iz datoteke · "+redci.length+".":"Dohvaćeno "+redci.length+" od "+autor.radovi.length+".",
        redci.length && greska?.status===502?"":greska?.message,
        dupli.length && novi.length?"Preskočeno zbog podudaranja · "+dupli.length+".":"",
        izmjena?"Promjene autorstva još nisu spremljene.":novi.length?"Odabrani radovi spremaju se kao nacrti bez bodova.":neuspjelo.length?"":"Nema novih radova. Spremljeni podaci ostaju isti."]," ");
      lista.innerHTML=(neuspjelo.length?'<details class="ru-detalji"><summary>Nedohvaćeno · '+neuspjelo.length+'</summary>'+
        neuspjelo.map(r=>'<p>'+e(join([r.godina,r.naslov,"CROSBI "+r.id]," · "))+'</p>').join("")+'</details>':"")+
        (izCsv && novi.length?'<p class="tekst">Označite svoje radove. Otvorite naslov za pregled autora i izdanja.</p>':
          novi.some(x=>!x.r.crosbi.autor)?'<p class="tekst">Zapise bez potvrđenog autorstva provjerite i označite pojedinačno.</p>':"")+
        (!izCsv && (novi.length || izmjena || tudji.length)?'<p class="sitno">„Nije moj rad” preskače zapis samo pri uvozu s ovog profila. Vlastiti rad koji ne želite bodovati spremite pa odaberite „Izdvoji”.</p>':"")+
        redci.filter(x=>!x.dupli && !(x.tudji && x.spremljen)).map(pregled).join("")+
        (tudji.length?'<details class="ru-detalji" id="cb-tudji"><summary>Označeno „Nije moj rad” ('+tudji.length+')</summary>'+
          tudji.map(pregled).join("")+'</details>':"")+
        (dupli.length?'<details class="ru-detalji" id="cb-preskoceni"><summary>Zašto su neki zapisi preskočeni? ('+dupli.length+')</summary>'+
          dupli.map(pregled).join("")+'</details>':"");
      if(neuspjelo.length)ponudiNastavak(()=>{
        zapamtiOdabir();
        preostalo=neuspjelo;
        neuspjelo=[];
        dohvati();
      },!novi.length);
      el("footer").hidden=!novi.length && !izmjena;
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
          const d=await Z.veze.crosbi({osoba:broj,publikacija:popis.id},signal);
          if(!aktivno())return;
          if(d.id!==popis.id)throw Error("CroRIS je vratio drugi zapis.");
          const r=prijedlog({...d,naslov:d.naslov||popis.naslov,godina:d.godina||popis.godina});
          if(!r.naslov)throw Error("Zapis nema naslov.");
          pripremi(r);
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
        autor=await Z.veze.crosbi({osoba:broj},signal);
        if(!aktivno())return;
        if(autor.id!==broj||!Array.isArray(autor.radovi))throw Error("Provjerite CroRIS profil.");
        el("#cb-osoba").textContent=autor.ime+" · CroRIS "+broj;
        if(!autor.radovi.length) {
          napredak.hidden=true;
          el("#cb-odustani").textContent="Zatvori";
          stanje.textContent="Na profilu nema publikacija. Rad možete dodati poveznicom, datotekom ili ručno.";
          ponudiNastavak(null,true);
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
    if(izCsv) {
      izCsv.forEach(pripremi);
      prikazi();
    } else zapocni();
  }
  document.addEventListener("change",async ev=>{
    const unos=ev.target;
    if(!ctx || !["cb-scholar","cb-citati"].includes(unos.id) || !unos.files?.length)return;
    const csv=unos.id==="cb-scholar",p=ctx.predmet(), datoteka=unos.files[0], mjesto=document.getElementById(unos.id+"-rezultat");
    unos.value="";
    mjesto.textContent=csv?"Čitam CSV datoteku u pregledniku…":"Čitam bibliografske zapise u pregledniku…";
    unos.disabled=true;
    try {
      if(csv&&datoteka.size>2*1024*1024)throw Error("Odaberite CSV datoteku do 2 MB.");
      const zapisi=csv?scholar(await datoteka.text()):await Z.uvozIzvora.datoteka(datoteka);
      if(!unos.isConnected || ctx.predmet()!==p)return;
      mjesto.textContent="";
      pokreni(unos,null,zapisi);
    } catch(err) {
      mjesto.textContent=err instanceof DOMException?"Datoteka se ne može pročitati. Odaberite je ponovno.":err.message;
    } finally { unos.disabled=false; }
  });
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
      if(blok?.id==="radovi-popis") {
        const redak=blok.querySelector('[data-popis="sada"]') || blok.querySelector("[data-popis]");
        redak?.dispatchEvent(new Event("otkrij-rad",{bubbles:true}));
      }
      if(blok){blok.scrollIntoView({block:"start"});(blok.querySelector("[data-ri=file]")||blok).focus({preventScroll:true});}
      return;
    }
    const button=ev.target.closest?.("#cb-pokreni,[data-cb-rad]");
    if(!button)return;
    if(button.id==="cb-pokreni"){profil(button.closest("#cb-panel"));return;}
    const r=ctx.predmet().radovi.find(x=>x.oznaka===button.dataset.cbRad);
    if(r && cekaProvjeru(r))Z.radUvoz.provjeriCroRIS(r);
  });
})(typeof window!=="undefined"?window.ZVANJE:Object.assign(module.exports,{uvoz:require("./uvoz"),veze:require("./veze")}));
