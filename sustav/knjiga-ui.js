/* Pregled dijeljene kopije. Izvornik ostaje u lokalnoj arhivi. */
(function(Z){
  "use strict";
  const K=Z.knjiga;
  const stanje=d=>d?.pregledano?"Izvor je pregledan.":"Ručno upisani podaci ostaju u predmetu do potvrde pregleda.";
  const esc=t=>String(t??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function prikaz(p,rezim){
    const records=K.manifest(p,{rezim,prikaziPrivatno:true});
    const publicRows=records.filter(r=>!r.privatno);
    if(!records.length)return '<p class="tekst">Knjiga dokaza bit će dostupna kad dodate izvore.</p>';
    const map=Object.entries(K.naslovi);
    const select=(e,i)=>{
      const state=Object.hasOwn(p.knjiga||{},e.kljuc)?p.knjiga[e.kljuc]:null;
      const warning=!e.prilog?(e.url?"Samo poveznica":"Nedostaje datoteka"):
        !/\.(?:pdf|jpe?g|png|txt|xml)$/i.test(e.naziv)?"Za presliku priložite PDF ili sliku.":"";
      const flags=[...e.oznake,...e.veze].filter(Boolean).join(" · ");
      return '<div class="stupac g8" data-knjiga-red="'+esc(e.kljuc)+'">'+
        '<b>'+esc(e.naziv)+'</b><span class="sitno">'+esc(flags)+'</span>'+
        (e.navodi.length||e.opis?'<details><summary>Postojeći navodi i opis</summary><p class="tekst">'+esc([...e.navodi,e.opis].filter(Boolean).join(" · "))+'</p></details>':"")+
        (e.url?'<a rel="noopener noreferrer" target="_blank" href="'+esc(e.url)+'">Otvori poveznicu</a>':"")+
        (warning?'<p class="tekst">'+esc(warning)+'</p>':"")+
        '<label class="polje">Prilog u kazalu<select data-knjiga-polje="prilog_broj" aria-label="Prilog za ispravu '+(i+1)+'">'+
        '<option value="">Prema vezama u predmetu ('+esc(e.prilozi.join(", "))+')</option>'+
        map.map(([k,t])=>'<option value="'+k+'"'+(+k===state?.prilog_broj?' selected':'')+'>'+k+'. '+esc(t)+'</option>').join("")+'</select></label>'+
        '<details><summary>Mjesto u izvorniku i izvadak</summary><div class="stupac g8">'+
        '<label class="polje">Mjesto u izvorniku (neobvezno)<input type="text" data-knjiga-polje="mjesto" maxlength="'+K.granice.mjesto+
        '" value="'+esc(state?.mjesto)+'" placeholder="npr. str. 4–5 ili tablica 3, redak 2"></label>'+
        '<label class="polje">Izvadak iz izvora (neobvezno)<textarea rows="3" data-knjiga-polje="izvadak" maxlength="'+K.granice.izvadak+
        '">'+esc(state?.izvadak)+'</textarea></label>'+
        '<p class="sitno">Promjene se spremaju pri izlasku iz polja. Samo ovdje upisani i potvrđeni izvadak objavljuje se u kazalu. Nakon izmjene ponovno potvrdite pregled izvora.</p></div></details>'+
        '<label class="kvacica"><input type="checkbox" data-knjiga-polje="pregledano"'+(state?.pregledano?' checked':'')+'>Pregledao/la sam izvor i provjerio/la upisane podatke</label>'+
        '<span class="sitno" role="status" data-knjiga-status>'+esc(stanje(state))+'</span>'+
        '<label class="kvacica"><input type="checkbox" data-knjiga-polje="privatno"'+(e.privatno?' checked':'')+(e.zakljucano?' disabled':'')+'>Izostavi iz kopije za povjerenstvo</label>'+
        (e.prijedlog?'<span class="sitno">Provjerite zasebnu ulogu ovog izvora. Dodijeljen je prema mjestu unosa ili nazivu.</span>':"")+
        (e.zakljucano?'<span class="sitno">Privatna isprava. Promijenite oznaku uz izvornik.</span>':"")+'</div>';
    };
    return '<details id="knjiga-pregled" class="rl-detalji"><summary>Dokazi za povjerenstvo · uključeno '+publicRows.length+' od '+records.length+'</summary>'+
      '<div class="stupac g16"><p class="tekst">Jedna preslika može biti povezana s više radova ili kriterija. Promjena priloga vrijedi za sve veze s istim izvornikom. Izostavljena isprava ostaje u privatnoj arhivi. Usporedite tekst izvješća i prenesene vrijednosti s onim što želite podijeliti.</p>'+
      '<p class="tekst">Mjesto u izvorniku odnosi se na priloženu ispravu. Stranice knjige dokaza izračunavaju se pri izvozu. Osobni pregled izvora ne mijenja bodove ni odluku o kriteriju.</p>'+
      (records.some(r=>r.privatno)?'<p class="tekst" role="status">U kopiji za povjerenstvo izostavljamo nazive privatnih datoteka iz dokaza kategorizacije. Ako je naziv dio rečenice, izostavljamo cijelo polje dokaza. Provjerite obrazac rada i ostale prepisane podatke. Izvorni tekst ostaje u predmetu.</p>':"")+
      '<p class="sitno">PDF i slike JPG ili PNG uvrštavaju se kao preslike. Tekst i XML prikazuju se kao prijepis. Za druge formate i nedostupne izvore kazalo navodi što treba dopuniti. Poveznice se ne preuzimaju.</p>'+
      records.map(select).join("")+'</div></details>';
  }
  function povezi({get,save}){
    document.addEventListener("change",ev=>{
      const el=ev.target,field=el.dataset?.knjigaPolje;
      if(!["privatno","prilog_broj","mjesto","izvadak","pregledano"].includes(field))return;
      const source=el.closest("[data-knjiga-red]"),key=source?.dataset.knjigaRed;
      const p=get();
      if(!key||!p||!K.manifest(p,{prikaziPrivatno:true}).some(r=>r.kljuc===key))return;
      const obj=Object.hasOwn(p.knjiga||{},key)?{...p.knjiga[key]}:{};
      const redraw=field==="privatno"||field==="prilog_broj";
      const status=source.querySelector?.("[data-knjiga-status]");
      if(field==="privatno"||field==="pregledano")obj[field]=el.checked;
      else if(field==="prilog_broj"){
        if(Object.hasOwn(K.naslovi,el.value))obj.prilog_broj=Number(el.value);
        else if(!el.value)delete obj.prilog_broj;
        else return;
      }else{
        const old=obj[field]||"",value=el.value.trim();
        if(old===value)return;
        obj[field]=value;
        const errors=K.validate({knjiga:{[key]:obj}});
        if(errors.length){
          el.value=old;
          if(status)status.textContent=errors[0]+" Zadržana je prijašnja vrijednost.";
          return;
        }
        obj.pregledano=false;
        const check=source.querySelector?.('[data-knjiga-polje="pregledano"]');
        if(check)check.checked=false;
      }
      p.knjiga={...p.knjiga,[key]:obj};
      const ok=save(redraw);
      if(!redraw){
        if(status)status.textContent=ok===false?"Promjena je dostupna samo u ovoj kartici. Spremite privatnu kopiju.":stanje(obj);
        return;
      }
      const panel=document.querySelector("#knjiga-pregled");
      if(panel){
        panel.open=true;
        const row=Array.from(panel.querySelectorAll("[data-knjiga-red]")).find(r=>r.dataset.knjigaRed===key);
        row?.querySelector('[data-knjiga-polje="'+field+'"]')?.focus({preventScroll:true});
      }
    });
  }
  Z.knjigaUI={prikaz,povezi};
})(window.ZVANJE);
