/* Jedan nacrt uz izvornik. Potvrda autora i odluka o kriteriju ostaju zasebne. */
(function(Z){
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const I=node?require("./izvornik.js"):Z.izvornik;
  const cisto=s=>typeof s==="string"?s.replace(/\s+/g," ").trim():"";
  const skupine={nastava:"Nastava",anketa:"Studentske ankete",doktorat:"Doktorat",upisnik:"Upisnik",croris:"CroRIS",
    mentorstvo:"Mentorstvo",datum_pokretanja:"Pokretanje postupka",nastupno_predavanje:"Nastupno predavanje",dodatni_uvjeti:"Dodatni uvjeti"};
  const poStavci={5:"doktorat",7:"upisnik",11:"nastava",12:"anketa",13:"croris"};
  const popis=x=>Array.isArray(x)?x:[];
  function izvori(p){
    const retci=[];
    function dodaj(red,naziv,info={}){
      const svi=popis(red?.dokazi);
      for(const d of svi){
        if(!d?.prilog || d.potvrda) continue;
        const par=d.id && svi.find(x=>x?.potvrda && x.potvrda.izvor_id===d.id && x.potvrda.sha256===d.sha256);
        retci.push({d,naziv,red,potvrda:par?.potvrda,nepotpuno:!!(d.nepotpuno||par?.nepotpuno||d.izvor_potvrde&&!par),...info});
      }
    }
    for(const s of popis(p.odbor?.stavke)) dodaj(s,s.id+". "+s.naziv,{slot:s.id,kljuc:poStavci[s.id]});
    for(const r of popis(p.doprinosi)) if(r) dodaj(r,[r.oznaka,r.naziv,r.rezim].filter(Boolean).join(" · "),{kriterij:r,rezim:r.rezim});
    for(const [k,r] of Object.entries(p.opci_uvjeti||{})) dodaj(r,skupine[k]||k,{kljuc:k});
    for(const r of popis(p.horizontalni)) if(r) dodaj(r,[r.oznaka,r.naziv].filter(Boolean).join(" · "),{kljuc:r.oznaka,rezim:"redovni"});
    for(const r of popis(p.mentorstva)) dodaj(r,"Mentorstvo",{kljuc:"mentorstvo"});
    for(const r of popis(p.radovi)) if(r && r.izvan_vrednovanja!==true) dodaj(r,"Rad "+r.oznaka,{rad:true});
    for(const [k,r] of Object.entries(p.evidencija||{})) dodaj(r,"Dopune · "+k);
    dodaj(p.raniji_bodovi,"Prethodni izbor");
    return retci;
  }
  function valjan(n) {
    return n?.verzija===1 && ["formulacija","tumacenje","izvadak"].every(k=>typeof n[k]==="string" && n[k].length<=(k==="izvadak"?12000:4000)) &&
      typeof n.uvrsti==="boolean" && (!n.uvrsti || !!(n.formulacija.trim() && n.tumacenje.trim() && n.izvadak.trim()));
  }
  function ukljucen(r,rezim){
    const n=r.d.nacrt_izvora;
    return !r.nepotpuno && valjan(n) && n.uvrsti && !(rezim && r.rezim && r.rezim!==rezim) &&
      (n.mjesto===undefined || I.pripada(n.mjesto,r.d));
  }
  function pregledani(p,rezim){
    const vec=new Set(), retci=[];
    for(const r of izvori(p)){
      const n=r.d.nacrt_izvora;
      if(!ukljucen(r,rezim)) continue;
      const stranica=n.mjesto?.stranica?I.oznaka(n.mjesto):"";
      const kljuc=JSON.stringify([r.d.sha256||r.d.prilog,n.formulacija,n.tumacenje,stranica]);
      if(vec.has(kljuc)) continue;
      vec.add(kljuc);
      retci.push({d:r.d,navod:{izvor:[r.naziv,cisto(r.d.naziv).split(/[\\/]/).pop(),stranica].filter(Boolean).join(" · "),
        formulacija:n.formulacija,tumacenje:n.tumacenje}});
    }
    return retci;
  }
  function zaIzvoz(p,rezim){return pregledani(p,rezim).map(r=>r.navod);}
  // Izbjegni uobičajene identifikatore i tekst recenziranog rukopisa u lokalnom prijedlogu.
  const osjetljivo=/@|https?:\/\/|\b\d{9,}\b|\b(?:OIB|JMBG|MBZ|URBROJ|KLASA|adresa|telefon|potpis)\b/i;
  const oprez=/\b(?:nije|nisu|ne potvrđuje|ne ispunjava|odbijen|opozva|poništ|otkaz|poziva se|pozivamo|pozvan|invited|declined|cancelled|not |prijedlog odluke|nacrt odluke)/i;
  function prepoznaj(t){
    if(/(?:norma[- ]sati|radnih sati|nastavno opterećenje)/i.test(t))return "nastava";
    if(/studentsk\w+ anket|anket\w* (?:studenata|o nastavi)/i.test(t))return "anketa";
    if(/(?:mentor|komentor)\w*.{0,80}(?:obran|završn|diplomsk)/i.test(t))return "mentorstvo";
    return "";
  }
  function predlozi(tekst,r={},p={}){
    const t=String(tekst||"").trim().slice(0,80000);
    if(!t) return {formulacija:"",tumacenje:"",izvadak:""};
    const projekt=(node?require("./tumacenje-projekta.js"):Z.tumacenjeProjekta)(t);
    if(projekt && !r.rad) return {...projekt,izvadak:t.slice(0,12000)};
    const kljuc=r.kljuc||(!r.rad && prepoznaj(t));
    const ulaz={tekst:t,ime:p.pristupnik?.ime,datumIzbora:p.postupak?.datum_posljednjeg_izbora};
    const a=r.kriterij?(node?require("./dokaz-analiza.js"):Z.dokazAnaliza).analiziraj({...ulaz,kriterij:r.kriterij}):
      kljuc?(node?require("./opci-analiza.js"):Z.opciAnaliza).analiziraj({...ulaz,kljuc}):null;
    const izvadak=t.length<=12000?t:(a?.isjecak||t.slice(0,12000));
    const citat=cisto(a?.isjecak || izvadak), upozorenja=a?.provjeriti||[];
    const rezultat=(formulacija,tumacenje)=>({formulacija,tumacenje,izvadak});
    const recenzija=!r.rad && /recenzij|recenzira|recenzent|reviewer|has reviewed|peer review/i.test(citat);
    const upitno=oprez.test(izvadak);
    if(recenzija) {
      const projektna=/projektn\w* prijav|projekta\b|projektnih prijedloga|grant proposal/i.test(citat);
      if(/udžbenik|studijsk\w* program|knjig[aeu]/i.test(citat))return rezultat("Izvor opisuje recenzentski postupak.",
        "Provjerite što je recenzirano, datum dovršetka i ulogu recenzenta. Razlikujte recenziju knjige, udžbenika ili programa od recenzije članka.");
      const gotovo=/recenzira(?:o|la)\b|obav(?:io|ila).{0,30}recenz|dovršen\w* recenz|has reviewed|completed.{0,20}review/i.test(citat);
      const broj=citat.match(/\b(?:recenzirao|recenzirala)\s+(?:je\s+)?((?:jedan|dva|tri|četiri|pet|šest|sedam|osam|devet|deset|\d{1,3})\s+(?:znanstven\w*\s+)?rad(?:a|ova)?)\b/i)?.[1];
      return rezultat(projektna?"Izvor se odnosi na vrednovanje projektnih prijava.":
        broj&&!upitno?"Prema izvoru recenzentski je postupak obuhvatio "+broj+".":
        gotovo&&!upitno?"U izvoru se navodi da je recenzija obavljena.":"Izvor sadrži podatke o recenzentskom postupku.",
        projektna?"Procjenu projektne prijave vodite odvojeno od recenzija znanstvenih radova.":
          (gotovo&&!upitno?"Provjerite ime recenzenta, časopis i datum dovršetka. ":"Provjerite postoji li potvrda dovršetka. Sam poziv nije dovoljan. ")+
          "Više krugova istog rukopisa evidentirajte zajedno. Izostavite naslov i podatke o autorima.");
    }
    const polja=a?.polja||{};
    const sati=[["norma_sati","norma-sati"],["radni_sati","radnih sati"]].filter(([k])=>Number.isFinite(polja[k]))
      .map(([k,j])=>polja[k].toLocaleString("hr-HR")+" "+j);
    if(!upitno && kljuc==="nastava" && sati.length)
      return rezultat("U potvrdi o nastavi navedeno je ukupno "+sati.join(" i ")+".",
        "Provjerite razdoblje i preklapanje s drugim potvrdama. Radne sate i norma-sate vodite odvojeno. Za broj godišnjih normi potreban je zaseban izračun.");
    const [ocjena,...podaci]=cisto(polja.vrijednost).split(" · ");
    if(!upitno && kljuc==="anketa" && /^\d([.,]\d{1,3})?$/.test(ocjena) && !osjetljivo.test(polja.vrijednost))
      return rezultat("U studentskoj anketi zabilježena je ocjena "+ocjena.replace(".",",")+(podaci.length?" ("+podaci.join(", ")+")":"")+".",
        "Provjerite kolegij, semestar, broj odgovora i odnosi li se ocjena na nastavnika. Pojedinačnu ocjenu ne prenosite kao prosjek svih anketa.");
    if(!upitno && kljuc==="mentorstvo" && polja.naslov && !osjetljivo.test(polja.naslov))
      return rezultat("U evidenciji obrana navodi se rad „"+polja.naslov+"”"+(polja.datum?" ("+polja.datum+")":"")+".",
        "Provjerite datum obrane, razinu studija i tko je naveden kao mentor odnosno komentor. Istu obranu evidentirajte jednom.");
    if(!upitno && r.slot && !node && p.pristupnik?.ime){
      const nalaz=Z.isprave.describe({file:{},text:izvadak,slot:r.slot},p);
      if(nalaz && !osjetljivo.test(nalaz.opis)) return rezultat(nalaz.opis,"Usporedite osobu, razdoblje i svrhu isprave s izvornikom."+
        (["4","6"].includes(r.slot)?" Datum sjednice može se razlikovati od datuma stupanja odluke na snagu.":""));
    }
    const recenice=citat.split(/(?<=[.!?])(?<!\bdr\.|\bdoc\.|\bmr\.|\bsc\.|\bprof\.|\bizv\.)\s+(?=[A-ZŠČŽĆĐ])/u).filter(s=>s.length>=14 && s.length<=480 && !osjetljivo.test(s));
    const odlomak=recenice.find(s=>/imenovan|sudjelova|održ|potvrđuje|izabran|obran|izlaga|predava|objavljen|uredništv/i.test(s))||recenice[0];
    const tema=cisto(r.kriterij?.naziv||skupine[kljuc]||r.red?.naziv);
    const podatak=odlomak||(!osjetljivo.test(citat)&&citat.length<=480?citat:"");
    const formulacija=podatak && !upitno && /^potvrđuje se da (?:je |su )?/i.test(podatak)?
      "Prema potvrdi "+podatak.replace(/^potvrđuje se da /i,"").replace(/\.$/,"")+".":
      podatak?"U izvoru se navodi „"+podatak.replace(/\.$/,"")+"“.":
      "Za pregled je priložen izvor"+(tema?" uz stavku „"+tema+"“":"")+".";
    const tumacenje=[
      upitno?"Provjerite opisuje li tekst najavu, ograničenje ili negativnu odluku. Iz njega ne treba izvoditi zaključak o ispunjenju uvjeta.":"",
      r.rad?"Usporedite naslov, autore i godinu s bibliografskim zapisom. Osobni doprinos traži zasebno uporište.":"",
      a?.podudaranje==="jasno"?"Izvadak povezuje ime i aktivnost uz kriterij „"+tema+"“.":"",
      ...upozorenja,
      !podatak?"Za precizniji opis izdvojite kraći odlomak bez osobnih identifikatora.":""
    ].filter(Boolean).join(" ");
    return rezultat(formulacija,tumacenje||"Provjerite na koga se navod odnosi, koju aktivnost opisuje i za koje razdoblje vrijedi. Sam izvadak ne potvrđuje cijeli uvjet.");
  }
  const api={izvori,predlozi,valjan,pregledani,zaIzvoz,ukljucen};
  if(node) module.exports=api;
  else Z.formulacije=api;
})(typeof window==="undefined"?null:window.ZVANJE);
