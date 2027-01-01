/* Pregled cijele mape. Čitanje nikada ne sprema izmjene. */
(function(Z){
  "use strict";
  const B=Z.bibliografija,P=Z.pohrana;
  const labels={opis:"Činjenice za nacrt iz isprava",rad:"Znanstveni radovi prema ispisu",ostalo:"Ostala bibliografija",mentor:"Obrane pod mentorstvom",
    citiranost:"Citiranost",nastava:"Nastavno opterećenje",anketa:"Studentske ankete"};
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function render(count,free,name){
    if(!count)return "";
    return '<div id="analiza" class="stupac g8"><h3>Iz isprava u nacrt</h3>'+
      '<p class="tekst"><span id="analiza-ime"'+(name&&name!=="Ime i prezime"?" hidden":"")+'><a href="'+(free?'#izvjesce-podaci':'#pocetak-podaci')+'">Upišite ime i prezime</a> prije pregleda. </span>Za uvoz radova priložite ispis radova iz CroRIS-a (13). '+
      (free?'Radove i doprinose opisujete ručno. ':'Prije prvog uvoza dodajte bibliometrijske potvrde (8) i cjelovite radove (16) kako biste dobili prijedloge bodovanja i opisa. ')+
      'Pregled čita priloge svih stavki ovog izvješća u pregledniku. Ponovni uvoz ne mijenja postojeće zapise.</p>'+
      '<p class="sitno">Možete dodati i potvrde o citiranosti (8), nastavi (11) ili anketama (12) te zapise MODS (.xml) o obranama.</p>'+
      '<div class="analiza-izbori"><label><input id="analiza-ocr" type="checkbox" checked> Prepoznaj tekst na skenovima (OCR)</label>'+
      (free?'':'<label><input id="analiza-bodovi" type="checkbox" checked> Predloži bodove za ekonomiju</label>')+
      '<label><input id="analiza-tekst" type="checkbox" checked> '+(free?'Predloži činjenice iz isprava':'Napiši nacrte ocjena iz izvora')+'</label></div>'+
      '<p class="sitno">Do 80 000 znakova po tekstu. Pregled obuhvaća prvih 12 stranica PDF-a, uz OCR do 24 za nastavu i ankete. Radovima provjeravamo početne 3 stranice skena. Za dulji prijepis odaberite OCR uz pojedinu ispravu. Provjerite imena, iznose i ocjene prije uvoza.</p>'+
      '<div class="gumbi"><button type="button" class="gumb" id="analiza-start">Pregledaj sve isprave ('+count+')</button><button type="button" class="gumb mali" id="analiza-stop" hidden>Prekini pregled</button></div>'+
      '<div id="analiza-rezultat" role="status"></div><div class="stupac g12" id="analiza-izbor"></div></div>';
  }
  function inputs(p){
    const report=(p.odbor?.stavke||[]).flatMap(s=>s.dokazi.map(file=>({slot:s.id,file})));
    for (const [key,slot] of [["nastava","11"],["anketa","12"]]) {
      for (const file of p.opci_uvjeti[key]?.dokazi||[]) {
        if(file.prilog&&!file.potvrda&&!report.some(x=>x.slot===slot&&x.file.sha256===file.sha256))
          report.push({slot,file});
      }
    }
    return report;
  }
  function rows(p,type){
    if(type==="opis")return [];
    if(type==="mentor")return p.mentorstva;
    if(type==="rad"||type==="ostalo")return [...p.radovi,...p.raniji_radovi];
    if(type==="citiranost")return p.citiranost||[];
    return p.opci_uvjeti[type]?.redovi||[];
  }
  function keys(type,r){
    if(type==="opis")return ["prilog/"+r.prilog];
    if(type==="rad"||type==="ostalo"){
      const doi=B.doi(r.doi||r.referenca);
      return [doi?"doi/"+doi.toLowerCase():"",r.naslov?"rad/"+B.key(r.naslov)+"/"+r.godina:""].filter(Boolean);
    }
    const fields={mentor:["student","naslov","datum"],citiranost:["baza"],nastava:["ustanova","godina","kolegij"],anketa:["ustanova","semestar","kolegij","oblik","studij"]};
    return [type+"/"+fields[type].map(k=>B.key(r[k])).join("/")];
  }
  // Decimalni broj piše se sa zarezom, kao u ostatku aplikacije.
  const br=n=>typeof n==="number"&&Number.isFinite(n)?Z.motor.broj(n):n;
  function description(type,r){
    switch(type){
      case "opis":return [r.vrsta,r.opis,...(r.odjeljci||[]).map(x=>x.naziv+" (str. "+x.stranica+") · "+x.tekst)];
      case "mentor":return [r.uloga,r.student,r.naslov,r.datum,r.ustanova];
      case "citiranost":return [r.baza,r.citati+" citata","h-indeks "+r.h_indeks];
      case "nastava":return [r.ustanova,r.godina,r.kolegij,br(r.radni_sati)+" radnih sati",r.norma_sati!=null?br(r.norma_sati)+" norma-sati":""];
      case "anketa":return [r.ustanova,r.semestar,r.kolegij,r.studij,r.oblik,r.ocjena==null?"bez ocjene":"ocjena "+br(r.ocjena),r.odgovora!=null?"N = "+r.odgovora:""];
      default:return [r.naslov,r.godina,r.autori.join(", "),r.casopis,r.doi,r.prikaz.vrsta_rada,
        {prihvacen:"Prihvaćen",u_postupku:"Status za provjeru",objavljen:"Objavljen prema ispisu"}[r.status_objave]];
    }
  }
  // Isti izvor i prijepis za pregled cijelog spisa i za izračun iz nastave.
  async function procitajPrilog(file,slot,mode,change,note){
    const data=await Z.datoteke.dohvati(file.prilog);
    if(!data || await Z.citanje.sha(data.podaci)!==file.sha256){note("Nije moguće potvrditi izvornik. Ponovno priložite datoteku.");return;}
    const blob=new Blob([data.podaci],{type:file.vrsta});
    let text="",ocr=false;
    const progress=s=>{
      if(s.startsWith("OCR"))ocr=true;
      change(s);
    };
    const pdf=/\.pdf$/i.test(file.naziv);
    if(mode.ocr && (pdf||/\.(png|jpe?g|bmp|webp)$/i.test(file.naziv))){
      const maxPages=slot==="16"?3:["11","12"].includes(slot)?24:12;
      try{
        text=await Z.ocr.read(blob,data.naziv,{maxPages,progress});
        if(pdf&&maxPages===3&&!ocr)text=await Z.citanje.extract(blob,data.naziv);
      }catch(err){
        if(mode.stop)return;
        note("OCR nije dostupan. Provjerite izvor ručno.");
        text=await Z.citanje.extract(blob,data.naziv);
      }
      if(ocr)note("OCR · provjerite prijepis prema izvorniku.");
    }else text=await Z.citanje.extract(blob,data.naziv);
    return {text,ocr,xml:/\.xml$/i.test(data.naziv)};
  }
  async function analyse(p,status,mode){
    const docs=[],provjere=[];
    const files=inputs(p),entries=[],notes=[],refs=[],profiles=[],bibliographies=[],seen=new Set(),existing=new Set();
    for(const type in labels)for(const r of rows(p,type))keys(type,r).forEach(k=>existing.add(k));
    for(const [i,{slot,file}] of files.entries()){
      if(!status.isConnected||mode.stop)return;
      status.textContent="Lokalno čitanje "+(i+1)+" / "+files.length+" · "+file.naziv;
      const note=msg=>notes.push({slot,file:file.naziv,msg});
      if(seen.has(file.sha256)){note("Ista datoteka već je pregledana.");continue;}
      try{
        const result=await procitajPrilog(file,slot,mode,s=>{
          if(mode.stop||!status.isConnected)throw Error("Prekinuto");
          status.textContent=(i+1)+" / "+files.length+" · "+s+" · "+file.naziv;
        },note);
        if(mode.stop||!status.isConnected)return;
        if(!result)continue;
        const {text,ocr,xml}=result;
        if(!xml){
          docs.push({text,slot,file,ocr});
          for(const msg of Z.opciAnaliza.provjeraOiba(text))provjere.push({slot,file:file.naziv,msg});
        }
        if(xml){
          const {row,error}=Z.mentor.procitaj(text,p.pristupnik.ime);
          if(row)entries.push({type:"mentor",row,file});
          note(error||"MODS · obrana");seen.add(file.sha256);continue;
        }
        if((text.match(/\p{L}/gu)||[]).length<40){note("Premalo čitljivog teksta. Provjerite sken ili format.");continue;}
        const list=B.parse(text,p.pristupnik);
        if(list){
          if(list.error){note(list.error);continue;}
          const incomplete=list.total!==list.seen;
          note("CroRIS · čitljivo "+list.seen+" / "+(list.total??"?")+" · za pregled "+list.papers.length+
            (incomplete?" · ispis nije cjelovit. Provjerite završne stranice.":""));
          bibliographies.push({file,list,incomplete});seen.add(file.sha256);continue;
        }
        const found=slot==="8"?B.library(text):[];
        refs.push(...found.map(r=>({...r,file:file.naziv})));
        if(slot==="8"){
          const profile=text.match(/All\s+Since\s+\d{4}\s+Citations\s+(\d+)\s+\d+\s+h-index\s+(\d+)\s+\d+\s+i10-index\s+\d+\s+\d+\s+([^\r\n]+)/i);
          if(profile&&B.key(profile[3])===B.key(p.pristupnik.ime)){
            profiles.push({citati:profile[1],h:+profile[2],file:file.naziv});
            note("Profil Google Scholar · usporedba s potvrdom");continue;
          }
        }
        const tables=Z.tablice.procitaj(text,p.pristupnik.ime,slot);
        entries.push(...tables.map(t=>({...t,file,note:[ocr?"OCR · provjeriti prema izvorniku.":"",t.note].filter(Boolean).join(" ")})));
        note(tables.length?"Redaka za pregled "+tables.length:found.length?"Knjižnični zapisi za usporedbu "+found.length:"Pregledajte sadržaj ručno.");
        if(tables.length||found.length)seen.add(file.sha256);
      }catch(err){note("Provjerite oblik ili zaštitu datoteke. Upišite sadržaj ručno.");}
    }
    for(const item of entries){
      if(item.type!=="citiranost"||item.row.baza!=="Google Scholar")continue;
      for(const ref of profiles){
        if(ref.citati!==item.row.citati||ref.h!==item.row.h_indeks){
          item.check=false;
          item.note+=" Razlika prema profilu "+ref.file+" · "+ref.citati+" citata · h-indeks "+ref.h+". Provjerite datume i izvor.";
        }
      }
    }
    const facts=[];
    if(mode.draft||mode.score)for(const d of docs){
      const row=Z.isprave.describe(d,p);
      if(row)facts.push({type:"opis",row,file:d.file,note:d.ocr?"OCR · provjeriti prema izvorniku.":""});
    }
    if(mode.draft)entries.push(...facts);
    let conflict="";
    const period=mode.score?Z.isprave.period(p,facts,message=>{conflict=message;}):null;
    const records=mode.draft?Z.prosudba.index(docs):[];
    const ids=new Set(bibliographies.map(b=>b.list.mbz).filter(Boolean));
    for(const {file,list,incomplete} of bibliographies){
      if(ids.size>1){notes.push({slot:"CroRIS",file:file.naziv,msg:"Više matičnih brojeva. Razdvojite predmete ili upišite matični broj."});continue;}
      for(const paper of list.papers){
        const note=B.link(paper,refs,file.naziv);
        const permitted=paper.scientific&&paper.known&&!paper.hold&&!incomplete;
        const row=paper.row;
        const score=mode.score&&permitted?Z.boduj.procijeni(row,docs,p):null;
        const essay=mode.draft&&paper.scientific&&p.postupak.polje_sifra==="5.01"?
          Z.prosudba.assess(row,records,list.papers.map(x=>x.row),p.pristupnik):null;
        const proof=score?.source?docs.find(x=>x.slot==="8"&&x.file.naziv===score.source)?.file:null;
        const item={type:paper.scientific?"rad":"ostalo",row,file,note,score,essay,proof,check:permitted};
        if(period&&score){
          const alternative=Z.boduj.procijeni(row,docs,{...p,postupak:period.postupak});
          item.choices=[{score,proof},{score:alternative,proof:alternative.source?
            docs.find(x=>x.slot==="8"&&x.file.naziv===alternative.source)?.file:null}];
        }
        entries.push(item);
      }
    }
    Z.nastava.oznaci(p,entries.filter(item=>item.type==="nastava"));
    const imported=new Map();
    for(const item of entries){
      if(item.type==="nastava")continue;
      const ids=keys(item.type,item.row);
      item.duplicate=ids.some(id=>existing.has(id)||imported.has(id));
      if(!item.duplicate)ids.forEach(id=>imported.set(id,item.file.sha256));
    }
    return {entries,notes,period,conflict,provjere,free:mode.free};
  }
  function presentation(item){
    const score=item.score,draft=item.essay;
    if(!score&&!draft)return "";
    const cat=score?.patch?Z.motor.oznakaKategorije({...item.row,...score.patch}):"Izvan radnog zbroja";
    const tag=score?'<b class="analiza-oznaka">'+e(cat)+'</b> '+e(score.reason):"";
    return '<div class="analiza-opis">'+tag+
      (draft?'<details><summary>Nacrt ocjene · '+(draft.hasAbstract?'sažetak i bibliografija':'bibliografija')+'</summary>'+
        [draft.opis,draft.doprinos_polju,draft.doprinos_pristupnika,draft.evidence].filter(Boolean).map(s=>'<p>'+e(s)+'</p>').join("")+'</details>':"")+'</div>';
  }
  function review(panel,{entries,notes,period,conflict,provjere,free},status,accept,preview){
    const available=entries.filter(x=>!x.duplicate);
    const skipped=entries.filter(x=>x.duplicate);
    status.textContent="Za pregled "+available.length+" · preskočeno zbog podudaranja "+(entries.length-available.length)+".";
    if(!entries.length)status.textContent="Nema prijedloga za uvoz. Provjerite što je pročitano, stavku i ime na ispravi. Za uvoz radova priložite ispis iz CroRIS-a u stavku 13. Ostale podatke možete unijeti ručno.";
    let view='<details'+(!entries.length?' open':'')+'><summary>Što je pročitano ('+notes.length+')</summary><ul>'+notes.map(n=>'<li>'+e(n.slot)+' · '+e(n.file)+' — '+e(n.msg)+'</li>').join("")+'</ul></details>';
    if(provjere.length)view+='<ul class="pv-paznja" role="alert">'+provjere.map(n=>'<li>'+e(n.slot)+' · '+e(n.file)+' · '+e(n.msg)+'</li>').join("")+'</ul>';
    if(conflict)view+='<p class="tekst" role="alert">'+e(conflict)+'</p>';
    if(available.length){
      view+='<p class="tekst">Provjerite odabrane retke. Uvoz ne potvrđuje uvjete ni bodove. Provjerite i neoznačene retke, posebno razlike među izvorima. Za radove provjerite razdoblje, ranije bodovanje, autore, status objave i vrstu rada. Sažeci, neobjavljena izlaganja i ocjenski radovi ostaju u izvornom ispisu.</p>';
      if(period){
        view+='<section class="stupac g8"><h3>Razdoblje iz odluka</h3>'+
          '<p class="sitno">Znanstveno zvanje · '+e(Z.motor.hrDatum(period.a.iso))+' · '+e(period.a.file)+'<br>'+
          'Radno mjesto · '+e(Z.motor.hrDatum(period.b.iso))+' · '+e(period.b.file)+'</p>'+
          '<label class="analiza-red"><input id="analiza-odluke" type="checkbox"><span>Potvrđujem obje odluke i primjenjujem datume na izračun'+
          '<small>Provjerite jesu li datumi sjednica ujedno datumi izbora. Za drukčije datume prije uvoza otvorite Putove i Radove.</small></span></label></section>';
      }
      for(const [type,title] of Object.entries(labels)){
        const items=available.filter(x=>x.type===type);
        if(!items.length)continue;
        view+='<details open><summary>'+title+' ('+items.length+')</summary><div class="gumbi">'+
          '<button type="button" class="gumb mali" data-mark="yes">Odaberi sve</button><button type="button" class="gumb mali" data-mark="no">Poništi odabir</button></div>'+
          items.map(item=>'<label class="analiza-red" data-vrsta="'+e(type)+'"><input type="checkbox" value="'+available.indexOf(item)+'" '+(item.check===false?'':'checked')+'><span>'+
            e(description(type,item.row).filter(Boolean).join(" · "))+'<small>'+e([type==="rad"||type==="ostalo"?"":item.file.naziv,item.note].filter(Boolean).join(" · "))+'</small></span></label>'+(item.choices?'<div data-procjena="'+available.indexOf(item)+'">'+presentation(item)+'</div>':presentation(item))).join("")+'</details>';
      }
      view+='<div class="analiza-sazetak" id="analiza-sazetak" aria-live="polite"></div><div class="gumbi"><button type="button" class="gumb" id="analiza-potvrdi"></button><button type="button" class="gumb mali" id="analiza-odustani">Zatvori bez uvoza</button></div><p role="status" id="analiza-poruka"></p>';
    }
    if(skipped.length){
      view+='<p class="tekst">Preskočeni retci podudaraju se s postojećim zapisima ili drugim retcima u ovom pregledu. Uvoz ih neće zamijeniti. '+
        (!free&&skipped.some(i=>i.type==="rad")?'Ako ste dodali nove dokaze za postojeći rad, usporedite prijedloge pa ga ručno dopunite u odjeljku <a href="#radovi">Radovi</a>.':'')+'</p>'+
        '<details'+(!available.length?' open':'')+'><summary>Podudaranja za ručnu usporedbu</summary><ul>'+skipped.map(i=>
          '<li>'+e(i.file.naziv+" · "+description(i.type,i.row).filter(Boolean).join(" · "))+presentation(i)+'</li>').join("")+'</ul></details>';
    }
    panel.innerHTML=view;
    if(!available.length)return;
    const commit=panel.querySelector("#analiza-potvrdi");
    panel.querySelector("#analiza-odustani").onclick=()=>{
      panel.replaceChildren();
      document.querySelector("#analiza-rezultat").textContent="Pregled je zatvoren bez uvoza.";
      document.querySelector("#analiza-start").focus();
    };
    const dates=panel.querySelector("#analiza-odluke");
    const selection=()=>[...panel.querySelectorAll("[data-vrsta] input:checked")].map(el=>available[+el.value]);
    const procedure=()=>dates?.checked?period.postupak:null;
    let previous=false;
    function update(){
      if(dates&&dates.checked!==previous){
        previous=dates.checked;
        panel.querySelectorAll("[data-procjena]").forEach(el=>{
          const item=available[+el.dataset.procjena];
          Object.assign(item,item.choices[Number(previous)]);
          el.innerHTML=presentation(item);
        });
      }
      const items=selection(),n=items.length;
      commit.disabled=!n;commit.textContent="Uvezi odabrano ("+n+")";
      const summary=panel.querySelector("#analiza-sazetak");
      if(summary)summary.textContent=preview(items,procedure());
    }
    panel.onchange=update;
    panel.onclick=event=>{
      const mark=event.target.dataset.mark;
      if(mark){
        event.target.closest("details").querySelectorAll("input").forEach(el=>el.checked=mark==="yes");
        update();
      }
    };
    commit.onclick=()=>{try{accept(selection(),procedure());}catch(err){panel.querySelector("#analiza-poruka").textContent=err.message;}};
    update();
  }
  function insert(p,items,mode,procedure){
    if(procedure)p.postupak=P.kopija(procedure);
    let n=1;
    for(const r of p.radovi){const m=/^N(\d+)$/.exec(r.oznaka);if(m)n=Math.max(n,+m[1]+1);}
    for(const {type,row,file,essay,score,proof,usporedba} of items){
      if(type==="opis"){
        const d=inputs(p).find(x=>x.file.prilog===file.prilog)?.file;
        if(d&&!d.opis){
          d.opis=row.opis;d.nacrt_vrsta=row.vrsta;
          if(row.odjeljci?.length)d.odjeljci=row.odjeljci;
        }
      }else if(type==="mentor")p.mentorstva.push({...row,uid:P.noviId(),dokazi:[novaVeza(file)]});
      else if(type==="rad"||type==="ostalo"){
        const r=B.record({...row,prikaz:{...row.prikaz}},"N"+n++,P.noviId());
        r.recenziran=null;
        if(score?.patch)Object.assign(r,score.patch);
        if(score)r.prikaz.obrazlozenje=score.reason;
        if(score?.source&&!r.prikaz.dokaz.includes(score.source))r.prikaz.dokaz+="\n"+score.source;
        if(essay||score){
          r.procjena={sazetak:!!essay?.hasAbstract,tema:essay?.topic||"",pristup:essay?.method||"",
            potvrda:score?.source||"",put:p.postupak.odabrani_put,procijenjeno:!!score?.patch,izvor:essay?.source||"",
            naslov:r.naslov,godina:r.godina,autori:r.autori.join("; "),doi:r.doi||""};
          if(!score?.patch&&score)r.razlog_iskljucenja=score.reason;
          for(const d of [essay?.primary,proof].filter(Boolean)){
            if(!r.dokazi.some(f=>f.prilog===d.prilog))r.dokazi.push(novaVeza(d));
          }
        }
        if(essay){
          const x=r.prikaz;
          x.opis=essay.opis;
          x.doprinos_polju=essay.doprinos_polju;
          x.doprinos_pristupnika=essay.doprinos_pristupnika;
          if(essay.issn)x.issn=essay.issn;
          if(essay.evidence)x.opsirno=essay.evidence;
          if(essay.topic)x.predmetna_kategorija="Tematska veza za provjeru – "+essay.topic+". Uskladiti sa službenom kategorijom izvora.";
        }
        p.radovi.push(r);
      }else if(type==="citiranost")(p.citiranost??=[]).push(row);
      else {
        const part=p.opci_uvjeti[type]??={stanje:"otvoreno",dokazi:[]};
        if(type==="nastava")Z.nastava.dodaj(part,row,usporedba);
        else (part.redovi??=[]).push(row);
      }
    }
    if(mode.draft&&items.length&&p.postupak.polje_sifra==="5.01")Z.list.ensure(p).nacrt_ocjena=true;
    return p;
  }
  function bind(api){
    document.addEventListener("click",async ev=>{
      const button=ev.target;
      if(button.id!=="analiza-start")return;
      const p=P.kopija(api.get()),status=document.querySelector("#analiza-rezultat"),panel=document.querySelector("#analiza-izbor");
      panel.replaceChildren();
      if(!p.pristupnik.ime||p.pristupnik.ime==="Ime i prezime"){
        status.textContent="Za povezivanje isprava s pristupnikom prvo upišite ime i prezime.";
        document.querySelector("#analiza-ime a")?.focus();
        return;
      }
      const stop=document.querySelector("#analiza-stop");
      const score=document.querySelector("#analiza-bodovi");
      const mode={ocr:document.querySelector("#analiza-ocr").checked,score:!!score?.checked,free:!score,
        draft:document.querySelector("#analiza-tekst").checked};
      const controls=[...document.querySelectorAll(".analiza-izbori input")];
      controls.forEach(c=>c.disabled=true);
      stop.hidden=false;
      stop.onclick=()=>{mode.stop=true;Z.ocr.close();status.textContent="Pregled prekinut. Nema izmjena.";};
      button.disabled=true;
      try{
        const data=await analyse(p,status,mode);
        if(!data||mode.stop||!panel.isConnected)return;
        review(panel,data,status,(items,procedure)=>{
          if(!P.jednako(p,api.get()))throw Error("Predmet je izmijenjen. Ponovite pregled.");
          const saved=api.apply(insert(P.kopija(p),items,mode,procedure));
          const msg=document.querySelector("#analiza-rezultat");
          const ceka=items.filter(i=>i.type==="nastava"&&i.usporedba).length;
          msg.textContent="Uvezeno u nacrt · "+Object.entries(labels).map(([k,t])=>[t,items.filter(i=>i.type===k).length]).filter(x=>x[1]).map(x=>x.join(" ")+(x[0]===labels.nastava&&ceka?", od toga "+ceka+" za usporedbu":"")).join(" · ")+
            (mode.free?". Provjerite uvezene retke ispod odjeljka Pregledaj sve isprave.":". Provjerite podatke u Radovima i tablicama izvješća.")+
            (saved?"":" Izmjene vrijede samo u ovoj kartici. Preuzmite kopiju.");
          if(items.some(i=>i.type==="nastava")){
            const link=document.createElement("a");
            link.href="#opci-nastava";
            link.textContent=items.some(i=>i.usporedba)?"Usporedite sate prije zbrajanja":"Pregledajte kolegije i izračun normi";
            msg.append(" ",link);
          }
          msg.scrollIntoView({block:"center"});
        },(items,procedure)=>{
          if(!mode.score||!items.some(i=>i.type==="rad"))return "";
          const next=insert(P.kopija(p),items,mode,procedure),v=api.preview(next);
          if(!v)return "Nema otvorenog puta za izračun.";
          const proposed=items.filter(i=>i.score?.patch).length;
          return "Prijedlozi bodovanja "+proposed+" · radni zbroj predmeta "+Z.motor.broj(v.bodovi.radno.ukupno)+
            ". "+(!next.postupak.datum_posljednjeg_izbora?"Nema datuma prethodnog izbora. Zbroj pokriva cijelu evidenciju. ":"")+
            "Novi prijedlozi čekaju provjeru. Provjerite pripadnost polju, autorstvo, recenziju, kvartil i razdoblje. Indeksiranje samo po sebi ne dokazuje doprinos ekonomiji.";
        });
        controls.forEach(c=>c.onchange=()=>{panel.replaceChildren();status.textContent="Postavke su izmijenjene. Ponovite pregled.";});
      }catch(err){status.textContent="Pregled nije dovršen. Provjerite isprave i pokušajte ponovno.";}
      finally{button.disabled=false;stop.hidden=true;controls.forEach(c=>c.disabled=false);}
    });
  }
  function novaVeza({nacrt_izvora,...d}){return {...d,id:P.noviId()};}
  Z.analiza={render,bind,broj:p=>inputs(p).length,procitajPrilog};
})(window.ZVANJE);
