/* Čitanje i prijedlozi ostaju u pregledniku. Trajan je samo nacrt koji korisnik spremi. */
(function(Z){
  "use strict";
  const F=Z.formulacije, I=Z.izvornik, privremeno=new WeakMap();
  const e=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const spremljen=d=>F.valjan(d.nacrt_izvora)?d.nacrt_izvora:null;
  const mjesto=d=>I.pripada(spremljen(d)?.mjesto,d)?d.nacrt_izvora.mjesto:null;
  const oznaka=d=>spremljen(d)?.uvrsti && (d.nacrt_izvora.mjesto===undefined || mjesto(d))?"U izvješću":spremljen(d)?"Spremljen nacrt":"Prijedlog za izvješće";
  const natpis=m=>"Prikaži u izvorniku"+(m?" · "+I.oznaka(m):"");
  let app, red=Promise.resolve();
  function gumb(d){
    if(!d?.id || !d.prilog || d.potvrda) return "";
    return '<button type="button" class="gumb mali fi-gumb" data-formulacija="'+e(d.id)+'" title="Uredi formulaciju i tumačenje · '+e(d.naziv)+'">'+oznaka(d)+'</button>'+
      '<button type="button" class="gumb mali fi-gumb" data-fi-izvor="'+e(d.id)+'"'+(mjesto(d)?"":" hidden")+'>'+natpis(mjesto(d))+'</button>';
  }
  function pregled(p,slot){
    const izvori=F.izvori(p);
    return '<details id="fi-pregled" class="rl-detalji"><summary>Formulacije i tumačenja · '+izvori.length+'</summary>'+
      '<div class="stupac g12"><p class="tekst">Za svaku ispravu i izvadak možete urediti prijedlog i označiti ga za izvješće. Čitanje i pisanje prijedloga odvijaju se u pregledniku. Bodovi i potvrde ostaju isti.</p>'+
      '<details class="fi-novi"><summary>Zalijepi novi izvadak</summary><div class="stupac g8">'+
      '<label class="polje">Naziv izvora<input id="fi-ime" maxlength="100" placeholder="Npr. Potvrda o sudjelovanju"></label>'+
      '<label class="polje">Izvadak za stavku '+e(slot.id)+' · '+e(slot.naziv)+'<textarea id="fi-tekst" rows="4" maxlength="12000"></textarea></label>'+
      '<div class="gumbi"><button type="button" class="gumb" data-fi-novi="'+e(slot.id)+'">Spremi izvadak i prikaži prijedlog</button></div>'+
      '<p class="tekst" role="status"></p></div></details>'+
      (izvori.length?'<ul class="fi-popis">'+izvori.map(({d,naziv})=>'<li><div><span class="sitno">'+e(naziv)+'</span><b>'+e(d.naziv)+'</b>'+
        '<p class="tekst" data-fi-kratko="'+e(d.id)+'">'+e(Z.uputnice.tekst(p,spremljen(d)?.formulacija))+'</p></div>'+gumb(d)+'</li>').join("")+'</ul>':
        '<p class="tekst">Ovdje ćete pronaći izvore iz svih dijelova predmeta.</p>')+'</div></details>';
  }
  function prijedlog(t,r,p) {
    try{return F.predlozi(t,r,p);}
    catch{return {izvadak:t.slice(0,12000),formulacija:"",tumacenje:""};}
  }
  // U pregledu kriterija ne mijenjamo ni doslovni izvadak ni autorov opis.
  function uzDokaz(t,k,p){
    const n=prijedlog(t,k?.kljuc?{kljuc:k.kljuc}:{kriterij:k},p);
    return !n.formulacija?"":'<details class="fi-uz"><summary>Prijedlog za izvješće</summary>'+
      '<p>'+e(n.formulacija)+'</p><p><b>Tumačenje</b> · '+e(n.tumacenje)+'</p>'+
      '<p class="sitno">Nakon spremanja otvorite prijedlog uz izvor za uređivanje i uvrštavanje u izvješće.</p></details>';
  }
  async function procitaj(r,p,ocr=false,napredak=()=>{}){
    const {d,potvrda}=r, poruke=[];
    let t="",dostupan=false;
    const stranice=[];
    try{
      const data=await Z.datoteke.dohvati(d.prilog);
      if(!data || (d.sha256 && await Z.citanje.sha(data.podaci)!==d.sha256))
        throw Error("Izvornik nije dostupan. Vratite ga iz ZIP arhive.");
      dostupan=true;
      const blob=new Blob([data.podaci],{type:d.vrsta});
      if(!ocr && potvrda?.isjecak) t=potvrda.isjecak;
      else {
        const ime=data.naziv;
        if(ocr){
          t=await Z.ocr.read(blob,ime,{maxPages:24,progress:napredak,onPage:s=>stranice.push(s)});
          poruke.push("OCR · provjerite prijepis prema izvorniku.");
        } else if(/\.(pdf|docx|txt|xml)$/i.test(ime)) t=await Z.citanje.extract(blob,ime);
        if(t && d.izvor_dokaza) {
          const izvor={tekst:t,sha256:d.sha256,file:{name:ime}};
          Z.dokazKriterija.obnoviIzvor(izvor,d);
          t=izvor.tekst;
        }
      }
      if(!t) poruke.push("Nema čitljivog teksta. Zalijepite izvadak ili prepišite bitni dio.");
      if(t?.length>12000) poruke.push("Za prijedlog je izdvojen dio teksta. Provjerite odabir u prijepisu.");
      if(/\.pdf$/i.test(data.naziv) && !potvrda) poruke.push("Pregled do "+(ocr?24:12)+". stranice.");
    }catch(err){
      poruke.push(dostupan?"Tekst nije pročitan. Upišite izvadak iz izvornika.":"Izvornik nije dostupan ili se razlikuje. Vratite ZIP s prilozima.");
    }
    const tekst=String(t||"").slice(0,80000).trim();
    return {tekst,dostupan,poruka:poruke.join(" "),n:prijedlog(tekst,r,p),stranice};
  }
  function pripremi(p,prilozi,procitano=[]){
    const novi=new Set(prilozi);
    for(const r of F.izvori(p)){
      const d=r.d;
      if(!novi.has(d) || privremeno.has(d) || spremljen(d)) continue;
      const z=procitano.find(x=>x.sha256===d.sha256);
      if(z?.preskocen) continue;
      const tekst=z?.tekst?.slice(0,80000).trim(), ocr=z?.ocr;
      // U redu čitamo samo tekst. Za OCR skena potreban je poseban odabir.
      red=red.then(()=>{
        if(app.get()!==p) return null;
        if(tekst) return {tekst,dostupan:true,poruka:ocr?"OCR · provjerite prijepis prema izvorniku.":"",n:prijedlog(tekst,r,p)};
        return procitaj(r,p);
      }).catch(()=>null);
      privremeno.set(d,red);
      red.then(x=>{
        if(!x || app.get()!==p){privremeno.delete(d);return;}
        if(!spremljen(d)) osvjezi(d,x.n.formulacija||"Otvorite izvor i provjerite prijepis.");
      });
    }
  }
  function osvjezi(d,tekst){
    document.querySelectorAll("[data-fi-kratko]").forEach(el=>{
      if(el.dataset.fiKratko===d.id) el.textContent=Z.uputnice.tekst(app.get(),tekst);
    });
    document.querySelectorAll("[data-formulacija]").forEach(el=>{
      if(el.dataset.formulacija===d.id) el.textContent=oznaka(d);
    });
    document.querySelectorAll("[data-fi-izvor]").forEach(el=>{
      if(el.dataset.fiIzvor!==d.id)return;
      el.hidden=!mjesto(d);
      el.textContent=natpis(mjesto(d));
    });
  }
  function prikaziSve(){
    const p=app.get(), izvori=F.izvori(p);
    pripremi(p,izvori.map(r=>r.d));
    for(const {d} of izvori) if(!spremljen(d)) privremeno.get(d)?.then(x=>{
      if(x && app.get()===p && !spremljen(d)) osvjezi(d,x.n.formulacija||"Otvorite izvor i provjerite prijepis.");
    });
  }
  const skica=()=>'<details id="fi-ai"><summary>Pripremi novi prijedlog uz AI</summary><div class="stupac g8">'+
    '<p class="tekst">Pregledajte izvadak za slanje i uklonite povjerljive podatke. Odabirete što šaljete za ovaj prijedlog.</p>'+
    '<label class="polje">Polje za slanje<input id="fi-polje" maxlength="120"></label>'+
    '<label class="polje">Izvadak za slanje<textarea id="fi-slanje" maxlength="12000" rows="4"></textarea></label>'+
    '<label class="kvacica"><input id="fi-privola" type="checkbox">Dopuštam da se prikazano polje i izvadak za ovaj nacrt isprave pošalju servisu OpenAI preko poslužitelja aplikacije.</label>'+
    '<div class="gumbi"><button type="button" class="gumb" id="fi-posalji" disabled>Pošalji i izradi prijedlog</button></div>'+
    '<p id="fi-odgovor" class="tekst" role="status"></p><div id="fi-rezultat" hidden><h3>Uporišta u izvatku</h3>'+
    '<ul></ul><p class="tekst"></p><p class="tekst"></p><button id="fi-preuzmi" class="gumb" type="button">Preuzmi u uređivač</button></div></div></details>';
  // Prilikom svakog pregleda ponovno provjeri datoteku u spremištu.
  // Na skenu označi samo prijepis jer OCR ne vraća koordinate riječi.
  async function pogledaj(d,{veza,ulomak,stranice=[],odaberi}){
    if(document.getElementById("fi-pogled"))return;
    const dialog=document.createElement("dialog");
    dialog.id="fi-pogled";
    dialog.setAttribute("aria-labelledby","fp-naslov");
    dialog.innerHTML='<header><div><p class="oznaka">Izvornik</p><h2 id="fp-naslov">'+e(d.naziv)+'</h2></div>'+
      '<button class="gumb mali" type="button" id="fp-zatvori" autofocus>Zatvori</button></header>'+
      '<div class="fi-sadrzaj stupac g12"><label class="polje" hidden>Odaberite mjesto u izvorniku<select id="fp-nalazi"></select></label>'+
      '<p id="fp-stanje" class="tekst" role="status">Provjeravam izvornik…</p>'+
      '<div id="fp-mjesto" class="stupac g8" hidden><p id="fp-citat" class="tekst"></p>'+
      '<div class="gumbi"><button type="button" class="gumb mali" id="fp-zum" hidden>Povećaj prikaz</button></div>'+
      '<div id="fp-slika" tabindex="0" role="region" aria-label="Stranica izvornika"></div></div>'+
      '<div id="fp-izbor" class="stupac g8" hidden><p class="sitno">Spremanjem nacrta čuvate odlomak i dio okolnog teksta u predmetu i arhivi. U Word se uz izvor dodaje samo broj stranice ako postoji.</p>'+
      '<div class="gumbi"><button type="button" class="gumb puni" id="fp-povezi">Poveži s nacrtom</button></div></div></div>';
    const el=k=>dialog.querySelector("#fp-"+k);
    const stanje=el("stanje"), izbor=el("izbor"), nalazi=el("nalazi"), slika=el("slika");
    el("zatvori").onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
    try {
      const data=await Z.datoteke.dohvati(d.prilog);
      if(!data || !d.sha256 || await Z.citanje.sha(data.podaci)!==d.sha256){
        stanje.textContent="Izvornik nedostaje ili se razlikuje. Vratite ZIP s izvornim prilogom.";
        return;
      }
      if(!dialog.open)return;
      const ime=d.naziv||data.naziv, blob=new Blob([data.podaci],{type:d.vrsta});
      const pdf=/\.pdf$/i.test(ime) || d.vrsta==="application/pdf";
      const sken=/^image\//.test(d.vrsta);
      let tekst="";
      if(!pdf&&!sken) tekst=(await Z.citanje.extract(blob,ime)).slice(0,80000);
      let zadnji=0;
      async function prikazi(m){
        const redni=++zadnji;
        izbor.hidden=el("mjesto").hidden=true;
        slika.replaceChildren();
        if(!m){
          stanje.textContent="Odlomak se ponavlja. Usporedite mjesta i odaberite jedno.";
          return;
        }
        stanje.textContent="Otvaram izvor…";
        const citat=el("citat"), oznaceno=document.createElement("mark");
        oznaceno.textContent=m.citat;
        citat.replaceChildren(m.prije,oznaceno,m.poslije);
        let odgovara=false, tocka;
        try {
          if(pdf && m.stranica){
            const canvas=document.createElement("canvas");
            canvas.setAttribute("aria-label","Izvornik · "+I.oznaka(m));
            tocka=await Z.citanje.prikaziPdf(blob,canvas,m,d.sha256);
            odgovara=!!tocka;
            if(redni!==zadnji || !dialog.open)return;
            slika.append(canvas);
          } else if(sken && m.ocr && m.stranica===1){
            const image=await createImageBitmap(blob);
            try{
              if(redni!==zadnji || !dialog.open)return;
              const canvas=document.createElement("canvas");
              const scale=Math.min(1,1800/Math.max(image.width,image.height));
              canvas.width=Math.ceil(image.width*scale);
              canvas.height=Math.ceil(image.height*scale);
              canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
              canvas.setAttribute("aria-label","Sken izvornika");
              slika.append(canvas);
              odgovara=true;
            }finally{image.close();}
          } else if(!m.stranica && !pdf && !sken) {
            odgovara=I.provjeri(tekst,m,d.sha256)!==null;
          }
        }catch{
          if(redni===zadnji)stanje.textContent="Ne mogu prikazati izvornik. Otvorite priloženu datoteku i provjerite odlomak.";
          return;
        }
        el("mjesto").hidden=false;
        const zum=el("zum");
        slika.hidden=zum.hidden=!slika.childElementCount;
        function uvecaj(veliko){
          slika.classList.toggle("fp-veliko",veliko);
          zum.textContent=veliko?"Prilagodi širini":"Povećaj prikaz";
          slika.scrollTop=(tocka?.y||0)*slika.scrollHeight-slika.clientHeight/3;
          slika.scrollLeft=(tocka?.x||0)*slika.scrollWidth-slika.clientWidth/5;
        }
        zum.onclick=()=>uvecaj(!slika.classList.contains("fp-veliko"));
        uvecaj(false);
        if(!odgovara){
          stanje.textContent="Spremljeni navod više nije jednoznačno pronađen. Provjerite izvornik i odaberite novi odlomak.";
          return;
        }
        stanje.textContent=m.ocr?I.oznaka(m)+" · Usporedite označeni prijepis sa slikom. OCR može pogriješiti.":
          pdf?I.oznaka(m)+" · Provjerite označeni tekst na stranici.": "Označeni odlomak u prijepisu izvornika";
        if(odaberi){
          izbor.hidden=false;
          el("povezi").onclick=()=>{odaberi(m);dialog.close();};
        }
      }
      if(veza) return await prikazi(veza);
      if(pdf && !stranice.length) await Z.citanje.readPdf(blob,{maxPages:24,onPage:s=>stranice.push(s)});
      if(!pdf&&!sken) stranice=[{stranica:null,tekst}];
      if(!dialog.open)return;
      const svi=I.pronadji(stranice,ulomak,d.sha256);
      if(!svi.length){
        stanje.textContent="Odlomak nije pronađen. Označite doslovni dio izvatka s jedne stranice."+
          (pdf?" Pretraga obuhvaća do 24 stranice i 80 000 znakova.":"")+
          (pdf||sken?" Za sken najprije odaberite „Pročitaj sken (OCR)” u uređivaču.":"");
      }else if(svi.length>I.granica){
        stanje.textContent="Previše podudaranja. Označite dulji odlomak.";
      }else if(svi.length===1)await prikazi(svi[0]);
      else {
        nalazi.parentElement.hidden=false;
        nalazi.add(new Option("Odaberite mjesto…",""));
        svi.forEach((m,i)=>nalazi.add(new Option((i+1)+". "+I.oznaka(m)+" · "+m.prije.slice(-24)+m.citat.slice(0,24),i)));
        nalazi.onchange=()=>prikazi(svi[nalazi.value]);
        nalazi.onchange();
        nalazi.focus();
      }
    }catch{stanje.textContent="Izvornik nije pročitan. Provjerite prilog i pokušajte ponovno.";}
  }
  function izvor(p,id){
    const retci=F.izvori(p).filter(x=>x.d.id===id);
    if(retci.length>1)alert("Više priloga ima istu oznaku. Provjerite izvornike u arhivi.");
    return retci.length===1?retci[0]:null;
  }
  function prikaziIzvornik(id){
    const d=izvor(app.get(),id)?.d;
    if(!d)return;
    if(d && mjesto(d))return pogledaj(d,{veza:mjesto(d)});
    return otvori(id);
  }
  async function otvori(id){
    if(document.getElementById("fi")) return;
    const p=app.get(), r=izvor(p,id);
    if(!r) return;
    const {d,potvrda}=r, stari=spremljen(d), snapshot=JSON.stringify(p);
    const dialog=document.createElement("dialog"), controller=new AbortController();
    dialog.id="fi";
    dialog.setAttribute("aria-labelledby","fi-naslov");
    dialog.innerHTML='<header><div><p class="oznaka">'+e(r.naziv)+'</p><h2 id="fi-naslov">Prijedlog za izvješće</h2></div>'+
      '<button class="gumb mali" id="fi-zatvori" type="button" autofocus>Zatvori</button></header>'+
      '<div class="fi-sadrzaj stupac g12"><div class="gumbi">'+app.veza(d)+(potvrda?'<span class="sitno">Potvrđeni izvadak</span>':'')+'</div>'+
      '<p class="tekst" role="status" id="fi-citanje">Čitam izvor u pregledniku…</p>'+
      '<fieldset disabled class="stupac g16" id="fi-urednik"><div class="fi-izvor stupac g8">'+
      '<details id="fi-puni"><summary>Prijepis izvora</summary><textarea rows="7" aria-label="Prijepis izvora" readonly></textarea>'+
      '<button type="button" class="gumb mali" id="fi-odaberi">Preuzmi označeni dio</button></details>'+
      '<label class="polje">Radni izvadak<textarea id="fi-izvadak" maxlength="12000" rows="4"></textarea></label>'+
      '<div class="stupac g8" id="fi-veza"><p class="sitno" id="fi-opis-veze"></p><div class="gumbi">'+
      '<button type="button" class="gumb mali" id="fi-prikazi">Prikaži u izvorniku</button>'+
      '<button type="button" class="gumb mali" id="fi-drugo" hidden>Odaberi drugi odlomak</button>'+
      '<button type="button" class="gumb mali" id="fi-odvezi" hidden>Ukloni poveznicu</button></div></div>'+
      '<div class="gumbi"><button type="button" id="fi-ponovi" class="gumb mali">Predloži iz izvatka</button>'+
      (/\.(pdf|png|jpe?g|bmp|webp)$/i.test(d.naziv)?'<button type="button" id="fi-ocr" class="gumb mali">Pročitaj sken (OCR)</button>':'')+
      '</div><p class="sitno">Ispravci izvatka ostaju u nacrtu. Izvornik i potvrde ostaju sačuvani.</p></div>'+
      (Z.racun?.nacrt?skica():"")+
      Z.uputnice.polje(p,"Formulacija",'<label class="polje">Formulacija za izvješće<textarea id="fi-formulacija" rows="4" maxlength="4000"></textarea></label>',stari?.formulacija)+
      Z.uputnice.polje(p,"Tumačenje",'<label class="polje">Tumačenje i što treba provjeriti<textarea id="fi-tumacenje" rows="5" maxlength="4000"></textarea></label>',stari?.tumacenje)+
      '<a class="sitno" id="fi-propis" href="https://narodne-novine.nn.hr/clanci/sluzbeni/2026_04_42_506.html" target="_blank" rel="noopener noreferrer" hidden>Nacionalni kriteriji · NN 42/26, čl. 2. i 44.</a>'+
      '<p class="sitno" id="fi-napomena">Usporedite navode s izvorom. Prijedlog može pogriješiti. Bodove i ispunjenje uvjeta provjeravate zasebno.</p>'+
      '<label class="kvacica"><input type="checkbox" id="fi-uvrsti">Provjerio/la sam tekst. Uvrsti formulaciju i tumačenje uz naziv izvora u 3. poglavlje izvješća.</label>'+
      '<div class="gumbi"><button type="button" id="fi-spremi" class="gumb puni">Spremi nacrt</button>'+
      '<button type="button" class="gumb" id="fi-kopiraj">Kopiraj formulaciju</button></div></fieldset>'+
      '<p id="fi-status" class="tekst" role="status"></p></div>';
    const el=k=>dialog.querySelector("#fi-"+k), status=el("status"), citanje=el("citanje"), uvrsti=el("uvrsti");
    const izvadak=el("izvadak"), tekst=el("formulacija"), smisao=el("tumacenje"), puni=el("puni").querySelector("textarea");
    let izmjena=false, dostupan=false, odgovor, stranice=[], veza=mjesto(d);
    const nevaljano=!!stari && stari.mjesto!==undefined && !veza;
    const otvoreno=()=>dialog.open && !controller.signal.aborted;
    function zatvori(){if(!izmjena || confirm("Zatvoriti bez spremanja izmjena?")) dialog.close();}
    el("zatvori").onclick=zatvori;
    dialog.oncancel=ev=>{ev.preventDefault();zatvori();};
    dialog.onclose=()=>{controller.abort();dialog.remove();};
    document.body.append(dialog);
    dialog.showModal();
    function stanje(){
      const spremno=!!(izvadak.value.trim() && tekst.value.trim() && smisao.value.trim());
      el("propis").hidden=!/čl\. (?:2|44)\./i.test(smisao.value);
      uvrsti.disabled=!spremno || !dostupan || r.nepotpuno || !!(r.rezim && app.rezim() && r.rezim!==app.rezim());
      if(uvrsti.disabled) uvrsti.checked=false;
      el("spremi").textContent=uvrsti.checked?"Spremi i uvrsti u izvješće":"Spremi nacrt";
      el("ponovi").disabled=!izvadak.value.trim();
      el("kopiraj").disabled=!tekst.value.trim();
      el("veza").hidden=!d.sha256 || !dostupan;
      el("prikazi").textContent=natpis(veza);
      el("prikazi").disabled=!veza && !izvadak.value.trim();
      el("drugo").hidden=el("odvezi").hidden=!veza;
      el("drugo").disabled=!izvadak.value.trim();
      el("opis-veze").textContent=veza?"Povezani odlomak ostaje isti nakon ispravka izvatka. Za promjenu označite drugi dio izvatka.":
        "Označite dio izvatka s jedne stranice ili potražite cijeli izvadak.";
      el("napomena").textContent=!dostupan||r.nepotpuno?"Za uvrštavanje vratite ZIP s izvornikom i pripadajućim prilozima.":
        !spremno?"Možete spremiti nedovršen nacrt. Za uvrštavanje popunite sva tri polja.":
        uvrsti.disabled?"Izvor pripada drugim kriterijima. Možete spremiti nacrt.":
        "Usporedite navode s izvorom. Prijedlog može pogriješiti. Spremanje ne mijenja bodove ni potvrde.";
    }
    function promijeni(){
      izmjena=true;
      uvrsti.checked=false;
      status.textContent="";
      stanje();
    }
    function trazi(){
      const ulomak=izvadak.value.slice(izvadak.selectionStart,izvadak.selectionEnd).trim() || izvadak.value.trim();
      pogledaj(d,{stranice:[...stranice],ulomak,odaberi:m=>{
        if(!otvoreno())return;
        veza=m;
        promijeni();
        status.textContent="Mjesto u izvorniku povezano je s odlomkom. Spremite nacrt kako biste sačuvali poveznicu.";
      }});
    }
    el("prikazi").onclick=()=>veza?pogledaj(d,{veza}):trazi();
    el("drugo").onclick=trazi;
    el("odvezi").onclick=()=>{veza=null;promijeni();};
    function ucitaj(n){
      izvadak.value=n.izvadak;
      tekst.value=n.formulacija;
      smisao.value=n.tumacenje;
      Z.uputnice.osvjezi(p,tekst);
      Z.uputnice.osvjezi(p,smisao);
      uvrsti.checked=!!n.uvrsti;
      stanje();
    }
    function zamijeni(n){
      if((izmjena||stari) && (tekst.value || smisao.value) && !confirm("Zamijeniti formulaciju i tumačenje u uređivaču? Spremljeni tekst mijenja se tek nakon spremanja."))return;
      ucitaj(n);
      promijeni();
      tekst.focus();
    }
    function promjenaIzvatka(){
      promijeni();
      status.textContent="Izvadak je promijenjen. Uskladite tekst ili odaberite „Predloži iz izvatka”.";
      if(el("ai")){
        el("slanje").value=izvadak.value;
        el("slanje").dispatchEvent(new Event("input"));
      }
    }
    izvadak.oninput=promjenaIzvatka;
    tekst.oninput=smisao.oninput=promijeni;
    uvrsti.onchange=()=>{izmjena=true;stanje();};
    el("ponovi").onclick=()=>zamijeni(prijedlog(izvadak.value,r,p));
    el("odaberi").onclick=()=>{
      const s=puni.value.slice(puni.selectionStart,puni.selectionEnd).trim();
      if(!s || s.length>12000){citanje.textContent="Označite dio prijepisa do 12 000 znakova.";return;}
      izvadak.value=s;
      promjenaIzvatka();
      el("puni").open=false;
      izvadak.focus();
    };
    el("kopiraj").onclick=async()=>{
      const s=Z.uputnice.tekst(p,tekst.value);
      try{await navigator.clipboard.writeText(s);status.textContent="Formulacija je kopirana.";}
      catch{
        if(s!==tekst.value){status.textContent="Kopirajte tekst iz pregleda ispod formulacije.";return;}
        tekst.select();status.textContent="Kopirajte označenu formulaciju.";
      }
    };
    el("spremi").onclick=()=>{
      if(app.get()!==p || snapshot!==JSON.stringify(p)){status.textContent="Predmet se promijenio. Kopirajte tekst pa ponovno otvorite izvor.";return;}
      const n={verzija:1,izvadak:izvadak.value.trim(),formulacija:tekst.value.trim(),tumacenje:smisao.value.trim(),uvrsti:uvrsti.checked && !uvrsti.disabled};
      if(veza)n.mjesto=veza;
      try{
        app.spremi(d,n);
        osvjezi(d,n.formulacija);
        dialog.close();
      }catch(err){status.textContent=err.message || "Nacrt nije spremljen.";}
    };
    if(el("ocr")) el("ocr").onclick=async()=>{
      el("urednik").disabled=true;
      citanje.textContent="Čitam sken…";
      const sken=await procitaj(r,p,true,s=>citanje.textContent=s);
      if(!otvoreno())return;
      el("urednik").disabled=false;
      citanje.textContent=sken.poruka;
      if(!sken.tekst)return;
      stranice=sken.stranice;
      puni.value=sken.tekst;
      el("puni").hidden=false;
      if(izvadak.value || tekst.value || smisao.value) el("puni").open=true;
      else {ucitaj(sken.n);promjenaIzvatka();}
    };
    const x=await (!potvrda && privremeno.get(d)) || await procitaj(r,p);
    if(!otvoreno()||!x) return;
    dostupan=x.dostupan;
    citanje.textContent=x.poruka;
    el("urednik").disabled=false;
    puni.value=x.tekst;
    el("puni").hidden=!x.tekst;
    ucitaj(stari||x.n);
    if(nevaljano){
      uvrsti.checked=false;
      stanje();
      citanje.textContent="Spremljeno mjesto ne odgovara izvoru. Ponovno provjerite odlomak i uvrštavanje u izvješće.";
    }
    if(el("ai")){
      const polje=el("polje"), slanje=el("slanje"), privola=el("privola"), posalji=el("posalji"), poruka=el("odgovor"), rezultat=el("rezultat");
      polje.value=app.field().slice(0,120);
      slanje.value=izvadak.value;
      const odobri=()=>{posalji.disabled=!(privola.checked && polje.value.trim() && slanje.value.trim());};
      polje.oninput=slanje.oninput=()=>{privola.checked=false;rezultat.hidden=true;odgovor=null;poruka.textContent="";odobri();};
      privola.onchange=odobri;
      posalji.onclick=async()=>{
        if(posalji.disabled || !privola.checked)return;
        const input={section:"isprava",field:polje.value,evidence:slanje.value};
        privola.checked=false;odobri();
        el("urednik").disabled=true;
        poruka.textContent="Pripremam prijedlog…";
        rezultat.hidden=true;
        try{
          const a=await Z.racun.nacrt(input,controller.signal);
          if(!otvoreno())return;
          if(!a?.text?.trim() || !a.interpretation?.trim() || !Array.isArray(a.sources) || !a.sources.length ||
            !a.sources.every(s=>typeof s==="string" && s.trim() && input.evidence.includes(s))) throw Error("Nije moguće povezati prijedlog s izvatkom.");
          odgovor=a;
          rezultat.querySelector("ul").replaceChildren(...a.sources.map(s=>{const li=document.createElement("li");li.textContent=s;return li;}));
          const retci=rezultat.querySelectorAll("p");
          retci[0].textContent=a.text;retci[1].textContent=a.interpretation;
          poruka.textContent="Usporedite prijedlog s izvornikom prije preuzimanja.";
          rezultat.hidden=false;
        }catch(err){poruka.textContent=err.message || "Prijedlog nije izrađen.";}
        finally{el("urednik").disabled=false;}
      };
      el("preuzmi").onclick=()=>{
        if(!odgovor)return;
        zamijeni({formulacija:odgovor.text,tumacenje:odgovor.interpretation,izvadak:slanje.value});
      };
    }
  }
  function povezi(api){
    app=api;
    document.addEventListener("toggle",ev=>{if(ev.target.id==="fi-pregled" && ev.target.open)prikaziSve();},true);
    document.addEventListener("click",async ev=>{
      const izvor=ev.target.closest("[data-fi-izvor]");
      if(izvor)return prikaziIzvornik(izvor.dataset.fiIzvor);
      const b=ev.target.closest("[data-formulacija]");
      if(b) return otvori(b.dataset.formulacija);
      const novi=ev.target.closest("[data-fi-novi]");
      if(!novi)return;
      const box=novi.closest("details"), t=box.querySelector("#fi-tekst").value.trim();
      const naziv=Z.datoteke.sigurnoIme(box.querySelector("#fi-ime").value.trim()||"Izvadak");
      if(!t){box.querySelector("[role=status]").textContent="Zalijepite izvadak.";return;}
      novi.disabled=true;
      try{
        const id=await app.dodaj(novi.dataset.fiNovi,new File([t],naziv+".txt",{type:"text/plain"}));
        if(id)otvori(id);
      }finally{novi.disabled=false;}
    });
  }
  Z.formulacijeUI={povezi,pregled,gumb,uzDokaz,pripremi,otvoriId:otvori,prikaziIzvornik,
    pogledajMjesto:(d,veza)=>pogledaj(d,{veza})};
})(window.ZVANJE);
