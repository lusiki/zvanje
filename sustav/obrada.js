/* Urednička provjera i nacrt. Izvorni predmet, statusi i bodovi ostaju nepromijenjeni. */
(function(Z){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const M=node?require("./motor.js"):Z.motor;
  const P=node?require("./prijedlog-rada.js"):Z.prijedlogRada;
  const T=node?require("./tekst-rada.js"):Z.tekstRada;
  const F=node?require("./formulacije.js"):Z.formulacije;
  const text=x=>typeof x==="string"?x.trim():"";
  const join=a=>a.filter(Boolean).join(" ");
  const keys={
    issn:"ISSN / ISBN",izdavac:"izdavač",stranice:"stranice",jezik:"jezik",
    vrsta_rada:"vrsta rada",obrazlozenje:"obrazloženje skupine",dokaz:"dokaz kategorizacije",
    predmetna_kategorija:"relevantnost područja",opis:"opis i nalaz",doprinos_polju:"doprinos polju",
    doprinos_pristupnika:"osobni doprinos"
  };
  function opseg(p,scored){
    const c=p.odbor||{};
    if(scored && (c.povjerenstvo===true || c.opsirno==null))return "povjerenstvo";
    return c.opsirno?"opsirno":"osnovno";
  }
  function izostavljeno(p,rezim){
    const o=p.odbor||{}, a=Object.values(o.analize||{}).filter(text).length;
    return a+(o.stavke||[]).filter(s=>text(s.obrazlozenje)).length+
      M.radoviZaVrednovanje(p).filter(r=>text(r.prikaz?.opsirno)).length+
      [...(p.doprinosi||[]).filter(d=>!rezim||d.rezim===rezim),...(p.raniji_radovi||[]),
        ...Object.values(p.opci_uvjeti||{})].filter(d=>text(d?.obrazlozenje)).length;
  }
  function podaci(r){
    const O=node?require("./obrazac-rada.js"):Z.obrazacRada;
    const a=O.prijedlozi(r);
    // DOI upućuje na publikaciju. Sam po sebi ne dokazuje obuhvat baze ni kvartil.
    delete a.dokaz;
    if(r.tekst_rada?.obrazlozenje?.potvrda||r.tekst_rada?.doprinos_polju?.potvrda)return {};
    if(!M.uskladjenostPrikaza(r).uskladjeno)return {};
    return a;
  }
  function provjera(p,ev,rules){
    const sel=ev.odabrani, rows=[];
    if(!sel)return rows;
    for(const orig of M.radoviZaVrednovanje(p)){
      const v=sel.radovi[orig.oznaka];
      if(!v?.ulazi||v.iskljuceno)continue;
      const r=T.zaIzvjesce(orig,p,rules.rezimi[sel.rezim]), x=r.prikaz||{};
      const prop=podaci(r), missing=[];
      for(const [k,n] of Object.entries(keys)){
        if(k==="issn"&&(x.isbn||prop.isbn)||k==="stranice"&&r.status_objave==="prihvacen")continue;
        if(!text(x[k])&&!text(prop[k]))missing.push(n);
      }
      if(!M.uskladjenostPrikaza(r).uskladjeno)missing.push("usklađivanje prikaza");
      if(r.ranije_bodovan==null&&p.postupak.sadasnje!=="nema")missing.push("ranije vrednovanje");
      if(r.status_objave==="prihvacen"){
        if(!r.datum_prihvata)missing.push("datum prihvata");
        const match=d=>d?.prilog&&!d.nepotpuno;
        const hash=new Set((p.odbor?.stavke||[]).find(x=>x.id==="10")?.dokazi?.filter(match).map(d=>d.sha256||d.prilog));
        if(!(r.dokazi||[]).some(d=>match(d)&&(d.uloga==="prihvat"||hash.has(d.sha256||d.prilog))))
          missing.push("potvrda prihvata povezana s radom");
      }
      if(r.stanje!=="dokumentirano")missing.push("provjera skupine");
      if(!(r.dokazi||[]).some(d=>d?.prilog&&!d.nepotpuno))missing.push("povezana isprava");
      rows.push({oznaka:r.oznaka,naslov:r.naslov,missing});
    }
    return rows;
  }
  function pripremi(p,ev,rules,meta={}){
    const sel=ev.odabrani;
    if(!sel)return p;
    const s=JSON.parse(JSON.stringify(p)), c=s.odbor||(s.odbor={});
    const rezim=rules.rezimi[sel.rezim], ctx=T.kontekst(s,rezim);
    const izvori=F.izvori(s).filter(a=>F.ukljucen(a,sel.rezim));
    const opis=record=>izvori.filter(x=>x.red===record).map(x=>{
      const n=x.d.nacrt_izvora;
      return join([n.formulacija,n.tumacenje,"("+x.d.naziv+(n.mjesto?.stranica?", str. "+n.mjesto.stranica:"")+")"]);
    }).join("\n");
    for(const r of M.radoviZaVrednovanje(s)){
      const v=sel.radovi[r.oznaka];
      if(!v?.ulazi||v.iskljuceno)continue;
      const x=r.prikaz||(r.prikaz={});
      if(!M.uskladjenostPrikaza(r).uskladjeno||r.crosbi?.ceka)continue;
      if(r.procjena && (r.procjena.naslov!==r.naslov||r.procjena.godina!==r.godina||
          r.procjena.autori!==r.autori?.join("; ")||r.procjena.put!==s.postupak.odabrani_put))continue;
      const suggested=podaci(r);
      for(const k of Object.keys(suggested))if(!text(x[k]))x[k]=suggested[k];
      const draft=P.predlozi(r,{...ctx,info:v});
      // Potvrđeni, povučeni i nedovršeni odlomci ne smiju se zamijeniti novim prijedlogom.
      for(const k of T.kljucevi){
        if(r.tekst_rada?.[k]||text(x[k]))continue;
        if(k==="doprinos_polju"&&(!text(r.sazetak)&&!text(x.opis)||/nije moguće pouzdano izdvojiti/.test(draft[k])))continue;
        if(k==="obrazlozenje"&&!r.skupina)continue;
        if(text(draft[k]))x[k]="Prijedlog za provjeru. "+draft[k];
      }
      if(!text(x.opsirno)&&!r.tekst_rada?.doprinos_polju){
        const provjera=[];
        if(x.doprinos_polju?.startsWith("Prijedlog za provjeru.")){
          if(draft.provjeraMetode)provjera.push(draft.provjeraMetode);
        }
        if(r.ranije_bodovan==null&&s.postupak.sadasnje!=="nema")
          provjera.push("Potrebno je usporediti rad "+r.oznaka+" s popisom već priznatih radova. Godina objave sama ne isključuje mogućnost da je u prethodnom postupku vrednovan prihvaćeni rukopis.");
        if(r.status_objave==="prihvacen")
          provjera.push("Za rad "+r.oznaka+" treba provjeriti podudarnost naslova, popisa autora i datuma u potvrdi prihvata s konačnim rukopisom.");
        if(!text(x.doprinos_pristupnika)&&r.autori?.length>1)
          provjera.push("Iz redoslijeda autora ne može se utvrditi podjela zadataka. Potreban je opis rada na podacima, metodi ili rukopisu uz izvor.");
        if(!text(x.predmetna_kategorija)&&r.casopis)provjera.push("Indeksiranost časopisa „"+r.casopis+"“ ne utvrđuje sama po sebi doprinos ovog rada polju izbora.");
        x.opsirno=join(provjera);
      }
    }
    const selected=(s.doprinosi||[]).filter(d=>d.rezim===sel.rezim);
    for(const d of selected)if(!text(d.obrazlozenje)&&opis(d))d.obrazlozenje=opis(d);
    const a=c.analize||(c.analize={});
    const claimed=selected.filter(d=>d.ubrojen), total=sel.uvjet("doprinosi");
    if(!text(a.doprinosi)&&claimed.length&&total){
      const pending=claimed.filter(d=>d.stanje!=="dokumentirano").map(d=>d.oznaka);
      a.doprinosi=join(["Prijavljeni su kriteriji "+claimed.map(d=>d.oznaka).join(", ")+".",
        "Prema obračunu za odabrani postupak ostvarenje iznosi "+total.ostvareno+".",
        pending.length?"Potvrdu isprava još zahtijevaju "+pending.join(", ")+".":"",
        "Potrebno je utvrditi je li svako postignuće uračunano samo jednom."]);
    }
    const curr=sel.uvjet("bodovi_nakon"), all=sel.uvjet("bodovi_kumulativno");
    if(!text(a.znanost)&&Number.isFinite(curr?.ostvareno_broj)){
      const q=all?.sastav;
      a.znanost=join([q&&Number.isFinite(q.raniji)?"Ranije vrednovanje pridonosi kumulativnom zbroju s "+M.broj(q.raniji)+" bodova.":"",
        "Radni izračun nakon izbora iznosi "+curr.ostvareno+" uz zahtjev "+curr.potrebno+".",
        Number.isFinite(all?.ostvareno_broj)?"Kumulativno je iskazano "+all.ostvareno+" uz zahtjev "+all.potrebno+".":"",
        [curr,all].some(u=>u&&u.stanje!=="dokumentirano")?"Prikazani iznosi ovise o provjeri pojedinačnih stavki i raspodjele među skupinama.":""]);
    }
    return s;
  }
  const api={opseg,izostavljeno,provjera,pripremi};
  if(node)module.exports=api;
  else Z.obrada=api;
})(typeof window==="undefined"?null:window.ZVANJE);
