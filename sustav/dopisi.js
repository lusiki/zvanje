/* Uređivanje upita, privitaka i zapisnika o predaji. Svi gumbi djeluju lokalno. */
(function(Z){
  "use strict";
  const E=Z.evidencija,M=Z.motor,D=window.docx;
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const options=(xs,v)=>Object.entries(xs).map(([k,l])=>'<option value="'+e(k)+'" '+(k===v?'selected':'')+'>'+e(l)+'</option>').join("");
  const lists={sve:"Sve stavke",potrebno:"Za odabrani postupak",otvoreno:"Za pribaviti",zatrazeno:"Zatraženo",ucitano:"Učitano",predano:"Predano",ustanova:"Ustanova"};
  const tag=(v,cls="")=>'<span class="ev-tag '+cls+'">'+e(v)+'</span>';
  const make=(key,title,cls="")=>'<button type="button" class="gumb '+cls+'" data-ev="'+key+'">'+title+'</button>';
  const selected=k=>Object.hasOwn(E.stare,k)?E.stare[k]:k;
  const file=d=>d.naziv||String(d.datoteka||"").split(/[\\/]/).pop()||"Isprava";
  let api,id="1",filter="sve",query="",paper="";
  function select(k){id=selected(k)||"1";filter="sve";query="";paper="";}
  function rows(){return E.pregled(api.get(),api.score());}
  const activeFiles=p=>Z.datoteke.priloziPredmeta({...p,radovi:M.radoviZaVrednovanje(p)});
  function otvoreno(p,o,all){
    const stavke=E.otvoreno(p,o,all);
    if(!stavke.length)return "";
    return '<details class="rl-detalji ev-otvoreno" id="ev-otvoreno"><summary>Otvorene stavke · '+stavke.length+'</summary>'+
      '<p class="tekst">Ovdje su isprave koje još treba pribaviti ili provjeriti i uvjeti koji čekaju ocjenu. Predaja isprave sama po sebi ne potvrđuje uvjet.</p>'+
      '<ol>'+stavke.map(d=>'<li data-otvoreno="'+e(d.id)+'"><div><span class="sitno">'+e(d.mjesto)+' · '+e(d.stanje)+'</span><h3>'+e(d.naziv)+'</h3>'+
        '<p class="tekst">'+e(d.izdaje)+'</p></div><div class="stupac g8"><p class="tekst ev-razlog">'+e(d.razlog)+'</p>'+
        '<div class="gumbi">'+(d.href?'<a href="'+e(d.href)+'"'+(d.uvjet?' data-sk-uvjet="'+e(d.uvjet)+'"':"")+'>'+e(d.radnja)+'</a>':"")+
        '<a href="#dopune-'+e(d.id)+'" data-ev-veza="'+e(d.id)+'">Otvori stavku</a></div></div></li>').join("")+'</ol></details>';
  }
  function match(d){
    const type={sve:true,potrebno:!d.manual&&(d.prim===true||d.vrsta==="Obvezno"),otvoreno:!d.logs.length&&["otvoreno","provjera"].includes(d.code),zatrazeno:d.code==="zatrazeno"&&!d.logs.length,ucitano:d.files.some(f=>f.prilog),predano:d.logs.length>0,ustanova:d.kategorija==="Ustanova"};
    return type[filter] && M.normNaziv([d.naziv,d.izdaje,d.sto,d.temelj,d.datoteke,d.napomena].join(" ")).includes(M.normNaziv(query));
  }
  function menu(all){
    const a=all.filter(match);
    return '<span class="sitno">Prikazano '+a.length+' od '+all.length+'</span>'+a.map(d=>
      '<button class="ev-row" type="button" data-stavka="'+e(d.id)+'" aria-pressed="'+(d.id===id)+'">'+
      '<span>'+e(d.naziv)+'</span><span class="sitno">'+e(d.kategorija)+' · '+e(d.stanje)+(d.files.length?' · '+d.files.length+' pril.':'')+'</span></button>').join("")+
      (!a.length?'<p class="tekst">Nema rezultata za ovaj filtar.</p>':"");
  }
  function letterLabel(o,d){
    const zahtjev=d.id==="1"&&o.odabrani?.vrsta==="izbor";
    return (d.data.dopis?"Uredi ":"Sastavi ")+(zahtjev?"zahtjev":"dopis");
  }
  function letter(p,o,r,d){
    const data=d.data,orig=E.dopis(p,o,r,d.id,paper);
    const changed=data.dopis&&data.izvornik!==orig;
    const accepted=M.radoviZaVrednovanje(p).filter(x=>x.status_objave==="prihvacen");
    return '<section class="stupac g12 ev-letter"><div class="red-izmedju"><h3>'+(d.id==="1"&&o.odabrani?.vrsta==="izbor"?"Zahtjev za izbor":"Dopis za ovu stavku")+'</h3>'+
      make("zatvori-dopis","Natrag na stavku","mali")+'</div>'+
      (d.id==="10"&&accepted.length>1?'<label class="polje">Odaberite prihvaćeni rad<select id="ev-rad">'+options(Object.fromEntries(accepted.map(x=>[x.oznaka,x.naslov])),paper)+'</select></label>':"")+
      (changed?'<p class="tekst16" role="status">Podaci predmeta su se promijenili. Pregledajte svoj tekst ili ga ponovno sastavite.</p>':"")+
      '<p class="tekst">Dopis šaljete sami. Nakon slanja na stavci upišite datum upita.</p>'+
      '<label class="polje">Provjerite primatelja i uredite tekst<textarea rows="12" maxlength="80000" id="dopis-tekst">'+e(data.dopis||orig)+'</textarea></label>'+
      '<div class="gumbi">'+make("kopiraj","Kopiraj tekst","puni")+make("word","Preuzmi dopis u Wordu")+make("ponovno","Ponovno sastavi","mali")+'</div>'+
      '<p id="ev-poruka" role="status" class="tekst"></p></section>';
  }
  function logged(d){
    return d.logs.map((x,i)=>'<article class="ev-log"><b>Predano '+e(M.hrDatum(x.datum))+' · '+e(x.kome)+'</b><p class="tekst">'+e(x.sadrzaj)+'</p><p class="sitno">'+e(x.potvrda||"Bez oznake potvrde")+'</p><button class="gumb mali" type="button" data-ukloni-zapis="'+i+'">Ukloni zapis</button></article>').join("");
  }
  function submission(d){
    const files=d.files.filter(f=>f.prilog);
    return '<section class="stupac g12" id="ev-predaja"><h3>Zapis o predaji</h3>'+
      '<p class="tekst">Zabilježite samo ono što ste već predali ustanovi.</p>'+
      files.map(f=>'<label class="kvacica"><input type="checkbox" data-predaj="'+e(f.prilog)+'">'+e(file(f))+'</label>').join("")+
      '<label class="polje">'+(files.length?"Ostale predane isprave":"Što ste predali?")+'<input id="ev-sadrzaj" maxlength="1500"></label>'+
      '<div class="dva"><label class="polje">Datum predaje'+Z.datum.polje('id="ev-datum" max="'+api.today()+'"',"")+'</label><label class="polje">Kome je predano<input id="ev-kome" maxlength="300"></label></div>'+
      '<label class="polje">Potvrda primitka ili urudžbeni broj (neobvezno)<input id="ev-potvrda" maxlength="300"></label>'+
      '<div class="gumbi">'+make("predaj","Spremi zapis o predaji","puni")+make("odustani","Odustani od unosa")+'</div>'+
      '<p class="tekst" role="status" tabindex="-1" id="ev-greska"></p></section>';
  }
  function detail(p,o,d){
    const num=!!d.veza&&/^\d+$/.test(d.id),cilj=num?"odbor":"evidencija",data=d.data;
    const own=num?(p.odbor?.stavke?.find(s=>s.id===d.id)?.dokazi||[]):(data.dokazi||[]);
    const more=d.files.filter(x=>!own.includes(x));
    const links=[...new Set([d.url,...(d.temelj.includes("42/26")?["https://narodne-novine.nn.hr/clanci/sluzbeni/2026_04_42_506.html"]:[]),...(d.temelj.includes("119/22")?["https://narodne-novine.nn.hr/clanci/sluzbeni/2022_10_119_1834.html"]:[]),...(d.temelj.includes("110/26")?["https://narodne-novine.nn.hr/clanci/sluzbeni/2026_09_110_1308.html"]:[])])].map((u,i)=>typeof u==="string"&&/^https:\/\//.test(u)?'<a href="'+e(u)+'" target="_blank" rel="noopener noreferrer">'+(u.includes("119_1834")?"Zakon":u.includes("110_1308")?"Izmjene Zakona":u.includes("42_506")?"Nacionalni kriteriji":"Službeni izvor")+' ↗</a>':"").join(" ");
    const old=p.dopune.find(x=>E.stare[x.oznaka]===d.id);
    return '<article id="ev-detalji" class="stupac g16" tabindex="-1"><div class="gumbi">'+tag(d.vrsta)+tag(d.stanje,d.logs.length?"ok":"")+'</div>'+
      '<h2>'+e(d.naziv)+'</h2><div id="ev-stavka" class="stupac g16"><p class="tekst16">'+e(d.sto)+'</p>'+
      '<dl class="ev-info"><div><dt>Kome se obratiti</dt><dd>'+e(d.izdaje)+'</dd></div>'+
      '<div><dt>Kada je potrebno</dt><dd>'+e(d.kada)+'</dd></div>'+
      '<div><dt>Osnova</dt><dd>'+e(d.temelj)+' '+links+'</dd></div>'+
      (d.id==="8"?'<div><dt>Bibliometrijska potvrda</dt><dd><a href="https://nsk.hr/bibliometrijske-usluge/" target="_blank" rel="noopener noreferrer">Upute i zahtjev NSK-a ↗</a> · U dopisu možete pregledati popis radova. Podatke šaljete sami.</dd></div>':"")+'</dl>'+
      (d.prim===false?'<p class="tekst">Ova stavka u pravilu se odnosi na drugi postupak. Potvrdite s ustanovom.</p>':"")+
      (old?'<p class="sitno">Povezano sa stavkom '+e(old.oznaka)+' · '+e(old.naziv)+'</p>':"")+
      '<div class="gumbi ev-radnje">'+api.upload(cilj,d.id,"Učitaj isprave")+make("dopis",letterLabel(o,d),"mali")+make("predaja","Evidentiraj predaju","mali")+'</div>'+
      '<p class="tekst">Ovdje spremate isprave za sebe. Ustanovi ih predajete zasebno.</p>'+
      api.note(cilj,d.id)+api.list(own,cilj,d.id)+
      (more.length?'<p class="sitno">Povezano iz drugih dijelova predmeta. Provjerite što isprave potvrđuju.</p><div class="gumbi">'+more.map(f=>f.prilog?api.link(f):e(file(f))).join(" ")+'</div>':"")+
      (num?'<div><a href="#izvjesce-'+d.id+'">Uredi u izvješću</a></div>':"")+
      (d.id==="4"?'<a href="#pocetak-zaposlenje">Radni odnos i raspored rada</a>':"")+
      (d.id==="11"&&o.odabrani?'<a href="#opci-nastava">Provjeri sate i godišnje norme</a>':"")+
      (d.id==="15"&&o.odabrani?.recenzije?'<a href="#doprinosi-recenzije">Otvori evidenciju recenzija</a>':"")+
      (d.usporedi?'<section class="stupac g8 ev-usporedba"><h3>Isti naziv, različit sadržaj</h3>'+
        '<p class="tekst">Otvorite izvornike i provjerite što potvrđuju. U bilješci možete opisati razliku. Nakon usporedbe odaberite „Spremno”.</p>'+
        d.verzije.flatMap(g=>g.map(f=>'<div>'+api.link(f)+' <span class="sitno">'+e([M.hrDatum(f.dodano),f.velicina!=null?f.velicina+" B":"", "SHA-256 · "+f.sha256.slice(0,12)].filter(Boolean).join(" · "))+'</span></div>')).join("")+'</section>':
        d.promjena?'<p class="tekst16" role="status">Prilozi su izmijenjeni. Kad ih provjerite, ponovno odaberite stanje pribavljanja.</p>':"")+
      '<section class="stupac g12 ev-proof"><h3>Praćenje upita</h3><div class="dva">'+
      '<label class="polje">Stanje pribavljanja<select id="ev-stanje">'+options({auto:"Prema ispravama",...E.stanja},d.promjena?"provjera":data.stanje||"auto")+'</select></label>'+
      '<label class="polje">Datum poslanog upita'+Z.datum.polje('id="ev-upit" max="'+api.today()+'"',data.datumUpita)+'</label></div>'+
      '<label class="polje">Bilješka o pribavljanju<textarea rows="2" maxlength="1600" id="ev-biljeska">'+e(data.biljeska)+'</textarea></label>'+
      '</section>'+logged(d)+'</div><div id="ev-obrazac" hidden></div></article>';
  }
  function render(p,o){
    const all=E.pregled(p,o),sel=all.find(d=>d.id===id)||all[0];
    id=sel.id;
    const uploads=activeFiles(p);
    const logs=all.flatMap(d=>d.logs.map(x=>({...x,naziv:d.naziv}))).sort((a,b)=>b.datum.localeCompare(a.datum));
    return otvoreno(p,o,all)+'<div class="ev-grid"><div class="ev-menu stupac g12">'+
      (!o.odabrani?'<p class="tekst">Popis je orijentacijski. Provjerite s ustanovom koje su vam isprave potrebne.</p>':"")+
      '<label class="polje">Pretraži popis<input type="search" id="ev-trazi" value="'+e(query)+'" placeholder="npr. nastava ili knjižnica"></label>'+
      '<label class="polje">Prikaži<select id="ev-filter">'+options(lists,filter)+'</select></label>'+
      '<div id="ev-redovi">'+menu(all)+'</div></div>'+detail(p,o,sel)+'</div>'+
      '<section class="stupac g16 ev-start"><div class="red-izmedju"><h2>Sve isprave</h2>'+make("popis","Preuzmi popis u Wordu","mali")+'</div>'+
      '<details class="rl-detalji" id="ev-zapisi"><summary>Predane isprave · '+logs.length+(logs.length===1?' zapis':' zapisa')+'</summary>'+
      (logs.length?logs.map(x=>'<div class="ev-log"><b>'+e(M.hrDatum(x.datum))+' · '+e(x.kome)+'</b><p>'+e(x.naziv)+'</p><p class="tekst">'+e(x.sadrzaj)+'</p><p class="sitno">'+e(x.potvrda)+'</p></div>').join(""):'<p class="tekst">Još nema evidentiranih predaja.</p>')+'</details>'+
      '<details class="rl-detalji"><summary>Učitane datoteke · '+uploads.length+' poveznica</summary>'+uploads.map(x=>'<div class="ev-log">'+api.link({prilog:x.id,naziv:x.naziv})+' · '+e(x.uz)+'</div>').join("")+'</details><p class="tekst" id="ev-izvoz" role="status"></p></section>';
  }
  function word(title,lines){
    const children=lines.flatMap(({text,bold,small,before})=>String(text||"").split("\n").map((part,i)=>new D.Paragraph({
      keepNext:!!bold,spacing:{before:!i&&before?220:0,after:90,line:285},
      children:[new D.TextRun({text:part.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,""),font:"Cambria",size:small?20:bold?26:23,bold:!!bold,color:bold?"163764":"172538"})]
    })));
    return D.Packer.toBlob(new D.Document({creator:"Zvanje",title,sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:1300,bottom:1300,left:1450,right:1300}}},
      footers:{default:new D.Footer({children:[new D.Paragraph({alignment:D.AlignmentType.RIGHT,children:[new D.TextRun({children:[D.PageNumber.CURRENT]})]})]})},children}]}));
  }
  async function exportList(){
    const p=api.get(),all=rows(),title="Popis potrebnih i predanih isprava";
    const lines=[{text:title,bold:true},{text:[p.pristupnik.ime,p.pristupnik.ustanova,M.hrDatum(api.today()),api.score().odabrani?.naziv||"Bez automatske ocjene"].filter(Boolean).join(" · ")},
      {text:"Radni pregled. Primjenjivost ovisi o postupku i pravilima ustanove. Predaje su unesene ručno.",small:true},
      {text:"Evidentirane predaje",bold:true,before:true}];
    const logs=all.flatMap(d=>d.logs.map(x=>[M.hrDatum(x.datum),x.kome,d.naziv,x.sadrzaj,x.potvrda].filter(Boolean).join(" · ")));
    for(const text of logs.length?logs:["Još nema evidentiranih predaja."])lines.push({text});
    const pending=E.otvoreno(p,api.score(),all);
    lines.push({text:"Otvorene stavke · "+pending.length,bold:true,before:true});
    for(const d of pending)lines.push({text:d.mjesto+" · "+d.naziv+" · "+d.stanje,bold:true,before:true},{text:d.izdaje},{text:d.razlog});
    for(const [i,d] of all.entries()){
      lines.push({text:(i+1)+". "+d.naziv,bold:true,before:true},{text:[d.kategorija,d.vrsta,d.stanje].join(" · "),small:true},
        {text:d.sto},{text:"Obratite se · "+d.izdaje},{text:d.temelj,small:true},{text:d.url,small:true},{text:d.napomena,small:true});
      if(d.datoteke)lines.push({text:"Povezane isprave\n"+d.datoteke,small:true});
    }
    const files=activeFiles(p);
    lines.push({text:"Učitane datoteke",bold:true,before:true});
    if(!files.length)lines.push({text:"Nema učitanih datoteka."});
    files.forEach(f=>lines.push({text:f.naziv+" · "+f.uz,small:true}));
    return api.download(await word(title,lines),"Popis isprava.docx");
  }
  const get=k=>document.getElementById(k);
  function focus(k){const x=get(k);if(x){x.focus({preventScroll:true});x.scrollIntoView({block:"start"});}}
  function redraw(){api.save();api.draw();}
  function nedovrsenaPredaja(){
    return [...document.querySelectorAll("#ev-predaja input")].some(el=>el.type==="checkbox"?el.checked:el.value!==el.defaultValue);
  }
  function zadrziPredaju(){
    if(!nedovrsenaPredaja())return false;
    get("ev-greska").textContent="Prije promjene stavke spremite zapis o predaji ili odustanite od unosa.";
    get("ev-greska").focus();
    return true;
  }
  function prikaziObrazac(action){
    const p=api.get(),o=api.score(),d=E.pregled(p,o).find(x=>x.id===id);
    const box=get("ev-obrazac");
    box.innerHTML=action==="dopis"?letter(p,o,api.rules(),d):submission(d);
    get("ev-stavka").hidden=true;
    box.hidden=false;
    box.querySelector("textarea,input").focus({preventScroll:true});
    get("ev-detalji").scrollIntoView({block:"start"});
  }
  function vratiStavku(action){
    const box=get("ev-obrazac");
    box.replaceChildren();
    box.hidden=true;
    get("ev-stavka").hidden=false;
    const button=get("ev-stavka").querySelector('[data-ev="'+action+'"]');
    if(action==="dopis")button.textContent=letterLabel(api.score(),rows().find(x=>x.id===id));
    button.focus();
    Z.sljedeci?.uskoro();
  }
  function refresh(){
    const all=rows(),first=all.find(match);
    get("ev-redovi").innerHTML=menu(all);
    if(first&&!all.some(x=>x.id===id&&match(x))){
      id=first.id;paper="";
      get("ev-redovi").innerHTML=menu(all);
      get("ev-detalji").outerHTML=detail(api.get(),api.score(),first);
    }
    get("ev-detalji").hidden=!first;
  }
  function bind(a){
    api=a;
    document.addEventListener("input",ev=>{
      if(ev.target.id==="ev-trazi"){
        if(zadrziPredaju()){ev.target.value=query;return;}
        query=ev.target.value;refresh();
      }
    });
    document.addEventListener("change",ev=>{
      const el=ev.target;
      if(el.id==="ev-filter"){
        if(zadrziPredaju()){el.value=filter;return;}
        filter=el.value;refresh();return;
      }
      if(el.id==="ev-rad"){paper=el.value;prikaziObrazac("dopis");return;}
      if(!["ev-biljeska","ev-stanje","ev-upit","dopis-tekst"].includes(el.id))return;
      const p=api.get(),x=E.zapis(p,id);
      if(el.id==="dopis-tekst"){
        x.dopis=el.value.trim();x.izvornik=E.dopis(p,api.score(),api.rules(),id,paper);
      }else if(el.id==="ev-biljeska")x.biljeska=el.value.trim();
      else if(el.id==="ev-stanje"){
        E.oznaci(p,id,el.value);
        redraw();return;
      }else{
        if(!el.validity.valid){el.reportValidity();return;}
        x.datumUpita=el.value;
        if(el.value)E.oznaci(p,id,"zatrazeno");else if(x.stanje==="zatrazeno")E.oznaci(p,id,"auto");
        redraw();return;
      }
      api.save();
    });
    document.addEventListener("click",async ev=>{
      const veza=ev.target.closest("[data-ev-veza]");
      if(veza&&get("ev-detalji")&&!ev.ctrlKey&&!ev.metaKey){
        ev.preventDefault();
        if(zadrziPredaju())return;
        select(veza.dataset.evVeza);api.draw();focus("ev-detalji");return;
      }
      const btn=ev.target.closest("[data-stavka],[data-ev],[data-ukloni-zapis]");
      if(!btn)return;
      const p=api.get(),d=btn.dataset,action=d.ev;
      if(d.stavka){
        if(zadrziPredaju())return;
        const y=get("ev-redovi").scrollTop;
        id=d.stavka;paper="";api.draw();get("ev-redovi").scrollTop=y;
        focus("ev-detalji");
        return;
      }
      if(d.ukloniZapis!=null){
        if(confirm("Ukloniti samo ovaj zapis o predaji? Priložene datoteke ostaju u predmetu.")){
          E.zapis(p,id).predaje.splice(+d.ukloniZapis,1);redraw();
        }
        return;
      }
      if(action==="dopis"||action==="predaja"){prikaziObrazac(action);return;}
      if(action==="zatvori-dopis"){vratiStavku("dopis");return;}
      if(action==="odustani"){vratiStavku("predaja");return;}
      if(action==="predaj"){
        const datum=get("ev-datum").value,kome=get("ev-kome").value.trim();
        const oznake=Array.from(document.querySelectorAll("[data-predaj]:checked"),el=>el.dataset.predaj);
        const sadrzaj=[...E.izvor(p,id).files.filter(d=>oznake.includes(d.prilog)).map(file),get("ev-sadrzaj").value.trim()].filter(Boolean).join("\n");
        const losDatum=get("ev-datum").closest(".datum-unos").querySelector(".datum-tekst:invalid");
        if(losDatum||!M.jeDatum(datum)||datum>api.today()||!kome||!sadrzaj){
          get("ev-greska").textContent="Odaberite ili navedite predane isprave te upišite primatelja i datum do današnjeg dana.";return;
        }
        const x=E.zapis(p,id);
        x.predaje=x.predaje||[];
        x.predaje.push({datum,kome,sadrzaj,oznake,potvrda:get("ev-potvrda").value.trim()});
        redraw();focus("ev-detalji");return;
      }
      const msg=get(action==="popis"?"ev-izvoz":"ev-poruka");
      try{
        const text=get("dopis-tekst")?.value;
        if(action==="ponovno"){
          const x=E.zapis(p,id);
          if(x.dopis&&!confirm("Zamijeniti uređeni tekst novim dopisom iz trenutačnih podataka?"))return;
          delete x.dopis;delete x.izvornik;api.save();prikaziObrazac("dopis");return;
        }
        if(action==="kopiraj"){
          await navigator.clipboard.writeText(text);msg.textContent="Tekst je kopiran.";return;
        }
        btn.disabled=true;
        if(action==="popis")await exportList();
        if(action==="word")await api.download(await word("Dopis",text.split(/\n\n+/).map(s=>({text:s,bold:s.startsWith("Predmet:"),before:true}))),"Dopis "+id+".docx");
        msg.textContent="Dokument je pripremljen za preuzimanje.";
      }catch(err){
        if(action==="kopiraj"){get("dopis-tekst").select();msg.textContent="Kopirajte označeni tekst ručno.";}
        else msg.textContent="Provjerite preuzimanje. "+err.message;
      }finally{btn.disabled=false;}
    });
  }
  Z.dopisi={bind,render,select,nedovrsenaPredaja,otvoreno};
})(window.ZVANJE);
