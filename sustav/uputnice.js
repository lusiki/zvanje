/* Uputnica u tekstu prati zapis rada. Redni broj vrijedi samo u tom izvozu. */
(function(Z){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const P=node?require("./pohrana.js"):Z.pohrana;
  const F=node?require("./formulacije.js"):Z.formulacije;
  const nazivi={zivotopis:"Životopis",doktorat:"Doktorski rad",citati:"Citiranost",nastava:"Nastava",ankete:"Ankete",
    misljenje2:"Mišljenje o znanstvenom radu",misljenje3:"Mišljenje o doprinosima",zakljucak:"Zaključak",radovi:"Radovi",doprinosi:"Doprinosi"};
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const naslov=r=>[r.oznaka,r.naslov||r.kratki_naslov||"Rad bez naslova",r.godina].filter(Boolean).join(" · ");

  // Starije kopije mogu biti bez uid. Ne povezuj ih samo prema rednom broju.
  function id(r){
    if(r?.uid!=null && r.uid!=="")return (typeof r.uid==="string" || Number.isSafeInteger(r.uid)) &&
      /^[\w-]{1,100}$/.test(r.uid)?String(r.uid):"";
    if(!r?.naslov&&!r?.doi)return "";
    return "~"+P.otisak(JSON.stringify([r.naslov,r.godina,r.doi,r.autori])).replace(":","-");
  }
  function kazalo(p){
    const mapa=new Map(), oznake=new Map();
    let red=0;
    for(const rad of p.radovi||[]){
      if(!rad)continue;
      const k=id(rad), vani=rad.izvan_vrednovanja===true, oznaka=String(rad.oznaka||"").trim();
      if(!vani){
        red++;
        oznake.set(oznaka,(oznake.get(oznaka)||0)+1);
      }
      if(!k)continue;
      if(mapa.has(k))mapa.set(k,{greska:"Više radova ima isti identifikator."});
      else if(vani)mapa.set(k,{greska:"Rad je izdvojen iz vrednovanja."});
      else mapa.set(k,{rad,sidro:"rad_"+red,oznaka});
    }
    for(const [k,x] of mapa)if(x.rad && (!x.oznaka || oznake.get(x.oznaka)!==1))
      mapa.set(k,{greska:"Oznaka rada nedostaje ili se ponavlja."});
    return mapa;
  }
  function dijelovi(mapa,t){
    const rezultat=[];
    let i=0;
    for(const m of t.matchAll(/\[\[rad:([^\]\r\n[]*)\]\]|\[\[rad:[\w~-]*\]?/g)){
      if(m.index>i)rezultat.push({tekst:t.slice(i,m.index)});
      const x=mapa.get(m[1]);
      const greska=x?.greska || (!x ? (m[1]?"Rad više nije u predmetu.":"Oznaka poveznice je oštećena."):"");
      rezultat.push(greska?{tekst:"[Provjeriti poveznicu na rad]",greska}:{tekst:x.oznaka,sidro:x.sidro,rad:x.rad});
      i=m.index+m[0].length;
    }
    if(i<t.length)rezultat.push({tekst:t.slice(i)});
    return rezultat;
  }
  const ima=t=>typeof t==="string" && t.includes("[[rad:");
  const tekst=(p,t)=>ima(t)?dijelovi(kazalo(p),t).map(x=>x.tekst).join(""):t;
  const provjeri=(p,t)=>ima(t)?dijelovi(kazalo(p),t).filter(x=>x.greska).map(x=>x.greska):[];
  function upozorenja(p,rezim){
    const o=p.odbor||{}, poruke=new Set(), mapa=kazalo(p);
    function provjera(k,t){
      if(ima(t))for(const x of dijelovi(mapa,t))if(x.greska)poruke.add(k+" · "+x.greska+" Odaberite rad ponovno ili uklonite poveznicu.");
    }
    for(const [k,n] of Object.entries(nazivi))if(!rezim||!["radovi","doprinosi"].includes(k))provjera(n,o[k]);
    if(o.opsirno){
      for(const [k,t] of Object.entries(o.analize||{}))provjera("Analiza · "+(nazivi[k]||k),t);
      for(const s of o.stavke||[])provjera("Obrazloženje · "+s.naziv,s.obrazlozenje);
    }
    for(const n of F.zaIzvoz(p,rezim)){
      provjera(n.izvor,n.formulacija);
      provjera(n.izvor,n.tumacenje);
    }
    return [...poruke];
  }
  function poruke(p,rezim){
    const a=upozorenja(p,rezim);
    if(!a.length)return "";
    return '<strong>Provjerite poveznice na radove</strong><ul>'+a.map(t=>'<li>'+e(t)+'</li>').join("")+'</ul>'+
      '<p>U nacrtu će na tim mjestima ostati napomena za provjeru. <a href="#izvjesce-tekst">Uredi odlomke</a> · '+
      '<a href="#izvjesce-formulacije">Uredi formulacije uz izvore</a></p>';
  }
  function upozori(p){
    const okvir=document.getElementById("up-upozorenja");
    if(okvir)okvir.innerHTML=poruke(p,okvir.dataset.rezim);
  }
  function word(D,mapa,t,stil){
    return dijelovi(mapa,t).map(x=>{
      if(x.sidro)return new D.InternalHyperlink({anchor:x.sidro,children:[
        new D.TextRun({...stil,text:x.tekst,color:"1D4E9E",underline:{}})]});
      return new D.TextRun({...stil,text:x.tekst,...(x.greska?{highlight:"yellow"}:{})});
    });
  }
  function cilj(D,mapa,r,run){
    const sidro=mapa.get(id(r))?.sidro;
    return sidro?new D.Bookmark({id:sidro,children:[run]}):run;
  }

  // Jedini predložak za rubriku i za par formulacija i tumačenje.
  function prikaz(p,t){
    if(!ima(t))return "";
    const dijeloviTeksta=dijelovi(kazalo(p),t);
    const poruke=[...new Set(dijeloviTeksta.filter(x=>x.greska).map(x=>x.greska))];
    return '<span class="sitno">U izvješću</span><p class="tekst">'+dijeloviTeksta.map(x=>
      x.greska?'<strong>'+e(x.tekst)+'</strong>':x.rad?'<b>'+e(x.tekst)+'</b>':e(x.tekst)).join("")+'</p>'+
      poruke.map(m=>'<p class="sitno">'+e(m)+' Odaberite rad ponovno ili uklonite poveznicu.</p>').join("");
  }
  function polje(p,label,html,t){
    if(!p.radovi?.length&&!ima(t))return html;
    return '<div class="up-polje stupac g8">'+html+
      '<button class="gumb mali" type="button" data-up-dodaj aria-label="Umetni oznaku rada · '+e(label)+'">Umetni oznaku rada</button>'+
      '<div class="up-pregled" role="status">'+prikaz(p,t)+'</div></div>';
  }
  function osvjezi(p,el){
    const okvir=el.closest(".up-polje")?.querySelector(".up-pregled");
    if(okvir)okvir.innerHTML=prikaz(p,el.value);
  }
  function odaberi(app,el){
    const p=app.get(), mapa=kazalo(p);
    const prije=el.value;
    let od=el.selectionStart, doZnaka=el.selectionEnd;
    // Klik unutar poveznice mijenja je u cijelosti.
    for(const m of prije.matchAll(/\[\[rad:[^\]\r\n[]*\]\]/g)){
      if(od>m.index && od<m.index+m[0].length)od=m.index;
      if(doZnaka>m.index && doZnaka<m.index+m[0].length)doZnaka=m.index+m[0].length;
    }
    const izbor=document.createElement("dialog");
    izbor.id="up-izbor";
    izbor.setAttribute("aria-labelledby","up-naslov");
    izbor.innerHTML='<div class="stupac g16"><h2 id="up-naslov">Umetni oznaku rada</h2>'+
      '<p class="tekst">U tekstu ostaje stalna poveznica u dvostrukim zagradama. U Wordu se ispisuje trenutna oznaka. Za zamjenu postavite pokazivač unutar poveznice.</p>'+
      '<label class="polje">Pronađite rad po naslovu ili oznaci<input type="search" autofocus></label>'+
      '<p role="status" class="tekst"></p><div id="up-radovi"></div>'+
      '<div class="gumbi"><button type="button" class="gumb" data-up-zatvori>Odustani</button></div></div>';
    const poruka=izbor.querySelector("[role=status]"),trazi=izbor.querySelector("input"),popis=izbor.querySelector("#up-radovi");
    const cisto=t=>t.toLocaleLowerCase("hr").normalize("NFD").replace(/\p{M}/gu,"").replace(/đ/g,"d");
    const radovi=[...mapa].filter(([,x])=>x.rad).map(([k,x])=>({k,n:naslov(x.rad),upit:cisto(naslov(x.rad))}));
    function rezultati(){
      const rijeci=cisto(trazi.value).trim().split(/\s+/);
      const odabir=radovi.filter(x=>rijeci.every(r=>x.upit.includes(r)));
      poruka.textContent=!radovi.length?"Nema dostupnih radova s jedinstvenom oznakom. Provjerite popis radova.":
        !odabir.length?"Nema radova za ovaj upit.":"Pronađeno radova · "+odabir.length;
      popis.innerHTML=odabir.map(x=>'<button type="button" data-up-id="'+e(x.k)+'">'+e(x.n)+'</button>').join("");
    }
    trazi.oninput=rezultati;
    izbor.querySelector("[data-up-zatvori]").onclick=()=>izbor.close();
    izbor.onclose=()=>izbor.remove();
    popis.onclick=ev=>{
      const gumb=ev.target.closest("[data-up-id]");
      if(!gumb)return;
      const k=gumb.dataset.upId;
      if(p!==app.get() || !el.isConnected || prije!==el.value || kazalo(p).get(k)?.rad!==mapa.get(k)?.rad){
        poruka.textContent="Predmet se promijenio. Zatvorite odabir i provjerite podatke.";
        return;
      }
      const oznaka="[[rad:"+k+"]]";
      if(el.maxLength>=0 && prije.length-doZnaka+od+oznaka.length>el.maxLength){
        poruka.textContent="U polju nema dovoljno mjesta. Skratite tekst prije umetanja.";
        return;
      }
      izbor.close();
      el.focus();
      el.setRangeText(oznaka,od,doZnaka,"end");
      el.dispatchEvent(new Event("input",{bubbles:true}));
      el.dispatchEvent(new Event("change",{bubbles:true}));
    };
    document.body.append(izbor);
    rezultati();
    izbor.showModal();
  }
  function povezi(app){
    document.addEventListener("click",ev=>{
      const gumb=ev.target.closest("[data-up-dodaj]");
      if(gumb)odaberi(app,gumb.closest(".up-polje").querySelector("textarea"));
    });
    document.addEventListener("input",ev=>{
      if(ev.target.matches(".up-polje textarea"))osvjezi(app.get(),ev.target);
    });
  }
  const api={id,kazalo,ima,tekst,provjeri,upozorenja,poruke,upozori,word,cilj,polje,osvjezi,povezi};
  if(node)module.exports=api;else Z.uputnice=api;
})(typeof window==="undefined"?null:window.ZVANJE);
