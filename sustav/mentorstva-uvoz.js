/* Jedna isprava može sadržavati više obrana. Popis se mijenja tek uz
   potvrdu izvora, u istoj izmjeni predmeta kao i dokaz za A1. */
(function(root) {
  "use strict";
  const node=typeof module!=="undefined" && module.exports, Z=root.ZVANJE;
  const M=node?require("./motor.js"):Z.motor, P=node?require("./pohrana.js"):Z.pohrana;
  const e=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  const cisto=s=>String(s??"").replace(/\s+/g," ").trim();
  const vrste=["završni rad","diplomski rad","specijalistički rad","doktorski rad"];
  const uloge=["mentor","komentor"];
  const polja=["student","naslov","vrsta","datum","ustanova","uloga"];
  const zaA1=(v,ctx)=>M.vrstaObraneA1(v,ctx.razina);

  function postoji(r,lista) {
    const student=M.normNaziv(r.student), naslov=M.normNaziv(r.naslov);
    return !!student && lista.some(x=>student===M.normNaziv(x.student) &&
      (naslov && naslov===M.normNaziv(x.naslov) || r.datum && r.datum===x.datum));
  }
  function razlog(r,dan) {
    if (!r.student || !r.naslov || !vrste.includes(r.vrsta)) return "Provjerite ime, naslov i vrstu rada.";
    if (!M.jeDatum(r.datum)) return "Provjerite datum obrane.";
    if (r.datum>dan) return "Datum održane obrane ne može biti u budućnosti.";
    if (!uloge.includes(r.uloga)) return "Provjerite svoju ulogu.";
    return "";
  }
  function nova(r) {
    return {...Object.fromEntries(polja.map(k=>[k,cisto(r[k])])),uid:P.noviId(),dodan_u_aplikaciji:true};
  }
  function izmjene(predmet,obrane,dokazi,prva) {
    // Isti binarni izvornik, zasebna veza u svakom retku. Potvrda za A1
    // ostaje uz A1. Pri unosu iz Nastave jedna potvrda pokriva cijeli popis.
    const potvrda=dokazi.at(-1)?.potvrda;
    const prilog=potvrda?.izvor_id && dokazi.find(x=>x.id===potvrda.izvor_id && x.prilog && x.sha256===potvrda.sha256);
    if (!prilog) throw Error("Ne mogu povezati obrane s izvornikom.");
    const {izvor_potvrde,nacrt_izvora,...izvor}=prilog;
    const mentorstva=predmet.mentorstva.slice();
    for (const [i,r] of obrane.entries()) {
      if (postoji(r,mentorstva)) continue;
      const zapis=i===0 && prva?prva:nova(r);
      if (zapis!==prva) zapis.dokazi=[{...izvor,id:P.noviId()}];
      mentorstva.push(zapis);
    }
    return {mentorstva};
  }
  function opis(redovi) {
    if (!redovi.length) return "";
    const datumi=redovi.map(r=>r.datum).filter(M.jeDatum).sort();
    const niz=stavke=>stavke.length<3?stavke.join(" i "):stavke.slice(0,-1).join(", ")+" i "+stavke.at(-1);
    const radovi=(n,vrsta="")=>{
      const kraj=n%100>=11 && n%100<=14?0:n%10, osnova=vrsta.replace(/i rad$/,"");
      const oblik=kraj===1?0:kraj>=2 && kraj<=4?1:2;
      return n+" "+(vrsta?osnova+["i ","a ","ih "][oblik]:"")+["rad","rada","radova"][oblik];
    };
    const uloga=niz(uloge.map(k=>{
      const n=redovi.filter(r=>r.uloga===k).length;
      return n?k+"stvo za "+radovi(n):"";
    }).filter(Boolean));
    const vrsta=niz(vrste.map(k=>radovi(redovi.filter(r=>r.vrsta===k).length,k)).filter(x=>!x.startsWith("0 ")));
    const od=datumi[0], doDana=datumi.at(-1);
    const kada=od===doDana?M.hrDatum(od):"od "+M.hrDatum(od)+" do "+M.hrDatum(doDana);
    return "Potvrđujem "+uloga+". Popis obuhvaća "+vrsta+". "+
      (redovi.length===1?"Obrana je održana ":"Obrane su održane ")+kada;
  }
  function izvadci(obrane) {
    // Ograničenje jednog polja PDF-a dijelimo među svim odabranim obranama.
    const razmak="\n[…]\n", izvorni=obrane.map(r=>r.isjecak).join(razmak);
    if (izvorni.length<=8192) return {isjecak:izvorni,skraceno:false};
    const duljina=Math.floor(8192/obrane.length)-razmak.length;
    const isjecak=duljina<24?izvorni.slice(0,8188):obrane.map(r=>r.isjecak.slice(0,duljina)).join(razmak);
    return {isjecak:isjecak+"\n[…]",skraceno:true};
  }
  function redak(r,i,ime) {
    const unos=(k,n,tip="text")=>'<label class="polje">'+n+(tip==="date" && Z?.datum?Z.datum.polje('data-mu="'+k+'"',r[k]):
      '<input data-mu="'+k+'" type="'+tip+'" maxlength="500" value="'+e(r[k])+'">')+'</label>';
    const izbor=(k,n,stavke,v)=>'<label class="polje">'+n+'<select data-mu="'+k+'"><option value="">Odaberite…</option>'+
      stavke.map(x=>'<option value="'+e(x)+'"'+(v===x?' selected':'')+'>'+e(x)+'</option>').join("")+'</select></label>';
    return '<div class="mu-red" data-mu-red="'+i+'"><label class="kvacica">'+
      '<input type="checkbox" data-mu="odabir"'+(r.uloga?' checked':'')+'>'+
      '<span><strong data-mu="ime"></strong><span data-mu="sazetak"></span><span class="sitno" data-mu="naslovRada"></span></span></label>'+
      '<p class="sitno" data-mu="poruka"></p><details><summary>Izvadak i ispravci</summary>'+
      '<blockquote class="tekst">'+e(r.isjecak)+'</blockquote>'+
      '<div class="od-polja">'+unos("student","Student")+unos("datum","Datum obrane","date")+
      izbor("vrsta","Vrsta rada",vrste,r.vrsta)+izbor("uloga","Vaša uloga",uloge,r.uloga || (!ime && r.navedenaUloga))+
      unos("ustanova","Ustanova")+'<label class="polje">Naslov rada<textarea data-mu="naslov" rows="2" maxlength="700">'+e(r.naslov)+'</textarea></label>'+
      '</div></details></div>';
  }
  const polje=(red,k)=>red.querySelector('[data-mu="'+k+'"]');
  function pregled({ctx,izvor,okvir,javi,kriterij,spremi}) {
    const {predmet,dan,ime}=ctx, a1=kriterij?.oznaka==="A1";
    const svi=Z.opciAnaliza.obrane({tekst:izvor.tekst,ime});
    const popis=a1?svi.filter(r=>zaA1(r.vrsta,ctx)):svi;
    // Za jedan običan zapis na Nastavi zadržavamo uređivač pojedine obrane.
    if (!popis.length || !a1 && popis.length===1 && !popis[0].nastavnik) return false;
    const prije=a1 && predmet.doprinosi.find(x=>x.oznaka==="A1" && x.rezim===ctx.rezim);
    okvir.innerHTML=(a1?'<div class="dk-uvjet"><strong>'+e(kriterij.trazi)+'</strong><p class="sitno">'+e(kriterij.izvor)+'</p></div>':"")+
      '<form class="dk-potvrda mu-pregled"><div class="stupac g8"><h3>Prepoznate obrane · '+popis.length+'</h3>'+
      '<p>Provjerite studente, datume i svoju ulogu. Označene obrane spremit će se pojedinačno u popis mentorstava uz isti izvor.</p>'+
      (a1 && svi.length>popis.length?'<p class="sitno">Izostavljeni su radovi čija vrsta ne pripada kriteriju A1.</p>':"")+
      '<div class="mu-traka"><button type="button" class="gumb mali" data-mu="sve"></button><span aria-live="polite" data-mu="broj"></span></div></div>'+
      '<div class="mu-popis">'+popis.map((r,i)=>redak(r,i,ime)).join("")+'</div>'+
      '<div class="stupac g8"><strong>'+(a1?"Obrazloženje za A1":"Podaci za potvrdu")+'</strong>'+
      '<p class="tekst16" data-mu="opis"></p><label class="polje">Dopuna obrazloženja (neobvezno)'+
      '<textarea rows="2" maxlength="650" name="obrazlozenje" placeholder="Ostavite prazno ako sažetak odgovara izvoru."></textarea></label>'+
      (prije?.ostvareno?'<p class="sitno">Postojeći opis doprinosa ostaje sačuvan.</p>':"")+'</div>'+
      '<label class="kvacica"><input type="checkbox" name="potvrdi" required>Potvrđujem da su označene obrane održane i da su podaci o mojoj ulozi točni.</label>'+
      (a1?'<div class="dk-izbor">'+
        '<label class="kvacica"><input type="checkbox" name="nakon">Ostvareno nakon posljednjeg izbora</label>'+
        '<label class="kvacica"><input type="checkbox" name="potpun">Potvrđujem da je cijeli kriterij A1 ispunjen.</label>'+
        '<label class="kvacica"><input type="checkbox" name="ubroji">Ubroji A1 u moj zbroj</label></div>':"")+
      '<p class="sitno dk-ucinci">Izvornik i jedna potvrda u PDF-u čuvaju se u predmetu. <span data-mu="skraceno" hidden>Zbog duljine popisa izvadak u PDF-u bit će skraćen. Sve označene obrane spremaju se u cijelosti.</span></p>'+
      '<div class="gumbi"><button type="submit" class="gumb puni">Spremi dokaz i PDF</button>'+
      (a1?"":'<button type="submit" class="gumb" data-nastavi>Spremi i nastavi s istim izvorom</button>')+'</div></form>';
    const forma=okvir.querySelector("form"), f=forma.elements;
    if (a1) {
      f.ubroji.checked=!!prije?.ubrojen;
      f.nakon.checked=!!prije?.nakon_izbora;
    }
    const redovi=Array.from(forma.querySelectorAll("[data-mu-red]"));
    const sviGumb=polje(forma,"sve");
    function osvjezi() {
      const odabrani=[], vidjeni=predmet.mentorstva.slice(), dostupni=[];
      for (const [i,red] of redovi.entries()) {
        const r=Object.fromEntries(polja.map(k=>[k,cisto(polje(red,k).value)])), izbor=polje(red,"odabir");
        const ponovljen=postoji(r,vidjeni);
        const greska=razlog(r,dan) || (a1 && !zaA1(r.vrsta,ctx)?"Ova vrsta rada ne pripada kriteriju A1.":"");
        izbor.disabled=ponovljen || !!greska;
        if (izbor.disabled) izbor.checked=false;
        else {
          dostupni.push(izbor);
          if (izbor.checked) odabrani.push({...r,isjecak:popis[i].isjecak});
          vidjeni.push(r);
        }
        const razdoblje=M.razdobljeZapisa(r.datum,predmet.postupak);
        const poruka=ponovljen?(postoji(r,predmet.mentorstva)?"Već u predmetu. Postojeći podaci ostaju isti.":"Ponovljena obrana u dokumentu."):
          greska || (razdoblje==="prije"?"Obrana do prethodnog izbora.":razdoblje==="poslije_presjeka"?"Obrana nakon pokretanja postupka.":"");
        polje(red,"ime").textContent=r.student||"Dopunite ime";
        polje(red,"sazetak").textContent=[M.hrDatum(r.datum),r.vrsta,r.uloga,r.ustanova].filter(Boolean).join(" · ");
        polje(red,"naslovRada").textContent=r.naslov;
        const imeOsobe=!popis[i].uloga && popis[i].nastavnik?"U izvoru · "+popis[i].nastavnik+" ("+popis[i].navedenaUloga+"). ":"";
        polje(red,"poruka").textContent=imeOsobe+poruka;
      }
      sviGumb.disabled=!dostupni.length;
      const sve=dostupni.length && dostupni.every(x=>x.checked);
      sviGumb.textContent=sve?"Ukloni oznake":"Označi sve dostupne";
      sviGumb.onclick=()=>{
        for (const el of dostupni) el.checked=!sve;
        dostupni[0]?.dispatchEvent(new Event("input",{bubbles:true}));
      };
      polje(forma,"broj").textContent="Označeno "+odabrani.length+" od "+popis.length;
      polje(forma,"opis").textContent=opis(odabrani) || "Za izradu sažetka označite barem jednu novu obranu.";
      polje(forma,"skraceno").hidden=!izvadci(odabrani).skraceno;
      for (const gumb of forma.querySelectorAll('[type="submit"]')) gumb.disabled=!odabrani.length;
      return odabrani;
    }
    osvjezi();
    forma.oninput=ev=>{
      javi("");
      if (!ev.target.dataset.mu && ev.target!==f.obrazlozenje) return;
      f.potvrdi.checked=false;
      if (a1) f.potpun.checked=false;
      osvjezi();
    };
    forma.onsubmit=async ev=>{
      ev.preventDefault();
      const obrane=osvjezi();
      if (!obrane.length || !f.potvrdi.checked) return;
      const losDatum=forma.querySelector(".datum-tekst:invalid");
      if (losDatum) { losDatum.closest("details")?.setAttribute("open",""); losDatum.focus(); javi(losDatum.validationMessage,true); return; }
      try {
        const {isjecak}=izvadci(obrane);
        const obrazlozenje=[opis(obrane),cisto(f.obrazlozenje.value)].filter(Boolean).join(" ");
        const veza=obrane.map(r=>[r.student,r.naslov,r.vrsta,r.ustanova,M.hrDatum(r.datum),r.uloga].filter(Boolean).join(" · ")).join("\n");
        const obrazac={obrane,obrazlozenje,isjecak,potpun:!a1 || f.potpun.checked,
          veza:veza.length<=8192?veza:"Pojedinačni podaci pohranjeni su u popisu mentorstava."};
        if (a1) Object.assign(obrazac,{nakon:f.nakon.checked,ubroji:f.ubroji.checked});
        else obrazac.promjena={podrucje:"mentorstvo",k:"mentorstvo",nova:nova(obrane[0]),obrane};
        await spremi(obrazac,ev.submitter?.hasAttribute("data-nastavi"));
      } catch (err) { javi(err.message||"Dokaz nije spremljen.",true); }
    };
    return true;
  }
  const api={pregled,izmjene,postoji,opis,izvadci};
  if (node) module.exports=api;
  else Z.mentorstvaUvoz=api;
})(typeof window==="undefined"?globalThis:window);
