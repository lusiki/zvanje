/* Jedan početak rada u radnom listu i u evidenciji. Rok iz ugovora unosi korisnik. */
(function(root){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const M=node?require("./motor.js"):root.ZVANJE.motor;
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const postotak=n=>M.broj(n)+" %";
  const dan=s=>{
    if(M.jeDatum(s))return s;
    const m=String(s||"").trim().match(/^(\d{1,2})[./]\s*(\d{1,2})[./]\s*(\d{4})\.?$/);
    const iso=m&&[m[3],m[2].padStart(2,"0"),m[1].padStart(2,"0")].join("-");
    return M.jeDatum(iso)?iso:"";
  };
  const prilozi=p=>(p.odbor?.stavke||[]).find(s=>s.id==="4")?.dokazi||[];
  const redovi=p=>p.zaposlenje?.razdoblja||[];
  const nazivIzvora=(p,r)=>{
    const files=prilozi(p),d=files.find(f=>f.prilog===r.prilog);
    if(!d)return "";
    const oznaka=d.sha256?.slice(0,12)||d.prilog;
    return d.naziv+(files.some(f=>f!==d&&f.naziv===d.naziv)?" · "+oznaka:"");
  };
  function provjeri(p){
    const z=p.zaposlenje;
    if(z==null)return [];
    const ids=new Set(),kratko=t=>t==null||typeof t==="string"&&t.length<=500;
    if(typeof z!=="object"||Array.isArray(z)||!Array.isArray(z.razdoblja)||
        (z.rok&&!M.jeDatum(z.rok))||!kratko(z.izvor))return ["Provjerite podatke o ugovoru."];
    for(const r of z.razdoblja){
      if(!r||typeof r.id!=="string"||!/^[\w-]{1,100}$/.test(r.id)||ids.has(r.id)||
        !kratko(r.jedinica)||!kratko(r.izvor)||!kratko(r.prilog)||
        [r.od,r.do].some(t=>t!==""&&t!=null&&!M.jeDatum(t))||
        r.udio!=null&&(!Number.isFinite(r.udio)||r.udio<=0||r.udio>100))return ["Provjerite razdoblja i udjele radnog vremena."];
      ids.add(r.id);
    }
    return [];
  }
  function pregled(p,danas){
    const pocetak=dan(p.odbor?.pocetakRada),rok=p.zaposlenje?.rok;
    const upozorenja=new Set(), red=redovi(p);
    if(p.odbor?.pocetakRada&&!pocetak)upozorenja.add("Provjerite oblik datuma početka rada, primjerice 15. 3. 2024.");
    if(pocetak&&rok&&rok<pocetak)upozorenja.add("Rok iz ugovora prethodi početku rada. Provjerite oba datuma.");
    const vrijedi=r=>r.od&&(!r.do||r.do>=r.od)&&r.jedinica&&r.udio!=null;
    const dogadjaji=new Map();
    function promjena(datum,r,znak){
      if(!dogadjaji.has(datum))dogadjaji.set(datum,[]);
      dogadjaji.get(datum).push({r,znak});
    }
    red.forEach((r,i)=>{
      const oznaka="Raspored "+(i+1)+" · ";
      if(!r.od||!r.jedinica||r.udio==null)upozorenja.add(oznaka+"dopunite početak, jedinicu i udio.");
      if(r.do&&r.od&&r.do<r.od)upozorenja.add(oznaka+"završetak prethodi početku.");
      if(r.od&&pocetak&&r.od<pocetak)upozorenja.add(oznaka+"raspored počinje prije zaposlenja.");
      if(r.prilog&&!nazivIzvora(p,r))upozorenja.add(oznaka+"ponovno povežite ispravu o zaposlenju.");
      if(!vrijedi(r))return;
      promjena(r.od,r,1);
      if(r.do&&r.do<"9999-12-31")promjena(M.dodajDane(r.do,1),r,-1);
    });
    let zbroj=0,udio=null;
    const jedinice=new Map();
    for(const datum of [...dogadjaji.keys()].sort()){
      for(const {r,znak} of dogadjaji.get(datum)){
        zbroj=M.zaokruzi(zbroj+znak*r.udio);
        const k=M.normNaziv(r.jedinica);
        jedinice.set(k,(jedinice.get(k)||0)+znak);
      }
      if(zbroj>100)upozorenja.add("Udjeli prelaze 100 % od "+M.hrDatum(datum)+" Zbroj je "+postotak(zbroj)+".");
      if([...jedinice.values()].some(n=>n>1))upozorenja.add("Preklapaju se razdoblja za istu jedinicu. Provjerite duplikate.");
      if(datum<=danas)udio=zbroj||null;
    }
    return {udio,upozorenja:[...upozorenja]};
  }
  function opis(p){
    const z=p.zaposlenje;
    if(!z)return [];
    const retci=[];
    if(z.rok||z.izvor)retci.push(["Rok iz ugovora",[M.hrDatum(z.rok)||"Datum za provjeru",z.izvor].filter(Boolean).join(" · ")]);
    for(const [i,r] of redovi(p).entries()){
      const izvor=r.prilog?(nazivIzvora(p,r)||"Provjeriti vezu s ispravom"):"";
      retci.push(["Raspored "+(i+1),[r.jedinica||"Jedinica za provjeru",
        (M.hrDatum(r.od)||"Početak za provjeru")+" – "+(M.hrDatum(r.do)||"bez upisanog završetka"),
        r.udio==null?"Udio za provjeru":postotak(r.udio),izvor,r.izvor].filter(Boolean).join(" · ")]);
    }
    return retci;
  }
  function sazetak(p,danas){
    const {udio,upozorenja}=pregled(p,danas);
    const upisano=M.zaokruzi((p.postupak.udio_radnog_vremena||1)*100);
    return '<div class="zr-sazetak"><span>Udio u obračunu <b>'+postotak(upisano)+'</b></span>'+
      '<span>Prema rasporedu na dan '+M.hrDatum(danas)+' <b>'+(udio==null?"nema podataka":postotak(udio))+'</b></span></div>'+
      (upozorenja.length?'<ul class="zr-pazi">'+upozorenja.map(t=>'<li>'+e(t)+'</li>').join("")+'</ul>':"")+
      (udio!=null&&udio!==upisano&&!upozorenja.length?udio>=5?'<button type="button" class="gumb mali" data-zr-akcija="udio">Primijeni '+postotak(udio)+' u obračunu nastave</button>':
        '<p class="tekst">Udio za obračun mora biti najmanje 5 %.</p>':"");
  }
  // Datum dobiva upis kao u tekstu uz kalendar, a udio decimalni zarez. Bez preglednika ostaje obično polje.
  function polje(k,n,v,tip="text"){
    const datum=root.ZVANJE&&root.ZVANJE.datum;
    if(tip==="date"&&datum)return '<label class="polje">'+n+datum.polje('data-zr="'+k+'"',v)+'</label>';
    if(tip==="number")return '<label class="polje">'+n+'<input type="text" inputmode="decimal" autocomplete="off" maxlength="6" pattern="\\d{1,3}(?:[.,]\\d{1,2})?" data-zr="'+k+
      '" value="'+e(v==null?"":String(v).replace(".",","))+'"></label>';
    return '<label class="polje">'+n+'<input type="'+tip+'" data-zr="'+k+'" value="'+e(v)+'" '+(tip==="text"?'maxlength="500"':"")+'></label>';
  }
  function zapis(p,r,i){
    const veze=prilozi(p);
    return '<fieldset class="zr-red" data-zr-id="'+e(r.id)+'"><legend>Raspored '+(i+1)+'</legend>'+
      '<div class="zr-raspon">'+polje("od","Od",r.od,"date")+polje("do","Do uključivo",r.do,"date")+polje("udio","Udio (%)",r.udio,"number")+'</div>'+
      '<div class="dva">'+polje("jedinica","Ustanova ili jedinica",r.jedinica)+polje("izvor","Izvor ili članak ugovora",r.izvor)+'</div>'+
      ((veze.length||r.prilog)?'<label class="polje">Isprava iz stavke 4<select data-zr="prilog"><option value="">Bez poveznice</option>'+
        (r.prilog&&!nazivIzvora(p,r)?'<option selected value="'+e(r.prilog)+'">Isprava više nije povezana</option>':"")+
        veze.map(d=>'<option value="'+e(d.prilog)+'"'+(d.prilog===r.prilog?" selected":"")+'>'+e(nazivIzvora(p,d))+'</option>').join("")+'</select></label>':"")+
      '<button class="gumb mali" type="button" data-zr-akcija="ukloni">Ukloni raspored</button></fieldset>';
  }
  function prikaz(p,danas){
    const z=p.zaposlenje||{},r=redovi(p);
    return '<details class="rl-detalji zr" id="pocetak-zaposlenje"><summary>Radni odnos i raspored rada'+(r.length?" · "+r.length:"")+'</summary>'+
      '<div class="stupac g16"><p class="tekst16">Ako ugovor navodi rok, upišite ga da biste ga vidjeli uz rokove izbora na Pregledu. Datum početka rada prikazuje se i u stavci 4 izvješća.</p>'+
      '<div class="dva">'+polje("pocetakRada","Početak rada (dan. mjesec. godina.)",p.odbor?.pocetakRada)+polje("rok","Rok iz ugovora",z.rok,"date")+'</div>'+
      polje("izvor","Izvor ugovorenog roka",z.izvor)+
      '<p class="tekst">Za podijeljeno radno vrijeme dodajte raspored za svaku jedinicu. Za tekuće razdoblje ostavite završetak prazan. Udjele prenosite u obračun samo na svoj zahtjev.</p>'+
      '<div id="zr-retci" class="stupac g12">'+r.map((x,i)=>zapis(p,x,i)).join("")+'</div>'+
      '<div class="gumbi"><button type="button" class="gumb mali" data-zr-akcija="dodaj">Dodaj raspored</button><a href="#dopune-4">Isprave o zaposlenju</a></div>'+
      '<div id="zr-stanje" class="stupac g12" aria-live="polite">'+sazetak(p,danas)+'</div><p id="zr-poruka" class="sitno" role="status"></p></div></details>';
  }
  function povezi(api){
    const get=id=>document.getElementById(id);
    const spremi=()=>{
      const ok=api.save();
      get("zr-poruka").textContent=ok?"Spremljeno u pregledniku.":"Izmjene vrijede samo u ovoj kartici. Preuzmite kopiju.";
      get("zr-stanje").innerHTML=sazetak(api.get(),api.today());
    };
    function evidencija(p){return p.zaposlenje??={razdoblja:[]};}
    document.addEventListener("change",ev=>{
      const el=ev.target,k=el.dataset.zr;
      if(!k||!el.closest(".zr"))return;
      const p=api.get(),id=el.closest("[data-zr-id]")?.dataset.zrId;
      const udio=k==="udio"&&el.value?Number(el.value.replace(",",".")):null;
      if(!el.checkValidity()||el.type==="date"&&el.value&&!M.jeDatum(el.value)||udio!=null&&!(udio>=0.01&&udio<=100)){
        get("zr-poruka").textContent="Neispravan unos nije spremljen. Provjerite datum ili udio od 0,01 do 100 %.";
        el.reportValidity();return;
      }
      if(k==="pocetakRada"){
        p.odbor=p.odbor||{};
        p.odbor.pocetakRada=el.value.trim();
      }else{
        const r=id?redovi(p).find(x=>x.id===id):evidencija(p);
        if(!r||!(id?["jedinica","od","do","udio","izvor","prilog"]:["rok","izvor"]).includes(k))return;
        r[k]=k==="udio"?udio:el.value.trim();
      }
      spremi();
    });
    document.addEventListener("click",ev=>{
      const btn=ev.target.closest("[data-zr-akcija]");
      if(!btn)return;
      const p=api.get(),a=btn.dataset.zrAkcija,lista=get("zr-retci");
      if(a==="udio"){
        const {udio,upozorenja}=pregled(p,api.today());
        if(!udio||udio<5||upozorenja.length||!confirm("Primijeniti "+postotak(udio)+" umjesto "+postotak((p.postupak.udio_radnog_vremena||1)*100)+" pri provjeri nastavne norme? Broj sati ostaje isti."))return;
        p.postupak.udio_radnog_vremena=udio/100;
        spremi();return;
      }
      const r=evidencija(p).razdoblja;
      if(a==="dodaj")r.push({id:root.ZVANJE.pohrana.noviId(),od:"",do:"",jedinica:"",udio:null});
      else if(a==="ukloni"){
        const i=r.findIndex(x=>x.id===btn.closest("[data-zr-id]").dataset.zrId);
        if(i<0||!confirm("Ukloniti ovaj raspored? Isprave i udio u obračunu ostaju sačuvani."))return;
        r.splice(i,1);
      }else return;
      lista.innerHTML=r.map((x,i)=>zapis(p,x,i)).join("");
      spremi();
      if(a==="dodaj")lista.lastElementChild.querySelector("input").focus();
      else document.querySelector('[data-zr-akcija="dodaj"]').focus();
    });
  }
  const api={provjeri,pregled,opis,prikaz,povezi};
  if(node)module.exports=api;else root.ZVANJE.zaposlenje=api;
})(typeof window!=="undefined"?window:globalThis);
