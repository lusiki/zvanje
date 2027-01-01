/* Izračun uvijek izvodi isti motor, i za ogledni odabir. */
(function(Z){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const S=node?require("./stol.js"):Z.stol,M=node?require("./motor.js"):Z.motor;
  const {e}=S;
  const broj=n=>Number.isFinite(n)?M.fmt(n):"—";
  const status=s=>({otvoreno:"Otvoreno",za_potvrdu:"Za provjeru",dokumentirano:"Dokumentirano"})[s]||"Za pregled";
  const ogranicenja={isti_casopis:"isti časopis",urednik:"urednička uloga",zbornici:"zbornici",prihvaceni:"prihvaćeni radovi",isti_svezak:"isti svezak",nije_objavljeno:"knjiga nije objavljena"};
  const odbici=(a,naziv)=>a.map(o=>naziv+" −"+broj(o.bodovi)+" · "+(ogranicenja[o.vrsta]||"ograničenje"));
  function probaj(p,put,odabir,ocijeni){
    const kopija=JSON.parse(JSON.stringify(p));
    for(const r of M.radoviZaVrednovanje(kopija))if(odabir.has(r.oznaka))r.ubrojen=odabir.get(r.oznaka);
    return ocijeni(kopija).put(put.oznaka);
  }
  function mjera(u){
    const a=u.ostvareno_broj,b=u.dokumentirano_broj,c=u.potrebno_broj;
    if(!Number.isFinite(c)||c<=0||!Number.isFinite(a))return "";
    const max=Math.max(a,b||0,c)*1.12;
    const red=(naziv,v,klasa)=>'<div class="ob-red"><span>'+naziv+'</span><span class="ob-traka" aria-hidden="true"><i style="width:'+100*v/max+'%" class="'+klasa+'"></i><b style="left:'+100*c/max+'%"></b></span><strong>'+broj(v)+'</strong></div>';
    return '<div class="ob-mjere"><p class="sitno">Okomita crta · prag '+broj(c)+'</p>'+red("Radni zbroj",a,"ob-r")+
      (Number.isFinite(b)?red("Dokumentirano",b,"ob-d"):"")+'</div>';
  }
  function uvjet(u,izvorni,sim){
    const a=u.ostvareno_broj,prije=izvorni?.ostvareno_broj;
    const razlika=sim&&Number.isFinite(a)&&Number.isFinite(prije)&&a!==prije?
      '<span class="ob-razlika">Prije '+broj(prije)+' → pokus '+broj(a)+'</span>':"";
    const cilj=u.podrucje==="radovi"?"#radovi-bodovi":u.podrucje==="doprinosi"?"#doprinosi":u.kljuc==="nastava"?"#opci-nastava":"#opci";
    const t=u.prijenos;
    const opis=t?.potrebno?'<p class="tekst">Po skupinama nakon prijenosa · '+
      ["a1","a2","a3"].map(k=>k+" "+broj(t.raspodjela?.[k])+" od "+broj(t.potrebno[k])).join(" · ")+'</p>':"";
    return '<section class="ob-uvjet stupac g8"><div class="st-red"><h3>'+e(u.naziv)+'</h3><span class="st-stanje">'+status(u.stanje)+'</span></div>'+
      razlika+mjera(u)+'<p class="tekst16">Traži se '+e(u.potrebno||"provjera")+' · U predmetu '+e(u.ostvareno||"čeka podatke")+'</p>'+opis+
      (u.napomena?'<p class="tekst">'+e(u.napomena)+'</p>':"")+
      '<div class="st-red"><span class="sitno">'+e(u.izvor)+'</span><a href="'+cilj+'">Provjeri unos</a></div></section>';
  }
  function redovi(p,q,rezim){
    return M.radoviZaVrednovanje(p).map(r=>{
      const x=q.radovi[r.oznaka]||{};
      const osnovica=rezim?.bodovi?.[x.kategorija];
      const udio=Number.isFinite(osnovica)&&+r.broj_autora>=1?M.udioAutora(+r.broj_autora,rezim.udio_autora):null;
      const racun=udio===null?"":"Osnovica "+broj(osnovica)+" × udio autora "+broj(udio)+
        (Number.isFinite(r.bodovni_limit)?" · zatraženo najviše "+broj(r.bodovni_limit):"");
      const razlozi=new Set([x.razlog_neprihvatljivosti,x.razlog_izvan,x.razdoblje_napomena,
        ...odbici(x.odbijeno||[],"Odbitak"),
        ...(!x.odbijeno?.length&&x.iskljuceno?["Izostavljeno · "+(ogranicenja[x.iskljuceno]||"ograničenje")]:[]),
        ...(x.ulazi_kumulativno&&(!x.ulazi||x.priznato!==x.priznato_kumulativno)?
          ["Kumulativno priznato "+broj(x.priznato_kumulativno),...odbici(x.odbijeno_kumulativno||[],"Kumulativni odbitak")]:[]),
        ...(x.provjere||[]).map(o=>typeof o==="string"?o:o.tekst)].filter(Boolean));
      return {id:r.oznaka,naslov:r.naslov,godina:r.godina,rad:r,bodovi:x.bodovi,priznato:x.priznato,
        opis:[x.kategorija&&M.oznakaKategorije(r),status(r.stanje),racun,...razlozi].filter(Boolean).join(" · ")};
    });
  }
  function usporedi(a,b,k){
    if(k==="naslov")return (a.naslov||"").localeCompare(b.naslov||"","hr",{numeric:true});
    return (a[k]??-1)-(b[k]??-1);
  }
  // Sažetak pokusa navodi svaku mjeru koja se promijenila i izrijekom uvjet koji više nije ispunjen.
  function sazetak(put,q,glavna){
    const parovi=q.uvjeti.map(u=>[put.uvjet(u.kljuc),u]).filter(([a,b])=>a&&(a.ostvareno_broj!==b.ostvareno_broj||a.stanje!==b.stanje));
    const brojcani=parovi.filter(([a,b])=>Number.isFinite(a.ostvareno_broj)&&Number.isFinite(b.ostvareno_broj)&&a.ostvareno_broj!==b.ostvareno_broj);
    const pali=parovi.filter(([a,b])=>b.stanje==="otvoreno"&&a.stanje!=="otvoreno").map(([,b])=>b.naziv);
    const vraceni=parovi.filter(([a,b])=>a.stanje==="otvoreno"&&b.stanje!=="otvoreno").map(([,b])=>b.naziv);
    const mjere=brojcani.length?brojcani.map(([a,b])=>b.naziv+" · "+broj(a.ostvareno_broj)+" → "+broj(b.ostvareno_broj)).join(". ")+".":
      (q.uvjet(glavna)?.naziv||"Bodovi")+" · "+broj(put.uvjet(glavna)?.ostvareno_broj)+" → "+broj(q.uvjet(glavna)?.ostvareno_broj)+".";
    return mjere+(pali.length?" Više nije ispunjeno · "+pali.join(", ")+".":"")+(vraceni.length?" Sada je ispunjeno · "+vraceni.join(", ")+".":"");
  }
  function racun({app,p,o,okvir,rezim,odabran}){
    const put=o.odabrani;
    if(!put)return;
    const odabir=new Map();
    let sort="",smjer=1;
    okvir.innerHTML='<div class="st-red"><p class="tekst16">'+e(put.naziv)+'</p><a href="#kako-propisi">Otvori propise</a></div>'+
      '<p class="tekst">Prag je samo jedan dio uvjeta. Ispod svake mjere provjerite raspodjelu, razdoblje i ograničenja. Crtica označava da nema izračuna.</p>'+
      '<details id="ob-pokus"><summary>Što ako promijenim odabir radova?</summary>'+
      '<p class="tekst">Kvačice vrijede samo za ovaj pokus. Ne mijenjaju kategoriju, uvjete ni dokaze u predmetu.</p>'+
      '<div id="ob-tablica"></div><button type="button" class="gumb mali" id="ob-ponisti">Vrati izvorni odabir</button></details>'+
      '<p id="ob-stanje" role="status"></p><div id="ob-uvjeti"></div>';
    const el=s=>okvir.querySelector("#ob-"+s);
    const zag={naslov:"Rad",godina:"Godina",bodovi:"Prije ograničenja",priznato:"Priznato"};
    const glavna=put.uvjet("bodovi_nakon")?"bodovi_nakon":"bodovi_kumulativno";
    function prikazi(){
      const q=odabir.size?probaj(p,put,odabir,app.izracun):put;
      const rs=redovi(p,q,rezim);
      if(sort)rs.sort((a,b)=>smjer*usporedi(a,b,sort));
      el("pokus").hidden=!rs.length;
      el("tablica").innerHTML='<table class="ob-stol"><caption>Radni odabir · provjerite i razloge izostavljanja</caption><thead><tr>'+
        Object.keys(zag).map(k=>'<th scope="col"'+(sort===k?' aria-sort="'+(smjer>0?"ascending":"descending")+'"':'')+'><button type="button" data-sort="'+k+'">'+zag[k]+(sort===k?(smjer>0?" ↑":" ↓"):"")+'</button></th>').join("")+'</tr></thead><tbody>'+
        rs.map(({id,naslov,godina,rad,bodovi,priznato,opis})=>'<tr><th scope="row"><label><input type="checkbox" data-ob="'+e(id)+'"'+((odabir.get(id)??rad.ubrojen)?' checked':'')+'> '+e(id)+' · '+e(naslov||"Bez naslova")+'</label><p class="sitno">'+e(opis)+'</p><a href="#radovi-'+encodeURIComponent(id)+'">Pregledaj rad</a></th>'+
          '<td data-label="Godina">'+e(godina||"—")+'</td><td data-label="Prije ograničenja">'+broj(bodovi)+'</td><td data-label="Priznato">'+broj(priznato)+'</td></tr>').join("")+'</tbody></table>';
      el("ponisti").disabled=!odabir.size;
      el("stanje").textContent=odabir.size?"Pokus · "+odabir.size+" "+(odabir.size===1?"izmjena":"izmjene")+". "+sazetak(put,q,glavna)+" Predmet ostaje nepromijenjen.":"Prikazan je spremljeni odabir radova.";
      el("uvjeti").innerHTML=q.uvjeti.map(u=>uvjet(u,put.uvjet(u.kljuc),odabir.size)).join("");
    }
    el("tablica").onchange=ev=>{
      const r=p.radovi.find(x=>x.oznaka===ev.target.dataset.ob);
      if(!r)return;
      if(ev.target.checked===!!r.ubrojen)odabir.delete(r.oznaka);else odabir.set(r.oznaka,ev.target.checked);
      prikazi();[...el("tablica").querySelectorAll("[data-ob]")].find(x=>x.dataset.ob===r.oznaka)?.focus({preventScroll:true});
    };
    el("tablica").onclick=ev=>{
      const k=ev.target.dataset.sort;if(!Object.hasOwn(zag,k))return;
      smjer=sort===k?-smjer:1;sort=k;prikazi();el("tablica").querySelector('[data-sort="'+k+'"]').focus({preventScroll:true});
    };
    el("ponisti").onclick=()=>{odabir.clear();prikazi()};
    prikazi();
    if(odabran==="pokus"&&!el("pokus").hidden){el("pokus").open=true;el("pokus").querySelector("summary").focus()}
  }
  if(node)module.exports={probaj,redovi,usporedi,mjera,uvjet,sazetak};else S.racun=racun;
})(typeof window==="undefined"?null:window.ZVANJE);
