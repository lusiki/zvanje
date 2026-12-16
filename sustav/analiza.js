/* Pregled cijele mape. Čitanje nikada ne sprema izmjene. */
(function(Z){
  "use strict";
  const B=Z.bibliografija,P=Z.pohrana;
  const labels={rad:"Znanstveni radovi prema ispisu",ostalo:"Ostala bibliografija",mentor:"Obrane pod mentorstvom",
    citiranost:"Citiranost",nastava:"Nastavno opterećenje",anketa:"Studentske ankete"};
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function render(count){
    if(!count)return "";
    return '<div id="analiza" class="stupac g8"><h3>Iz isprava u nacrt</h3>'+
      '<p class="tekst">Upišite ime na <a href="#pocetak">Početku</a>. Priložite ispis CroRIS-a, potvrde o citiranosti (8), nastavi (11) ili anketama (12) te zapise MODS (.xml) o obranama. Pregled uključuje sve stavke izvješća. Čita do 12 stranica po PDF-u i 80 000 znakova teksta. Skenove bez teksta prepišite ručno.</p>'+
      '<div class="gumbi"><button type="button" class="gumb" id="analiza-start">Pregledaj sve isprave ('+count+')</button></div>'+
      '<div id="analiza-rezultat" role="status"></div><div class="stupac g12" id="analiza-izbor"></div></div>';
  }
  function inputs(p){
    return (p.odbor?.stavke||[]).flatMap(s=>s.dokazi.map(file=>({slot:s.id,file})));
  }
  function rows(p,type){
    if(type==="mentor")return p.mentorstva;
    if(type==="rad"||type==="ostalo")return [...p.radovi,...p.raniji_radovi];
    if(type==="citiranost")return p.citiranost||[];
    return p.opci_uvjeti[type]?.redovi||[];
  }
  function keys(type,r){
    if(type==="rad"||type==="ostalo"){
      const doi=B.doi(r.doi||r.referenca);
      return [doi?"doi/"+doi.toLowerCase():"",r.naslov?"rad/"+B.key(r.naslov)+"/"+r.godina:""].filter(Boolean);
    }
    const fields={mentor:["student","naslov","datum"],citiranost:["baza"],nastava:["ustanova","godina","kolegij"],anketa:["ustanova","semestar","kolegij","oblik","studij"]};
    return [type+"/"+fields[type].map(k=>B.key(r[k])).join("/")];
  }
  function description(type,r){
    switch(type){
      case "mentor":return [r.uloga,r.student,r.naslov,r.datum,r.ustanova];
      case "citiranost":return [r.baza,r.citati+" citata","h-indeks "+r.h_indeks];
      case "nastava":return [r.ustanova,r.godina,r.kolegij,r.radni_sati+" radnih sati"];
      case "anketa":return [r.ustanova,r.semestar,r.kolegij,r.studij,"ocjena "+r.ocjena];
      default:return [r.naslov,r.godina,r.autori.join(", "),r.casopis,r.doi,r.prikaz.vrsta_rada,
        {prihvacen:"Prihvaćen",u_postupku:"Status za provjeru",objavljen:"Objavljen prema ispisu"}[r.status_objave]];
    }
  }
  async function analyse(p,status){
    const files=inputs(p),entries=[],notes=[],refs=[],profiles=[],bibliographies=[],seen=new Set(),existing=new Set();
    for(const type in labels)for(const r of rows(p,type))keys(type,r).forEach(k=>existing.add(k));
    for(const [i,{slot,file}] of files.entries()){
      if(!status.isConnected)return;
      status.textContent="Lokalno čitanje "+(i+1)+" / "+files.length+" · "+file.naziv;
      const note=msg=>notes.push({slot,file:file.naziv,msg});
      if(seen.has(file.sha256)){note("Ista datoteka već je pregledana.");continue;}
      try{
        const data=await Z.datoteke.dohvati(file.prilog);
        if(!data || await Z.citanje.sha(data.podaci)!==file.sha256){note("Nije moguće potvrditi izvornik. Ponovno priložite datoteku.");continue;}
        const text=await Z.citanje.extract(new Blob([data.podaci]),data.naziv);
        if(/\.xml$/i.test(data.naziv)){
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
        entries.push(...tables.map(t=>({...t,file})));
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
    const ids=new Set(bibliographies.map(b=>b.list.mbz).filter(Boolean));
    for(const {file,list,incomplete} of bibliographies){
      if(ids.size>1){notes.push({slot:"CroRIS",file:file.naziv,msg:"Više matičnih brojeva. Razdvojite predmete ili upišite matični broj."});continue;}
      for(const paper of list.papers){
        const note=B.link(paper,refs,file.naziv);
        entries.push({type:paper.scientific?"rad":"ostalo",row:paper.row,file,note,
          check:paper.scientific&&paper.known&&!paper.hold&&!incomplete});
      }
    }
    for(const item of entries){
      const ids=keys(item.type,item.row);
      item.duplicate=ids.some(id=>existing.has(id));
      if(!item.duplicate)ids.forEach(id=>existing.add(id));
    }
    return {entries,notes};
  }
  function review(panel,{entries,notes},status,accept){
    const available=entries.filter(x=>!x.duplicate);
    status.textContent="Za pregled "+available.length+" · preskočeno zbog podudaranja "+(entries.length-available.length)+".";
    let view='<details><summary>Što je pročitano ('+notes.length+')</summary><ul>'+notes.map(n=>'<li>'+e(n.slot)+' · '+e(n.file)+' — '+e(n.msg)+'</li>').join("")+'</ul></details>';
    if(available.length){
      view+='<p class="tekst">Provjerite odabrane retke. Uvoz ne potvrđuje uvjete ni bodove. Provjerite i neoznačene retke, posebno razlike među izvorima. Za radove provjerite razdoblje, ranije bodovanje, autore, status objave i vrstu rada. Sažeci, neobjavljena izlaganja i ocjenski radovi ostaju u izvornom ispisu.</p>';
      for(const [type,title] of Object.entries(labels)){
        const items=available.filter(x=>x.type===type);
        if(!items.length)continue;
        view+='<details open><summary>'+title+' ('+items.length+')</summary><div class="gumbi">'+
          '<button type="button" class="gumb mali" data-mark="yes">Odaberi sve</button><button type="button" class="gumb mali" data-mark="no">Poništi odabir</button></div>'+
          items.map(item=>'<label class="analiza-red"><input type="checkbox" value="'+available.indexOf(item)+'" '+(item.check===false?'':'checked')+'><span>'+
            e(description(type,item.row).filter(Boolean).join(" · "))+'<small>'+e([type==="rad"||type==="ostalo"?"":item.file.naziv,item.note].filter(Boolean).join(" · "))+'</small></span></label>').join("")+'</details>';
      }
      view+='<div class="gumbi"><button type="button" class="gumb" id="analiza-potvrdi"></button></div><p role="status" id="analiza-poruka"></p>';
    }
    if(entries.some(i=>i.duplicate))view+='<details><summary>Podudaranja za ručnu usporedbu</summary><ul>'+entries.filter(i=>i.duplicate).map(i=>'<li>'+e(i.file.naziv+" · "+description(i.type,i.row).filter(Boolean).join(" · "))+'</li>').join("")+'</ul></details>';
    panel.innerHTML=view;
    if(!available.length)return;
    const commit=panel.querySelector("#analiza-potvrdi");
    const selection=()=>[...panel.querySelectorAll("input:checked")].map(el=>available[+el.value]);
    function update(){const n=selection().length;commit.disabled=!n;commit.textContent="Uvezi odabrano ("+n+")";}
    panel.onchange=update;
    panel.onclick=event=>{
      const mark=event.target.dataset.mark;
      if(mark){
        event.target.closest("details").querySelectorAll("input").forEach(el=>el.checked=mark==="yes");
        update();
      }
    };
    commit.onclick=()=>{try{accept(selection());}catch(err){panel.querySelector("#analiza-poruka").textContent=err.message;}};
    update();
  }
  function insert(p,items){
    let n=1;
    for(const r of p.radovi){const m=/^N(\d+)$/.exec(r.oznaka);if(m)n=Math.max(n,+m[1]+1);}
    for(const {type,row,file} of items){
      if(type==="mentor")p.mentorstva.push({...row,uid:P.noviId(),dokazi:[{...file,id:P.noviId()}]});
      else if(type==="rad"||type==="ostalo"){
        p.radovi.push(B.record(row,"N"+n++,P.noviId()));
      }else if(type==="citiranost")(p.citiranost??=[]).push(row);
      else {
        const part=p.opci_uvjeti[type]??={stanje:"otvoreno",dokazi:[]};
        (part.redovi??=[]).push(row);
      }
    }
    return p;
  }
  function bind(api){
    document.addEventListener("click",async ev=>{
      const button=ev.target;
      if(button.id!=="analiza-start")return;
      const p=P.kopija(api.get()),status=document.querySelector("#analiza-rezultat"),panel=document.querySelector("#analiza-izbor");
      panel.replaceChildren();
      if(!p.pristupnik.ime||p.pristupnik.ime==="Ime i prezime"){status.textContent="Najprije upišite ime i prezime na zaslonu Početak.";return;}
      button.disabled=true;
      try{
        const data=await analyse(p,status);
        if(!data||!panel.isConnected)return;
        review(panel,data,status,items=>{
          if(!P.jednako(p,api.get()))throw Error("Predmet je izmijenjen. Ponovite pregled.");
          const saved=api.apply(insert(P.kopija(p),items));
          const msg=document.querySelector("#analiza-rezultat");
          msg.textContent="Uvezeno u nacrt · "+Object.entries(labels).map(([k,t])=>[t,items.filter(i=>i.type===k).length]).filter(x=>x[1]).map(x=>x.join(" ")).join(" · ")+
            ". Provjerite podatke u Radovima i tablicama izvješća."+(saved?"":" Izmjene vrijede samo u ovoj kartici. Preuzmite kopiju.");
          msg.scrollIntoView({block:"center"});
        });
      }catch(err){status.textContent="Pregled nije dovršen. Provjerite isprave i pokušajte ponovno.";}
      finally{button.disabled=false;}
    });
  }
  Z.analiza={render,bind};
})(window.ZVANJE);
