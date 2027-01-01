/* Zajednička radna površina. Sadržaj otvorenog predmeta ne upisuje se u adresu, pretragu ili servis. */
(function(Z){
  "use strict";
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const tekst=(...xs)=>xs.flat(2).filter(s=>typeof s==="string"||Number.isFinite(s)).join(" ").replace(/\s+/g," ").trim();
  const gumb=(k,n)=>'<button type="button" class="gumb mali" data-stol="'+k+'">'+n+'</button>';
  const opisi={zivotopis:"Životopis",doktorat:"Doktorski rad",citati:"Citiranost",nastava:"Obrazloženje nastave",
    ankete:"Obrazloženje anketa",misljenje2:"Mišljenje o znanstvenom radu",misljenje3:"Mišljenje o doprinosima",
    zakljucak:"Prijedlog zaključka",radovi:"Radovi i bibliografski podaci",doprinosi:"Doprinosi i posebni kriteriji"};
  const imena={trazi:"Traži u predmetu",izvoz:"Provjera prije izvoza",racun:"Kako se računaju bodovi?",portfelj:"Akademski portfelj"};
  const rute={trazi:"Cijeli predmet",izvoz:"Izvješće",racun:"Pregled",portfelj:"Pregled"};
  const analize={znanost:"Znanstvena djelatnost",nastava:"Nastava",doprinosi:"Posebni doprinosi",zakljucak:"Obrazloženje prijedloga"};
  const stol={e,tekst,gumb,opisi,analize};
  function povezi(app){
    let aktivni;
    stol.osvjezi=()=>{
      if(aktivni && (aktivni.p!==app.get()||!app.aktivan()))aktivni.d.close();
    };
    function otvori(k,odabran){
      if(!Object.hasOwn(imena,k)||!app.aktivan()||document.querySelector("dialog[open]"))return;
      const p=app.get(),o=app.ocjena(),rezim=app.rezim(o);
      const d=document.createElement("dialog");
      d.id="stol";d.setAttribute("aria-labelledby","st-naslov");
      d.innerHTML='<header><div><span class="oznaka">'+rute[k]+'</span><h2 id="st-naslov">'+imena[k]+'</h2></div>'+
        '<button type="button" class="gumb mali" id="st-zatvori">Zatvori</button></header>'+
        '<div class="st-list" id="st-list"></div>';
      const okvir=d.querySelector("#st-list");
      const zatvori=()=>{
        if(!d.open)return;
        if(d.requestClose)d.requestClose();
        else if(d.dispatchEvent(new Event("cancel",{cancelable:true})))d.close();
      };
      d.querySelector("#st-zatvori").onclick=zatvori;
      d.addEventListener("click",ev=>{
        const link=ev.target.closest('a[href^="#"]');
        if(!link||ev.defaultPrevented||ev.ctrlKey||ev.metaKey)return;
        d.close();
        if(link.hash===location.hash){ev.preventDefault();app.ponovi();}
      });
      window.addEventListener("hashchange",zatvori);
      aktivni={p,d};
      d.addEventListener("close",()=>{
        if(aktivni?.d===d)aktivni=null;
        window.removeEventListener("hashchange",zatvori);d.remove();
        app.nakonZatvaranja();
      },{once:true});
      document.body.append(d);
      d.showModal();
      stol[k]({app,p,o,rezim,d,okvir,odabran});
    }
    app.otvori=otvori;
    document.addEventListener("click",ev=>{
      const g=ev.target.closest("button[data-stol],button[data-stol-uz]");
      if(g)otvori(g.dataset.stol||g.dataset.stolUz,g.dataset.odabran);
    });
    document.addEventListener("keydown",ev=>{
      if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==="k"&&!ev.altKey&&!ev.shiftKey&&app.aktivan()&&!document.querySelector("dialog[open]")){
        ev.preventDefault();otvori("trazi");
      }
    });
  }
  stol.povezi=povezi;
  if(typeof module!=="undefined"&&module.exports)module.exports=stol;
  else Z.stol=stol;
})(typeof window==="undefined"?null:window.ZVANJE);
