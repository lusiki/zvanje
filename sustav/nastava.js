/* Jedna evidencija za nastavu i nacrt. Izračun je prijedlog do zasebnog prijenosa. */
(function(root) {
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const M=node?require("./motor.js"):root.ZVANJE.motor;
  const D=node?require("./datoteke.js"):root.ZVANJE.datoteke;
  const list=a=>Array.isArray(a)?a.filter(x=>x && typeof x==="object"):[];
  const subject=p=>p?.opci_uvjeti?.nastava??{};
  const rows=p=>list(subject(p).redovi);
  // Ukupni sati bez popisa kolegija čuvaju se zasebno. Jedan izvornik
  // može dati ili kolegije ili jedan zbroj, nikada oboje.
  const summaries=p=>list(subject(p).zbrojevi);
  const excludedTotals=p=>list(subject(p).izdvojeni_zbrojevi);
  const pending=p=>list(subject(p).za_usporedbu);
  const history=p=>list(subject(p).izostavljeni);
  const num=n=>Number.isFinite(n) && n>=0;
  const fmt=n=>num(n)?M.broj(n):"—";
  const norme=(n,godisnje=false)=>{
    const jedna=Number.isInteger(n)&&n%10===1&&n%100!==11;
    const dvije=Number.isInteger(n)&&n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14);
    const pridjev=godisnje?(jedna?"godišnja ":dvije?"godišnje ":"godišnjih "):"";
    return fmt(n)+" "+pridjev+(jedna?"norma":dvije?"norme":"normi");
  };
  const text=s=>typeof s==="string"?s.trim():"";
  const join=a=>a.filter(Boolean).join(" · ");
  const source=r=>join([text(r.izvor_sati?.naziv),r.izvor_sati?.redak?"redak "+r.izvor_sati.redak:""]);
  const sameHours=(a,b)=>["radni_sati","norma_sati","kontaktni_sati"].every(k=>(a[k]??null)===(b[k]??null));
  const sum=(records,read)=>records.length && records.every(r=>num(read(r)))?
    records.reduce((n,r)=>n+read(r),0):null;

  function years(s) {
    const m=/^((?:19|20)\d{2})\.?(?:\s*\/\s*(\d{2}|\d{4})\.?)?$/.exec(String(s??"").trim());
    if(!m)return null;
    const a=Number(m[1]), b=!m[2]?a:a+1;
    return m[2] && !String(b).endsWith(m[2])?null:[a,b];
  }
  const period=r=>years(r.godina)?.join("/")||M.normNaziv(r.godina);
  const key=r=>[M.normNaziv(r.ustanova),period(r),M.normNaziv(r.kolegij)].join("|");
  const related=(a,b)=>key(a)===key(b);
  const identity=r=>r.izvor_sati?.sha256 && r.izvor_sati?.redak?
    r.izvor_sati.sha256+"/"+r.izvor_sati.redak:null;
  const display=r=>join([text(r.ustanova),r.godina,text(r.kolegij),source(r),
    num(r.norma_sati)?fmt(r.norma_sati)+" norma-sati":"",num(r.radni_sati)?fmt(r.radni_sati)+" radnih sati":"",
    num(r.kontaktni_sati)?fmt(r.kontaktni_sati)+" kontaktnih sati":"",text(r.jezik),locationName(r)]);

  // Broj retka odnosi se na prepoznate kolegije prije odabira. Ponovni uvoz
  // istog izvornika ne poništava ispravak, izdvajanje ni odluku o drugoj izvedbi.
  function oznaci(p,items) {
    const active=rows(p), other=pending(p), previous=[...active,...other,...history(p)];
    const seen=new Set(previous.map(identity).filter(Boolean)), counts=new Map(), first=[];
    for (const item of items) {
      const {file,row}=item, number=(counts.get(file.sha256)||0)+1;
      counts.set(file.sha256,number);
      row.izvor_sati={naziv:file.naziv,sha256:file.sha256,redak:number};
      item.duplicate=seen.has(identity(row))||summaries(p).some(r=>r.izvor_sati?.sha256===file.sha256);
      if(item.duplicate)continue;
      const old=active.find(x=>related(x,row))||other.find(x=>related(x,row))||first.find(x=>related(x,row));
      if(old) {
        const separate=first.includes(old) && old.izvor_sati.sha256===file.sha256 && !sameHours(row,old);
        item.usporedba=!separate;
        item.note=join([item.note,sameHours(row,old)?"Mogući duplikat.":"Različiti sati za isti kolegij.",
          "Usporedite s retkom "+display(old)+".",separate?"Provjerite jesu li izvedbe zasebne.":
          "Odabrani prijedlog čeka usporedbu u Nastavi. Neće zamijeniti ni povećati dosadašnji zbroj."]);
      }
      first.push(row);
    }
  }
  function dodaj(n,row,compare) {
    const field=compare?"za_usporedbu":"redovi";
    (n[field]??=[]).push(row);
  }
  function odaberi(n,index,choice) {
    const next=n.za_usporedbu?.[index];
    if(!next)throw Error("Ponovno otvorite usporedbu.");
    const active=n.redovi??=[];
    if(choice==="izostavi")(n.izostavljeni??=[]).push(next);
    else if(choice==="zasebno")active.push({...next,zasebna_izvedba:key(next)});
    else {
      const old=active[choice];
      if(!old||!related(old,next))throw Error("Odaberite odgovarajući redak.");
      (n.izostavljeni??=[]).push(old);
      active[choice]=next;
    }
    n.za_usporedbu.splice(index,1);
  }
  // Bez datuma izvođenja ni jedan dio godine koju presijeca izbor ne pripisujemo
  // razdoblju nakon izbora. Za takav redak korisnik unosi potvrđeni dio.
  // Akademska godina traje od 1. listopada do 30. rujna. Godina koja je završila
  // prije dana izbora ne traži podjelu sati. Jedna kalendarska godina uspoređuje se po godini.
  function razdoblje(r,datum) {
    if(!datum)return null;
    const y=years(r.godina), election=Number(datum.slice(0,4));
    if(y && y[0]!==y[1]) {
      if(y[0]+"-10-01">=datum)return r.radni_sati;
      if(y[1]+"-09-30"<datum)return 0;
    } else if(y) {
      if(y[0]>election)return r.radni_sati;
      if(y[1]<election)return 0;
    }
    return r.nakon_datuma===datum && num(r.radni_nakon) && r.radni_nakon<=r.radni_sati?r.radni_nakon:null;
  }
  const locationName=r=>r.mjesto_nastave==="hr"?"U Hrvatskoj":
    r.mjesto_nastave==="gost"?"Gostovanje u inozemstvu":"";
  function oznaka(r) {
    if(!num(r.kontaktni_sati) || !r.kontaktni_sati || !text(r.jezik) || !r.strani_jezik ||
        /^(hr|hrv|hrvatski|croatian)\b/.test(M.normNaziv(r.jezik)))return null;
    return r.mjesto_nastave==="hr"?"A13":r.mjesto_nastave==="gost"?"A12":null;
  }
  const naziv={A12:"Gostovanje u inozemstvu",A13:"Nastava u Hrvatskoj"};
  const certs=p=>list(subject(p).dokazi).map(d=>d.potvrda).filter(t=>t?.satnica);
  function provjeri(p) {
    const n=subject(p);
    if(typeof n!=="object" || Array.isArray(n))return ["Provjerite oblik nastavnih podataka."];
    const valid=s=>s==null||typeof s==="string";
    if(n.potvrdena_osnova!=null && (!num(n.potvrdena_osnova)||!n.potvrdena_osnova) ||
       !valid(n.potvrdeni_obuhvat))return ["Provjerite osnovu izračuna normi."];
    for (const field of ["redovi","za_usporedbu","izostavljeni","zbrojevi","izdvojeni_zbrojevi"]) {
      if(n[field]==null)continue;
      if(!Array.isArray(n[field]))return ["Provjerite popis kolegija."];
      for (const r of n[field]) {
        const src=r?.izvor_sati;
        if(!r || typeof r!=="object" || Array.isArray(r) ||
           field.endsWith("zbrojevi")&&(!src||src.redak!=null||!num(r.radni_sati)) ||
           ![r.ustanova,r.kolegij,r.jezik,r.mjesto_nastave,r.zasebna_izvedba].every(valid) ||
           !valid(r.godina)&&!Number.isInteger(r.godina) ||
           [r.norma_sati,r.radni_sati,r.kontaktni_sati,r.radni_nakon].some(v=>v!=null&&!num(v)) ||
           r.nakon_datuma!=null&&!M.jeDatum(r.nakon_datuma) ||
           r.strani_jezik!=null&&typeof r.strani_jezik!=="boolean" ||
           src!=null&&(!valid(src.naziv)||typeof src.sha256!=="string"||!/^[a-f0-9]{64}$/.test(src.sha256)||
             src.redak!=null&&(!Number.isSafeInteger(src.redak)||src.redak<1)))return ["Provjerite retke i izvore nastave."];
      }
    }
    return [];
  }
  function akademskeGodine(value) {
    const periods=new Set(), s=text(value);
    let prev=null;
    for(const m of s.matchAll(/\b(?:19|20)\d{2}\.?\s*\/\s*(?:\d{4}|\d{2})\.?/g)){
      const y=years(m[0]);
      if(!y)continue;
      periods.add(y[0]);
      if(prev && /^(?:do|[–—-])$/i.test(s.slice(prev.end,m.index).trim()))
        for(let i=prev.first+1;i<y[0];i++)periods.add(i);
      prev={first:y[0],end:m.index+m[0].length};
    }
    return periods;
  }
  function preklapanje(p) {
    const seen=new Set(), overlap=new Set(), entries=certs(p), totals=summaries(p);
    for(const t of entries){
      for(const value of akademskeGodine(t.satnica.razdoblje)){
        if(seen.has(value))overlap.add(value);
        seen.add(value);
      }
    }
    // Kada se kolegij naknadno doda, provjera ranijeg zbroja mora i dalje
    // vrijediti za točno one sate i izvor koji su bili u usporedbi.
    const scope=entries.map(t=>[t.sha256,t.satnica]);
    let unknown=false;
    if(totals.length && totals.length+rows(p).length>1){
      seen.clear();
      for (const r of [...rows(p),...totals]) {
        const periods=akademskeGodine(r.godina);
        if(!periods.size)unknown=true;
        for(const y of periods){
          if(totals.includes(r)&&seen.has(y))overlap.add(y);
          seen.add(y);
        }
        scope.push([r.izvor_sati?.sha256,r.godina,r.kolegij,r.radni_sati]);
      }
    }
    if(!overlap.size&&!unknown)return null;
    const id=JSON.stringify(scope);
    return {id,unknown,periods:[...overlap].sort().map(y=>y+"./"+(y+1)+".").join(", ")||"nepoznato razdoblje",open:subject(p).potvrdeni_obuhvat!==id};
  }
  function izracun(p) {
    const n=subject(p), courses=rows(p), totals=summaries(p), records=courses.concat(totals), datum=M.djelatniIzbor(p.postupak);
    const seen=new Set(), doubles=[], yearly=new Map(), open=[];
    const sources=new Set(courses.map(r=>r.izvor_sati?.sha256));
    for(const r of totals) {
      if(sources.has(r.izvor_sati?.sha256))doubles.push(r);
      sources.add(r.izvor_sati?.sha256);
    }
    for(const r of courses) {
      const k=key(r);
      if(seen.has(k)&&r.zasebna_izvedba!==k)doubles.push(r);
      seen.add(k);
      const yr=period(r);
      if(!yearly.has(yr))yearly.set(yr,[]);
      yearly.get(yr).push(r);
    }
    const wait=pending(p).length;
    const referenced=new Map([...records,...pending(p)].filter(r=>r.izvor_sati?.sha256)
      .map(r=>[r.izvor_sati.sha256,r.izvor_sati.naziv]));
    if(referenced.size){
      for(const file of D.priloziPredmeta(p))referenced.delete(file.sha256);
      for(const name of referenced.values())open.push("Nedostaje izvornik za nastavne sate · "+(name||"neimenovani prilog")+". Sati su sačuvani. Ponovno priložite ispravu.");
    }
    if(wait)open.push("Usporedite prijedloge za iste kolegije ("+wait+"). Do odluke ostaju izvan zbroja.");
    if(doubles.some(r=>totals.includes(r)))open.push("Ista isprava već daje sate. Izdvojite njezin zbroj ili pojedinačne kolegije.");
    if(doubles.some(r=>courses.includes(r)))open.push("Provjerite ponovljene kolegije. Označite zasebne izvedbe ili izdvojite duplikate.");
    const overlap=preklapanje(p);
    if(overlap?.open)open.push(overlap.unknown?"Za dio sati nedostaje razdoblje. Usporedite izvore prije prijenosa.":
      "Potvrde obuhvaćaju istu akademsku godinu · "+overlap.periods+" Usporedite kolegije prije prijenosa.");
    const factor=n.potvrdena_osnova===n.radni_sati_po_normi && num(n.radni_sati_po_normi) && n.radni_sati_po_normi>0?n.radni_sati_po_normi:null;
    const hours=a=>doubles.length?null:sum(a,r=>r.radni_sati);
    const work=hours(records), normHours=doubles.length?null:sum(records,r=>r.norma_sati);
    const after=datum && !doubles.length?sum(records,r=>razdoblje(r,datum)):null;
    const calc=h=>factor && num(h) && !doubles.length?h/factor:null;
    const total=calc(work), later=calc(after);
    if(!doubles.length && records.length && work==null)open.push("Za ukupnu normu nedostaju radni sati u popisu.");
    if(!doubles.length && datum && records.length && after==null)open.push("Razdoblje nije podijeljeno automatski. Za sate nakon izbora "+M.hrDatum(datum)+" provjerite označene retke. Ukupnu normu možete izračunati i bez te podjele.");
    if(work!=null && !factor)open.push("Za izračun normi provjerite broj radnih sati u jednoj normi.");
    if((total!=null && num(n.normi_kumulativno) && Math.abs(total-n.normi_kumulativno)>.005) ||
       (later!=null && num(n.normi_nakon_izbora) && Math.abs(later-n.normi_nakon_izbora)>.005))
      open.push("Izračun iz sati razlikuje se od upisanih normi. Usporedite izvore prije prijenosa.");
    for(const r of records)if(num(r.kontaktni_sati)&&num(r.radni_sati)&&r.kontaktni_sati>r.radni_sati)
      open.push(join([r.ustanova,r.godina,r.kolegij,source(r),"Kontaktni sati ("+fmt(r.kontaktni_sati)+") premašuju radne sate ("+fmt(r.radni_sati)+"). Provjerite obje vrijednosti na potvrdi."]));
    const years=[...yearly.values()].map(group=>({godina:group[0].godina,sati:hours(group),norme:calc(hours(group))}));
    const other=records.filter(r=>r.kontaktni_sati>0 && r.strani_jezik && !oznaka(r));
    if(other.length)open.push("Provjerite jezik i mjesto izvođenja za kontaktne sate ("+other.length+").");
    const contacts={};
    for(const code of Object.keys(naziv)){
      const selection=records.filter(r=>oznaka(r)===code);
      if(selection.length && !doubles.length)contacts[code]=sum(selection,r=>r.kontaktni_sati);
    }
    return {open,wait,overlap,doubles,work,normHours,after,datum,factor,total,later,years,contacts};
  }
  const otvoreno=p=>izracun(p).open;
  const contact=(x,code)=>x.contacts[code]!=null?code+" · "+naziv[code]+" na stranom jeziku · "+fmt(x.contacts[code])+" kontaktnih sati za provjeru.":"";
  function prijenos(p) {
    const x=izracun(p), n=subject(p);
    if(x.wait || x.overlap?.open || x.total==null)throw Error("Prije prijenosa provjerite kolegije i osnovu izračuna.");
    if(x.later==null && n.normi_nakon_izbora!=null && n.normi_nakon_izbora>x.total)
      throw Error("Postojeća norma nakon izbora veća je od predloženog ukupnog iznosa. Provjerite razdoblje.");
    n.normi_kumulativno=x.total;
    if(x.later!=null)n.normi_nakon_izbora=x.later;
    n.stanje="za_potvrdu";
  }

  function izvjesce(p,redovni,kratko=false) {
    const x=izracun(p), lines=[];
    for(const r of summaries(p))lines.push("Zbroj s potvrde bez pojedinačnih kolegija · "+display(r)+
      (x.datum&&r.nakon_datuma===x.datum&&num(r.radni_nakon)?" · nakon izbora "+fmt(r.radni_nakon)+" radnih sati":""));
    if(x.factor && (rows(p).length || summaries(p).length)) {
      lines.push("Izračun za provjeru · "+fmt(x.factor)+" radnih sati po godišnjoj normi. Ukupno "+fmt(x.work)+" radnih sati · "+norme(x.total)+"."+
        (x.datum?" Nakon izbora "+M.hrDatum(x.datum)+" · "+fmt(x.after)+" radnih sati · "+norme(x.later)+".":""));
    }
    if(!kratko)for(const r of rows(p))if(source(r)||num(r.kontaktni_sati)||num(r.radni_nakon))
      lines.push(join([r.kolegij,r.godina,source(r),num(r.kontaktni_sati)?fmt(r.kontaktni_sati)+" kontaktnih sati":"",
        text(r.jezik),locationName(r),x.datum && r.nakon_datuma===x.datum && num(r.radni_nakon)?fmt(r.radni_nakon)+" radnih sati nakon izbora":""]));
    if(redovni)for(const code of Object.keys(x.contacts))lines.push(contact(x,code));
    return [...lines,...x.open];
  }

  // Predloži djelitelj samo uz izričitu jedinicu mjere i bez izjednačavanja
  // norma-sati, kontaktnih sati i radnih sati.
  function osnove(tekst) {
    const pattern=/\b(?:(?:jedna|1)\s+)?(?:standardna\s+)?godišnja\s+(?:nastavna\s+)?norma\s*(?:iznosi|=|:|je)\s*(\d{1,5}(?:[.,]\d{1,2})?)\s+radnih\s+sati\b/giu;
    return [...tekst.matchAll(pattern)].map(m=>Number(m[1].replace(",","."))).filter(n=>n>0);
  }
  function attachmentList(p) {
    const files=[...list(subject(p).dokazi),...list(list(p.odbor?.stavke).find(s=>s.id==="11")?.dokazi)];
    return [...new Map(files.filter(f=>f.prilog&&!f.potvrda&&f.sha256).map(f=>[f.sha256,f])).values()];
  }
  const cekaCitanje=(p,u)=>!!u&&u.ostvareno_broj==null&&!rows(p).length&&!summaries(p).length&&!pending(p).length&&attachmentList(p).length>0;
  const api={izracun,otvoreno,oznaci,dodaj,odaberi,prijenos,izvjesce,provjeri,osnove,cekaCitanje};
  if(node){module.exports=api;return;}
  const Z=root.ZVANJE;
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const btn=(action,label,i="",extra="")=>'<button type="button" class="gumb mali" data-nt="'+action+'" data-nt-i="'+i+'" '+extra+'>'+e(label)+'</button>';
  const original=file=>file?'<button type="button" class="nt-izvor" data-a="otvori-prilog" data-id="'+e(file.prilog)+'" data-n="'+e(file.naziv)+'" data-sha="'+e(file.sha256)+'">Otvori izvornik</button>':"";
  const bezPodjele=(r,datum)=>datum&&num(r.radni_sati)&&razdoblje(r,datum)==null;
  function prikaz(p,redovni) {
    const x=izracun(p), records=rows(p), saved=summaries(p), files=attachmentList(p), hasHours=records.length+saved.length>0;
    const link=r=>original(files.find(f=>f.sha256===r.izvor_sati?.sha256));
    const split=r=>bezPodjele(r,x.datum)?'<p class="nt-pozor">Provjerite dio nakon izbora.</p>':
      num(r.radni_nakon) && x.datum && x.datum===r.nakon_datuma?'<p class="tekst">Nakon izbora · '+fmt(r.radni_nakon)+' radnih sati</p>':"";
    const compare=(r,i)=>{
      const old=records.map((record,j)=>({record,j})).filter(t=>related(t.record,r));
      return '<div class="nt-provjera stupac g8"><b>'+e(r.kolegij)+' · '+e(r.godina)+'</b>'+
        old.map(t=>'<p>U popisu · '+e(display(t.record))+' '+link(t.record)+'</p>').join("")+
        '<p>Prijedlog · '+e(display(r))+' '+link(r)+'</p>'+
        (old.length?'<p class="tekst">Zamjena izdvaja cijeli prethodni redak. Sačuvani redak možete vratiti na provjeru.</p>':"")+
        '<div class="gumbi">'+old.map(t=>btn("zamijeni",old.length===1?"Zamijeni redak":"Zamijeni redak "+(t.j+1),i,'data-nt-old="'+t.j+'"')).join("")+
        btn("izostavi","Izostavi prijedlog",i)+btn("zasebno",old.length?"Dodaj kao zasebnu izvedbu":"Uvrsti u popis",i)+'</div></div>';
    };
    const row=(r,i)=>'<div class="nt-stavka"><div><b>'+e(r.kolegij)+'</b><p class="tekst">'+e(display({...r,kolegij:""}))+' '+link(r)+'</p>'+
      split(r)+
      (x.doubles.includes(r)?'<p class="nt-pozor">Provjerite je li ovo zasebna izvedba.</p>':"")+'</div>'+
      '<div class="gumbi">'+btn("uredi","Uredi",i,'aria-label="Uredi kolegij '+e(r.kolegij)+'"')+btn("izdvoji","Izdvoji",i)+
      (x.doubles.includes(r)?btn("potvrdi","Potvrdi zasebnu izvedbu",i):"")+'</div></div>';
    const totals=hasHours?'<div class="nt-zbroj"><div><span>Radni sati</span><b>'+fmt(x.work)+'</b></div>'+
      (x.normHours!=null?'<div><span>Norma-sati</span><b>'+fmt(x.normHours)+'</b></div>':"")+
      '<div><span>Godišnje norme ukupno</span><b>'+fmt(x.total)+'</b></div>'+
      (x.datum?'<div><span>Nakon izbora '+e(M.hrDatum(x.datum))+'</span><b>'+fmt(x.after)+' sati · '+norme(x.later)+'</b></div>':"")+'</div>'+
      (redovni?Object.keys(x.contacts).map(code=>'<p class="tekst16">'+e(contact(x,code))+' <a href="#doprinosi-'+code+'">Provjeri '+code+'</a></p>').join(""):"")+
      '<p class="tekst">'+(x.factor?'Jedna norma · '+fmt(x.factor)+' radnih sati. ':"")+'Crtica označava podatak koji nedostaje. Tek prijenos mijenja upisane norme.</p>':"";
    const courses=records.length?'<details'+(records.length<=3||x.doubles.length?' open':'')+'><summary>Kolegiji po godinama ('+records.length+')</summary>'+
      '<div class="stupac g4">'+x.years.map(y=>'<p class="tekst">'+e(y.godina||"Bez godine")+' · '+fmt(y.sati)+' radnih sati · '+norme(y.norme)+'</p>').join("")+'</div>'+
      '<div class="nt-redovi">'+records.map(row).join("")+'</div></details>':"";
    return '<section id="nt-popis" class="stupac g12" tabindex="-1"><h3>Kolegiji i izračun normi</h3>'+
      (!hasHours?'<p class="tekst">'+(files.length?'Prilozi su spremljeni. Odaberite „Izračunaj iz priloga” za pregled sati i prijedlog normi.':
        'Priložite potvrde o nastavi za automatski izračun ili dodajte kolegij ručno.')+'</p>':"")+
      '<div class="gumbi">'+(files.length?'<button type="button" class="gumb'+(hasHours?' mali':' puni')+'" data-nt="izracun">Izračunaj iz priloga ('+files.length+')</button>':"")+
      btn("novi","Dodaj kolegij")+'</div>'+
      '<p role="status" id="nt-poruka"></p>'+totals+
      x.open.map(s=>'<p class="nt-pozor">'+e(s)+'</p>').join("")+pending(p).map(compare).join("")+
      (x.overlap?'<div class="gumbi">'+(x.overlap.open?btn("obuhvat","Potvrđujem da sam provjerio/la preklapanje"):
        '<span>Provjereno preklapanje · '+e(x.overlap.periods)+'</span>'+btn("obuhvat","Vrati na provjeru"))+'</div>':"")+
      (hasHours?'<div class="gumbi">'+
      (x.total!=null&&!x.wait&&!x.overlap?.open?'<button type="button" class="gumb puni" data-nt="prijenos">Pregledaj prijenos normi</button>':"")+
      btn("osnova",x.factor?"Promijeni osnovu":"Provjeri osnovu izračuna")+'</div>':"")+
      saved.map((r,i)=>'<div class="nt-stavka"><div><b>Zbroj s potvrde</b><p class="tekst">'+e(display(r))+' '+link(r)+'</p>'+split(r)+'</div>'+
        '<div class="gumbi">'+(bezPodjele({...r,nakon_datuma:null},x.datum)?btn("podjela","Sati nakon izbora",i):"")+btn("ukloni-zbroj","Izdvoji zbroj",i)+'</div></div>').join("")+
      courses+
      (excludedTotals(p).length?'<details><summary>Izdvojeni zbrojevi ('+excludedTotals(p).length+')</summary>'+
      excludedTotals(p).map((r,i)=>'<div class="nt-stavka"><div><p>'+e(display(r))+' '+link(r)+'</p>'+split(r)+'</div>'+btn("vrati-zbroj","Vrati zbroj",i)+'</div>').join("")+'</details>':"")+
      (history(p).length?'<details><summary>Izdvojeni retci ('+history(p).length+')</summary>'+
      history(p).map((r,i)=>'<div class="nt-stavka"><p>'+e(display(r))+' '+link(r)+'</p>'+btn("vrati","Vrati na provjeru",i)+'</div>').join("")+'</details>':"")+
      '</section>';
  }
  function doprinos(p,code,rezim) {
    if(rezim!=="redovni"||!Object.hasOwn(naziv,code))return "";
    const label=contact(izracun(p),code);
    return label?'<span class="tekst">'+e(label)+' <a href="#opci-nastava">Provjeri kolegije</a></span>':"";
  }
  const field=(k,label,v="",decimal=false)=>'<label class="polje">'+e(label)+'<input name="'+k+'" maxlength="'+(decimal?14:220)+'" '+
    (decimal?'inputmode="decimal" ':"")+'value="'+e(v??"")+'"></label>';
  const check=(name,label,checked=false)=>'<label class="kvacica"><input type="checkbox" name="'+name+'"'+(checked?" checked":"")+'>'+e(label)+'</label>';
  const option=(value,label,selected)=>'<option value="'+e(value)+'"'+(selected?" selected":"")+'>'+e(label)+'</option>';
  function numeric(f,k) {
    const str=f[k].value.trim();
    if(!str)return null;
    if(!/^\d+(?:[.,]\d+)?$/.test(str))throw Error("Provjerite broj u polju „"+f[k].closest("label").textContent+"”.");
    return Number(str.replace(",","."));
  }
  function editor(p,index) {
    const datum=M.djelatniIzbor(p.postupak), base=rows(p)[index]||{}, files=attachmentList(p);
    const sourceFile=files.find(f=>f.sha256===base.izvor_sati?.sha256);
    const parts='<div class="nt-polja">'+field("ustanova","Ustanova",base.ustanova)+field("godina","Godina, npr. 2025./2026.",base.godina)+'</div>'+
      field("kolegij","Kolegij",base.kolegij)+
      '<label class="polje">Izvor<select name="izvor">'+option("",sourceFile?"Ručni unos":source(base)||"Ručni unos",!sourceFile)+
      files.map((f,i)=>option(i,f.naziv,sourceFile===f)).join("")+'</select></label>'+
      '<p class="tekst">Unesite samo sate za ovaj kolegij. Polja bez potvrđenih podataka ostavite prazna.</p>'+
      '<div class="nt-polja">'+field("norma_sati","Norma-sati",base.norma_sati,true)+field("radni_sati","Radni sati",base.radni_sati,true)+
      (datum?field("radni_nakon","Od toga nakon izbora "+M.hrDatum(datum),base.nakon_datuma===datum?base.radni_nakon:null,true):"")+'</div>'+
      (datum?'<p class="tekst">U godini koju presijeca izbor upišite potvrđeni dio. Za ostale godine aplikacija sama provjerava razdoblje.</p>':"")+
      '<div class="nt-polja">'+field("kontaktni_sati","Kontaktni sati",base.kontaktni_sati,true)+field("jezik","Jezik nastave",base.jezik)+'</div>'+
      '<label class="polje">Mjesto izvođenja<select name="mjesto_nastave">'+option("","Drugo ili nepoznato",!base.mjesto_nastave)+
      option("hr","Učilište u Hrvatskoj",base.mjesto_nastave==="hr")+option("gost","Gostujući nastavnik na inozemnom učilištu",base.mjesto_nastave==="gost")+'</select></label>'+
      check("strani_jezik","Potvrđujem da je nastava održana na stranom jeziku.",base.strani_jezik);
    return {title:index==null?"Dodaj kolegij":"Uredi kolegij",parts,label:"Spremi kolegij",apply(n,f) {
      const r={...base};
      for(const k of ["ustanova","godina","kolegij","jezik","mjesto_nastave"])r[k]=f[k].value.trim();
      if(!r.kolegij || !r.ustanova || !years(r.godina))throw Error("Upišite ustanovu, kolegij i godinu, npr. 2025./2026.");
      for(const k of ["norma_sati","radni_sati","kontaktni_sati"])r[k]=numeric(f,k);
      if(![r.norma_sati,r.radni_sati,r.kontaktni_sati].some(num))throw Error("Upišite barem jednu vrstu sati.");
      r.strani_jezik=f.strani_jezik.checked;
      if(r.strani_jezik&&(!r.jezik||/^(hr|hrv|hrvatski|croatian)\b/.test(M.normNaziv(r.jezik))))
        throw Error("Provjerite naziv stranog jezika.");
      const file=f.izvor.value!==""?files[Number(f.izvor.value)]:null;
      if(file&&file!==sourceFile)r.izvor_sati={naziv:file.naziv,sha256:file.sha256};
      else if(!file&&sourceFile)delete r.izvor_sati;
      if(datum){
        const after=numeric(f,"radni_nakon");
        const assigned=razdoblje({...r,nakon_datuma:null},datum);
        if(after!=null && (!num(r.radni_sati)||after>r.radni_sati||(assigned!=null&&assigned!==after)))
          throw Error("Dio nakon izbora mora odgovarati godini i upisanim radnim satima.");
        r.nakon_datuma=datum;
        r.radni_nakon=after;
      }
      if(index==null)dodaj(n,r,rows(p).some(x=>related(x,r)));
      else {
        if(!related(base,r))delete r.zasebna_izvedba;
        n.redovi[index]=r;
      }
    }};
  }
  const objasniOsnovu='<p class="tekst">Radni sati ÷ radni sati po godišnjoj normi = broj normi. Primjer izračuna za zamišljeno učilište je 1 200 ÷ 800 = 1,5. Provjerite koliko radnih sati čini jednu normu kod vas. Norma-sati i kontaktni sati ne pribrajaju se radnim satima.</p>';
  const potvrdiOsnovu=()=>check("provjera","Provjerio/la sam osnovu za sve odabrane sate s ustanovom ili u primjenjivom aktu.");
  function osnova(p) {
    return {title:"Radni sati za jednu godišnju normu",label:"Spremi osnovu",
      parts:field("osnova","Radni sati po normi",subject(p).radni_sati_po_normi,true)+
        objasniOsnovu+potvrdiOsnovu(),
      apply(n,f){
        const factor=numeric(f,"osnova");
        if(!factor||!f.provjera.checked)throw Error("Unesite pozitivan broj i potvrdite osnovu.");
        n.radni_sati_po_normi=n.potvrdena_osnova=factor;
      }};
  }
  function podjela(p,i) {
    const r=summaries(p)[i], datum=M.djelatniIzbor(p.postupak);
    return {title:"Sati nakon izbora",label:"Spremi podjelu",
      parts:'<p>'+e(display(r))+'</p>'+field("radni_nakon","Od toga nakon izbora "+M.hrDatum(datum),r.nakon_datuma===datum?r.radni_nakon:null,true)+
        '<p class="tekst">Upišite potvrđeni dio. Ako ga ne znate, ostavite polje prazno.</p>',
      apply(n,f){
        const after=numeric(f,"radni_nakon");
        if(after>r.radni_sati)throw Error("Dio nakon izbora ne može biti veći od ukupnih radnih sati.");
        Object.assign(n.zbrojevi[i],{radni_nakon:after,nakon_datuma:datum});
      }};
  }
  // Ponovni pregled čita iste izvornike kao izvješće. Zbroj s isprave
  // nudimo tek kad ne možemo raščlaniti kolegije i samo uz ručnu provjeru.
  async function procitaj(p,mode,status) {
    const files=attachmentList(p), ime=p.pristupnik.ime, docs=[];
    for (const [i,file] of files.entries()) {
      const doc={file,items:[],notes:[],bases:[]};
      docs.push(doc);
      const note=msg=>doc.notes.push(msg);
      const progress=s=>{
        if(mode.stop||!status.isConnected)throw Error("Prekinuto");
        status.textContent=(i+1)+" / "+files.length+" · "+s+" · "+file.naziv;
        if(/^(Pročitano |OCR nije uspio)/.test(s)){doc.partial=true;note(s);}
      };
      progress("Čitam prilog");
      try{
        const result=await Z.analiza.procitajPrilog(file,"11",mode,progress,note);
        if(mode.stop||!status.isConnected)return;
        if(!result)continue;
        const {text:tekst}=result;
        doc.bases=osnove(tekst);
        Z.opciAnaliza.provjeraOiba(tekst).forEach(note);
        const prior=certs(p).find(t=>t.sha256===file.sha256)?.satnica;
        const tables=Z.tablice.procitaj(tekst,ime,"11");
        if(tables.length){
          const differs=num(prior?.radni_sati)&&Math.abs(sum(tables,t=>t.row.radni_sati)-prior.radni_sati)>1e-6;
          if(differs)note("Zbroj kolegija razlikuje se od ranije potvrđenih "+fmt(prior.radni_sati)+" radnih sati.");
          doc.items=tables.map(t=>({...t,file,check:!doc.partial&&!differs&&t.check!==false}));
          if(doc.items.some(t=>!t.check))note("Provjerite svaki redak s izvornikom pa označite odgovarajuće retke.");
          continue;
        }
        const fields=prior||Z.opciAnaliza.analiziraj({tekst,ime,kljuc:"nastava"}).polja;
        if(num(fields.radni_sati)){
          if(excludedTotals(p).some(r=>r.izvor_sati?.sha256===file.sha256)){
            note("Zbroj je izdvojen. Za povratak otvorite „Izdvojeni zbrojevi”.");
            continue;
          }
          if([...rows(p),...pending(p),...summaries(p)].some(r=>r.izvor_sati?.sha256===file.sha256)){
            note("Sati iz ove potvrde već su u popisu ili čekaju usporedbu.");
            continue;
          }
          const row={izvor_sati:{naziv:file.naziv,sha256:file.sha256},godina:fields.razdoblje||"",
            radni_sati:fields.radni_sati,norma_sati:fields.norma_sati??null};
          doc.items=[{file,row,ukupno:true,check:false}];
          note((prior?"Potvrđeni":"Prepoznati")+" zbroj bez popisa kolegija. Provjerite ime, razdoblje i sate prije odabira.");
        }else if(num(fields.norma_sati))note("Prepoznato "+fmt(fields.norma_sati)+" norma-sati. Nedostaju radni sati pa je prilog izvan izračuna.");
        else if(num(fields.normi_kumulativno)||num(fields.normi_nakon_izbora))note("Isprava navodi godišnje norme. Za njihov izravni upis odaberite „Provjeri” uz prilog.");
        else note("Nema pouzdanih radnih sati. Provjerite ime i tablicu u izvorniku ili dodajte kolegij ručno.");
      }catch(err){
        if(mode.stop||!status.isConnected)return;
        note("Čitanje nije uspjelo. Otvorite izvornik i dodajte kolegij ručno.");
      }
    }
    oznaci(p,docs.flatMap(d=>d.items).filter(t=>!t.ukupno));
    return docs;
  }
  function prijedlog(p,docs) {
    const current=izracun(p), previous=subject(p).radni_sati_po_normi;
    const bases=[...new Set(docs.filter(d=>d.items.some(t=>!t.duplicate)).flatMap(d=>d.bases))];
    const conflict=items=>{
      const selected=new Set(items.map(t=>t.file));
      const values=new Set(docs.filter(d=>selected.has(d.file)).flatMap(d=>d.bases));
      return values.size>1||values.size===1&&previous!=null&&!values.has(previous);
    };
    const options=docs.flatMap(d=>d.items).filter(t=>!t.duplicate);
    const item=t=>'<label class="nt-odabir"><input type="checkbox" data-nt-redak="'+options.indexOf(t)+'"'+(t.check?' checked':'')+'><span>'+
      e(display({...t.row,izvor_sati:null}))+(t.usporedba?'<small>Isti kolegij i godina. Nakon spremanja usporedite izvedbe. Do tada ovaj redak ostaje izvan zbroja.</small>':"")+'</span></label>';
    const details=docs.map(({file,items,notes,bases})=>{
      const available=items.filter(t=>!t.duplicate), skip=items.length-available.length;
      const hours=sum(items,t=>t.row.radni_sati), waiting=available.filter(t=>t.usporedba).length;
      return '<div class="nt-dokument stupac g8"><div><b>'+e(file.naziv)+'</b> '+original(file)+'</div>'+
        (hours!=null?'<p>Pročitano '+fmt(hours)+' radnih sati'+(skip?' · već pregledano '+skip:"")+
          (waiting?' · za usporedbu '+waiting:"")+'</p>':"")+
        (bases.length?'<p class="tekst">Radni sati po normi prema prilogu · '+bases.map(fmt).join(", ")+'</p>':"")+
        notes.map(msg=>'<p class="tekst">'+e(msg)+'</p>').join("")+
        (available.length===1?item(available[0]):available.length?'<details><summary>Provjeri retke · odabrano <span data-nt-broj></span> od '+available.length+'</summary>'+
          '<div class="gumbi"><button type="button" class="gumb mali" data-odaberi="da">Odaberi sve</button><button type="button" class="gumb mali" data-odaberi="ne">Poništi odabir</button></div>'+
          available.map(item).join("")+'</details>':"")+'</div>';
    }).join("");
    const selected=form=>[...form.querySelectorAll("[data-nt-redak]:checked")].map(el=>options[+el.dataset.ntRedak]);
    function add(n,items) {
      for (const t of items) {
        if(t.ukupno)(n.zbrojevi??=[]).push(t.row);
        else dodaj(n,t.row,t.usporedba);
      }
    }
    const basis=options.length?field("osnova","Radni sati po godišnjoj normi",previous??(bases.length===1?bases[0]:""),true)+
      '<p class="nt-pozor" data-nt-osnove hidden>Osnove se razlikuju. U prilozima · '+bases.map(fmt).join(", ")+
      (previous!=null?". U predmetu · "+fmt(previous):"")+'. Potvrdite zajedničku osnovu ili spremite samo sate. Do ponovne provjere godišnje norme neće se izračunati.</p>'+
      '<p class="tekst">'+(!current.factor&&bases.length?'Provjerite predloženu osnovu iz priloga. ':"")+
      'Ako ne znate osnovu, spremite samo sate.</p><details><summary>Kako se računaju norme?</summary>'+objasniOsnovu+'</details>'+
      potvrdiOsnovu()+check("zbrojevi","Provjerio/la sam na koga se odnose zbrojevi s potvrda i da se ti sati ne broje dvaput."):"";
    return {title:"Sati iz priloga",label:"Spremi odabrane sate",
      parts:(options.length?'<p>Provjerite sate prije spremanja. Prijenos normi zaseban je korak.</p>':
        '<p>Nema novih sati za uvoz. Pregledajte objašnjenje uz svaki prilog.</p>')+
        ((!p.pristupnik.ime || p.pristupnik.ime==="Ime i prezime")?'<p class="nt-pozor">Za povezivanje kolegija prvo unesite ime i prezime na Početku.</p>':"")+
        details+basis+'<div class="nt-iznos" role="status"></div>',
      init(form){
        const submit=form.querySelector("[type=submit]");
        if(!options.length){
          submit.hidden=true;
          form.querySelector("[data-zatvori]").textContent="Zatvori";
          return;
        }
        const f=form.elements;
        const update=()=>{
          for(const el of form.querySelectorAll("[data-nt-broj]"))
            el.textContent=el.closest("details").querySelectorAll("[data-nt-redak]:checked").length;
          const n={...subject(p),redovi:rows(p),za_usporedbu:pending(p),zbrojevi:summaries(p)};
          const items=selected(form);
          add(n,items);
          let factor;
          try{factor=numeric(f,"osnova");}catch{factor=null;}
          const different=conflict(items), changed=different||factor!==current.factor;
          form.querySelector("[data-nt-osnove]").hidden=!different;
          if(different&&!f.provjera.checked)delete n.potvrdena_osnova;
          else if(factor)n.radni_sati_po_normi=n.potvrdena_osnova=factor;
          f.provjera.closest("label").hidden=!changed||!factor;
          f.zbrojevi.closest("label").hidden=!items.some(t=>t.ukupno);
          const x=izracun({...p,opci_uvjeti:{...p.opci_uvjeti,nastava:n}});
          submit.disabled=!items.length;
          submit.textContent=changed&&factor&&f.provjera.checked?"Spremi sate i osnovu":"Spremi odabrane sate";
          const summary=join([items.length?"Odabrano "+items.length:"Označite retke za uvoz",x.wait?"za usporedbu "+x.wait:"",
            x.work==null?"Zbroj čeka provjeru":fmt(x.work)+" radnih sati s postojećim zapisima",
            x.total!=null?norme(x.total,true):"",x.later!=null?norme(x.later)+" nakon izbora":"",
            changed&&factor&&!f.provjera.checked?"Za spremanje osnove označite da ste je provjerili.":"",x.overlap?.open?"Provjerite preklapanje · "+x.overlap.periods:""]);
          form.querySelector(".nt-iznos").textContent=summary;
        };
        form.oninput=ev=>{
          if(ev.target===f.osnova||ev.target.matches("[data-nt-redak]"))f.provjera.checked=false;
          if(ev.target.matches("[data-nt-redak]"))f.zbrojevi.checked=false;
          update();
        };
        for(const b of form.querySelectorAll("[data-odaberi]"))b.onclick=()=>{
          for(const input of b.closest("details").querySelectorAll("[data-nt-redak]"))input.checked=b.dataset.odaberi==="da";
          f.provjera.checked=false;
          f.zbrojevi.checked=false;
          update();
        };
        update();
      },
      apply(n,f,form){
        const items=selected(form);
        if(!items.length)throw Error("Odaberite sate koje želite spremiti.");
        if(items.some(t=>t.ukupno)&&!f.zbrojevi.checked)throw Error("Provjerite odnose li se zbrojevi na vas i preklapaju li se s ostalim satima.");
        const factor=numeric(f,"osnova");
        if(factor!=null&&f.provjera.checked) {
          if(!factor)throw Error("Upišite pozitivan broj radnih sati po godišnjoj normi.");
          n.radni_sati_po_normi=n.potvrdena_osnova=factor;
        }else if(conflict(items))delete n.potvrdena_osnova;
        add(n,items);
        if(items.some(t=>t.ukupno)&&f.zbrojevi.checked&&!current.overlap?.open){
          const overlap=preklapanje({opci_uvjeti:{nastava:n}});
          if(overlap)n.potvrdeni_obuhvat=overlap.id;
        }
      }};
  }
  function pregled(p) {
    const n=subject(p), x=izracun(p);
    return {title:"Prijenos godišnjih normi",label:"Prenesi na provjeru",
      parts:'<p>Ukupno · '+fmt(n.normi_kumulativno)+' → '+fmt(x.total)+'</p><p>Nakon izbora · '+fmt(n.normi_nakon_izbora)+
        (x.later==null?' ostaje nepromijenjeno':' → '+fmt(x.later))+'</p>'+
        '<p class="tekst">Prijenos zamjenjuje prikazane iznose i vraća stanje nastave na „Za potvrdu”. Dokazi ostaju u predmetu.</p>'+
        check("provjera","Provjerio/la sam obuhvat redaka, razdoblja i zamjenu prikazanih iznosa."),
      apply(n,f){
        if(!f.provjera.checked)throw Error("Prije prijenosa potvrdite provjeru.");
        prijenos({...p,opci_uvjeti:{...p.opci_uvjeti,nastava:n}});
      }};
  }
  function dialog({title,parts,label,apply,init},save) {
    const box=document.createElement("dialog");
    box.className="nt-obrazac";
    box.setAttribute("aria-label",title);
    box.innerHTML='<form class="stupac g16"><h2 tabindex="-1">'+e(title)+'</h2>'+parts+'<p role="alert"></p>'+
      '<div class="gumbi"><button class="gumb puni" type="submit">'+e(label)+'</button><button class="gumb" data-zatvori type="button">Odustani</button></div></form>';
    document.body.append(box);
    const form=box.querySelector("form");
    form.querySelector('[data-zatvori]').onclick=()=>box.close();
    form.onsubmit=event=>{
      event.preventDefault();
      try{save(n=>apply(n,form.elements,form));box.close();}
      catch(err){box.querySelector('[role=alert]').textContent=err.message;}
    };
    box.onclose=()=>box.remove();
    if(init)init(form);
    box.showModal();
    if(init)box.querySelector("h2").focus();
  }
  async function pregledPriloga(p,b,save) {
    const mode={ocr:true}, status=document.querySelector("#nt-poruka");
    const stop=document.createElement("button");
    stop.className="gumb mali";
    stop.textContent="Prekini čitanje";
    b.disabled=true;
    b.after(stop);
    stop.onclick=()=>{
      mode.stop=true;
      Z.ocr.close();
      status.textContent="Čitanje je prekinuto. Nema izmjena.";
    };
    try{
      const docs=await procitaj(p,mode,status);
      if(mode.stop||!status.isConnected||!docs)return;
      status.textContent="";
      dialog(prijedlog(p,docs),save);
    }catch(err){
      if(!mode.stop)status.textContent="Pregled nije uspio. Provjerite priloge ili dodajte kolegij ručno.";
    }finally{b.disabled=false;stop.remove();}
  }
  function bind(app) {
    document.addEventListener("click",ev=>{
      const b=ev.target.closest("#nt-popis [data-nt]");
      if(!b)return;
      const action=b.dataset.nt,i=Number(b.dataset.ntI),p=Z.pohrana.kopija(app.get());
      const save=fn=>{
        if(!Z.pohrana.jednako(p,Z.pohrana.kopija(app.get())))throw Error("Predmet se promijenio. Ponovno otvorite nastavu.");
        const n=Z.pohrana.kopija(subject(p));
        if(!n.stanje)n.stanje="otvoreno";
        fn(n);
        app.save(n);
        document.querySelector("#nt-poruka").textContent=action==="prijenos"?"Norme su prenesene na provjeru.":
          action==="izracun"?"Sati su spremljeni. Provjerite izračun prije prijenosa normi.":"Spremljeno. Unesene norme ostaju nepromijenjene.";
        document.querySelector("#nt-popis").focus({preventScroll:true});
      };
      try {
        if(action==="izracun")return pregledPriloga(p,b,save);
        if(action==="podjela")return dialog(podjela(p,i),save);
        if(action==="uredi"||action==="novi")return dialog(editor(p,action==="novi"?null:i),save);
        if(action==="osnova")return dialog(osnova(p),save);
        if(action==="prijenos")return dialog(pregled(p),save);
        save(n=>{
          if(action==="zamijeni"||action==="izostavi"||action==="zasebno")
            odaberi(n,i,action==="zamijeni"?Number(b.dataset.ntOld):action);
          if(action==="izdvoji")(n.izostavljeni??=[]).push(n.redovi.splice(i,1)[0]);
          if(action==="ukloni-zbroj")(n.izdvojeni_zbrojevi??=[]).push(n.zbrojevi.splice(i,1)[0]);
          if(action==="vrati-zbroj"){
            const original=n.izdvojeni_zbrojevi[i];
            if([...rows(p),...pending(p),...summaries(p)].some(r=>r.izvor_sati?.sha256===original.izvor_sati.sha256))
              throw Error("Sati iz ove potvrde već su u popisu ili čekaju usporedbu. Prvo ih izdvojite.");
            (n.zbrojevi??=[]).push(n.izdvojeni_zbrojevi.splice(i,1)[0]);
          }
          if(action==="vrati")dodaj(n,n.izostavljeni.splice(i,1)[0],true);
          if(action==="potvrdi")n.redovi[i].zasebna_izvedba=key(n.redovi[i]);
          if(action==="obuhvat"){
            const overlap=preklapanje(p);
            if(overlap.open)n.potvrdeni_obuhvat=overlap.id;
            else delete n.potvrdeni_obuhvat;
          }
        });
      }catch(err){document.querySelector("#nt-poruka").textContent=err.message;}
    });
  }
  Object.assign(api,{prikaz,doprinos,bind});
  Z.nastava=api;
})(typeof window==="undefined"?globalThis:window);
