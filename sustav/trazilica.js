/* Indeks živi samo dok je pretraga otvorena. Nikada nije dio kopije ili ocjene. */
(function(Z){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const S=node?require("./stol.js"):Z.stol, F=node?require("./formulacije.js"):Z.formulacije;
  const MS=node?require("./minisearch.min.js"):window.MiniSearch;
  const U=node?require("./uputnice.js"):Z.uputnice;
  const {e,tekst}=S;
  const norm=t=>String(t).toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replace(/đ/g,"d");
  const token=t=>norm(t).match(/[\p{L}\d]+/gu)||[];
  // Blagi korijen za hrvatske padeže, da upit u jednom padežu nađe riječ u drugom. Kratke riječi, oznake i brojevi ostaju cijeli.
  const nastavci=["ovima","evima","ijama","ijima","ijom","ama","ima","oga","ega","omu","emu","ija","ije","iji","iju","om","em","og","eg","ih","im","oj","a","e","i","o","u"];
  function korijen(w){
    if(w.length<5||/\d/.test(w))return w;
    for(const n of nastavci)if(w.endsWith(n)&&w.length-n.length>=4){w=w.slice(0,-n.length);break}
    // Nepostojano a · zaključak i zaključka daju isti korijen.
    return w.replace(/([^aeiou])a([kc])$/,"$1$2");
  }
  const polja=o=>Object.values(o||{}).filter(x=>typeof x==="string");
  const kod=s=>/^[ABC]\d{1,3}$/.test(s)?s:null;
  function zapisi(p,o,rezim,stavke){
    const a=[];
    const dodaj=(tip,naslov,sadrzaj,cilj,meta={})=>a.push({tip,naslov:tekst(naslov),sadrzaj:tekst(sadrzaj),cilj,...meta});
    for(const r of p.radovi||[])dodaj(r.izvan_vrednovanja?"Izdvojeni rad":"Rad",tekst(r.oznaka,r.naslov),
      [r.autori,r.godina,r.doi,r.sazetak,r.casopis,r.izdanje,polja(r.prikaz),r.dokazi?.map(x=>x.naziv)],
      "#radovi-"+encodeURIComponent(r.oznaka),{tocno:[r.oznaka,r.doi]});
    for(const k of Object.values(rezim?.doprinosi?.popis||{}).flat()){
      const x=p.doprinosi?.filter(d=>d.rezim===o.odabrani?.rezim&&d.oznaka===k.oznaka)||[];
      dodaj("Kriterij",tekst(k.oznaka,k.naziv),[k.trazi,k.izvor,x.map(d=>tekst(d.ostvareno,d.napomena))],
        "#doprinosi"+(kod(k.oznaka)?"-"+k.oznaka:""),{tocno:[k.oznaka]});
    }
    for(const u of o.odabrani?.uvjeti||[])dodaj("Uvjet",u.naziv,[u.izvor,u.napomena,u.ostvareno,u.potrebno],"#pregled",{uvjet:u.kljuc});
    for(const x of stavke)dodaj("Dopuna",tekst(x.id,x.naziv),[x.sto,x.kada,x.napomena,polja(p.evidencija?.[x.id])],"#dopune-"+encodeURIComponent(x.id));
    for(const r of F.izvori(p)){
      const {d,naziv,potvrda}=r,n=d.nacrt_izvora;
      dodaj("Isprava",d.naziv,[naziv,d.dodano,n?.izvadak,n?.mjesto?.citat,U.tekst(p,n?.formulacija),U.tekst(p,n?.tumacenje),potvrda?.isjecak],
        "#izvjesce-formulacije",{izvor:d.id,vezan:!!n?.mjesto});
    }
    for(const x of p.dorade||[])dodaj("Dorade",x.naziv,x.zapisi.map(z=>z.tekst),"#izvjesce-dorade",{dorada:x.id});
    for(const [k,n] of Object.entries(S.opisi))if(p.odbor?.[k])dodaj("Tekst izvješća",n,U.tekst(p,p.odbor[k]),"#izvjesce-tekst",{polje:k});
    for(const [k,n] of Object.entries(S.analize))if(p.odbor?.analize?.[k])dodaj("Opširno izvješće",n,U.tekst(p,p.odbor.analize[k]),"#izvjesce-tekst",{analiza:k});
    for(const x of p.odbor?.stavke||[])if(x.tekst||x.obrazlozenje)dodaj("Radni list",x.naziv,[x.tekst,U.tekst(p,x.obrazlozenje)],"#izvjesce-"+x.id);
    (p.opci_uvjeti?.nastava?.redovi||[]).forEach((x,i)=>dodaj("Nastava",x.kolegij,polja(x),"#opci-nastava",{nastava:i}));
    // Citiranost se upisuje u radnom listu izvješća, stavka 8.
    for(const x of p.citiranost||[])dodaj("Citiranost",x.baza,[x.citati===""||x.citati==null?"":x.citati+" citata",
      x.h_indeks===""||x.h_indeks==null?"":"h-indeks "+x.h_indeks,x.datum,x.napomena],"#izvjesce-8");
    for(const x of p.recenzije||[])dodaj("Recenzija",tekst(x.oznaka,x.casopis),polja(x),"#doprinosi-recenzije");
    for(const x of p.mentorstva||[])dodaj("Mentorstvo",tekst(x.student,x.naslov),polja(x),"#opci-mentorstva");
    for(const x of p.portfelj||[])dodaj("Portfelj",x.rezultat,[x.vaznost,x.dokaz,x.godina],"#pregled",{portfelj:x.id});
    return a;
  }
  function indeks(retci){
    const ms=new MS({fields:["naslov","sadrzaj","tip"],tokenize:token,processTerm:korijen}),a=[];
    function dodaj(r){const id=a.length;a.push(r);ms.add({...r,id})}
    retci.forEach(dodaj);
    function nadji(upit){
      const q=upit.trim().slice(0,160);
      if(!token(q).length)return [];
      const opcije={combineWith:"AND",boost:{naslov:4},prefix:w=>w.length>=2};
      let kandidati=ms.search(q,opcije);
      if(!kandidati.length)kandidati=ms.search(q,{...opcije,fuzzy:w=>w.length>=6&&!/\d/.test(w)?1:false});
      const tocni=new Set(a.filter(x=>x.tocno?.some(t=>t&&norm(t)===norm(q))));
      return [...tocni,...kandidati.map(r=>a[r.id]).filter(x=>!tocni.has(x))];
    }
    return {dodaj,nadji};
  }
  function oznaci(t,q){
    const rijeci=new Set(token(q).map(korijen));
    return t.split(/([\p{L}\d]+)/u).map(w=>rijeci.has(korijen(norm(w)))?"<mark>"+e(w)+"</mark>":e(w)).join("");
  }
  function izrez(t,q){
    const z=norm(t),terms=token(q);
    let i=norm(q).trim()?z.indexOf(norm(q).trim()):-1;
    if(i<0)for(const w of [...terms,...terms.map(korijen)].sort((a,b)=>b.length-a.length))if((i=z.indexOf(w))>=0)break;
    const od=Math.max(0,i-55),doKraja=od+205;
    return (od?"…":"")+t.slice(od,doKraja)+(t.length>doKraja?"…":"");
  }
  async function procitaj(d){
    const z=await Z.datoteke.dohvati(d.prilog);
    if(!z||!d.sha256||await Z.citanje.sha(z.podaci)!==d.sha256)throw Error();
    const file=new Blob([z.podaci],{type:d.vrsta}),list=[];
    if(/\.pdf$/i.test(z.naziv))await Z.citanje.readPdf(file,{maxPages:24,onPage:r=>list.push(r)});
    else list.push({stranica:null,tekst:(await Z.citanje.extract(file,z.naziv)).slice(0,80000)});
    return list.filter(x=>x.tekst?.trim());
  }
  function trazi({d,p,o,rezim,app,okvir}){
    okvir.innerHTML='<label class="polje">Riječ, oznaka ili DOI<input id="st-upit" type="search" maxlength="160" placeholder="npr. recenzija 2024 ili B11" autocomplete="off"></label>'+
      '<div class="gumbi"><button class="gumb mali" id="st-prilozi" type="button">Pretraži i tekst datoteka</button><span id="st-napredak" class="sitno" role="status"></span></div>'+
      '<p class="tekst" id="st-broj" role="status"></p><ol id="st-nalazi"></ol><button class="gumb mali" id="st-vise" hidden>Prikaži još</button>';
    const el=s=>okvir.querySelector("#st-"+s),q=el("upit"),lista=el("nalazi"),dalje=el("vise");
    let nalazi=[],broj=20;
    const ix=indeks(zapisi(p,o,rezim,app.stavke(o)));
    // Polje pretrage inače prvim pritiskom samo briše upit. Ovdje Escape odmah zatvara pretragu, kao i ostale prozore.
    q.addEventListener("keydown",ev=>{if(ev.key==="Escape"){ev.preventDefault();d.close()}});
    function crtaj(){
      nalazi=ix.nadji(q.value);
      el("broj").textContent=q.value.trim()?nalazi.length?"Rezultati · "+nalazi.length:"Nema podudaranja. Pokušajte s drugim izrazom.":
        "Pretraga obuhvaća radove, kriterije, isprave, spremljene izvatke, portfelj i dorade. Indeks ostaje samo u ovom prozoru.";
      lista.innerHTML=nalazi.slice(0,broj).map((x,i)=>'<li><span class="oznaka">'+e(x.tip)+'</span>'+
        '<button type="button" class="st-link" data-nalaz="'+i+'">'+e(x.naslov||x.tip)+'</button>'+
        '<p class="tekst">'+oznaci(izrez(x.sadrzaj,q.value),q.value)+'</p></li>').join("");
      dalje.hidden=nalazi.length<=broj;
    }
    q.oninput=()=>{broj=20;crtaj()};
    dalje.onclick=()=>{broj+=20;crtaj()};
    lista.onclick=ev=>{
      const g=ev.target.closest("[data-nalaz]");if(!g)return;
      const r=nalazi[+g.dataset.nalaz];if(!r||p!==app.get())return d.close();
      if(r.izvor){
        if(r.str){
          const t=izrez(r.str.tekst,q.value).replace(/^…|…$/g,"");
          const m=Z.izvornik.pronadji([r.str],t,r.dat.sha256);
          if(m.length===1)return Z.formulacijeUI.pogledajMjesto(r.dat,m[0]);
        }
        if(r.vezan)return Z.formulacijeUI.prikaziIzvornik(r.izvor);
        d.close();return Z.formulacijeUI.otvoriId(r.izvor);
      }
      d.close();
      if(r.portfelj)return d.addEventListener("close",()=>app.otvori("portfelj",r.portfelj),{once:true});
      const fokus=()=>{
        let f;
        if(r.dorada)f=[...document.querySelectorAll("[data-dr-id]")].find(x=>x.dataset.drId===r.dorada);
        if(r.polje)f=document.querySelector('[data-odbor="'+r.polje+'"]');
        if(r.analiza)f=document.querySelector('[data-analiza="'+r.analiza+'"]');
        if(r.uvjet)f=[...document.querySelectorAll("#pregled-ploca [data-uvjet]")].find(x=>x.dataset.uvjet===r.uvjet);
        if(r.nastava!=null)f=document.querySelector('#nt-popis [data-nt="uredi"][data-nt-i="'+r.nastava+'"]')?.closest(".nt-stavka");
        if(!f)return;
        if(!f.hasAttribute("tabindex"))f.tabIndex=-1;
        for(let x=f.parentElement;x;x=x.parentElement)if(x.tagName==="DETAILS")x.open=true;
        f.focus();f.scrollIntoView({block:"center"});
      };
      if(location.hash===r.cilj){app.ponovi();fokus()}
      else {window.addEventListener("hashchange",fokus,{once:true});location.hash=r.cilj;}
    };
    const privici=[...new Map(F.izvori(p).map(({d})=>[d.prilog,d])).values()].filter(d=>/\.(pdf|docx|txt|xml)$/i.test(d.naziv));
    const b=el("prilozi");b.hidden=!privici.length;
    b.onclick=async()=>{
      b.disabled=true;
      let ukupno=0,nema=0,i=0;
      const nap=el("napredak");
      for(const x of privici){
        if(!d.open||p!==app.get())return;
        nap.textContent="Čitam "+(++i)+" od "+privici.length+"…";
        try{
          const ss=await procitaj(x);
          if(!ss.length)nema++;
          for(const s of ss){
            if(!d.open)return;
            const t=tekst(s.tekst);ukupno+=t.length;
            if(ukupno>4000000){nap.textContent="Dosegnuta je granica od 4 milijuna znakova. Dio datoteka nije pretražen.";crtaj();return}
            ix.dodaj({tip:"Tekst datoteke",naslov:x.naziv+(s.stranica?" · str. "+s.stranica:""),sadrzaj:t,str:{...s,tekst:t},izvor:x.id,dat:x});
          }
        }catch{nema++}
        if(d.open)crtaj();
      }
      nap.textContent="Pročitano "+(i-nema)+" od "+i+" · do 24 stranice i 80 000 znakova po datoteci. Za skenove spremite izvadak putem OCR-a.";
    };
    crtaj();q.focus();
  }
  if(node)module.exports={zapisi,indeks,izrez,norm,korijen};else S.trazi=trazi;
})(typeof window==="undefined"?null:window.ZVANJE);
