/* Uređivanje izvješća i provjera prijepisa. Svi zapisi pripadaju aktivnom predmetu. */
(function(Z){
  "use strict";
  const D=Z.datoteke;
  const labels=["Zahtjev","Odluka i sastav povjerenstva","Datumi mišljenja i prihvaćanja","Radni odnos","Obrana doktorata","Ranija vrednovanja","Izvadak iz Upisnika","Bibliometrija","Doprinosi autora","Prihvaćeni rukopis","Nastava","Studentske ankete","CroRIS na dan pokretanja","Dodatni kriteriji","Recenzije","Životopis i ostali prilozi"];
  const fields={
    1:{datumZahtjeva:"Datum zahtjeva",klasaZahtjeva:"KLASA zahtjeva",urbrojZahtjeva:"URBROJ zahtjeva"},
    2:{datumSenata:"Datum odluke",sjednica:"Broj sjednice",saziv:"Saziv",klasaSenata:"KLASA odluke",urbrojSenata:"URBROJ odluke",
       clan1:"Predsjedatelj, titula i radno mjesto",ustanova1:"Ustanova predsjedatelja",clan2:"Drugi član, titula i radno mjesto",ustanova2:"Ustanova drugog člana",clan3:"Treći član, titula i radno mjesto",ustanova3:"Ustanova trećeg člana"},
    3:{datumMisljenja:"Datum mišljenja",mjesec:"Mjesec i godina na koricama",datumUsvajanja:"Datum prihvaćanja mišljenja"},
    4:{pocetakRada:"Datum početka rada"},5:{obrana:"Članovi povjerenstva za obranu i zvanja"}
  };
  const prose={zivotopis:"Životopis",doktorat:"Doktorski rad",citati:"Citiranost",nastava:"Obrazloženje nastave",ankete:"Obrazloženje anketa",misljenje2:"Mišljenje o znanstvenom radu",misljenje3:"Mišljenje o doprinosima",zakljucak:"Prijedlog zaključka"};
  const manual={radovi:"Radovi i bibliografski podaci",doprinosi:"Doprinosi i posebni kriteriji"};
  const paper={issn:"ISSN",isbn:"ISBN",izdavac:"Izdavač",broj_godina:"Broj i godina",stranice:"Stranice",jezik:"Jezik",vrsta_rada:"Kategorija rada",predmetna_kategorija:"Predmetna kategorija",dokaz:"Izvor i dokaz",obrazlozenje:"Obrazloženje kategorizacije",opis:"Opis rada",doprinos_polju:"Doprinos polju",doprinos_pristupnika:"Osobni doprinos radu",opsirno:"Dodatna analiza za opširno izvješće"};
  const keys=new Set([...Object.keys(prose),"postupak",...Object.keys(manual),...Object.values(fields).flatMap(Object.keys)]);
  const statuses={otvoreno:"Čeka se",za_potvrdu:"Za provjeru",dokumentirano:"Dokumentirano",nije_primjenjivo:"Nije primjenjivo"};
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const options=(xs,v)=>Object.entries(xs).map(([k,l])=>'<option value="'+k+'" '+(k===v?'selected':'')+'>'+e(l)+'</option>').join("");
  let id="1",api;
  function rows(p){
    return labels.map((naziv,i)=>{
      const key=String(i+1);
      return p.odbor?.stavke?.find(r=>r.id===key) || {id:key,naziv,tekst:"",stanje:"otvoreno",dokazi:[]};
    });
  }
  function ensure(p){
    p.odbor=p.odbor||{};
    p.odbor.stavke=rows(p);
    return p.odbor;
  }
  function target(p,k){return ensure(p).stavke.find(r=>r.id===k);}
  function validate(p) {
    if(!p||p.odbor==null) return [];
    const o=p.odbor,ids=new Set();
    if(typeof o!=="object" || Array.isArray(o) || [...keys].some(k=>o[k]!=null && typeof o[k]!=="string")) return ["Provjerite tekst izvješća."];
    if(o.stavke==null) return [];
    if(!Array.isArray(o.stavke) || o.stavke.length>16 || o.stavke.some(s=>{
      if(!s || typeof s.id!=="string" || !/^([1-9]|1[0-6])$/.test(s.id) || ids.has(s.id)) return true;
      ids.add(s.id);
      return typeof s.tekst!=="string" || typeof s.naziv!=="string" || !Object.hasOwn(statuses,s.stanje) || !Array.isArray(s.dokazi) ||
        s.dokazi.some(f=>!f || typeof f.naziv!=="string" || !/^[a-f0-9]{64}$/.test(f.sha256) || !/^[\w-]{1,100}$/.test(f.prilog) || !f.id);
    })) return ["Provjerite stavke i nazive priloženih isprava."];
    return [];
  }
  function textFields(obj,values,attr,big){
    return Object.entries(obj).map(([k,l])=>{
      const a=attr+'="'+k+'"',v=e(values?.[k]);
      const html='<label class="polje">'+l+(big?'<textarea rows="4" maxlength="16000" '+a+'>'+v+'</textarea>':'<input maxlength="500" '+a+' value="'+v+'">')+'</label>';
      return big && (attr==="data-odbor" || attr==="data-analiza") ? Z.uputnice.polje(api.get(),l,html,values?.[k]):html;
    }).join("");
  }
  function details(r){
    return Z.obrazacRada.prikaz(r,paper);
  }
  // Tablice se lijepe iz uredskih programa. Ne mijenjaju tvrdnje ni norme za bodovanje.
  const formats={
    8:{title:"Citiranost",cols:["Baza","Citati","h-indeks"],keys:["baza","citati","h_indeks"],numeric:[2]},
    11:{title:"Nastavno opterećenje",cols:["Ustanova","Godina","Kolegij","Norma-sati","Radni sati","Studij"],keys:["ustanova","godina","kolegij","norma_sati","radni_sati","studij"],numeric:[3,4]},
    12:{title:"Rezultati anketa",cols:["Ustanova","Semestar","Kolegij","Oblik","Studij","Ocjena","Odgovori","Odaziv (%)"],keys:["ustanova","semestar","kolegij","oblik","studij","ocjena","odgovora","odaziv"],numeric:[5,6,7]}
  };
  // Iste retke uređujemo uz unos i u nacrtu. Izmjena jednog polja čuva privitke i ostale podatke retka.
  const manualGroups={
    citiranost:formats[8],nastava:formats[11],anketa:formats[12],
    mentorstva:{title:"Mentorstva i komentorstva",cols:["Student","Naslov rada","Vrsta rada","Obrana","Ustanova","Uloga"],
      keys:["student","naslov","vrsta","datum","ustanova","uloga"],numeric:[]}
  };
  function manualRows(p,type){
    const data=type==="nastava"||type==="anketa"?p.opci_uvjeti?.[type]?.redovi:p[type];
    return Array.isArray(data)?data:[];
  }
  function manualReview(p,types){
    const groups=[];
    function add(type,label,rows,renderRow){
      if(rows.length && (!types || types.includes(type)))groups.push('<details class="rl-detalji" data-rucno="'+type+'"><summary>'+label+' ('+rows.length+')</summary>'+
      '<div class="stupac g16">'+rows.map((r,i)=>r&&typeof r==="object"?renderRow(r,i):"").join("")+'</div></details>');
    }
    const proseFields={opis:paper.opis,doprinos_pristupnika:paper.doprinos_pristupnika,dokaz:paper.dokaz};
    add("radovi","Radovi i doprinosi autora",p.radovi.filter(r=>r?.izvan_vrednovanja!==true),(r,i)=>
      '<details class="rl-detalji" data-rad="'+e(r.oznaka)+'"><summary>'+e([r.oznaka||i+1,r.naslov||r.kratki_naslov].filter(Boolean).join(" · "))+
      '</summary><p class="tekst">'+e([r.autori?.join(", "),r.izdanje||r.casopis].filter(Boolean).join(" · "))+'</p>'+
      Z.tekstRadaUI.prikaz(r,Z.tekstRada.kontekst(p))+
      Z.obrazacRada.credit(r)+
      '<div class="dva">'+textFields(proseFields,r.prikaz,"data-prikaz",true)+'</div></details>');
    for(const [type,fmt] of Object.entries(manualGroups)){
      add(type,fmt.title,manualRows(p,type),(row,i)=>
        '<div class="dva" data-red="'+i+'">'+fmt.keys.map((key,j)=>{
          const value=row[key]??"",attr=' data-kljuc="'+key+'"';
          const control=key==="uloga"?'<select'+attr+'>'+options({"":"Odaberite ulogu",mentor:"Mentor",komentor:"Komentor"},value)+'</select>':
            key==="datum"?Z.datum.polje(attr.trim(),value):'<input'+attr+(fmt.numeric.includes(j)?' inputmode="decimal"':"")+' value="'+e(value)+'">';
          return '<label class="polje">'+(i+1)+'. '+fmt.cols[j]+control+'</label>';
        }).join("")+'</div>');
    }
    if(!groups.length)return "";
    return '<div id="rl-rucni" class="stupac g8">'+
      (types?'<h2>Uneseni podaci</h2>':'<h3>Provjerite podatke za izvješće</h3>')+
      '<p class="tekst">Otvorite skupinu i usporedite zapise s ispravama. Polja bez potvrđenih podataka ostavite prazna.</p>'+
      groups.join("")+'<p class="tekst" role="status" id="rl-rucni-poruka"></p></div>';
  }
  function biljeske(p,screen){
    const labels=screen==="doprinosi"?{doprinosi:manual.doprinosi}:
      {nastava:prose.nastava,ankete:prose.ankete,doktorat:prose.doktorat};
    const fields=Object.fromEntries(Object.entries(labels).filter(([key])=>p.odbor?.[key]));
    if(!Object.keys(fields).length)return "";
    return '<details class="po-pomoc"><summary>Moje bilješke</summary><div class="stupac g12">'+
      '<p class="tekst16">Bilješke se čuvaju odvojeno od obračuna. Za provjeru uvjeta ispunite odgovarajuće stavke u nastavku.</p>'+
      textFields(fields,p.odbor,"data-odbor",true)+'<p class="tekst" role="status" id="rl-unos-poruka"></p></div></details>';
  }
  function rucniUnos(p,screen){
    const contributions=screen==="doprinosi";
    const title=contributions?"Doprinosi":"Nastava i opći uvjeti";
    const intro=contributions?"Navedite mentorstva, recenzije, projekte i druge aktivnosti. Uz svaku upišite razdoblje, svoju ulogu i izvor podataka.":
      "Prođite stavke redom ili odaberite temu. Unesite podatke koje imate.";
    const izbor=document.getElementById("opci-odabir")?.value||"nastava";
    function section(key,label,uploadLabel,condition=key){
      const item=p.opci_uvjeti[condition];
      return '<section class="stupac g12" data-uvjet="'+condition+'" data-opci-odjeljak="'+condition+'"'+(izbor===condition?'':' hidden')+'>'+
        textFields({[key]:label},p.odbor,"data-odbor",true)+
        Z.dokazKriterija.prikaz(item,condition,"opci")+
        api.list(Z.dokazKriterija.ostali(item?.dokazi||[]),"opci",condition)+
        '<div class="gumbi">'+api.upload("opci",condition,uploadLabel)+'</div>'+api.note("opci",condition)+
        (condition==="nastava"?Z.nastava.prikaz(p,false):"")+'</section>';
    }
    return '<header class="stupac g12"><h1 id="naslov" tabindex="-1">'+title+'</h1><p class="uvod">'+intro+'</p></header>'+
      '<div class="stupac g24" id="rl-unos">'+
      (contributions?textFields({doprinosi:manual.doprinosi},p.odbor,"data-odbor",true):
        '<div class="stupac g16 opci-unos"><label class="polje"><span role="status"></span><select id="opci-odabir" aria-label="Skoči na drugu stavku" autocomplete="off">'+
        options({nastava:"Održana nastava",anketa:"Rezultati studentskih anketa",doktorat:"Doktorat"},izbor)+'</select></label>'+
        section("nastava","Održana nastava","Priloži potvrdu o nastavi")+
        section("ankete","Rezultati studentskih anketa","Priloži rezultate anketa","anketa")+
        section("doktorat",prose.doktorat,"Priloži potvrdu o doktoratu")+'</div>')+
      '<p class="tekst" role="status" id="rl-unos-poruka">Unosi se spremaju pri izlasku iz polja. Uvjete i bodove provjerite zasebno.</p></div>'+
      manualReview(p,contributions?["mentorstva"]:["nastava","anketa"]);
  }
  function editManual(p,el){
    const type=el.closest("[data-rucno]")?.dataset.rucno,key=el.dataset.kljuc;
    if(!api.free()||!Object.hasOwn(manualGroups,type))return;
    const fmt=manualGroups[type],col=fmt.keys.indexOf(key),index=Number(el.closest("[data-red]")?.dataset.red);
    const row=manualRows(p,type)[index],msg=document.getElementById("rl-rucni-poruka");
    if(col<0||!row)return;
    let value=el.value.trim();
    if(fmt.numeric.includes(col)){
      const integer=key==="h_indeks"||key==="odgovora";
      const number=Number(value.replace(",","."));
      const invalid=value&&(!/^\d+([.,]\d+)?$/.test(value)||!Number.isFinite(number)||(integer&&!Number.isSafeInteger(number)));
      if(invalid || key==="odaziv" && number>100){
        el.value=row[key]??"";
        msg.textContent=fmt.cols[col]+" · unesite "+(integer?"nenegativan cijeli broj.":"nenegativan broj.")+" Zadržana je prijašnja vrijednost.";
        return;
      }
      value=value?number:null;
    }
    row[key]=value;
    msg.textContent=api.save()?"":"Preglednik nije spremio izmjenu. Preuzmite ZIP prije zatvaranja stranice.";
  }
  function source(p){
    return (id==="8"?p.citiranost:p.opci_uvjeti[id==="11"?"nastava":"anketa"]?.redovi)||[];
  }
  function editor(p){
    const fmt=formats[id];
    if(!fmt)return "";
    const old=source(p);
    if(id==="11" && old.some(row=>Object.keys(row).some(k=>!fmt.keys.includes(k))))
      return '<p class="tekst16"><a href="#opci-nastava">Uredi kolegije i izvore u Nastavi</a> · '+old.length+' redaka za izvješće.</p>';
    const raw=old.map(row=>fmt.keys.map(k=>row[k]??"").join("\t")).join("\n");
    return '<details class="rl-detalji"><summary>'+fmt.title+' · tablica za izvješće ('+old.length+')</summary>'+
      '<div class="stupac g12"><p class="tekst">Kopirajte retke iz tablice bez zaglavlja. Stupce odvojite tabulatorom ili znakom ; i sačuvajte njihov redoslijed. Brojčano polje ostavite prazno ako podatak nedostaje. Tablica ne mijenja bodove.</p>'+
      '<label class="polje">'+e(fmt.cols.join(" · "))+'<textarea id="rl-redovi" rows="5" spellcheck="false">'+e(raw)+'</textarea></label>'+
      '<div class="gumbi"><button type="button" class="gumb" id="rl-spremi-retke">Spremi tablicu</button><button type="button" class="gumb mali" id="rl-odustani">Odbaci izmjene</button><span class="tekst" role="status" id="rl-stat"></span></div></div></details>';
  }
  function saveTable(btn){
    const p=api.get(),fmt=formats[id],old=source(p),msg=document.getElementById("rl-stat");
    if(!fmt)return;
    const input=document.getElementById("rl-redovi").value;
    try{
      const data=input.split(/\r?\n/).filter(l=>l.trim()).map((line,i)=>{
        const parts=line.split(line.includes("\t")?"\t":";").map(s=>s.trim());
        // Tablice iz starijih inačica nemaju završni stupac. Zadržavamo ga samo za isti kolegij.
        if(id!=="8" && parts.length===fmt.cols.length-1){
          const isti=old.filter(row=>fmt.keys.slice(0,id==="11"?3:5).every((k,j)=>String(row[k]??"")===parts[j]));
          parts.push(isti.length===1?String(isti[0][fmt.keys.at(-1)]??""):"");
        }
        if(parts.length!==fmt.cols.length||!parts[id==="8"?0:2]) throw Error("Redak "+(i+1)+" mora imati "+fmt.cols.length+" stupaca i naziv.");
        return Object.fromEntries(fmt.keys.map((key,j)=>{
          let value=parts[j];
          if(fmt.numeric.includes(j)){
            if(value&&!/^\d+(?:[,.]\d+)?$/.test(value))throw Error("Provjerite broj u stupcu „"+fmt.cols[j]+"“, redak "+(i+1)+".");
            value=value?Number(value.replace(",",".")):null;
            if(value!=null && (!Number.isFinite(value)||key==="odaziv"&&value>100||["odgovora","h_indeks"].includes(key)&&!Number.isSafeInteger(value)))
              throw Error("Provjerite vrijednost u stupcu „"+fmt.cols[j]+"“, redak "+(i+1)+".");
          }
          return [key,value];
        }));
      });
      if(old.some(row=>Object.keys(row).some(k=>!fmt.keys.includes(k))))throw Error("Retci sadrže dodatne podatke. Sačuvani su bez izmjene.");
      if(old.length && !confirm("Zamijeniti postojeću tablicu? Novih redaka ima "+data.length+"."))return;
      if(id==="8")p.citiranost=data;
      else p.opci_uvjeti[id==="11"?"nastava":"anketa"].redovi=data;
      api.save();
      api.refresh();
      document.getElementById("rl-redovi").defaultValue=input;
      btn.closest("details").querySelector("summary").textContent=fmt.title+" · tablica za izvješće ("+data.length+")";
      msg.textContent="Redaka u nacrtu "+data.length+".";
    }catch(error){msg.textContent=error.message;}
  }
  const analyses={znanost:"Znanstvena djelatnost",nastava:"Nastava",doprinosi:"Posebni doprinosi",zakljucak:"Obrazloženje prijedloga"};
  function entries(p){
    return [...Object.entries(p.opci_uvjeti||{}).map(([k,x])=>[k,x]),...(p.doprinosi||[]).map(x=>[[x.oznaka,x.naziv,x.rezim].filter(Boolean).join(" · "),x]),...(p.horizontalni||[]).map(x=>[x.oznaka,x])].filter(x=>x[1]&&typeof x[1]==="object");
  }
  function proofs(p){
    return [...entries(p), ...p.radovi.filter(r=>r.izvan_vrednovanja!==true).map(r=>[r.oznaka,r]), ...(p.mentorstva||[]).map(m=>["Mentorstvo",m]),
      ["Prethodni izbor",p.raniji_bodovi], ...(p.citiranost||[]).map(r=>[r.baza,r])].flatMap(([k,r])=>
        (r?.dokazi||[]).map(d=>[k,d]));
  }
  function extended(p,s){
    if(p.odbor?.opsirno===false || (!p.odbor?.opsirno && !p.postupak?.odabrani_put))return "";
    const rows=entries(p),files=proofs(p),prior=p.raniji_radovi||[];
    return '<details class="rl-detalji"><summary>Obrazloženja za opširno izvješće</summary><div class="stupac g16">'+
      '<p class="tekst">Unesite provjerene odlomke koje želite uvrstiti u izvješće. Bilješke za pripremu držite na radnom listu.</p>'+
      Z.uputnice.polje(p,s.naziv+' · obrazloženje stavke','<label class="polje">'+e(s.naziv)+' · obrazloženje stavke<textarea id="rl-razrada" rows="5" maxlength="40000">'+e(s.obrazlozenje)+'</textarea></label>',s.obrazlozenje)+
      s.dokazi.map((d,i)=>'<label class="polje">Opis isprave · '+e(d.naziv)+'<textarea data-opis-dokaza="'+i+'" rows="3" maxlength="8000">'+e(d.opis)+'</textarea></label>').join("")+
      '<h3>Analize po poglavljima</h3>'+textFields(analyses,p.odbor?.analize,"data-analiza",true)+
      (files.length?'<details class="rl-detalji"><summary>Opisi dokaza uz radove i kriterije</summary>'+files.map(([k,d],i)=>
        '<label class="polje">'+e(k)+' · '+e(d.naziv)+'<textarea data-opis-priloga="'+i+'" rows="3" maxlength="8000">'+e(d.opis)+'</textarea></label>').join("")+'</details>':"")+
      (prior.length?'<details class="rl-detalji"><summary>Osvrt na ranije radove</summary>'+prior.map((d,i)=>
        '<label class="polje">'+e(d.oznaka)+' · '+e(d.naslov)+'<textarea data-ranije="'+i+'" rows="3" maxlength="8000">'+e(d.obrazlozenje)+'</textarea></label>').join("")+'</details>':"")+
      '<details class="rl-detalji"><summary>Obrazloženja pojedinih kriterija</summary>'+
      rows.map(([l,x],i)=>'<label class="polje">'+e(String(l||"Kriterij").replace(/_/g," "))+'<textarea data-razrada="'+i+'" rows="4" maxlength="16000">'+e(x.obrazlozenje)+'</textarea></label>').join("")+'</details></div></details>';
  }
  function render(p,free) {
    const all=rows(p),s=all.find(r=>r.id===id),c=p.odbor||{},count=all.reduce((a,r)=>a+r.dokazi.length,0);
    return '<section class="stupac g16" id="radni-list"><div class="stupac g8"><h2>Isprave i dopune</h2>'+
      '<p class="tekst16">Odaberite stavku i učitajte isprave. Popis radova iz CroRIS-a priložite pod 13, a pojedinačne radove pod 16. Zatim odaberite <b>Pregledaj sve isprave</b> i provjerite prijedloge.</p>'+
      '<p class="tekst">Za prijenos teksta upotrijebite PDF, DOCX ili TXT. Za slike i skenirane stranice odaberite OCR pa provjerite prijepis. Najviše 64 MiB po datoteci.</p>'+
      '<p class="sitno">Isprave se obrađuju u pregledniku. Ovdje priloženo datoteka '+count+' · '+all.filter(r=>r.stanje==="dokumentirano").length+' dokumentiranih stavki</p></div>'+
      '<div class="dva"><label class="polje">Stavka izvješća<select id="rl-odabir">'+options(Object.fromEntries(all.map(r=>[r.id,r.id+". "+r.naziv+" · "+statuses[r.stanje]+(r.dokazi.length?" ("+r.dokazi.length+")":"")])),id)+'</select></label>'+
      '<label class="polje">Stanje isprave<select id="rl-stanje">'+options(statuses,s.stanje)+'</select></label></div>'+
      '<div class="gumbi">'+api.upload("odbor",id,"Učitaj isprave")+'</div>'+api.note("odbor",id)+
      api.list(s.dokazi,"odbor",id)+
      Z.formulacijeUI.pregled(p,s)+
      (s.dokazi.length?'<div class="dva">'+s.dokazi.map(d=>'<label class="polje">Stanje na dan · '+e(d.naziv)+Z.datum.polje('data-presjek="'+e(d.prilog)+'"',d.presjek)+'</label>').join("")+'</div>':"")+
      (Z.odbor.provjeraDatuma(s,p)?'<p class="tekst16" role="status">'+e(Z.odbor.provjeraDatuma(s,p))+'</p>':"")+'<div id="rl-prijepis" class="stupac g12" aria-live="polite"></div>'+
      Z.analiza.render(Z.analiza.broj(p),free,p.pristupnik.ime)+
      '<p class="tekst"><a href="#izvjesce-izvoz">Idi na preuzimanje izvješća</a></p>'+
      (free?manualReview(p):editor(p))+
      (fields[id]?'<div class="dva">'+textFields(fields[id],c,"data-odbor",false)+'</div>':"")+
      (id==="4"?'<a href="#pocetak-zaposlenje">Uredi razdoblja rada, udjele i ugovoreni rok</a>':"")+
      '<label class="polje">Bilješka za radni list<textarea id="rl-biljeska" rows="3" maxlength="16000" placeholder="Što se još čeka ili što treba provjeriti?">'+e(s.tekst)+'</textarea></label>'+
      (free?'<div class="dva">'+textFields(manual,c,"data-odbor",true)+'</div>':'<p class="tekst">Bodove i uvjete provjerite zasebno u odjeljcima <a href="#radovi">Radovi</a>, <a href="#doprinosi">Doprinosi</a> i <a href="#opci">Nastava i opći uvjeti</a>. Učitavanje isprave samo po sebi ne mijenja bodove.</p>')+
      extended(p,s)+
      '<details class="rl-detalji"><summary>Životopis, obrazloženja i prijedlog zaključka</summary><div class="dva">'+textFields(prose,c,"data-odbor",true)+'</div></details></section>';
  }
  function paperRead(d,r){
    if(!/\.(pdf|docx|txt)$/i.test(d.naziv))return "";
    return '<button class="gumb mali" type="button" data-citaj-rad="'+e(d.prilog)+'" data-oznaka="'+e(r.oznaka)+'">Pročitaj rad</button>';
  }
  async function paperPreview(btn) {
    const box=document.getElementById("rl-rad"),p=api.get();
    const r=p.radovi.find(x=>x.oznaka===btn.dataset.oznaka);
    const d=r?.dokazi?.find(x=>x.prilog===btn.dataset.citajRad);
    if(!box||!d)return;
    btn.disabled=true;
    box.textContent="Čitam rad u pregledniku…";
    try{
      const text=await transcript(d);
      if(!box.isConnected||api.get()!==p)return;
      const doi=Z.uvoz.doi((text.match(/10\.\d{4,9}\/[^\s"'<>]+/i)||[""])[0].replace(/[.,;:]+$/,""));
      const a=text.split(/\b(?:abstract|sažetak)\b\s*[:.–-]?\s*/i);
      const excerpt=(a[1]||text).split(/\b(?:key\s*words|ključne riječi|introduction|uvod)\b/i)[0].trim().slice(0,6000);
      box.innerHTML='<div class="stupac g12"><p class="tekst">Provjerite prepoznate podatke iz prvih stranica. Rad može sadržavati više DOI oznaka.</p>'+
        (doi&&!r.doi?'<label class="polje">Pronađeni DOI<input id="rl-doi" value="'+e(doi)+'"></label><div><button class="gumb mali" type="button" id="rl-postavi-doi">Dodaj DOI</button></div>':"")+
        '<label class="polje">Uredite izvadak za sažetak<textarea rows="5" maxlength="6000">'+e(excerpt)+'</textarea></label>'+
        '<div class="gumbi"><button class="gumb mali" type="button" id="rl-sazetak">Dodaj u sažetak</button><button class="gumb mali" type="button" id="rl-kraj">Zatvori</button></div><p class="tekst" role="status"></p></div>';
      const msg=box.querySelector('[role="status"]');
      const set=(key,v)=>{
        r[key]=v;
        document.querySelector('#uredjivac [data-a="rad-polje"][data-k="'+key+'"]').value=v;
        Z.obrazacRada.osvjezi(document.querySelector("#uredjivac .or-obrazac"),r,paper);
        Z.tekstRadaUI.osvjezi(document.querySelector("#uredjivac [data-tr-rad]"),r);
        api.save();
      };
      box.querySelector("#rl-kraj").onclick=()=>box.replaceChildren();
      const add=box.querySelector("#rl-postavi-doi");
      if(add)add.onclick=()=>{
        const value=Z.uvoz.doi(box.querySelector("#rl-doi").value);
        if(!value){msg.textContent="Provjerite oznaku DOI.";return;}
        set("doi",value);add.disabled=true;
        msg.textContent="DOI je dodan. Podatke iz registra možete dohvatiti uz polje DOI.";
      };
      box.querySelector("#rl-sazetak").onclick=()=>{
        set("sazetak",[r.sazetak,box.querySelector("textarea").value.trim()].filter(Boolean).join("\n\n"));
        box.querySelector("#rl-sazetak").disabled=true;
        msg.textContent="Tekst je dodan sažetku.";
      };
    }catch(err){box.textContent="Prijepis nije dostupan. "+(err.message||"Unesite sažetak ručno.");}
    finally{btn.disabled=false;}
  }
  async function transcript(d,options) {
    const z=await D.dohvati(d.prilog);
    if(!z || (d.sha256 && await Z.citanje.sha(z.podaci)!==d.sha256)) throw Error("Ponovno priložite izvorni dokument.");
    const text=options?await Z.ocr.read(new Blob([z.podaci],{type:d.vrsta}),z.naziv,options):await Z.citanje.extract(new Blob([z.podaci]),z.naziv);
    if(!text) throw Error("Nema čitljivog teksta. Upišite opis ručno.");
    return text;
  }
  function readButton(d,cilj){
    if(cilj!=="odbor") return "";
    if(/\.(png|jpe?g|bmp|webp)$/i.test(d.naziv))return '<button type="button" class="gumb mali" data-citaj="'+e(d.prilog)+'" data-ocr="da">Pročitaj sliku (OCR)</button>';
    if(!/\.(pdf|docx|txt)$/i.test(d.naziv)) return "";
    return '<button type="button" class="gumb mali" data-citaj="'+e(d.prilog)+'">Pročitaj tekst</button>'+(/\.pdf$/i.test(d.naziv)?'<button type="button" class="gumb mali" data-citaj="'+e(d.prilog)+'" data-ocr="da">Čitaj i skenove (OCR)</button>':"");
  }
  async function preview(btn){
    const box=document.getElementById("rl-prijepis"),p=api.get(),k=id,s=target(p,k),d=s.dokazi.find(f=>f.prilog===btn.dataset.citaj);
    if(!d||!box) return;
    box.textContent="Čitam ispravu u pregledniku…";
    btn.disabled=true;
    try{
      const text=await transcript(d,btn.dataset.ocr?{maxPages:24,progress:s=>{box.textContent=s;}}:null);
      if(!box.isConnected || api.get()!==p || k!==id) return;
      const dest={...(p.odbor?.opsirno!==false?{razrada:"Obrazloženje stavke"}:{}),biljeska:"Bilješka za radni list",...prose,...(api.free()?manual:{})};
      const def=({5:"doktorat",8:"citati",11:"nastava",12:"ankete",16:"zivotopis"})[k]||"biljeska";
      const marks={};
      for(const field of ["klasa","urbroj"]){
        const m=text.match(new RegExp("\\b"+field+"\\s*[:.]?\\s*([0-9][0-9./–-]{2,65})","i"));
        if(m&&["1","2"].includes(k)) marks[field+(k==="1"?"Zahtjeva":"Senata")]=m[1];
      }
      box.innerHTML='<p class="tekst">Provjerite i skratite prijepis prije dodavanja. PDF se čita do '+(btn.dataset.ocr?24:12)+'. stranice. Prikaz je ograničen na 80 000 znakova.</p>'+
        Z.opciAnaliza.provjeraOiba(text).map(msg=>'<p class="pv-paznja" role="alert">'+e(msg)+'</p>').join("")+
        '<label class="polje">Prijepis<textarea id="rl-izvadak" rows="6"></textarea></label><div class="gumbi"><label class="polje">Dodaj u<select id="rl-cilj">'+options(dest,def)+'</select></label>'+
        '<button class="gumb" type="button" id="rl-prihvati">Dodaj tekst</button><button type="button" class="gumb" id="rl-zatvori">Zatvori</button></div>'+
        (Object.keys(marks).length?'<button class="gumb" type="button" id="rl-oznake">Popuni prazna polja · '+e(Object.values(marks).join(" · "))+'</button>':'')+
        '<p class="tekst" role="status"></p>';
      box.querySelector("textarea").value=text;
      const msg=box.querySelector('[role="status"]');
      box.querySelector("#rl-zatvori").onclick=()=>box.replaceChildren();
      box.querySelector("#rl-prihvati").onclick=()=>{
        const key=box.querySelector("select").value;
        const old=key==="biljeska"?s.tekst:key==="razrada"?s.obrazlozenje:p.odbor[key];
        const value=[old,box.querySelector("textarea").value.trim()].filter(Boolean).join("\n\n");
        if(value.length>16000){msg.textContent="Skratite tekst na ukupno 16 000 znakova.";return;}
        if(key==="biljeska") s.tekst=value; else if(key==="razrada")s.obrazlozenje=value; else p.odbor[key]=value;
        api.save();
        const el=document.querySelector(key==="biljeska"?"#rl-biljeska":key==="razrada"?"#rl-razrada":'[data-odbor="'+key+'"]');
        el.value=value;
        Z.uputnice.osvjezi(p,el);
        Z.uputnice.upozori(p);
        if(el.closest("details")) el.closest("details").open=true;
        box.textContent="Tekst je dodan u polje „"+dest[key]+"“. Provjerite ga prije izvoza.";
      };
      const markBtn=box.querySelector("#rl-oznake");
      if(markBtn) markBtn.onclick=()=>{
        for(const [key,value] of Object.entries(marks)) if(!p.odbor[key]){
          p.odbor[key]=value; document.querySelector('[data-odbor="'+key+'"]').value=value;
        }
        api.save(); markBtn.disabled=true; msg.textContent="Provjerite oznake u obrascu.";
      };
    }catch(err){box.textContent="Prijepis nije dostupan. "+(err.message||"Možete unijeti opis ručno.");}
    finally{btn.disabled=false;}
  }
  function bind(a){
    api=a;
    Z.uputnice.povezi(api);
    Z.obrazacRada.povezi(api,paper);
    document.addEventListener("change",ev=>{
      const el=ev.target, p=api.get(),key=el.dataset.odbor,detail=el.dataset.prikaz;
      if(el.dataset.kljuc && el.closest("#rl-rucni")){editManual(p,el);return;}
      if(el.id==="rl-odabir"){id=el.value;api.draw();return;}
      if(el.dataset.presjek) {
        const s=target(p,id),d=s.dokazi.find(x=>x.prilog===el.dataset.presjek);
        if(!d)return;
        d.presjek=el.value;
        if(s.stanje==="dokumentirano") s.stanje="za_potvrdu";
        api.save();api.draw();return;
      }
      if(el.id==="rl-stanje"){
        const s=target(p,id);
        s.stanje=el.value;
        if(id==="13" && Z.odbor.provjeraDatuma(s,p) && !s.dokazi.some(d=>d.presjek && d.presjek===p.postupak.datum_pokretanja) && el.value==="dokumentirano")
          s.stanje="za_potvrdu";
        api.save();api.draw();return;
      }
      if(el.id==="rl-razrada")target(p,id).obrazlozenje=el.value.trim();
      else if(el.dataset.analiza && Object.hasOwn(analyses,el.dataset.analiza)){
        const c=ensure(p);
        c.analize={...c.analize,[el.dataset.analiza]:el.value.trim()};
      }
      else if(el.dataset.opisPriloga!=null)proofs(p)[+el.dataset.opisPriloga][1].opis=el.value.trim();
      else if(el.dataset.ranije!=null)p.raniji_radovi[+el.dataset.ranije].obrazlozenje=el.value.trim();
      else if(el.dataset.razrada!=null)entries(p)[+el.dataset.razrada][1].obrazlozenje=el.value.trim();
      else if(el.dataset.opisDokaza!=null)target(p,id).dokazi[+el.dataset.opisDokaza].opis=el.value.trim();
      else if(el.id==="rl-biljeska") target(p,id).tekst=el.value.trim();
      else if(keys.has(key)) ensure(p)[key]=el.value.trim();
      else if(detail&&Object.hasOwn(paper,detail)){
        const r=p.radovi.find(x=>x.oznaka===el.closest("[data-rad]").dataset.rad);
        if(!r)return;
        r.prikaz={...r.prikaz,[detail]:el.value.trim()};
        Z.obrazacRada.osvjezi(el.closest(".or-obrazac"),r,paper);
        Z.tekstRadaUI.osvjezi(el.closest("#uredjivac,[data-rad]:not(.or-obrazac)")?.querySelector("[data-tr-rad]"),r);
      }else return;
      const saved=api.save();
      if(key || el.dataset.analiza || el.id==="rl-razrada"){
        Z.uputnice.osvjezi(p,el);
        Z.uputnice.upozori(p);
      }
      if(key==="pocetakRada")api.refresh();
      const message=document.getElementById("rl-unos-poruka");
      if(message)message.textContent=saved?"Spremljeno u pregledniku. Uvjete i bodove provjerite zasebno.":
        "Preglednik nije spremio izmjenu. Preuzmite ZIP prije zatvaranja stranice.";
    });
    document.addEventListener("click",ev=>{
      if(ev.target.id==="rl-spremi-retke")saveTable(ev.target);
      if(ev.target.id==="rl-odustani"){
        const polje=document.getElementById("rl-redovi");
        polje.value=polje.defaultValue;
        document.getElementById("rl-stat").textContent="Prikazana je spremljena tablica.";
      }
      if(ev.target.matches("#rl-spremi-retke,#rl-odustani"))Z.sljedeci.uskoro();
      const btn=ev.target.closest("[data-citaj]");
      if(btn) preview(btn);
      const paperBtn=ev.target.closest("[data-citaj-rad]");
      if(paperBtn) paperPreview(paperBtn);
    });
  }
  function select(k){if(/^([1-9]|1[0-6])$/.test(k))id=k;}
  Z.list={select,render,rucniUnos,biljeske,validate,bind,details,target,readButton,paperRead,ensure};
})(window.ZVANJE);
