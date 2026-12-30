/* Jedan zapis po radu. Potvrda uredništva može pokrivati više radova, a isti
   rad može imati više izvora. U predmet se ne unose naslovi ni imena autora. */
(function(root) {
  "use strict";
  const zaRad=d=>d?.rezim==="redovni" && d.oznaka==="B13" || d?.rezim==="prijelazni" && d.oznaka==="B6";
  const slova=s=>String(s||"").trim().normalize("NFC").toLocaleUpperCase("hr").replace(/\s+/g," ");
  const kljuc=s=>slova(s).replace(/[._-]/g,"");
  const kod=s=>typeof s==="string" && /^[A-Za-z][A-Za-z0-9._-]{0,19}$/.test(s);
  const hash=s=>typeof s==="string" && /^[a-f0-9]{64}$/.test(s);
  const niz=a=>Array.isArray(a)?a:[];
  const vrste={poziv:"Poziv na recenziju",dovrsena:"Dovršena, čeka potvrdu",potvrda:"Potvrđena recenzija"};
  function provjeri(p,M) {
    if (p.recenzije_primijeni!=null && typeof p.recenzije_primijeni!=="boolean") return "Nije poznat način provjere recenzija.";
    if (p.recenzije==null) return "";
    if (!Array.isArray(p.recenzije)) return "Nedostaje popis recenzija.";
    const uids=new Set();
    for (const [i,r] of p.recenzije.entries()) {
      if (!r || typeof r.uid!=="string" || !/^[\w-]{1,100}$/.test(r.uid) || uids.has(r.uid) ||
        !kod(r.oznaka) || typeof r.casopis!=="string" || r.casopis.length>180 ||
        r.datum!=null && !M.jeDatum(r.datum) || typeof r.vrsta!=="string" || !Object.hasOwn(vrste,r.vrsta) ||
        !Array.isArray(r.izvori) || !r.izvori.every(hash) ||
        r.nedostupni!=null && (!Array.isArray(r.nedostupni)||!r.nedostupni.every(hash)))
        return "Provjerite zapis recenzije na mjestu "+(i+1)+".";
      uids.add(r.uid);
    }
    return "";
  }
  // Izvornici uz članak i stavku 15. PDF koji je izradila aplikacija nije
  // druga potvrda uredništva. Čuvamo i više veza na isti izvornik.
  function datoteke(p) {
    const stavke=[...niz(p.doprinosi).filter(zaRad),...niz(p.odbor?.stavke).filter(d=>d?.id==="15"),p.evidencija?.["15"]];
    return stavke.flatMap(s=>niz(s?.dokazi)).filter(f=>f?.prilog && hash(f.sha256) && !f.potvrda);
  }
  function izvori(p) {
    const dat=new Map(datoteke(p).map(f=>[f.sha256,f])), nazivi=new Map();
    for (const f of dat.values()) {
      const ime=slova(f.naziv);
      nazivi.set(ime,(nazivi.get(ime)||0)+1);
    }
    // Dvije inačice istog imena moraju se razlikovati i u nacrtu za povjerenstvo.
    for(const [k,f] of dat) if(nazivi.get(slova(f.naziv))>1)
      dat.set(k,{...f,naziv:f.naziv+" · "+k.slice(0,8)});
    return dat;
  }
  async function provjeriUvoz(p,dostupan) {
    if (!p.recenzije?.length) return;
    const trazeni=new Set(p.recenzije.flatMap(r=>r.izvori));
    for(const f of datoteke(p)) if(trazeni.has(f.sha256) && await dostupan(f)) trazeni.delete(f.sha256);
    for (const r of p.recenzije) {
      const nedostupni=r.izvori.filter(k=>trazeni.has(k));
      if (nedostupni.length) r.nedostupni=nedostupni;
      else delete r.nedostupni;
    }
  }
  function pregled(p,def,razina,M,danas) {
    const redovi=[], radovi=new Set(), casopisi=new Set(), potvrde=new Set();
    const od=M.djelatniIzbor(p.postupak), doDana=M.jeDatum(p.postupak.datum_pokretanja)?p.postupak.datum_pokretanja:null;
    const aktivno=Array.isArray(p.recenzije) && p.recenzije_primijeni!==false;
    const najmanje=def.najmanje[razina], izv=p.recenzije?.length?izvori(p):null;
    let za_provjeru=0;
    for(const r of niz(p.recenzije)) {
      const id=kljuc(r.oznaka), prilozi=[...new Set(r.izvori)].filter(k=>izv.has(k) && !r.nedostupni?.includes(k));
      let razlog="", provjera=false;
      if(r.vrsta==="poziv") razlog="Poziv, bez potvrde dovršetka";
      else if(!M.jeDatum(r.datum)) {razlog="Nedostaje datum dovršetka"; provjera=true;}
      else if(danas && r.datum>danas) {razlog="Budući datum"; provjera=true;}
      else if(od && r.datum<=od) razlog="Do posljednjeg izbora";
      else if(doDana && r.datum>doDana) razlog="Nakon pokretanja postupka";
      else if(!od && p.postupak.sadasnje!=="nema") {razlog="Nedostaje datum izbora"; provjera=true;}
      else if(!slova(r.casopis)) {razlog="Nedostaje časopis"; provjera=true;}
      else if(r.vrsta!=="potvrda") {razlog="Čeka potvrdu uredništva"; provjera=true;}
      else if(!prilozi.length) {razlog="Nedostaje izvor potvrde"; provjera=true;}
      else if(radovi.has(id)) {razlog="Ponovljena oznaka rada"; provjera=true;}
      if (!razlog) {
        radovi.add(id);
        casopisi.add(slova(r.casopis));
        prilozi.forEach(k=>potvrde.add(k));
      }
      const manjka=new Set(r.izvori).size-prilozi.length;
      if(manjka && r.vrsta==="potvrda") provjera=true;
      if(provjera) za_provjeru++;
      const naziv=prilozi.map(k=>izv.get(k).naziv).filter(Boolean);
      if(manjka) naziv.push("Nedostupno priloga · "+manjka);
      redovi.push({oznaka:r.oznaka,casopis:r.casopis,datum:r.datum,izvori:naziv,ubrojeno:!razlog,
        opis:razlog || "Potvrđeno u razdoblju"});
    }
    const sazetak="Recenzije · "+def.oznaka+" · potvrđeni radovi "+radovi.size+" od potrebnih "+najmanje+
      " · časopisi "+casopisi.size+" · potvrde uredništava "+potvrde.size;
    return {oznaka:def.oznaka,aktivno,broj:radovi.size,casopisi:casopisi.size,potvrde:potvrde.size,
      najmanje,ukupno:redovi.length,za_provjeru,sazetak,redovi,od,do:doDana,izvor:def.izvor};
  }
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const aktivacija="Provjeravajte prijavljeni kriterij prema popisu u oba postupka. Ako nema dovoljno potvrđenih radova, kriterij će ostati izvan zbroja.";
  function prikaz(p,put,d,veza) {
    const r=put.recenzije, M=root.ZVANJE.motor;
    const dat=r.ukupno?izvori(p):null;
    const detalji=r.redovi.map((x,i)=>{
      const row=p.recenzije[i];
      const veze=[...new Set(row.izvori)].map(k=>dat.has(k)&&!row.nedostupni?.includes(k)?veza(dat.get(k)):"Izvor nije dostupan");
      return '<div class="rec-red"><div class="stupac g4"><strong>'+e(x.oznaka+" · "+(x.casopis||"Bez časopisa"))+'</strong><span>'+
        e([M.hrDatum(x.datum),x.opis].filter(Boolean).join(" · "))+'</span>'+
        (veze.length?'<div class="rec-veze">'+veze.join(" ")+'</div>':"")+'</div>'+
        '<button type="button" class="gumb mali" data-rec-uredi="'+i+'" aria-label="Uredi '+e(x.oznaka)+'">Uredi</button></div>';
    }).join("");
    const rok=[r.od?"nakon "+M.hrDatum(r.od):p.postupak.sadasnje==="nema"?"bez prethodnog izbora":"provjerite datum posljednjeg izbora",
      r.do?"do "+M.hrDatum(r.do):""].filter(Boolean).join(" i ").replace(/\.$/,"");
    const uputa=r.aktivno ? (r.broj<r.najmanje?"Broj radova koje još treba potvrditi · "+(r.najmanje-r.broj):
      !d?.ubrojen?"Označite "+r.oznaka+" ako želite prijaviti kriterij.":d.stanje!=="dokumentirano"?"Provjerite cijeli kriterij i odaberite stanje.":"") :
      r.ukupno?"I dalje vrijedi ručno uneseno stanje. Popis se zasad prikazuje za provjeru.":"";
    return '<details id="doprinosi-recenzije"><summary>'+(r.ukupno||r.aktivno?e(r.sazetak):"Popis recenziranih radova")+
      '</summary><div class="stupac g12"><p class="tekst16">Upišite svaki rad jednom. Priložite potvrdu uredništva uz ovaj kriterij ili uz <a href="#dopune-15">stavku 15</a>. Jedna potvrda može vrijediti za više radova.</p>'+
      '<p class="sitno">Razdoblje · '+e(rok)+'. Broje se samo dovršene recenzije s potvrdom uredništva. Časopisi i potvrde odnose se na te radove.</p>'+
      (uputa?'<p>'+e(uputa)+'</p>':"")+
      (detalji?'<div>'+detalji+'</div>':"")+
      '<div class="gumbi"><button type="button" class="gumb" data-rec-dodaj>Dodaj recenziju</button>'+
      (r.ukupno&&!r.aktivno?'<button type="button" class="gumb mali" data-rec-primijeni>Primijeni popis na kriterij</button>':"")+
      (r.aktivno&&!r.ukupno?'<button type="button" class="gumb mali" data-rec-rucno>Vrati ručnu procjenu</button>':"")+
      '</div><p role="status" class="sitno"></p></div></details>';
  }
  function prikazi() {
    const el=root.document.getElementById("doprinosi-recenzije");
    if(!el)return;
    if(el.closest("[hidden]")) el.dispatchEvent(new Event("otkrij-kriterij",{bubbles:true}));
    el.open=true;
    el.querySelector("summary").focus({preventScroll:true});
    el.scrollIntoView({block:"start"});
  }
  function povezi(app) {
    const box=root.document.getElementById("doprinosi-recenzije");
    if(!box)return;
    const {predmet:p,dan,spremi}=app, Z=root.ZVANJE;
    const lista=niz(p.recenzije);
    const napomena=box.querySelector("[role=status]");
    box.addEventListener("click",ev=>{
      const b=ev.target.closest("button"); if(!b)return;
      if(b.matches("[data-rec-primijeni],[data-rec-rucno]")){
        const primijeni=b.hasAttribute("data-rec-primijeni");
        if(!root.confirm(primijeni?aktivacija:"Vratiti ručno uneseno stanje recenzija? Provjerite treba li kriterij biti u zbroju."))return;
        try {spremi(lista,primijeni);prikazi();}
        catch(err){napomena.textContent=err.message;}
      } else if(b.matches("[data-rec-uredi],[data-rec-dodaj]")) otvori(lista[b.dataset.recUredi]);
    });
    function otvori(stari) {
      const prvi=!Array.isArray(p.recenzije) || (!lista.length && p.recenzije_primijeni===false);
      const rucno=prvi && p.doprinosi.some(d=>zaRad(d) && (d.stanje==="dokumentirano" || d.ubrojen && d.ostvareno));
      const dat=izvori(p);
      const zauzeto=new Set(lista.map(x=>kljuc(x.oznaka)));
      let n=1;
      while(zauzeto.has("R"+n)) n++;
      const r=stari || {uid:Z.pohrana.noviId(),oznaka:"R"+n,datum:null,casopis:"",vrsta:"dovrsena",izvori:[]};
      const dijalog=root.document.createElement("dialog");
      const prikazDatuma=iso=>iso?iso.split("-").reverse().join("/"):"";
      dijalog.className="rec-obrazac";
      dijalog.setAttribute("aria-labelledby","rec-naslov");
      const prilozi=Array.from(dat,([k,f])=>'<label class="kvacica"><input type="checkbox" name="izvor" value="'+k+'"'+
        (r.izvori.includes(k)?" checked":"")+'>'+e(f.naziv)+(r.nedostupni?.includes(k)?" · provjerite dostupnost":"")+'</label>').join("");
      dijalog.innerHTML='<form class="stupac g12"><h2 id="rec-naslov">'+(stari?"Uredi recenziju":"Dodaj recenziju")+'</h2>'+
        '<p class="tekst">Koristite vlastitu kratku oznaku. Izostavite naslov, šifru rukopisa iz časopisa i imena autora. Za novi krug recenzije istog rada uredite postojeći zapis.</p>'+
        '<div class="rec-polja"><label class="polje">Oznaka rada<input name="oznaka" required maxlength="20" value="'+e(r.oznaka)+'"></label>'+
        '<div class="polje"><label for="rec-datum">Datum dovršetka</label><div class="rec-datum">'+
        '<input id="rec-datum" name="datum" type="text" inputmode="numeric" placeholder="DD/MM/GGGG" autocomplete="off" maxlength="24" value="'+e(prikazDatuma(r.datum))+'">'+
        '<input type="date" name="kalendar" class="izbor-kalendar" max="'+e(dan)+'" aria-label="Odaberi datum dovršetka u kalendaru" value="'+e(r.datum)+'"></div></div></div>'+
        '<label class="polje">Časopis ili zbornik<input name="casopis" list="rec-casopisi" maxlength="180" value="'+e(r.casopis)+'"></label>'+
        '<datalist id="rec-casopisi">'+[...new Set(lista.map(x=>x.casopis).filter(Boolean))].map(c=>'<option value="'+e(c)+'"></option>').join("")+'</datalist>'+
        '<label class="polje">Stanje recenzije<select name="vrsta">'+Object.entries(vrste).map(([v,naziv])=>
          '<option value="'+v+'"'+(r.vrsta===v?" selected":"")+'>'+e(naziv)+'</option>').join("")+'</select></label>'+
        '<fieldset><legend>Potvrde uredništva za ovaj rad</legend>'+(prilozi||'<p class="tekst">Spremite nedovršeni zapis pa uz kriterij odaberite „Dodaj dokaz”.</p>')+
        (r.izvori.some(k=>!dat.has(k))?'<p class="tekst">Ranije povezani izvor nije u predmetu. Povežite ga nakon ponovnog učitavanja.</p>':"")+'</fieldset>'+
        '<label class="kvacica" hidden><input type="checkbox" name="potvrdi">Potvrđujem da odabrane isprave dokazuju dovršenu recenziju ovog rada.</label>'+
        '<label class="kvacica" hidden><input type="checkbox" name="razlicit"><span></span></label>'+
        (prvi?(rucno?'<label class="kvacica"><input type="checkbox" name="primijeni">'+aktivacija+'</label>':
          '<p class="sitno">Od prvog zapisa popis se primjenjuje na recenzije u oba postupka. Kriterij se broji samo ako je prijavljen i ima dovoljno potvrđenih radova.</p>'):"")+
        '<p role="alert"></p><div class="gumbi"><button class="gumb puni" type="submit">Spremi recenziju</button>'+
        '<button class="gumb" type="button" data-rec-odustani>Odustani</button>'+
        (stari?'<button class="dk-natrag" type="button" data-rec-ukloni>Ukloni zapis</button>':"")+'</div></form>';
      root.document.body.append(dijalog);
      const form=dijalog.querySelector("form"),f=form.elements;
      const greska=dijalog.querySelector("[role=alert]");
      const promjena=()=>{
        const potvrda=f.vrsta.value==="potvrda", poziv=f.vrsta.value==="poziv";
        f.datum.disabled=f.kalendar.disabled=poziv;
        f.potvrdi.parentElement.hidden=!potvrda;
        f.potvrdi.required=potvrda;
        const datum=Z.datum.procitaj(f.datum.value);
        const a=lista.filter(x=>x!==stari && x.vrsta!=="poziv" && datum && datum===x.datum &&
          slova(f.casopis.value) && slova(f.casopis.value)===slova(x.casopis));
        f.razlicit.parentElement.hidden=poziv||!a.length;
        f.razlicit.required=!f.razlicit.parentElement.hidden;
        f.razlicit.parentElement.querySelector("span").textContent="U istom časopisu istog je dana već upisano "+a.map(x=>x.oznaka).join(", ")+". Potvrđujem da je ovo drugi rad.";
      };
      form.oninput=ev=>{
        if(ev.target===f.kalendar) f.datum.value=prikazDatuma(f.kalendar.value);
        if(ev.target===f.datum) f.kalendar.value=Z.datum.procitaj(f.datum.value)||"";
        if(!["potvrdi","razlicit","primijeni"].includes(ev.target.name)) { f.razlicit.checked=false; f.potvrdi.checked=false; }
        greska.textContent="";promjena();
      };
      promjena();
      dijalog.onclose=()=>dijalog.remove();
      dijalog.querySelector("[data-rec-odustani]").onclick=()=>dijalog.close();
      const primijeni=()=>prvi?(!rucno||f.primijeni.checked):p.recenzije_primijeni!==false;
      function zavrsi(zapisi) {
        try {
          if(!box.isConnected)throw Error("Predmet se promijenio. Otvorite popis ponovno.");
          spremi(zapisi,primijeni());dijalog.close();prikazi();
        }catch(err){greska.textContent=err.message;}
      }
      if(stari)dijalog.querySelector("[data-rec-ukloni]").onclick=()=>{
        if(root.confirm("Ukloniti "+stari.oznaka+" iz popisa i preračunati broj radova? Priložene isprave ostaju u predmetu."))zavrsi(lista.filter(x=>x!==stari));
      };
      form.onsubmit=async ev=>{
        ev.preventDefault();
        const oznaka=f.oznaka.value.trim(), datum=f.datum.disabled?null:Z.datum.procitaj(f.datum.value)||null;
        const casopis=f.casopis.value.replace(/\s+/g," ").trim(),vrsta=f.vrsta.value;
        const veze=new FormData(form).getAll("izvor");
        if(!kod(oznaka)) {greska.textContent="Koristite kratku oznaku koja počinje slovom, primjerice R1.";return;}
        if(!f.datum.disabled && f.datum.value.trim() && !datum) {greska.textContent="Upišite valjan datum dovršetka u obliku DD/MM/GGGG.";return;}
        if(datum && datum>dan) {greska.textContent="Datum dovršetka ne može biti u budućnosti.";return;}
        if(lista.some(x=>x!==stari && kljuc(x.oznaka)===kljuc(oznaka))) {
          greska.textContent="Oznaka već postoji. Za dodatnu potvrdu uredite postojeći zapis.";return;
        }
        if(vrsta==="potvrda" && (!datum||!casopis||!veze.length)) {
          greska.textContent="Za potvrdu upišite časopis i datum te odaberite potvrdu uredništva. Možete spremiti zapis koji čeka potvrdu.";return;
        }
        const novi={uid:r.uid,oznaka,datum,casopis,vrsta,izvori:veze};
        const submit=form.querySelector("[type=submit]");
        submit.disabled=true;
        try {
          await provjeriUvoz({...p,recenzije:[novi]},async a=>{
            const file=await Z.datoteke.dohvati(a.prilog);
            return !!file && await Z.citanje.sha(file.podaci)===a.sha256;
          });
          if(!dijalog.open)return;
          if(novi.nedostupni?.length && vrsta==="potvrda") {greska.textContent="Provjerite izvor. Vratite nedostupni prilog iz arhive ili ga odznačite.";return;}
          zavrsi(stari?lista.map(x=>x===stari?novi:x):[...lista,novi]);
        }catch(err){greska.textContent="Prilog nije moguće provjeriti. Provjerite lokalnu pohranu.";}
        finally{submit.disabled=false;}
      };
      dijalog.showModal();
    }
  }
  const api={zaRad,provjeri,izvori,provjeriUvoz,pregled,prikaz,prikazi,povezi};
  if(typeof module!=="undefined" && module.exports) module.exports=api;
  else {root.ZVANJE=root.ZVANJE||{}; root.ZVANJE.recenzije=api;}
})(typeof window!=="undefined"?window:globalThis);
