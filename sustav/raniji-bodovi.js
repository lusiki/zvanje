/* Radni izračun prema odabranim kriterijima. Iznosi navedeni u ranijem
   izvješću ostaju netaknuti, a prijenos u karijerni zbroj je zaseban izbor. */
(function(root) {
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const Z=root.ZVANJE;
  const M=node?require("./motor.js"):Z.motor;
  const R=node?require("./ranije-izvjesce.js"):Z.ranijeIzvjesce;
  const groups=["a1","a2","a3"], quartiles=["Q1","Q2","Q3","Q4"];
  const types=[["clanak","Članak"],["zbornik","Rad u zborniku"],["poglavlje","Poglavlje"],["knjiga","Knjiga"]];
  const integer=n=>Number.isInteger(+n) && +n>=1 && +n<=9999 ? +n : null;
  const amount=s=>/^\d{1,3}(?:[.,]\d{1,6})?$/.test(String(s).trim())?Number(String(s).replace(",",".")):null;
  const fixed=r=>r.bodovi!=null && !r.procjena_bodova;
  const hasQ=d=>d.skupina==="a1" && ["clanak","zbornik"].includes(d.vrsta);
  const number=n=>String(M.zaokruzi(n)).replace(".",",");
  const e=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");

  // Ne izvodimo kvartil iz same oznake a1 ni iz imena baze.
  function kvartil(r) {
    if(quartiles.includes(r.kvartil))return r.kvartil;
    const text=String(r.iz_izvjesca?.navod || r.navod || "").normalize("NFKC");
    const values=[...text.matchAll(/\bQ\s*([1-4])\b/gi)];
    if(values.length!==1 || !/\b(?:a[\s_-]?1|kvartil|SJR|JCR)\b[\s:.,|()–-]*Q\s*[1-4]\b/i.test(text))return null;
    return "Q"+values[0][1];
  }
  function podaci(r,p) {
    const matched=R.podudaranje(r,p.radovi);
    const prev=r.procjena_bodova;
    const source=matched||r;
    const vrsta=prev?.vrsta || (source.vrsta==="clanak" && source.zbornik?"zbornik":source.vrsta);
    const q=prev?prev.kvartil:(kvartil(r) || (matched?.skupina==="a1" && !matched.kvartil_procjena && matched.kvartil));
    return {
      skupina:r.skupina, vrsta:types.some(([v])=>v===vrsta)?vrsta:"",
      broj_autora:integer(prev?.broj_autora)||integer(source.broj_autora)||
        (Array.isArray(source.autori)?integer(source.autori.length):null),
      kvartil:quartiles.includes(q)?q:null,
      ispravak:prev?.prilagodjeno && r.bodovi!=null ? String(r.bodovi).replace(".",",") : ""
    };
  }
  function procijeni(d,rezim) {
    const n=integer(d.broj_autora), kvartil=hasQ(d)&&quartiles.includes(d.kvartil)?d.kvartil:null;
    const donja=hasQ(d)&&!kvartil;
    const rad={skupina:d.skupina,vrsta:d.vrsta==="zbornik"?"clanak":d.vrsta,broj_autora:n,kvartil};
    const valid=n && groups.includes(rad.skupina) && types.some(([v])=>v===d.vrsta) &&
      rezim?.bodovi?.[M.kategorija(rad)]!=null && rezim.udio_autora;
    const izracun=valid?M.bodoviRadaTocno(rad,rezim):null;
    const prilagodjeno=String(d.ispravak??"").trim()!=="";
    const bodovi=prilagodjeno?amount(d.ispravak):izracun;
    return {izracun,bodovi,procjena_bodova:{rezim:rezim.oznaka,vrsta:d.vrsta,broj_autora:n,
      kvartil,donja:donja && !prilagodjeno,prilagodjeno}};
  }
  function prijedlozi(p,rezim) {
    if(!rezim?.bodovi || p.postupak.sadasnje==="nema")return [];
    return p.raniji_radovi.filter(r=>r.ubrojen===true && groups.includes(r.skupina)).map(r=>{
      const d=podaci(r,p);
      return {r,d,...(fixed(r)?{bodovi:r.bodovi}:procijeni(d,rezim))};
    });
  }
  function totals(items) {
    const z={a1:0,a2:0,a3:0,ukupno:0,broj:0,donje:0};
    for(const item of items) {
      if(item.bodovi==null) continue;
      z[item.d.skupina]+=item.bodovi;
      z.ukupno+=item.bodovi;
      z.broj++;
      if(item.procjena_bodova?.donja)z.donje++;
    }
    return z;
  }
  function prijenos(p,kumulativno) {
    const rb=p.raniji_bodovi, po=p.postupak, datum=M.izborZaRadove(po);
    if(!kumulativno)return "Na odabranom putu nema karijernog zbroja.";
    const editableEstimate=rb.izracun_iz_popisa===true && rb.stanje==="za_potvrdu";
    if(rb.stanje==="dokumentirano" || rb.iz_izvjesca || (!editableEstimate && groups.some(g=>rb[g]!=null && rb[g]!=="")))
      return "Već upisani raniji zbroj ostaje sačuvan.";
    if(!datum) return "Za prijenos na Početku provjerite datum izbora na radno mjesto. Procjenu možete spremiti zasebno.";
    if((rb.datum_izbora && rb.datum_izbora!==datum) || (datum!==M.djelatniIzbor(po) && !rb.datum_izbora))
      return "Za prijenos provjerite do kojeg su datuma već vrednovani radovi. Novi se računaju nakon "+M.hrDatum(datum)+" Procjenu možete spremiti zasebno.";
    if(p.raniji_radovi.some(r=>r.ubrojen==null || (r.ubrojen && (!groups.includes(r.skupina) || +r.godina>+datum.slice(0,4)))))
      return "Prije prijenosa provjerite razdoblje i status svih ranijih radova.";
    return R.provjeriPrijenos(p.raniji_radovi,p.radovi);
  }
  function pripremi(p,rezim,changes,transfer,kumulativno) {
    const next=p.raniji_radovi.map((r,i)=>{
      if(!r.ubrojen || fixed(r) || !changes.has(i))return r;
      const d=changes.get(i);
      if(!groups.includes(d.skupina))throw Error("Provjerite skupinu rada "+r.oznaka+".");
      const score=procijeni(d,rezim);
      if(score.bodovi==null && (score.procjena_bodova.prilagodjeno || r.bodovi!=null))
        throw Error("Provjerite bodove rada "+r.oznaka+".");
      return {...r,skupina:d.skupina,bodovi:score.bodovi,procjena_bodova:score.procjena_bodova};
    });
    if(!next.some((r,i)=>r!==p.raniji_radovi[i]))throw Error("Dopunite podatke barem jednog rada.");
    const patch={raniji_radovi:next};
    if(transfer) {
      const stop=prijenos(p,kumulativno);
      if(stop)throw Error(stop);
      const z=M.bodoviRanijihRadova(next);
      if(!z?.broj)throw Error("Za prijenos su potrebni bodovi svih prethodno vrednovanih radova.");
      patch.raniji_bodovi={...p.raniji_bodovi,a1:z.a1,a2:z.a2,a3:z.a3,datum_izbora:M.izborZaRadove(p.postupak),
        stanje:"za_potvrdu",izracun_iz_popisa:true};
    }
    return patch;
  }
  function summary(items) {
    const z=totals(items);
    if(!z.broj)return "Za izračun nedostaju podaci o radovima.";
    const parts=groups.filter(g=>items.some(item=>item.d.skupina===g && item.bodovi!=null))
      .map(g=>g+" · "+M.fmt(z[g]));
    return (z.broj<items.length?"Izračun za "+z.broj+" od "+items.length+" radova":"Ukupno")+
      " · "+M.fmt(z.ukupno)+(parts.length?"   ("+parts.join(", ")+")":"");
  }
  function prikaz(p,rezim) {
    const items=prijedlozi(p,rezim);
    if(!items.some(x=>!fixed(x.r)))return "";
    const z=totals(items);
    return '<div class="rb-panel stupac g8"><div class="cb-red"><h3>Procjena ranijih bodova</h3>'+
      '<button class="gumb mali" type="button" data-ri="score">Provjeri bodove ('+items.length+')</button></div>'+
      '<p class="tekst16">'+e(summary(items))+'</p>'+
      '<p class="tekst">'+e(rezim.naziv)+' · prije zajedničkih ograničenja. '+
      (z.donje?'Broj radova a1 bez potvrđenog kvartila · '+z.donje+'. Za njih je prikazana donja procjena. ':"")+
      (z.broj<items.length?'Dopunite vrstu rada ili broj autora za preostale radove. ':"")+
      (p.raniji_bodovi.izracun_iz_popisa ? 'U zbroju je prenesena procjena. Provjerite je prema odluci.' :
        groups.some(g=>p.raniji_bodovi[g]!=null) ? 'Za karijerni zbroj vrijede upisani iznosi po skupinama.' :
        'Procjena ne mijenja karijerni zbroj dok ne potvrdite prijenos.')+'</p></div>';
  }
  function select(k,label,values,current) {
    return '<label class="polje">'+label+'<select data-rb="'+k+'">'+values.map(([value,text])=>
      '<option value="'+value+'"'+(value===current?' selected':'')+'>'+e(text)+'</option>').join("")+'</select></label>';
  }
  function editor({r,d,bodovi},index) {
    const title='<h4>'+e(r.oznaka+" · "+(r.naslov||r.referenca||"Rad"))+'</h4>';
    if(fixed(r))return '<div class="rb-row">'+title+'<p class="tekst">Već upisano · '+e(r.skupina)+" · "+number(bodovi)+"</p></div>";
    return '<section class="rb-row stupac g8" data-rb-row="'+index+'">'+title+'<div class="rb-fields">'+
      select("skupina","Skupina",groups.map(g=>[g,g]),d.skupina)+
      select("vrsta","Vrsta rada",[["","Odaberite…"],...types],d.vrsta)+
      '<label class="polje">Broj autora<input type="number" min="1" max="9999" step="1" data-rb="broj_autora" value="'+(d.broj_autora||"")+'"></label>'+
      select("kvartil","Kvartil",[["","Nepoznat"],...quartiles.map(q=>[q,q])],d.kvartil)+
      '<label class="polje">Bodovi<input type="text" inputmode="decimal" maxlength="10" data-rb="points" value="'+
      e(d.ispravak || (bodovi==null?"":number(bodovi)))+'"></label></div>'+
      '<div class="cb-red"><p class="tekst" data-rb="rule"></p>'+
      '<button class="gumb mali" type="button" data-rb="reset" hidden>Vrati izračun</button></div></section>';
  }
  function otvori(panel,app) {
    const p=app.predmet(), rezim=app.rezim(), cumulative=app.kumulativno();
    const items=prijedlozi(p,rezim), block=prijenos(p,cumulative);
    if(!items.length)return;
    const modal=document.createElement("dialog");
    modal.id="rb-dialog";
    modal.setAttribute("aria-labelledby","rb-title");
    modal.innerHTML='<form class="stupac g16" autocomplete="off">'+
      '<div class="cb-red"><h2 id="rb-title">Bodovi ranijih radova</h2><button class="gumb mali" type="button" data-rb="cancel">Odustani</button></div>'+
      '<p class="tekst">'+e(rezim.naziv)+' · '+e(rezim.bodovi_izvor)+'. Ovo je radni izračun prije zajedničkih ograničenja. '+
      'Ako izvješće sadrži priznati iznos, on ima prednost. Promijenite podatke za novi izračun ili izravno ispravite bodove.</p>'+
      items.map(editor).join("")+
      '<div class="rb-actions stupac g8"><strong data-rb="summary" aria-live="polite"></strong>'+
      (block?'<p class="tekst">'+e(block)+'</p>':'<label class="kvacica"><input type="checkbox" data-rb="transfer">Popis je potpun do '+M.hrDatum(M.izborZaRadove(p.postupak))+' Prenesi procjenu u karijerni zbroj na provjeru.</label>')+
      '<p class="tekst" data-rb="effect" aria-live="polite"></p>'+
      '<p data-rb="error" class="greska" role="alert"></p>'+
      '<button class="gumb puni" type="submit">Spremi procjenu</button></div></form>';
    const get=(el,key)=>el.querySelector('[data-rb="'+key+'"]');
    const transfer=get(modal,"transfer"), status=get(modal,"error");
    const rows=Array.from(modal.querySelectorAll("[data-rb-row]"));
    const changes=new Map();
    function update(row,trigger) {
      const item=items[+row.dataset.rbRow], d=item.d, points=get(row,"points");
      for(const field of ["skupina","vrsta","kvartil","broj_autora"])d[field]=get(row,field).value;
      if(trigger==="points")d.ispravak=points.value.trim();
      else if(trigger)d.ispravak="";
      get(row,"kvartil").disabled=!hasQ(d);
      Object.assign(item,procijeni(d,rezim));
      const meta=item.procjena_bodova;
      if(trigger!=="points")points.value=meta.prilagodjeno?d.ispravak:item.bodovi==null?"":number(item.bodovi);
      const invalid=meta.prilagodjeno && item.bodovi==null;
      points.setCustomValidity(invalid?"Upišite nenegativan broj, primjerice 0,75.":"");
      if(invalid)points.setAttribute("aria-invalid","true");else points.removeAttribute("aria-invalid");
      const auto=item.izracun;
      let rule="Dopunite vrstu rada i broj autora ili upišite bodove prema izvješću.";
      if(auto!=null) {
        const base=rezim.bodovi[M.kategorija(d)];
        const factor=M.udioAutora(+d.broj_autora,rezim.udio_autora);
        rule=(hasQ(d)&&!meta.kvartil?"Nepoznat kvartil · donja procjena · ":"")+
          number(base)+" × "+(factor===1/+d.broj_autora && +d.broj_autora>2?"1/"+d.broj_autora:number(factor))+" = "+number(auto);
      }
      get(row,"rule").textContent=invalid?"Upišite valjani broj bodova.":meta.prilagodjeno?
        "Ručni unos"+(auto==null?".":" · izračun "+number(auto)):rule;
      get(row,"reset").hidden=!meta.prilagodjeno;
      changes.set(p.raniji_radovi.indexOf(item.r),d);
    }
    function effect() {
      modal.querySelector('[type="submit"]').textContent=items.some(item=>item.bodovi==null)?"Spremi djelomičan unos":
        transfer?.checked?"Spremi i prenesi procjenu":"Spremi procjenu";
      get(modal,"effect").textContent=!transfer?"":transfer.disabled?"Za prijenos dopunite bodove svih radova. Možete spremiti djelomičan izračun.":
        transfer.checked?"Promijenit će se raniji iznosi a1, a2 i a3. Procjena ostaje na provjeri.":"Spremit će se samo popis. Karijerni zbroj ostaje isti.";
    }
    if(transfer)transfer.onchange=effect;
    function refresh() {
      const z=totals(items);
      get(modal,"summary").textContent=summary(items)+(z.donje?" · Bez kvartila ("+z.donje+")":"");
      if(transfer) {
        transfer.disabled=z.broj!==items.length;
        transfer.checked=false;
      }
      effect();
      status.textContent="";
    }
    for(const row of rows) {
      update(row);
      row.addEventListener("input",ev=>{update(row,ev.target.dataset.rb);refresh();});
      get(row,"points").onblur=()=>{if(!get(row,"points").value.trim())update(row,"reset");};
      get(row,"reset").onclick=()=>{update(row,"reset");refresh();};
    }
    refresh();
    panel.append(modal);
    get(modal,"cancel").onclick=()=>modal.close();
    modal.addEventListener("close",()=>modal.remove(),{once:true});
    modal.querySelector("form").onsubmit=ev=>{
      ev.preventDefault();
      if(app.predmet()!==p || !panel.isConnected || rezim.oznaka!==app.rezim()?.oznaka) {
        status.textContent="Predmet se promijenio. Ponovno otvorite procjenu.";return;
      }
      const move=!!transfer?.checked;
      let patch;
      try { patch=pripremi(p,rezim,changes,move,cumulative); }
      catch(err){status.textContent=err.message;return;}
      const before={raniji_radovi:p.raniji_radovi,raniji_bodovi:p.raniji_bodovi};
      Object.assign(p,patch);
      if(!app.spremi()) {
        Object.assign(p,before);
        status.textContent="Spremanje nije uspjelo. Provjerite prostor za pohranu u pregledniku.";return;
      }
      modal.close();
      app.crtaj(true);
      const message=document.querySelector('#ranije-izvjesce [data-ri="status"]');
      if(message) {
        const partial=patch.raniji_radovi.some(r=>r.ubrojen && r.bodovi==null);
        message.textContent=(partial?"Djelomičan unos je spremljen. ":"Procjena je spremljena. ")+(move?"Prenesena je u karijerni zbroj na provjeru.":"Karijerni zbroj nije promijenjen.");
        if(cumulative && !move) Z.razdoblja.dodajKorak(message,app.predmet());
        Z.sljedeci.nakonSpremanja(message);
      }
    };
    modal.showModal();
  }
  const api={podaci,procijeni,prijedlozi,pripremi,prikaz,otvori};
  if(node)module.exports=api;else Z.ranijiBodovi=api;
})(typeof window!=="undefined"?window:globalThis);
