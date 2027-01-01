/* Pregled dijeljene kopije. Izvornik ostaje u lokalnoj arhivi. */
(function(Z){
  "use strict";
  const K=Z.knjiga;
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
        (e.izvadak||e.opis?'<details><summary>Izvadak i opis</summary><p class="tekst">'+esc([e.izvadak,e.opis].filter(Boolean).join(" · "))+'</p></details>':"")+
        (e.url?'<a rel="noopener noreferrer" target="_blank" href="'+esc(e.url)+'">Otvori poveznicu</a>':"")+
        (warning?'<p class="tekst">'+esc(warning)+'</p>':"")+
        '<label class="polje">Prilog u kazalu<select data-knjiga-polje="prilog_broj" aria-label="Prilog za ispravu '+(i+1)+'">'+
        '<option value="">Prema vezama u predmetu ('+esc(e.prilozi.join(", "))+')</option>'+
        map.map(([k,t])=>'<option value="'+k+'"'+(+k===state?.prilog_broj?' selected':'')+'>'+k+'. '+esc(t)+'</option>').join("")+'</select></label>'+
        '<label class="kvacica"><input type="checkbox" data-knjiga-polje="privatno"'+(e.privatno?' checked':'')+(e.zakljucano?' disabled':'')+'>Izostavi iz kopije za povjerenstvo</label>'+
        (e.prijedlog?'<span class="sitno">Provjerite zasebnu ulogu ovog izvora. Dodijeljen je prema mjestu unosa ili nazivu.</span>':"")+
        (e.zakljucano?'<span class="sitno">Privatna isprava. Promijenite oznaku uz izvornik.</span>':"")+'</div>';
    };
    return '<details id="knjiga-pregled" class="rl-detalji"><summary>Dokazi za povjerenstvo · uključeno '+publicRows.length+' od '+records.length+'</summary>'+
      '<div class="stupac g16"><p class="tekst">Jedna preslika može biti povezana s više radova ili kriterija. Promjena priloga vrijedi za sve veze s istim izvornikom. Izostavljena isprava ostaje u privatnoj arhivi. Usporedite tekst izvješća i prenesene vrijednosti s onim što želite podijeliti.</p>'+
      (records.some(r=>r.privatno)?'<p class="tekst" role="status">U kopiji za povjerenstvo izostavljamo nazive privatnih datoteka iz dokaza kategorizacije. Ako je naziv dio rečenice, izostavljamo cijelo polje dokaza. Provjerite obrazac rada i ostale prepisane podatke. Izvorni tekst ostaje u predmetu.</p>':"")+
      '<p class="sitno">PDF i slike JPG ili PNG uvrštavaju se kao preslike. Tekst i XML prikazuju se kao prijepis. Za druge formate i nedostupne izvore kazalo navodi što treba dopuniti. Poveznice se ne preuzimaju.</p>'+
      records.map(select).join("")+'</div></details>';
  }
  function povezi({get,save}){
    document.addEventListener("change",ev=>{
      const el=ev.target,field=el.dataset?.knjigaPolje;
      if(!["privatno","prilog_broj"].includes(field))return;
      const key=el.closest("[data-knjiga-red]")?.dataset.knjigaRed;
      const p=get();
      if(!key||!p||!K.manifest(p,{prikaziPrivatno:true}).some(r=>r.kljuc===key))return;
      const obj=Object.hasOwn(p.knjiga||{},key)?{...p.knjiga[key]}:{};
      if(field==="privatno")obj.privatno=el.checked;
      else if(Object.hasOwn(K.naslovi,el.value))obj.prilog_broj=Number(el.value);
      else delete obj.prilog_broj;
      p.knjiga={...p.knjiga,[key]:obj};
      save();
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
