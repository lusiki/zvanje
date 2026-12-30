/* Jedna evidencija za nastavu i nacrt. Izračun je prijedlog do zasebnog prijenosa. */
(function(root) {
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const M=node?require("./motor.js"):root.ZVANJE.motor;
  const list=a=>Array.isArray(a)?a.filter(x=>x && typeof x==="object"):[];
  const subject=p=>p?.opci_uvjeti?.nastava??{};
  const rows=p=>list(subject(p).redovi);
  const pending=p=>list(subject(p).za_usporedbu);
  const history=p=>list(subject(p).izostavljeni);
  const num=n=>Number.isFinite(n) && n>=0;
  const fmt=n=>num(n)?M.broj(n):"—";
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
      item.duplicate=seen.has(identity(row));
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
  function razdoblje(r,datum) {
    if(!datum)return null;
    const y=years(r.godina), election=Number(datum.slice(0,4));
    if(y && y[0]>election)return r.radni_sati;
    if(y && y[1]<election)return 0;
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
    for (const field of ["redovi","za_usporedbu","izostavljeni"]) {
      if(n[field]==null)continue;
      if(!Array.isArray(n[field]))return ["Provjerite popis kolegija."];
      for (const r of n[field]) {
        const src=r?.izvor_sati;
        if(!r || typeof r!=="object" || Array.isArray(r) ||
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
    const seen=new Set(), overlap=new Set(), entries=certs(p);
    for(const t of entries){
      for(const value of akademskeGodine(t.satnica.razdoblje)){
        if(seen.has(value))overlap.add(value);
        seen.add(value);
      }
    }
    if(!overlap.size)return null;
    const id=JSON.stringify(entries.map(t=>[t.sha256,t.satnica]));
    return {id,periods:[...overlap].sort().map(y=>y+"./"+(y+1)+".").join(", "),open:subject(p).potvrdeni_obuhvat!==id};
  }
  function izracun(p) {
    const n=subject(p), records=rows(p), datum=M.djelatniIzbor(p.postupak);
    const seen=new Set(), doubles=[], yearly=new Map(), open=[];
    for(const r of records) {
      const k=key(r);
      if(seen.has(k)&&r.zasebna_izvedba!==k)doubles.push(r);
      seen.add(k);
      const yr=period(r);
      if(!yearly.has(yr))yearly.set(yr,[]);
      yearly.get(yr).push(r);
    }
    const wait=pending(p).length;
    if(wait)open.push("Usporedite prijedloge za iste kolegije ("+wait+"). Do odluke ostaju izvan zbroja.");
    if(doubles.length)open.push("Provjerite ponovljene kolegije ("+doubles.length+"). Označite zasebne izvedbe ili izdvojite duplikate.");
    const overlap=preklapanje(p);
    if(overlap?.open)open.push("Potvrde obuhvaćaju istu akademsku godinu · "+overlap.periods+" Usporedite kolegije prije zbrajanja.");
    const factor=n.potvrdena_osnova===n.radni_sati_po_normi && num(n.radni_sati_po_normi) && n.radni_sati_po_normi>0?n.radni_sati_po_normi:null;
    const hours=a=>doubles.length?null:sum(a,r=>r.radni_sati);
    const work=hours(records), after=datum && !doubles.length?sum(records,r=>razdoblje(r,datum)):null;
    const calc=h=>factor && num(h) && !doubles.length?h/factor:null;
    const total=calc(work), later=calc(after);
    if(!doubles.length && records.length && work==null)open.push("Za ukupnu normu nedostaju radni sati u popisu.");
    if(!doubles.length && datum && records.length && after==null)open.push("Provjerite sate nakon izbora na radno mjesto "+M.hrDatum(datum)+" Razdoblje nije podijeljeno automatski.");
    if(work!=null && !factor)open.push("Za izračun normi provjerite broj radnih sati u jednoj normi.");
    if((total!=null && num(n.normi_kumulativno) && Math.abs(total-n.normi_kumulativno)>.005) ||
       (later!=null && num(n.normi_nakon_izbora) && Math.abs(later-n.normi_nakon_izbora)>.005))
      open.push("Izračun po kolegijima razlikuje se od upisanih normi. Usporedite izvore.");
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
    return {open,wait,overlap,doubles,work,after,datum,factor,total,later,years,contacts};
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
    if(x.factor && rows(p).length) {
      lines.push("Izračun za provjeru · "+fmt(x.factor)+" radnih sati po godišnjoj normi. Ukupno "+fmt(x.work)+" radnih sati · "+fmt(x.total)+" normi."+
        (x.datum?" Nakon izbora "+M.hrDatum(x.datum)+" · "+fmt(x.after)+" radnih sati · "+fmt(x.later)+" normi.":""));
    }
    if(!kratko)for(const r of rows(p))if(source(r)||num(r.kontaktni_sati)||num(r.radni_nakon))
      lines.push(join([r.kolegij,r.godina,source(r),num(r.kontaktni_sati)?fmt(r.kontaktni_sati)+" kontaktnih sati":"",
        text(r.jezik),locationName(r),x.datum && r.nakon_datuma===x.datum && num(r.radni_nakon)?fmt(r.radni_nakon)+" radnih sati nakon izbora":""]));
    if(redovni)for(const code of Object.keys(x.contacts))lines.push(contact(x,code));
    return [...lines,...x.open];
  }

  const api={izracun,otvoreno,oznaci,dodaj,odaberi,prijenos,izvjesce,provjeri};
  if(node){module.exports=api;return;}
  const Z=root.ZVANJE;
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const btn=(action,label,i="",extra="")=>'<button type="button" class="gumb mali" data-nt="'+action+'" data-nt-i="'+i+'" '+extra+'>'+e(label)+'</button>';
  const attachmentList=p=>{
    const files=[...list(subject(p).dokazi),...list(list(p.odbor?.stavke).find(s=>s.id==="11")?.dokazi)];
    return [...new Map(files.filter(f=>f.prilog&&!f.potvrda&&f.sha256).map(f=>[f.sha256,f])).values()];
  };
  function prikaz(p,redovni) {
    const x=izracun(p), records=rows(p), files=attachmentList(p);
    const link=r=>{
      const file=files.find(f=>f.sha256===r.izvor_sati?.sha256);
      return file?'<button type="button" class="nt-izvor" data-a="otvori-prilog" data-id="'+e(file.prilog)+'" data-n="'+e(file.naziv)+'" data-sha="'+e(file.sha256)+'">Otvori izvornik</button>':"";
    };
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
      (num(r.radni_nakon) && x.datum && x.datum===r.nakon_datuma?'<p class="tekst">Nakon izbora · '+fmt(r.radni_nakon)+' radnih sati</p>':"")+
      (x.doubles.includes(r)?'<p class="nt-pozor">Provjerite je li ovo zasebna izvedba.</p>':"")+'</div>'+
      '<div class="gumbi">'+btn("uredi","Uredi",i,'aria-label="Uredi kolegij '+e(r.kolegij)+'"')+btn("izdvoji","Izdvoji",i)+
      (x.doubles.includes(r)?btn("potvrdi","Potvrdi zasebnu izvedbu",i):"")+'</div></div>';
    const totals=records.length?'<div class="nt-zbroj"><div><span>Radni sati</span><b>'+fmt(x.work)+'</b></div>'+
      '<div><span>Godišnje norme ukupno</span><b>'+fmt(x.total)+'</b></div>'+
      (x.datum?'<div><span>Nakon izbora '+e(M.hrDatum(x.datum))+'</span><b>'+fmt(x.after)+' sati · '+fmt(x.later)+' normi</b></div>':"")+'</div>'+
      '<div class="stupac g4">'+x.years.map(y=>'<p class="tekst">'+e(y.godina||"Bez godine")+' · '+fmt(y.sati)+' radnih sati · '+fmt(y.norme)+' normi</p>').join("")+'</div>'+
      (redovni?Object.keys(x.contacts).map(code=>'<p class="tekst16">'+e(contact(x,code))+' <a href="#doprinosi-'+code+'">Provjeri '+code+'</a></p>').join(""):"")+
      '<p class="tekst">'+(x.factor?'Jedna norma · '+fmt(x.factor)+' radnih sati. ':"")+'Prijedlog ne mijenja unesene norme ni stanje dokaza. Crtica označava iznos za koji nedostaju podaci.</p>':"";
    return '<section id="nt-popis" class="stupac g12" tabindex="-1"><h3>Kolegiji i izračun normi</h3>'+
      '<p class="tekst">Usporedite sate po kolegijima i godinama. Zbrojevi s potvrda ostaju odvojeni od redaka.</p>'+
      '<div class="gumbi">'+btn("novi","Dodaj kolegij")+'<a href="#izvjesce-11">'+
      (files.length?"Pregledaj isprave i uvezi retke":"Uvezi retke iz isprave")+'</a></div>'+
      '<p role="status" id="nt-poruka"></p>'+
      x.open.map(s=>'<p class="nt-pozor">'+e(s)+'</p>').join("")+pending(p).map(compare).join("")+
      (x.overlap?'<div class="gumbi">'+(x.overlap.open?btn("obuhvat","Potvrđujem da sam provjerio/la preklapanje"):
        '<span>Provjereno preklapanje · '+e(x.overlap.periods)+'</span>'+btn("obuhvat","Vrati na provjeru"))+'</div>':"")+
      totals+(records.length?'<div class="gumbi">'+btn("osnova",x.factor?"Promijeni osnovu":"Provjeri osnovu izračuna")+
      (x.total!=null&&!x.wait&&!x.overlap?.open?btn("prijenos","Pregledaj prijenos normi"):"")+'</div>':"")+
      '<div class="nt-redovi">'+records.map(row).join("")+'</div>'+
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
  function osnova(p) {
    return {title:"Radni sati za jednu godišnju normu",label:"Spremi osnovu",
      parts:field("osnova","Radni sati po normi",subject(p).radni_sati_po_normi,true)+
        '<p class="tekst">Zbroj radnih sati dijeli se ovim brojem. Norma-sati i kontaktni sati ne pribrajaju se radnim satima.</p>'+
        check("provjera","Provjerio/la sam osnovu za sve retke s ustanovom ili u primjenjivom aktu."),
      apply(n,f){
        const factor=numeric(f,"osnova");
        if(!factor||!f.provjera.checked)throw Error("Unesite pozitivan broj i potvrdite osnovu.");
        n.radni_sati_po_normi=n.potvrdena_osnova=factor;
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
  function dialog({title,parts,label,apply},save) {
    const box=document.createElement("dialog");
    box.className="nt-obrazac";
    box.setAttribute("aria-label",title);
    box.innerHTML='<form class="stupac g16"><h2>'+e(title)+'</h2>'+parts+'<p role="alert"></p>'+
      '<div class="gumbi"><button class="gumb puni" type="submit">'+e(label)+'</button><button class="gumb" type="button">Odustani</button></div></form>';
    document.body.append(box);
    const form=box.querySelector("form");
    form.querySelector('[type=button]').onclick=()=>box.close();
    form.onsubmit=event=>{
      event.preventDefault();
      try{save(n=>apply(n,form.elements));box.close();}
      catch(err){box.querySelector('[role=alert]').textContent=err.message;}
    };
    box.onclose=()=>box.remove();
    box.showModal();
  }
  function bind(app) {
    document.addEventListener("click",ev=>{
      const b=ev.target.closest("#nt-popis [data-nt]");
      if(!b)return;
      const action=b.dataset.nt,i=Number(b.dataset.ntI),p=Z.pohrana.kopija(app.get());
      const save=fn=>{
        if(!Z.pohrana.jednako(p,app.get()))throw Error("Predmet se promijenio. Ponovno otvorite nastavu.");
        const n=Z.pohrana.kopija(subject(p));
        if(!n.stanje)n.stanje="otvoreno";
        fn(n);
        app.save(n);
        document.querySelector("#nt-poruka").textContent=action==="prijenos"?"Norme su prenesene na provjeru.":"Spremljeno. Unesene norme ostaju nepromijenjene.";
        document.querySelector("#nt-popis").focus({preventScroll:true});
      };
      try {
        if(action==="uredi"||action==="novi")return dialog(editor(p,action==="novi"?null:i),save);
        if(action==="osnova")return dialog(osnova(p),save);
        if(action==="prijenos")return dialog(pregled(p),save);
        save(n=>{
          if(action==="zamijeni"||action==="izostavi"||action==="zasebno")
            odaberi(n,i,action==="zamijeni"?Number(b.dataset.ntOld):action);
          if(action==="izdvoji")(n.izostavljeni??=[]).push(n.redovi.splice(i,1)[0]);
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
