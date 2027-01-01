/* Uređivanje uz naslov rada i u ručnom obrascu. Polja se ne boduju. */
(function(Z){
  "use strict";
  const T=Z.tekstRada;
  const e=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  let api;
  function sazetak(r,c){
    if(!r.tekst_rada)return r.prikaz?.obrazlozenje||r.prikaz?.doprinos_polju?"Spremljen tekst":"Prijedlog";
    const stanja=T.kljucevi.map(k=>T.stanje(r,c,k));
    if(stanja.some(x=>x.zastarjelo||x.staro))return "Ponovite provjeru";
    if(stanja.some(x=>x.nacrt))return "Nacrt";
    return "Potvrđeno "+stanja.filter(x=>x.potvrdeno).length+"/2";
  }
  function status(s){
    if(s.zastarjelo)return "Podaci su se promijenili. Usporedite tekst s novim prijedlogom.";
    if(s.nacrt)return s.prije&&!s.staro?"Nacrt · u izvješću ostaje prethodni tekst":"Nacrt · čeka potvrdu";
    if(s.potvrdeno)return "Potvrđeno za izvješće";
    return s.prije?"Postojeći tekst iz obrasca":"Prijedlog · čeka potvrdu";
  }
  function odlomak(r,k,c,prijedlog){
    const s=T.stanje(r,c,k);
    const v=s.nacrt||s.prije?s.tekst:prijedlog;
    const sporno=s.staro?'<p class="tekst">Prethodni tekst izostavljen je iz izvješća do ponovne potvrde.</p>':"";
    const disabled=!r.naslov?.trim()||r.izvan_vrednovanja||!v.trim()||(!s.nacrt&&s.potvrdeno);
    const gumb=(id,tekst,uvjet=false)=>'<button type="button" class="gumb mali" data-tr-radnja="'+id+'"'+(uvjet?' disabled':'')+'>'+tekst+'</button>';
    return '<div class="tr-odlomak stupac g8" role="group" aria-label="'+e(T.polja[k])+'" data-tr-dio="'+k+'">'+
      '<label class="polje">'+e(T.polja[k])+'<textarea rows="7" maxlength="16000" data-tr-polje="'+k+'">'+e(v)+'</textarea></label>'+
      '<span class="sitno" data-tr-stanje>'+status(s)+'</span>'+sporno+
      '<div class="gumbi">'+gumb("potvrdi","Potvrdi za izvješće",disabled)+
      (s.prije?gumb("povuci","Povuci iz izvješća"):"")+'</div>'+
      '<details class="tr-usporedba"><summary>Usporedi s prijedlogom</summary>'+
      '<p class="tekst" data-tr-prijedlog>'+e(prijedlog)+'</p>'+gumb("ponovi","Preuzmi prijedlog")+
      (s.prije?'<h4>Prethodno spremljen tekst</h4><p class="tekst">'+e(s.prije)+'</p>'+gumb("vrati","Preuzmi spremljeni tekst"):"")+
      '</details><p role="status" class="tekst"></p></div>';
  }
  function tijelo(r,c){
    const prijedlog=Z.prijedlogRada.predlozi(r,c);
    const naslov=r.naslov?.trim();
    return '<div class="stupac g12"><p class="tekst tr-naslov">'+e(naslov||"Unesite puni naslov rada pa provjerite prijedloge.")+'</p>'+
      '<p class="tekst">Svaki odlomak potvrdite zasebno. Uređivanje sprema nacrt bez promjene skupine ili bodova.</p>'+
      (r.izvan_vrednovanja?'<p class="tekst">Rad je izdvojen. Za potvrdu ga vratite na popis.</p>':"")+
      '<div class="tr-izvori stupac g4"><span class="sitno">Sastavljeno u pregledniku'+(c.polje?' · '+e(c.polje):"")+'</span>'+
      '<p class="tekst">'+prijedlog.izvori.map(e).join(" · ")+'</p>'+
      (prijedlog.provjere.length?'<details><summary>Što provjeriti ('+prijedlog.provjere.length+')</summary><ul class="tekst">'+prijedlog.provjere.map(v=>'<li>'+e(v)+'</li>').join("")+'</ul></details>':"")+
      (r.sazetak||r.prikaz?.opis?'<details><summary>'+(r.sazetak?"Pročitaj sažetak":"Pročitaj opis rada")+'</summary><p class="tekst tr-izvadak">'+e(r.sazetak||r.prikaz.opis)+'</p></details>':"")+
      '<details><summary>Kako nastaje tekst?</summary><p class="tekst">Zvanje povezuje podatke o publikaciji s odabranim kriterijima. U naslovu, sažetku ili opisu traži temu i metodu. Kad prepozna rečenicu o doprinosu ili nalazu, prenosi je na jeziku izvora. Prijedlozi nastaju prema pravilima, bez slanja rada vanjskoj usluzi. Provjerite izvornik i dopunite što je novo u odnosu na ranija istraživanja. Osobni doprinos upisujete zasebno.</p>'+
      (c.rezim?'<a href="https://narodne-novine.nn.hr/clanci/sluzbeni/2026_04_42_506.html" target="_blank" rel="noopener noreferrer">Nacionalni kriteriji · NN 42/26</a>':"")+'</details></div>'+
      '<div class="tr-polja">'+T.kljucevi.map(k=>odlomak(r,k,c,prijedlog[k])).join("")+'</div></div>';
  }
  function prikaz(r,c){
    return '<details class="rl-detalji tr-pregled" data-tr-rad="'+e(r.oznaka)+'"><summary>Kategorizacija i doprinos polju'+
      ' <span class="sitno" data-tr-oznaka>· '+sazetak(r,c)+'</span></summary>'+tijelo(r,c)+'</details>';
  }
  function osvjezi(box,r){
    if(!box)return;
    const c=api.kontekst(r);
    box.querySelector("[data-tr-oznaka]").textContent="· "+sazetak(r,c);
    box.lastElementChild.outerHTML=tijelo(r,c);
    for(const b of document.querySelectorAll("[data-tr-kratko]"))if(b.dataset.trKratko===r.oznaka)b.textContent=sazetak(r,c);
  }
  function povezi(a){
    api=a;
    function radi(el,radnja){
      const box=el.closest("[data-tr-rad]"),dio=el.closest("[data-tr-dio]");
      if(!box||!dio)return;
      const r=api.get().radovi.find(z=>z.oznaka===box.dataset.trRad);
      if(!r)return;
      const c=api.kontekst(r),k=dio.dataset.trDio,v=dio.querySelector("textarea"), poruka=dio.querySelector("[role=status]");
      let tekst=v.value;
      const preuzmi=radnja==="ponovi"||radnja==="vrati";
      if(preuzmi){
        tekst=radnja==="ponovi"?Z.prijedlogRada.predlozi(r,c)[k]:r.prikaz?.[k]||"";
        if(tekst!==v.value && v.value && !confirm("Zamijeniti tekst u ovom polju? Tekst za izvješće ostaje isti do potvrde."))return;
        radnja="nacrt";
        v.value=tekst;
      }
      if(radnja==="povuci" && !confirm("Povući ovaj odlomak iz izvješća? Trenutačni tekst u polju ostaje u nacrtu."))return;
      const prije={prikaz:r.prikaz,tekst_rada:r.tekst_rada};
      if(!T.promijeni(r,c,k,radnja,tekst)){poruka.textContent="Provjerite naslov i tekst odlomka.";return;}
      if(!api.save(radnja==="potvrdi"?"Potvrđen tekst o radu":radnja==="povuci"?"Povučen odlomak o radu":"Uređen nacrt o radu")){
        if(radnja!=="nacrt")Object.assign(r,prije);
        poruka.textContent="Preglednik nije spremio izmjenu. Kopirajte tekst prije zatvaranja stranice.";
        return;
      }
      const oznaka=sazetak(r,c);
      box.querySelector("[data-tr-oznaka]").textContent="· "+oznaka;
      for(const b of document.querySelectorAll("[data-tr-kratko]"))if(b.dataset.trKratko===r.oznaka)b.textContent=oznaka;
      if(radnja==="nacrt"){
        // Izlazak iz polja mora ostaviti gumb na mjestu do klika.
        dio.querySelector("[data-tr-radnja=potvrdi]").disabled=!r.naslov?.trim()||r.izvan_vrednovanja||!tekst.trim();
        dio.querySelector("[data-tr-stanje]").textContent=status(T.stanje(r,c,k));
        poruka.textContent="";
        if(preuzmi){
          dio.querySelector("details").open=false;
          v.focus();
          v.scrollIntoView({block:"center"});
        }
        return;
      }
      const novi=document.createElement("div");
      novi.innerHTML=odlomak(r,k,c,Z.prijedlogRada.predlozi(r,c)[k]);
      const dioNovi=novi.firstElementChild;
      dio.replaceWith(dioNovi);
      const msg=dioNovi.querySelector("[role=status]");
      msg.textContent=radnja==="potvrdi"?"Potvrđeno. Odlomak se koristi uz rad u nacrtu izvješća.":"Odlomak je povučen iz izvješća.";
      msg.tabIndex=-1;
      msg.focus({preventScroll:true});
    }
    document.addEventListener("input",ev=>{
      if(!ev.target.matches("[data-tr-polje]"))return;
      const dio=ev.target.closest("[data-tr-dio]"),box=dio.closest("[data-tr-rad]");
      const r=api.get().radovi.find(z=>z.oznaka===box.dataset.trRad);
      dio.querySelector("[data-tr-radnja=potvrdi]").disabled=!r?.naslov?.trim()||r.izvan_vrednovanja||!ev.target.value.trim();
      dio.querySelector("[role=status]").textContent="";
      dio.querySelector("[data-tr-stanje]").textContent="Uređujete nacrt";
    });
    document.addEventListener("change",ev=>{if(ev.target.matches("[data-tr-polje]"))radi(ev.target,"nacrt");});
    document.addEventListener("click",ev=>{
      const gumb=ev.target.closest("[data-tr-radnja]");
      if(gumb)radi(gumb,gumb.dataset.trRadnja);
    });
  }
  Z.tekstRadaUI={prikaz,povezi,osvjezi,sazetak};
})(window.ZVANJE);
