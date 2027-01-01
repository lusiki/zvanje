/* Zapis rasprave u privatnom predmetu. Nema ovlasti potpisivanja, promjene uvjeta ni slanja. */
(function(Z){
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const P=node?require("./pohrana.js"):Z.pohrana;
  const F=node?require("./formulacije.js"):Z.formulacije;
  const U=node?require("./uputnice.js"):Z.uputnice;
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const stanja={zahtjev:"Za doradu",odgovor:"Za provjeru povjerenstva",prihvat:"Odgovor prihvaćen",povuceno:"Zahtjev povučen"};
  const koraci={pocetak:["zahtjev"],zahtjev:["odgovor","povuceno"],odgovor:["prihvat","zahtjev"],prihvat:["zahtjev"],povuceno:["zahtjev"]};
  const radnje={zahtjev:"Zatraži doradu",odgovor:"Zabilježi odgovor",prihvat:"Prihvati odgovor",povuceno:"Povuci zahtjev"};
  const poruke={zahtjev:"Što treba dopuniti i na temelju kojeg izvora?",odgovor:"Što ste promijenili i gdje se vidi izmjena?",
    prihvat:"Što je povjerenstvo provjerilo?",povuceno:"Zašto povlačite zahtjev?"};
  const zadnja=x=>x?.zapisi.at(-1)?.radnja||"pocetak";
  const ceka=x=>["zahtjev","odgovor"].includes(zadnja(x));
  const broj=p=>(p.dorade||[]).filter(ceka).length;
  const vrijeme=iso=>{
    const d=new Date(iso);
    return d.getDate()+". "+(d.getMonth()+1)+". "+d.getFullYear()+". "+d.toLocaleTimeString("hr-HR",{timeStyle:"short"});
  };
  const tekst=(s,n)=>typeof s==="string" && s.trim().length>0 && s.length<=n;
  function valjana(x){
    if(!x || !tekst(x.id,100) || !/^[\w-]+$/.test(x.id) || !tekst(x.uz,360) || !tekst(x.naziv,300) ||
       !Array.isArray(x.zapisi) || !x.zapisi.length)return false;
    let prije="pocetak";
    for(const z of x.zapisi){
      if(!z || !koraci[prije].includes(z.radnja) || !tekst(z.tekst,2000) ||
         !tekst(z.vrijeme,24) || !Number.isFinite(Date.parse(z.vrijeme)) ||
         new Date(z.vrijeme).toISOString()!==z.vrijeme)return false;
      prije=z.radnja;
    }
    return true;
  }
  function provjeri(p){
    const a=p?.dorade, ids=new Set();
    if(a==null || Array.isArray(a) && a.every(x=>valjana(x)&& !ids.has(x.id) && ids.add(x.id)))return [];
    return ["Provjerite zahtjeve za doradu i redoslijed odgovora povjerenstvu."];
  }
  function promjena(a,cilj,id,radnja,s){
    const novi={radnja,tekst:s.trim(),vrijeme:new Date().toISOString()};
    if(!novi.tekst)throw Error("Upišite kratko obrazloženje.");
    const prije=id && a.find(x=>x.id===id);
    if(id&&!prije)throw Error("Zahtjev više nije dostupan.");
    const x=prije?{...prije,zapisi:[...prije.zapisi,novi]}:
      {id:P.noviId(),uz:cilj.uz,naziv:cilj.naziv.slice(0,300),zapisi:[novi]};
    if(!valjana(x))throw Error("Provjerite radnju i duljinu obrazloženja.");
    return [x,...a.filter(r=>r.id!==x.id)];
  }
  // Vezu ponovno tražimo u aktivnom predmetu. Naziv iz arhive nije poveznica.
  function ciljevi(p,stavke){
    const a=[{uz:"nacrt",naziv:"Izvješće u cjelini",href:"#izvjesce-tekst"}];
    for(const d of stavke)a.push({uz:"stavka:"+d.id,naziv:d.naziv,grupa:"Isprave i uvjeti",href:"#dopune-"+encodeURIComponent(d.id)});
    const radovi=p.radovi||[], brojevi=new Map();
    for(const r of radovi)if(r.uid)brojevi.set(String(r.uid),(brojevi.get(String(r.uid))||0)+1);
    for(const r of radovi){
      if(r.izvan_vrednovanja || r.uid && brojevi.get(String(r.uid))!==1)continue;
      const k=r.uid?"uid:"+r.uid:"oznaka:"+r.oznaka+":"+P.otisak(JSON.stringify([r.naslov,r.godina,r.doi]));
      a.push({uz:"rad:"+k,naziv:r.oznaka+" · "+(r.naslov||"Rad bez naslova"),grupa:"Radovi",href:"#radovi-"+encodeURIComponent(r.oznaka)});
    }
    const izvori=F.izvori(p), ids=new Set(),dupli=new Set();
    for(const {d} of izvori){if(ids.has(d.id))dupli.add(d.id);ids.add(d.id);}
    for(const {d,naziv} of izvori){
      if(!d.id||dupli.has(d.id))continue;
      a.push({uz:"izvor:"+d.id+":"+(d.sha256||d.prilog),naziv:naziv+" · "+d.naziv,grupa:"Izvori i formulacije",id:d.id});
    }
    return a;
  }
  function veza(t){
    if(!t)return '<span class="tekst">Stavka više nije u ovom pregledu. Provjerite izvornu kopiju predmeta.</span>';
    if(t.id)return '<button type="button" class="gumb mali" data-dr-izvor="'+e(t.id)+'">Pregledaj izvor i tekst</button>';
    return '<a href="'+e(t.href)+'">'+(t.uz==="nacrt"?"Uredi tekst izvješća":t.uz.startsWith("rad:")?"Pregledaj rad":"Provjeri stavku")+'</a>';
  }
  const gumb=(k,naziv)=>'<button type="button" class="gumb mali" data-dr="'+k+'">'+e(naziv||radnje[k])+'</button>';
  function stavka(x,t,samoCitanje=false){
    const stanje=zadnja(x);
    return '<article class="dr-stavka stupac g8" tabindex="-1" data-dr-id="'+e(x.id)+'">'+
      '<span class="dr-stanje">'+stanja[stanje]+'</span><h3>'+e(x.naziv)+'</h3>'+
      (t && x.naziv!==t.naziv.slice(0,300)?'<p class="tekst">Sadašnji naziv · '+e(t.naziv)+'</p>':"")+
      '<ol>'+x.zapisi.map(z=>'<li><span class="sitno">'+
        ({zahtjev:"Povjerenstvo traži doradu",odgovor:"Odgovor pristupnika",prihvat:"Povjerenstvo prihvaća odgovor",povuceno:"Povjerenstvo povlači zahtjev"})[z.radnja]+
        ' · <time datetime="'+e(z.vrijeme)+'">'+e(vrijeme(z.vrijeme))+
        '</time></span><p>'+e(z.tekst)+'</p></li>').join("")+'</ol>'+
      (samoCitanje?"":'<div class="gumbi">'+veza(t)+
        koraci[stanje].map(k=>gumb(k,k==="zahtjev"?"Ponovno zatraži doradu":null)).join("")+'</div>')+'</article>';
  }
  function navodi(p,rezim){
    const retci=F.pregledani(p,rezim);
    if(!retci.length)return '<p class="tekst">Za provjeru odlomaka uz izvornike najprije pregledajte <a href="#izvjesce-formulacije">formulacije i tumačenja</a>.</p>';
    return '<details id="dr-navodi"><summary>Odobreni odlomci uz izvore · '+retci.length+'</summary>'+
      retci.map(({d,navod:n})=>'<article class="dr-stavka stupac g8"><h3>'+e(n.izvor)+'</h3>'+
        '<p>'+e(U.tekst(p,n.formulacija))+'</p><p class="tekst">Tumačenje · '+e(U.tekst(p,n.tumacenje))+'</p><div class="gumbi">'+
        (d.nacrt_izvora.mjesto?'<button type="button" class="gumb mali" data-dr-citat="'+e(d.id)+'">Prikaži u izvorniku</button>':veza({id:d.id}))+
        '<button type="button" class="gumb mali" data-dr="zahtjev" data-dr-uz="'+e("izvor:"+d.id+":"+(d.sha256||d.prilog))+'">Zatraži doradu odlomka</button>'+
        '</div></article>').join("")+'</details>';
  }
  function osvjeziNavode(p,rezim){
    const box=document.getElementById("dr-odlomci");
    if(!box)return;
    const otvoreno=box.querySelector("details")?.open;
    box.innerHTML=navodi(p,rezim);
    if(otvoreno && box.querySelector("details"))box.querySelector("details").open=true;
  }
  function prikaz(p,stavke,rezim){
    if(stavke===null){
      if(!p.dorade?.length)return "";
      return '<details class="rl-detalji" id="dorade"><summary>Pregled povjerenstva · Otvoreno '+broj(p)+'</summary>'+
        '<div class="stupac g16"><p class="tekst">Za nastavak pregleda provjerite <a href="#pocetak-postupak">postupak i kriterije</a>. Zapis dosadašnjeg pregleda ostaje u predmetu.</p>'+
        p.dorade.map(x=>stavka(x,null,true)).join("")+'</div></details>';
    }
    const ciljeviSada=ciljevi(p,stavke), mapa=new Map(ciljeviSada.map(t=>[t.uz,t]));
    const a=p.dorade||[], otvorene=a.filter(ceka),gotove=a.filter(x=>!ceka(x));
    const opcije=t=>'<option value="'+e(t.uz)+'">'+e(t.naziv)+'</option>';
    const grupe=[...new Set(ciljeviSada.map(t=>t.grupa).filter(Boolean))];
    const red=x=>stavka(x,mapa.get(x.uz));
    return '<details class="rl-detalji" id="dorade"><summary>Pregled povjerenstva'+
      (a.length?" · Otvoreno "+otvorene.length+" od "+a.length:"")+'</summary>'+
      '<div class="stupac g16"><p class="tekst">Zabilježite zahtjev, odgovor i ishod provjere. Ovaj radni zapis ne potvrđuje uvjete i ne mijenja bodove. '+
      '<a href="https://www.azvo.hr/strucna-i-radna-tijela/matini-odbori-2/upute-maticnih-odbora/" target="_blank" rel="noopener noreferrer">Upute matičnih odbora ↗</a> Provjerite datum i primjenjivost obrasca.</p>'+
      '<div id="dr-odlomci">'+navodi(p,rezim)+'</div>'+
      '<div class="stupac g8 dr-novi"><label class="polje">Na što se odnosi zahtjev?<select id="dr-cilj">'+opcije(ciljeviSada[0])+
      grupe.map(g=>'<optgroup label="'+e(g)+'">'+ciljeviSada.filter(t=>t.grupa===g).map(opcije).join("")+'</optgroup>').join("")+
      '</select></label><div class="gumbi">'+gumb("zahtjev")+'<span id="dr-veza">'+veza(ciljeviSada[0])+'</span></div></div>'+
      '<p class="tekst" role="status" id="dr-poruka"></p>'+otvorene.map(red).join("")+
      (gotove.length?'<details id="dr-zatvorene"><summary>Zaključene dorade · '+gotove.length+'</summary>'+gotove.map(red).join("")+'</details>':"")+
      '<p class="tekst">Rasprava se čuva u kopijama JSON i ZIP. U Word i ispis ulazi samo sadržaj izvješća. Za nastavak na drugom uređaju prenesite posljednji ZIP putem <a href="#arhiva">Arhive</a>. Kopija sadrži privatne podatke. Ovdje se ništa ne šalje.</p>'+
      '</div></details>';
  }
  function povezi(app){
    const svi=()=>ciljevi(app.get(),app.stavke());
    document.addEventListener("change",ev=>{
      if(ev.target.id==="dr-cilj")document.getElementById("dr-veza").innerHTML=veza(svi().find(t=>t.uz===ev.target.value));
    });
    document.addEventListener("click",ev=>{
      const el=ev.target.closest("#dorade button");
      if(!el)return;
      if(el.dataset.drCitat)return Z.formulacijeUI.prikaziIzvornik(el.dataset.drCitat);
      if(el.dataset.drIzvor)return Z.formulacijeUI.otvoriId(el.dataset.drIzvor);
      const k=el.dataset.dr;
      if(!k)return;
      const p=app.get(), a=p.dorade||[], id=el.closest("[data-dr-id]")?.dataset.drId;
      const uz=el.dataset.drUz||document.getElementById("dr-cilj").value;
      const t=id?a.find(x=>x.id===id):svi().find(x=>x.uz===uz);
      if(!t){
        document.getElementById("dr-poruka").textContent="Stavka nije dostupna ili ima više jednakih oznaka. Provjerite izvornik.";
        return;
      }
      const d=document.createElement("dialog");
      d.id="dr-unos";
      d.setAttribute("aria-labelledby","dr-naslov");
      d.innerHTML='<form class="stupac g16"><h2 id="dr-naslov">'+e(el.textContent)+'</h2><p>'+e(t.naziv)+'</p>'+
        (id?'<p class="tekst dr-prethodni">'+e(t.zapisi.at(-1).tekst)+'</p>':"")+
        '<label class="polje">'+poruke[k]+'<textarea rows="4" maxlength="2000" autofocus required></textarea></label>'+
        '<p class="tekst">Zapisujete tijek pregleda. Izmjene u radu, dokazu ili izvješću spremite zasebno.</p>'+
        '<p class="tekst" role="alert"></p><div class="gumbi"><button class="gumb puni" type="submit">Spremi zapis</button>'+
        '<button type="button" class="gumb">Odustani</button></div></form>';
      document.body.append(d);
      const unos=d.querySelector("textarea");
      const odustani=()=>{if(!unos.value.trim()||confirm("Zatvoriti bez spremanja zapisa?"))d.close();};
      d.oncancel=ev=>{ev.preventDefault();odustani();};
      d.querySelector("button[type=button]").onclick=odustani;
      d.onclose=()=>d.remove();
      d.onsubmit=ev=>{
        ev.preventDefault();
        try{
          if(p!==app.get() || a!==(p.dorade||a) || !document.contains(el))
            throw Error("Predmet se promijenio. Kopirajte tekst pa ponovite unos.");
          const novi=promjena(a,t,id,k,unos.value);
          app.spremi(novi);
          d.close();
          const prije=document.getElementById("dorade");
          prije.outerHTML=prikaz(p,app.stavke(),app.rezim());
          const box=document.getElementById("dorade");
          box.open=true;
          if(!ceka(novi[0]))box.querySelector("#dr-zatvorene").open=true;
          const cilj=box.querySelector('[data-dr-id="'+novi[0].id+'"]');
          cilj.focus({preventScroll:true});
          cilj.scrollIntoView({block:"nearest"});
          box.querySelector("#dr-poruka").textContent="Zapis je spremljen.";
          const brojac=document.getElementById("dr-broj");
          if(brojac)brojac.textContent=broj(p)?" · "+broj(p):"";
        }catch(err){d.querySelector("[role=alert]").textContent=err.message;}
      };
      d.showModal();
    });
  }
  const api={provjeri,promjena,ciljevi,broj,prikaz,povezi,osvjeziNavode};
  if(node)module.exports=api;else Z.dorade=api;
})(typeof window==="undefined"?null:window.ZVANJE);
