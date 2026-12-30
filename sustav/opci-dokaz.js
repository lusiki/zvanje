/* Pregled podataka za Nastavu i opće uvjete. Prijedlog nema učinka prije potvrde.
   Koristi isti izvor, spremište i dijalog za pregled kao posebni kriteriji. */
(function (Z) {
  "use strict";
  const M=Z.motor, P=Z.pohrana;
  const e=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const cisto=s=>String(s??"").replace(/\s+/g," ").trim();
  const datum="datum_pokretanja", obrana="mentorstvo";
  const nazivi={doktorat:"Doktorat",upisnik:"Upisnik znanstvenika",nastupno_predavanje:"Nastupno predavanje",
    anketa:"Vrednovanje nastave",croris:"CroRIS profil",dodatni_uvjeti:"Dodatni kriteriji ustanove",
    nastava:"Nastava",datum_pokretanja:"Datum pokretanja postupka",mentorstvo:"Obrana pod mentorstvom"};
  const uvjeti={doktorat:"Doktorat i datum stjecanja",upisnik:"Upis u upisnik ili matični broj znanstvenika",
    nastupno_predavanje:"Ocjena i datum predavanja",anketa:"Ocjena, kolegij i razdoblje vrednovanja",croris:"CroRIS ID ili javna poveznica",
    dodatni_uvjeti:"Što je ispunjeno prema aktu ustanove"};
  const kratko=k=>nazivi[k] || k;
  function katalog(put,pravilo) {
    const n=put.uvjet("nastava"), popis=[];
    function dodaj(kljuc,podrucje,naziv,trazi,izvor="") {
      popis.push({oznaka:kljuc,kljuc,podrucje,naziv,trazi,izvor});
    }
    dodaj("nastava","opci",kratko("nastava"),n?n.naziv+" · potrebno "+n.potrebno:"Na ovom putu nastavna norma nije uvjet.",n?.izvor);
    for (const k of Object.keys(uvjeti)) {
      const u=put.uvjet(({nastupno_predavanje:"nastupno",dodatni_uvjeti:"dodatni"})[k]||k);
      if (u) dodaj(k,"opci",u.naziv,uvjeti[k],u.izvor);
    }
    const hor=put.uvjet("horizontalni");
    if (hor) for (const h of pravilo.horizontalni.popis) {
      dodaj(h.oznaka,"horizontalni",h.naziv,h.trazi?.[put.razina]||"",hor.izvor);
    }
    dodaj(datum,"opci",kratko(datum),"Potvrdite datum službene odluke. Prema njemu se računaju rokovi.");
    dodaj(obrana,"mentorstvo",kratko(obrana),"Pregledajte obrane i datume. Možete potvrditi više radova s istog popisa.");
    return popis;
  }
  function uvod() {
    return '<button class="gumb" type="button" data-opci-dokaz="">Prepoznaj uvjete iz isprave</button>';
  }
  function gumb(k,i,prilog) {
    const o=k===obrana && i!=null?' data-obrana="'+e(i)+'"':"";
    const tekst=prilog?"Provjeri":k===obrana && i==null?"Dodaj obranu iz isprave":
      k==="nastava"?"Dodaj potvrde o nastavi":k==="anketa"?"Dodaj anketu":"+ Dokaz";
    const naziv=prilog?"Provjeri "+prilog.naziv+" · "+kratko(k):tekst==="+ Dokaz"?"Dodaj poveznicu ili dokument · "+kratko(k):tekst;
    const glavni=!prilog && (k==="nastava" || k==="anketa");
    return '<button type="button" class="gumb mali dk-gumb'+(glavni?" puni":"")+'" data-opci-dokaz="'+e(k)+'"'+o+
      (prilog?' data-dk-postojeci="'+e(prilog.prilog)+'"':"")+' aria-label="'+e(naziv)+'">'+tekst+'</button>';
  }
  function red(predmet,podrucje,k,i) {
    if (podrucje===obrana) return i==null ? undefined : predmet.mentorstva[i];
    if (podrucje==="horizontalni") return predmet.horizontalni?.find(x=>x.oznaka===k);
    if (podrucje==="opci") return predmet.opci_uvjeti[k];
  }
  function polja(k,vrste) {
    switch (k) {
      case "nastava": return [["normi_kumulativno","Norme kumulativno","broj"],["normi_nakon_izbora","Norme nakon posljednjeg izbora","broj"],["udio","Udio radnog vremena (%)","broj"]];
      case datum: return [["vrijednost","Datum odluke o pokretanju","date"]];
      case obrana: return [["student","Student"],["naslov","Naslov rada"],["vrsta","Vrsta rada",vrste],
        ["datum","Datum obrane","date"],["ustanova","Ustanova"],["uloga","Vaša uloga",[["mentor","Mentor"],["komentor","Komentor"]]]];
      default: return uvjeti[k]?[["vrijednost",uvjeti[k],"opis"]]:[["ostvareno","Što ste ostvarili","opis"]];
    }
  }
  function prikaz(v,t) {
    if (t==="date") return M.hrDatum(v);
    if (t==="broj") return String(v).replace(".",",");
    return cisto(v);
  }
  function obvezno(ime,tip) {
    return ime!=="ustanova" && ime!=="razdoblje" && tip!=="broj" && tip!=="opis";
  }
  function polje([ime,naziv,tip],staro,prijedlog,k) {
    const prije=staro[ime], postoji=cisto(prije)!=="";
    const oznake=' name="'+ime+'"'+(obvezno(ime,tip)?" required":"");
    let unos;
    if (Array.isArray(tip)) unos='<select'+oznake+'><option value="">Odaberite…</option>'+tip.map(([k,n])=>
      '<option value="'+e(k)+'">'+e(n)+'</option>').join("")+'</select>';
    else if (tip==="opis") {
      if (k==="anketa") naziv="Rezultat ove ankete";
      naziv+=" (neobvezno)";
      unos='<textarea rows="2" maxlength="'+(k==="anketa"?6000:800)+'"'+oznake+(k==="anketa"?
        ' aria-describedby="od-primjer" placeholder="Npr. 4,25 · Uvod u statistiku · zimski semestar 2025./2026."':"")+'></textarea>';
    }
    else unos=tip==="date"?Z.datum.polje(oznake.trim(),""):'<input '+(tip==="broj"?'type="text" inputmode="decimal" maxlength="14"':'type="text" maxlength="400"')+oznake+'>';
    return '<label class="polje">'+e(naziv)+unos+
      (postoji && tip!=="opis"?'<span class="sitno">U predmetu · '+e(prikaz(prije,tip))+'</span>':"")+
      (prijedlog[ime]!=null && cisto(prijedlog[ime])!==""?'<span class="od-prijedlog">Iz izvora</span>':"")+'</label>';
  }
  function vrijednosti(polja,forma,anketa=false) {
    const v={};
    for (const [ime,naziv,tip] of polja) {
      // U obrascu i na potvrdi svaka ocjena ostaje u svojem retku.
      const tekst=forma.elements[ime].value;
      const unos=anketa?tekst.split("\n").map(cisto).filter(Boolean).join("\n"):cisto(tekst);
      if (!unos) {
        if (obvezno(ime,tip)) throw Error("Upišite podatak za polje „"+naziv+"”.");
        continue;
      }
      if (tip==="broj") {
        const broj=Number(unos.replace(",","."));
        if (!/^\d+(?:[,.]\d+)?$/.test(unos) || !Number.isFinite(broj)) throw Error("Upišite nenegativan broj za polje „"+naziv+"”.");
        if (ime==="udio" && (broj<5 || broj>100)) throw Error("Udio radnog vremena mora biti od 5 do 100 posto.");
        v[ime]=broj;
      } else {
        if (tip==="date" && !M.jeDatum(unos)) throw Error("Provjerite upisani datum.");
        v[ime]=unos;
      }
    }
    return v;
  }
  function provjeri(k,ctx,d,v) {
    if (k==="nastava") {
      if (!Object.keys(v).some(k=>k!=="razdoblje")) throw Error("Za potvrdu upišite sate, godišnje norme ili udio radnog vremena. Možete i sačuvati samo prilog pa u Nastavi odabrati „Izračunaj iz priloga”.");
      const kum=v.normi_kumulativno??d?.normi_kumulativno, nakon=v.normi_nakon_izbora??d?.normi_nakon_izbora;
      if (kum!=null && nakon!=null && nakon>kum) throw Error("Broj normi nakon posljednjeg izbora ne može biti veći od ukupnog broja normi.");
    }
    if (k===datum) {
      const ispravno=M.provjeriDatum(datum,v.vrijednost,ctx.predmet,ctx.pravila,ctx.dan);
      if (!ispravno.ok) throw Error(ispravno.poruka);
    }
    if (k===obrana) {
      if (v.datum>ctx.dan) throw Error("Datum održane obrane ne može biti u budućnosti.");
      const norm=s=>M.normNaziv(cisto(s));
      if (ctx.predmet.mentorstva.some(x=>x!==d && norm(x.student)===norm(v.student) &&
        (norm(x.naslov)===norm(v.naslov) || x.datum===v.datum))) throw Error("Ova je obrana već u predmetu. Dodajte dokaz uz postojeću obranu.");
    }
  }
  function podaci(predmet,d,k) {
    if (k==="nastava") return {...d,udio:Math.round((predmet.postupak.udio_radnog_vremena||1)*10000)/100};
    if (k===datum) return {vrijednost:predmet.postupak.datum_pokretanja};
    return d||{};
  }
  // Prije potvrde izračunaj normu za predloženi udio, isto kao na glavnom zaslonu.
  function nastava(ctx,d,v) {
    const p=ctx.predmet, {udio}=v, brojevi={};
    for (const k of ["normi_kumulativno","normi_nakon_izbora"]) if (v[k]!=null) brojevi[k]=v[k];
    const probni={...p,postupak:{...p.postupak},opci_uvjeti:{...p.opci_uvjeti,nastava:{...d,...brojevi,stanje:"dokumentirano"}}};
    if (udio!=null) probni.postupak.udio_radnog_vremena=udio/100;
    const u=M.ocijeniPredmet(probni,ctx.pravila,ctx.dan).odabrani?.uvjet("nastava");
    if (!u) return {tekst:"Na ovom putu nastavna norma nije uvjet.",dovoljno:true};
    const tekst=u.naziv+" · potrebno "+u.potrebno+" · ostvareno "+u.ostvareno;
    return {tekst,dovoljno:u.stanje==="dokumentirano"};
  }

  function pregled({ctx,odabir,indeks,izvor,okvir,javi,promijeni,spremi}) {
    const k=odabir.kljuc, podrucje=odabir.podrucje;
    if (k===obrana && indeks==null && Z.mentorstvaUvoz.pregled({ctx,izvor,okvir,javi,spremi})) return;
    const d=red(ctx.predmet,podrucje,k,indeks), prije=podaci(ctx.predmet,d,k);
    const standardna=polja(k,ctx.vrste);
    const opis=standardna.find(([,,tip])=>tip==="opis")?.[0], anketa=k==="anketa";
    const izborDatum=ctx.predmet.postupak.datum_posljednjeg_izbora;
    const sati=[["norma_sati","Norma-sati","broj"],["radni_sati","Radni sati","broj"],["razdoblje","Akademske godine"]];
    let shema=standardna;
    const analiza=tekst=>Z.opciAnaliza.analiziraj({tekst,ime:ctx.ime,katalog:ctx.katalog,kljuc:k,
      datumIzbora:izborDatum});
    const a=analiza(izvor.tekst), izbor=a.alternative.filter(x=>x.kljuc!==k);
    const ispunjeno=k!==obrana && k!==datum;
    const profil=k==="croris"?"croris":k==="upisnik"?"mbz":"";
    const postojeci=profil?ctx.predmet.pristupnik[profil]:"";
    const ostalo=izbor.map(x=>'<button type="button" class="gumb mali" data-drugi="'+e(x.kljuc)+'">'+e(kratko(x.kljuc))+'</button>').join("");
    okvir.innerHTML=(anketa?"":'<div class="dk-uvjet"><strong>'+e(odabir.trazi||odabir.naziv)+'</strong>'+
      (odabir.izvor?'<p class="sitno">'+e(odabir.izvor)+'</p>':"")+'</div>')+
      (ostalo?'<div class="gumbi"><span class="sitno">U izvoru se spominje i</span>'+ostalo+'</div>':"")+
      '<form class="dk-potvrda'+(anketa?" od-anketa":"")+'" novalidate>'+
      (k==="nastava"?'<div class="od-sati stupac g8" hidden></div>':"")+
      '<label class="polje">Izvadak iz izvora'+
      '<textarea required rows="3" maxlength="1400" name="isjecak" placeholder="Označite dio teksta izvora iznad."></textarea></label>'+
      '<div class="dk-rezultat"></div>'+
      (k==="nastava"?'<details class="od-norme" open><summary>Godišnje norme i udio radnog vremena</summary>':"")+
      (anketa?'<p id="od-primjer" class="tekst"></p>':"")+
      '<div class="od-polja od-unos"></div>'+
      (k==="nastava"?'<p class="sitno">Ispunite samo polja za koja imate potvrdu. Prazna polja čuvaju ranije podatke.</p></details>':"")+
      (k===obrana?'<p class="sitno">Spremite samo održanu obranu. Ulazi u popis koji se koristi za provjeru mentorstva.</p>':"")+
      '<div class="od-zamjena" hidden>'+(opis?'<p class="od-postojeci">Dosadašnji podatak u predmetu · <strong>'+e(prije[opis])+'</strong></p>':'<div class="od-razlike"></div>')+
      '<label class="kvacica"><input type="checkbox" name="zamijeni">'+
      (anketa?"Zamijeni dosadašnji podatak rezultatom ove ankete.":opis?"Zamijeni dosadašnji podatak ovim unosom.":"Primijeni prikazane izmjene u predmetu.")+'</label></div>'+
      (profil?'<label class="kvacica od-profil" hidden><input type="checkbox" name="profil">'+
        (postojeci?'Zamijeni i podatak na Početku ('+e(postojeci)+')':"Upiši i u moje podatke na Početku")+'</label>':"")+
      '<label class="kvacica"><input type="checkbox" name="potvrdi" required>Potvrđujem izvadak i točnost upisanih podataka.</label>'+
      (ispunjeno?'<label class="kvacica"><input type="checkbox" name="potpun">'+(anketa?
        "Potvrđujem pozitivno vrednovanje svoje nastave nakon "+(izborDatum?e(M.hrDatum(izborDatum)):"posljednjeg izbora")+(odabir.izvor?" ("+e(odabir.izvor)+")":"")+".":"Potvrđujem da je cijeli uvjet ispunjen.")+'</label>':"")+
      (podrucje==="horizontalni"?'<label class="kvacica"><input type="checkbox" name="ubroji">Ubroji '+e(k)+' u moj zbroj</label>':"")+
      '<p class="sitno dk-ucinci" aria-live="polite"></p><div class="gumbi"><button type="submit" class="gumb puni">Spremi dokaz i PDF</button>'+
      '<button type="submit" class="gumb" data-nastavi>Spremi i odaberi drugi uvjet za isti izvor</button></div></form>';
    okvir.querySelectorAll("[data-drugi]").forEach(b=>b.onclick=()=>promijeni(b.dataset.drugi));
    const forma=okvir.querySelector("form"), f=forma.elements;
    if (f.ubroji) f.ubroji.checked=!!d?.ubrojen;
    function promjene() {
      return standardna.filter(([ime,,tip])=>{
        const v=cisto(f[ime].value);
        return v && cisto(prije[ime])!=="" && (tip==="broj"?Number(v.replace(",","."))!==+prije[ime]:v!==cisto(prije[ime]));
      });
    }
    function osvjezi() {
      const izmjene=promjene(), mijenja=izmjene.length>0;
      const zadrzi=opis && mijenja && !f.zamijeni.checked;
      if (k==="nastava") {
        let n;
        try {n=nastava(ctx,d,vrijednosti(shema,forma));}
        catch {n={tekst:"Provjerite upisane norme i udio radnog vremena.",dovoljno:false};}
        okvir.querySelector(".dk-uvjet strong").textContent=n.tekst;
        const samoSati=!!(f.norma_sati?.value || f.radni_sati?.value) && !standardna.some(([ime])=>f[ime].value);
        const nemaPodatka=!shema.some(([ime])=>ime!=="razdoblje" && cisto(f[ime].value));
        okvir.querySelector(".dk-uvjet").hidden=nemaPodatka || samoSati && !n.dovoljno;
        f.potpun.closest("label").hidden=nemaPodatka || samoSati && !n.dovoljno;
        f.potvrdi.closest("label").hidden=nemaPodatka;
        forma.querySelector(".dk-ucinci").hidden=nemaPodatka;
        forma.querySelector(".gumbi").hidden=nemaPodatka;
        forma.querySelector("button.puni").textContent=samoSati?"Spremi sate i PDF":"Spremi dokaz i PDF";
        if (!n.dovoljno) f.potpun.checked=false;
        f.potpun.disabled=!n.dovoljno;
        f.potpun.closest("label").title=n.dovoljno?"":"Upisana norma još ne doseže potrebnu vrijednost.";
      }
      if (opis) {
        const nemaOpisa=!cisto(f[opis].value);
        f.potpun.disabled=nemaOpisa || !!(zadrzi && !anketa);
        f.potpun.closest("label").hidden=f.potpun.disabled;
        if (f.potpun.disabled) f.potpun.checked=false;
        if (f.ubroji) {
          f.ubroji.disabled=nemaOpisa && !d?.ubrojen;
          if (f.ubroji.disabled) f.ubroji.checked=false;
        }
        forma.querySelector("button.puni").textContent=nemaOpisa?"Spremi izvadak i PDF":"Spremi dokaz i PDF";
      }
      if (profil) {
        const unos=cisto(f.vrijednost.value);
        const valjan=profil==="mbz"?/^\d{3,12}$/.test(unos):
          /^(?:https:\/\/(?:www\.)?croris\.hr\/(?:crosbi\/searchByContext\/2\/|osobe\/(?:profil\/(?:resolve\/irb\/crosbi\/)?)?|profile\/))?\d{1,15}$/i.test(unos);
        okvir.querySelector(".od-profil").hidden=!valjan || unos===postojeci || !!zadrzi;
        if (zadrzi) f.profil.checked=false;
      }
      okvir.querySelector(".od-zamjena").hidden=opis?!cisto(prije[opis]):!mijenja;
      f.zamijeni.disabled=!mijenja;
      f.zamijeni.required=mijenja && !opis;
      if (!opis) okvir.querySelector(".od-razlike").innerHTML=
        izmjene.map(([ime,naziv,tip])=>'<p>'+e(naziv)+" · "+e(prikaz(prije[ime],tip))+" → "+e(prikaz(f[ime].value,tip))+'</p>').join("");
      const stari=d?.stanje==="dokumentirano" && (!mijenja || zadrzi);
      okvir.querySelector(".dk-ucinci").textContent=(!ispunjeno?"":f.potpun.checked || stari?"Stanje uvjeta bit će „Dokumentirano”. ":"Uvjet ostaje na provjeri. ")+
        (zadrzi?"Novi podatak spremit će se samo uz ovaj dokaz. Dosadašnji podatak u predmetu ostaje.":
          opis && !cisto(f[opis].value)?"Spremit ćete izvadak bez promjene podataka u predmetu.":"Izvor i PDF čuvaju se u predmetu i njegovoj ZIP arhivi.");
    }
    function prikazi(rez) {
      const prijedlog=rez.polja;
      const imaSate=k==="nastava" && (prijedlog.norma_sati!=null || prijedlog.radni_sati!=null);
      shema=imaSate?[...sati,...standardna]:standardna;
      if(k==="nastava") {
        const odjeljak=okvir.querySelector(".od-sati");
        odjeljak.hidden=!imaSate;
        const norme=forma.querySelector(".od-norme");
        norme.open=standardna.some(([ime])=>prijedlog[ime]!=null);
        norme.querySelector("summary").textContent=norme.open?"Godišnje norme i udio radnog vremena":"Ručno upiši godišnje norme ili udio radnog vremena";
        if (imaSate && !norme.open) requestAnimationFrame(()=>{f.isjecak.scrollTop=f.isjecak.scrollHeight;});
        odjeljak.innerHTML=imaSate?'<h3>Sati na ovoj potvrdi</h3><div class="od-polja">'+
          sati.map(s=>polje(s,{},prijedlog)).join("")+'</div>'+
          '<p class="tekst">Ovi sati ostaju uz potvrdu. Za izračun godišnjih normi nakon spremanja odaberite „Izračunaj iz priloga”. Aplikacija će pročitati priložene izvornike.</p>':"";
      }
      const okvirPolja=forma.querySelector(".od-unos");
      okvirPolja.innerHTML=standardna.map(s=>polje(s,prije,prijedlog,k)).join("");
      for (const [ime,,tip] of shema) {
        const vrijednost=prijedlog[ime]??(k===obrana?prije[ime]:null);
        if (vrijednost!=null) { f[ime].value=tip==="broj"?prikaz(vrijednost,tip):vrijednost; if (tip==="date") Z.datum.uskladi(f[ime]); }
      }
      if (anketa) {
        const broj=f.vrijednost.value.split("\n").length;
        f.vrijednost.rows=Math.min(8,broj*2);
        okvir.querySelector("#od-primjer").textContent=(broj>1?
          "Prepoznato rezultata · "+broj+". Izvadak prikazuje prvi rezultat. Provjerite svaki redak s izvornikom.":
          (prijedlog.vrijednost?"Provjerite":"Po želji prepišite")+" ocjenu nastavnika, naziv kolegija i semestar s akademskom godinom.")+
          (/Anketni\s+list\s+za\s+procjenu/iu.test(izvor.tekst)?" Na obrascu V4 ocjena je u stupcu M uz pitanje 10.":"");
      }
      const upute=imaSate?rez.provjeriti.filter(t=>!t.startsWith("Provjerite razdoblje i odvojite norme") && !t.startsWith("Možete spremiti sate")):
        anketa?rez.provjeriti.filter(t=>!t.startsWith("Provjerite odnosi li se vrednovanje")):rez.provjeriti;
      const poruka=okvir.querySelector(".dk-rezultat");
      poruka.innerHTML=(imaSate || anketa?"":'<p>'+e(rez.povezano.join(" "))+'</p>')+
        (upute.length?'<ul>'+upute.map(t=>'<li>'+e(t)+'</li>').join("")+'</ul>':"");
      poruka.hidden=!poruka.innerHTML;
      osvjezi();
    }
    f.isjecak.value=a.isjecak;
    prikazi(a);
    forma.oninput=ev=>{
      javi("");
      if (ev.target.type!=="checkbox") {
        f.potvrdi.checked=f.zamijeni.checked=false;
        if (profil) f.profil.checked=false;
        if (f.potpun) f.potpun.checked=false;
        if (ev.target===f.isjecak) {
          // Odabrani ulomak mora biti dostatan i kad se koristi za drugu obranu iz istog dokumenta.
          prikazi(analiza(f.isjecak.value));
        } else {
          const info=ev.target.closest("label")?.querySelector(".od-prijedlog");
          if (info) info.remove();
        }
      }
      osvjezi();
    };
    forma.onsubmit=async ev=>{
      ev.preventDefault();
      const mijenja=promjene().length>0;
      try {
        const losDatum=forma.querySelector(".datum-tekst:invalid");
        if (losDatum) { losDatum.focus(); throw Error(losDatum.validationMessage); }
        const isjecak=f.isjecak.value.trim();
        if (!isjecak || isjecak.length>1400 || !izvor.tekst.includes(isjecak))
          throw Error("Izvadak mora biti doslovan dio izvora. Označite ga u tekstu izvora.");
        if (!f.potvrdi.checked)
          throw Error("Za izradu PDF-a potvrdite izvadak. Ako još niste sigurni, možete zadržati samo prilog.");
        if (!opis && mijenja && !f.zamijeni.checked)
          throw Error("Za upis novih podataka potvrdite prikazane izmjene. Za zadržavanje dosadašnjih podataka sačuvajte samo prilog.");
        const v=vrijednosti(shema,forma,anketa);
        provjeri(k,ctx,d,v);
        const obrazlozenje=anketa && v.vrijednost?v.vrijednost:
          shema.filter(([ime])=>v[ime]!=null).map(([ime,naziv,tip])=>naziv+" · "+prikaz(v[ime],tip)).join("\n") || isjecak;
        // Rezultat s pojedine potvrde ide u njezin PDF. Prethodni sažetak
        // predmeta mijenja se samo ako to korisnik zasebno odabere.
        if (opis && mijenja && !f.zamijeni.checked) delete v[opis];
        const potpun=!ispunjeno || (!f.potpun.disabled && f.potpun.checked);
        const nova={...d,...v};
        delete nova.udio;
        // Satnica ostaje uz svoju potvrdu. Ne prepisuje ranije retke ili norme predmeta.
        if (k==="nastava") for (const [ime] of sati) {
          if (d && Object.hasOwn(d,ime)) nova[ime]=d[ime]; else delete nova[ime];
        }
        if (k===obrana) {
          if (!d) Object.assign(nova,{uid:P.noviId(),dodan_u_aplikaciji:true});
        } else {
          if (podrucje==="horizontalni") Object.assign(nova,{oznaka:k,naziv:odabir.naziv,ubrojen:f.ubroji.checked});
          if (potpun) {nova.stanje="dokumentirano"; delete nova.razdoblje_provjera;}
          else if ((mijenja && f.zamijeni.checked) || !d || d.stanje!=="dokumentirano") nova.stanje="za_potvrdu";
        }
        const upis=profil && f.profil.checked && !okvir.querySelector(".od-profil").hidden?profil:null;
        const promjena={podrucje,k,indeks,stara:d,nova,v,upis};
        const obrazac={isjecak,obrazlozenje,potpun,promjena};
        if (k==="nastava") {
          obrazac.trazi=nastava(ctx,d,v).tekst;
          if(v.norma_sati!=null || v.radni_sati!=null)
            obrazac.satnica=Object.fromEntries(sati.filter(([ime])=>v[ime]!=null).map(([ime])=>[ime,v[ime]]));
        }
        await spremi(obrazac,ev.submitter?.hasAttribute("data-nastavi"));
      } catch (err) {javi(err.message||"Dokaz nije spremljen.",true);}
    };
  }
  // Sastavlja zamjenske grane predmeta. Postojeće vrijednosti ostaju netaknute ako spremanje ne uspije.
  function izmjene(predmet,z) {
    const {podrucje,k,indeks,stara,nova,v}=z;
    const greska=()=>{throw Error("Predmet se promijenio. Ponovno otvorite dokaz.");};
    if (red(predmet,podrucje,k,indeks)!==stara) greska();
    if (podrucje===obrana && z.obrane?.length) return Z.mentorstvaUvoz.izmjene(predmet,z.obrane,nova.dokazi,nova);
    if (podrucje===obrana || podrucje==="horizontalni") {
      const kljuc=podrucje===obrana?"mentorstva":"horizontalni", lista=predmet[kljuc]||[];
      if (stara && !lista.includes(stara)) greska();
      return {[kljuc]:stara ? lista.map(x=>x===stara?nova:x) : lista.concat(nova)};
    }
    if (podrucje!=="opci" || !Object.hasOwn(nazivi,k)) greska();
    const promjene={opci_uvjeti:{...predmet.opci_uvjeti,[k]:nova}};
    if (z.upis) promjene.pristupnik={...predmet.pristupnik,[z.upis]:v.vrijednost};
    if (k==="nastava" && v?.udio!=null) promjene.postupak={...predmet.postupak,udio_radnog_vremena:v.udio/100};
    if (k===datum && v?.vrijednost) {
      promjene.postupak={...predmet.postupak,datum_pokretanja:v.vrijednost};
      const ispis=predmet.odbor?.stavke?.find(x=>x.id==="13");
      if (ispis && ispis.stanje==="dokumentirano" && !ispis.dokazi.some(x=>x.presjek===v.vrijednost)) {
        promjene.odbor={...predmet.odbor,stavke:predmet.odbor.stavke.map(x=>x===ispis?{...x,stanje:"za_potvrdu"}:x)};
      }
    }
    return promjene;
  }
  Z.opciDokaz={katalog,uvod,gumb,red,pregled,izmjene};
})(window.ZVANJE);
