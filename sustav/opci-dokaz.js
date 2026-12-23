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
    dodaj(obrana,"mentorstvo",kratko(obrana),"Potvrdite jednu održanu obranu. Datum određuje u koje razdoblje ulazi.");
    return popis;
  }
  function uvod() {
    return '<div class="dk-pocni"><div><h2>Popunite podatke iz isprave</h2>'+
      '<p>Dodajte poveznicu ili dokument. Provjerite podatke i potvrdite što želite spremiti.</p></div>'+
      '<button class="gumb puni" type="button" data-opci-dokaz="">Provjeri dokaz</button></div>';
  }
  function gumb(k,i,prilog) {
    const o=k===obrana && i!=null?' data-obrana="'+e(i)+'"':"";
    const tekst=prilog?"Provjeri":k===obrana && i==null?"Dodaj obranu iz isprave":"+ Dokaz";
    return '<button type="button" class="gumb mali dk-gumb" data-opci-dokaz="'+e(k)+'"'+o+
      (prilog?' data-dk-postojeci="'+e(prilog.prilog)+'"':"")+' aria-label="'+
      e((prilog?"Provjeri "+prilog.naziv:"Dodaj poveznicu ili dokument")+" · "+kratko(k))+'">'+tekst+'</button>';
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
  function polje([ime,naziv,tip],staro,prijedlog) {
    const prije=staro[ime], postoji=cisto(prije)!=="";
    const oznake=' name="'+ime+'"'+(ime==="ustanova" || tip==="broj" ? "" : " required");
    let unos;
    if (Array.isArray(tip)) unos='<select'+oznake+'><option value="">Odaberite…</option>'+tip.map(([k,n])=>
      '<option value="'+e(k)+'">'+e(n)+'</option>').join("")+'</select>';
    else if (tip==="opis") unos='<textarea rows="2" maxlength="800"'+oznake+'></textarea>';
    else unos='<input '+(tip==="date"?'type="date"':tip==="broj"?'type="text" inputmode="decimal" maxlength="14"':'type="text" maxlength="400"')+oznake+'>';
    return '<label class="polje">'+e(naziv)+unos+
      (postoji?'<span class="sitno">U predmetu · '+e(prikaz(prije,tip))+'</span>':"")+
      (prijedlog[ime]!=null && cisto(prijedlog[ime])!==""?'<span class="od-prijedlog">Iz izvora</span>':"")+'</label>';
  }
  function vrijednosti(polja,forma) {
    const v={};
    for (const [ime,naziv,tip] of polja) {
      const unos=cisto(forma.elements[ime].value);
      if (!unos) {
        if (ime!=="ustanova" && tip!=="broj") throw Error("Upišite podatak za polje „"+naziv+"”.");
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
      if (!Object.keys(v).length) throw Error("Upišite broj godišnjih normi ili udio radnog vremena. Broj sati ne pretvaramo u norme.");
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
    const p=ctx.predmet, {udio,...brojevi}=v;
    const probni={...p,postupak:{...p.postupak},opci_uvjeti:{...p.opci_uvjeti,nastava:{...d,...brojevi,stanje:"dokumentirano"}}};
    if (udio!=null) probni.postupak.udio_radnog_vremena=udio/100;
    const u=M.ocijeniPredmet(probni,ctx.pravila,ctx.dan).odabrani?.uvjet("nastava");
    if (!u) return {tekst:"Na ovom putu nastavna norma nije uvjet.",dovoljno:true};
    const tekst=u.naziv+" · potrebno "+u.potrebno+" · ostvareno "+u.ostvareno;
    return {tekst,dovoljno:u.stanje==="dokumentirano"};
  }

  function pregled({ctx,odabir,indeks,izvor,okvir,javi,promijeni,spremi}) {
    const k=odabir.kljuc, podrucje=odabir.podrucje;
    const d=red(ctx.predmet,podrucje,k,indeks), prije=podaci(ctx.predmet,d,k);
    const shema=polja(k,ctx.vrste);
    const analiza=tekst=>Z.opciAnaliza.analiziraj({tekst,ime:ctx.ime,katalog:ctx.katalog,kljuc:k,
      datumIzbora:ctx.predmet.postupak.datum_posljednjeg_izbora});
    const a=analiza(izvor.tekst), izbor=a.alternative.filter(x=>x.kljuc!==k);
    const ispunjeno=k!==obrana && k!==datum;
    const profil=k==="croris"?"croris":k==="upisnik"?"mbz":"";
    const postojeci=profil?ctx.predmet.pristupnik[profil]:"";
    const ostalo=izbor.map(x=>'<button type="button" class="gumb mali" data-drugi="'+e(x.kljuc)+'">'+e(kratko(x.kljuc))+'</button>').join("");
    okvir.innerHTML='<div class="dk-uvjet"><strong>'+e(odabir.trazi||odabir.naziv)+'</strong>'+
      (odabir.izvor?'<p class="sitno">'+e(odabir.izvor)+'</p>':"")+'</div>'+
      (ostalo?'<div class="gumbi"><span class="sitno">U izvoru se spominje i</span>'+ostalo+'</div>':"")+
      '<form class="dk-potvrda"><label class="polje">Izvadak iz izvora'+
      '<textarea required rows="3" maxlength="1400" name="isjecak" placeholder="Označite dio teksta izvora iznad."></textarea></label>'+
      '<div class="dk-rezultat"></div><div class="od-polja"></div>'+
      (k==="nastava"?'<p class="sitno">Prazna polja neće promijeniti postojeće podatke. Sate nastave ne pretvaramo u godišnje norme.</p>':"")+
      (k===obrana?'<p class="sitno">Spremite samo održanu obranu. Ulazi u popis koji se koristi za provjeru mentorstva.</p>':"")+
      (profil?'<label class="kvacica od-profil" hidden><input type="checkbox" name="profil">'+
        (postojeci?'Zamijeni i podatak na Početku ('+e(postojeci)+')':"Upiši i u moje podatke na Početku")+'</label>':"")+
      '<label class="kvacica od-zamjena" hidden><input type="checkbox" name="zamijeni">Zamijeni postojeće vrijednosti novima.</label>'+
      '<label class="kvacica"><input type="checkbox" name="potvrdi" required>Provjerio/la sam izvadak i potvrđujem navedene podatke.</label>'+
      (ispunjeno?'<label class="kvacica"><input type="checkbox" name="potpun">Potvrđujem da je cijeli uvjet ispunjen.</label>':"")+
      (podrucje==="horizontalni"?'<label class="kvacica"><input type="checkbox" name="ubroji">Ubroji '+e(k)+' u moj zbroj</label>':"")+
      '<p class="sitno dk-ucinci"></p><div class="gumbi"><button type="submit" class="gumb puni">Spremi dokaz i PDF</button>'+
      '<button type="submit" class="gumb" data-nastavi>Spremi i nastavi s istim izvorom</button></div></form>';
    okvir.querySelectorAll("[data-drugi]").forEach(b=>b.onclick=()=>promijeni(b.dataset.drugi));
    const forma=okvir.querySelector("form"), f=forma.elements;
    if (f.ubroji) f.ubroji.checked=!!d?.ubrojen;
    function promjene() {
      return shema.some(([ime,,tip])=>{
        const v=cisto(f[ime].value);
        return v && cisto(prije[ime])!=="" && (tip==="broj"?Number(v.replace(",","."))!==+prije[ime]:v!==cisto(prije[ime]));
      });
    }
    function osvjezi() {
      const mijenja=promjene();
      if (k==="nastava") {
        let n;
        try {n=nastava(ctx,d,vrijednosti(shema,forma));}
        catch {n={tekst:"Provjerite upisane norme i udio radnog vremena.",dovoljno:false};}
        okvir.querySelector(".dk-uvjet strong").textContent=n.tekst;
        if (!n.dovoljno) f.potpun.checked=false;
        f.potpun.disabled=!n.dovoljno;
        f.potpun.closest("label").title=n.dovoljno?"":"Upisana norma još ne doseže potrebnu vrijednost.";
      }
      if (profil) {
        const unos=cisto(f.vrijednost.value);
        const valjan=profil==="mbz"?/^\d{3,12}$/.test(unos):
          /^(?:https:\/\/(?:www\.)?croris\.hr\/(?:crosbi\/searchByContext\/2\/|osobe\/(?:profil\/(?:resolve\/irb\/crosbi\/)?)?|profile\/))?\d{1,15}$/i.test(unos);
        okvir.querySelector(".od-profil").hidden=!valjan || unos===postojeci;
      }
      okvir.querySelector(".od-zamjena").hidden=!mijenja;
      f.zamijeni.required=mijenja;
      const stari=d?.stanje==="dokumentirano" && !mijenja;
      okvir.querySelector(".dk-ucinci").textContent=(!ispunjeno?"":f.potpun.checked || stari?"Stanje dokaza bit će „Dokumentirano”. ":"Uvjet ostaje na provjeri. ")+
        "Izvor i PDF čuvaju se u predmetu i njegovoj ZIP arhivi.";
    }
    function prikazi(rez) {
      const prijedlog=rez.polja;
      const okvirPolja=okvir.querySelector(".od-polja");
      okvirPolja.innerHTML=shema.map(s=>polje(s,prije,prijedlog)).join("");
      for (const [ime,,tip] of shema) {
        const vrijednost=prijedlog[ime]??(k===obrana?prije[ime]:null);
        if (vrijednost!=null) f[ime].value=tip==="broj"?prikaz(vrijednost,tip):vrijednost;
      }
      okvir.querySelector(".dk-rezultat").innerHTML='<p>'+e(rez.povezano.join(" "))+'</p>'+
        (rez.provjeriti.length?'<ul>'+rez.provjeriti.map(t=>'<li>'+e(t)+'</li>').join("")+'</ul>':"");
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
      if (!f.potvrdi.checked || (promjene() && !f.zamijeni.checked)) return;
      try {
        const isjecak=f.isjecak.value.trim();
        if (!isjecak || isjecak.length>1400 || !izvor.tekst.includes(isjecak))
          throw Error("Izvadak mora biti doslovan dio izvora. Označite ga u tekstu izvora.");
        const v=vrijednosti(shema,forma);
        provjeri(k,ctx,d,v);
        const obrazlozenje=shema.filter(([ime])=>v[ime]!=null).map(([ime,naziv,tip])=>naziv+" · "+prikaz(v[ime],tip)).join("\n");
        const potpun=!ispunjeno || f.potpun.checked;
        const nova={...d,...v};
        delete nova.udio;
        if (k===obrana) {
          if (!d) Object.assign(nova,{uid:P.noviId(),dodan_u_aplikaciji:true});
        } else {
          if (podrucje==="horizontalni") Object.assign(nova,{oznaka:k,naziv:odabir.naziv,ubrojen:f.ubroji.checked});
          if (potpun) {nova.stanje="dokumentirano"; delete nova.razdoblje_provjera;}
          else if (promjene() || !d || d.stanje!=="dokumentirano") nova.stanje="za_potvrdu";
        }
        const upis=profil && f.profil.checked && !okvir.querySelector(".od-profil").hidden?profil:null;
        const promjena={podrucje,k,indeks,stara:d,nova,v,upis};
        const obrazac={isjecak,obrazlozenje,potpun,promjena};
        if (k==="nastava") obrazac.trazi=nastava(ctx,d,v).tekst;
        await spremi(obrazac,ev.submitter?.hasAttribute("data-nastavi"));
      } catch (err) {javi(err.message||"Dokaz nije spremljen.",true);}
    };
  }
  // Sastavlja zamjenske grane predmeta. Postojeće vrijednosti ostaju netaknute ako spremanje ne uspije.
  function izmjene(predmet,z) {
    const {podrucje,k,indeks,stara,nova,v}=z;
    const greska=()=>{throw Error("Predmet se promijenio. Ponovno otvorite dokaz.");};
    if (red(predmet,podrucje,k,indeks)!==stara) greska();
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
