/* Prijedlozi ostaju izvan prikaza rada i izvješća dok ih korisnik ne odabere. */
(function(Z){
  "use strict";
  const tekst=v=>typeof v==="string"?v.trim():"";
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const upute={
    issn:"Tiskano ili mrežno izdanje",isbn:"Broj knjige ili zbornika",izdavac:"Naziv izdavača",
    broj_godina:"Svezak, broj i godina",stranice:"Od prve do zadnje stranice",jezik:"Jezik cijelog rada",
    vrsta_rada:"Prema oznaci u publikaciji",predmetna_kategorija:"Naziv kategorije iz potvrde baze",
    dokaz:"Izvor, godina ili oznaka potvrde",
    obrazlozenje:"Koju kategoriju predlažete? Navedite kriterij i podatak iz izvora koji ga potkrepljuje.",
    opis:"Rad istražuje … Primijenjena je metoda … Glavni nalaz je …",
    doprinos_polju:"Dosadašnji radovi pokazali su … Ovaj rad donosi … To je važno jer …",
    doprinos_pristupnika:"Moj je zadatak bio … Samostalno sam … U suradnji s drugim autorima …",
    opsirno:"Kako se rezultati razlikuju od ranijih nalaza? Opišite ograničenja i moguću primjenu."
  };
  const vrste={clanak:"Članak",knjiga:"Knjiga",poglavlje:"Poglavlje u knjizi",radni_rad:"Radna inačica"};
  const jezici={en:"Engleski",eng:"Engleski",de:"Njemački",deu:"Njemački",fr:"Francuski",fra:"Francuski",
    it:"Talijanski",ita:"Talijanski",es:"Španjolski",spa:"Španjolski",sl:"Slovenski",slv:"Slovenski"};

  function uputa(r,p){
    const doPolja=(k,naziv)=>'<button type="button" data-or-do="'+k+'">'+naziv+'</button>';
    const dalje=r.izvan_vrednovanja ? 'Rad je izvan vrednovanja. Možete ga vratiti na popis.' :
      r.ranije_bodovan ? 'Rad je već vrednovan i neće se ponovno bodovati.' :
      r.crosbi?.ceka ? (p.oznaka?'Za bodovanje':'Za potvrdu uvoza')+' odaberite „Provjeri rad”.' :
      !p.oznaka ? 'U ovom postupku nema automatskog bodovanja.' :
      r.ubrojen ? 'Rad je označen za zbroj. Provjerite priznate bodove u popisu.' :
      'Za bodovanje zatvorite zapis, u popisu odaberite skupinu i označite „Ubroji”.';
    return '<div class="or-uputa stupac g4"><p class="tekst">'+
      (!r.naslov?'Unesite '+doPolja("naslov","puni naslov")+' i autore ili dohvatite podatke po '+doPolja("doi","DOI-ju")+'. ':'')+
      'Provjerite '+doPolja("status_objave","objavu")+' i '+doPolja("recenziran","recenziju")+' pa priložite '+doPolja("dokazi","dokaze")+'. '+dalje+
      '</p><p class="sitno">Izmjene se spremaju pri izlasku iz polja.</p></div>';
  }

  // Provjera uvoza i uređivanje zapisa koriste ista obilježja i objašnjenja.
  function obiljezja(r,provjera=false){
    const oznake=[
      ["hrvatski","Rad na hrvatskom jeziku","Provjerite jezik cijelog rada. Naslov i sažetak mogu biti prevedeni."],
      ["urednik","Urednička uloga pri objavi","U vrijeme objave bili ste urednik ili član uredništva publikacije u kojoj je rad izašao."],
      ["zbornik","Rad u zborniku","Rad je dio zbornika radova sa skupa. Provjerite naslov zbornika i izdanje."]
    ];
    return '<fieldset class="or-obiljezja"><legend>Označite što vrijedi za ovaj rad</legend><div>'+
      oznake.map(([k,naziv,opis])=>{
        const atributi=provjera?'name="'+k+'"':'data-a="rad-kvacica" data-o="'+e(r.oznaka)+'" data-k="'+k+'"';
        const id=(provjera?"ru-":"or-")+k;
        return '<label class="kvacica"><input type="checkbox" '+atributi+(r[k]?' checked':'')+
          ' aria-labelledby="'+id+'" aria-describedby="'+id+'-opis"><span><b id="'+id+'">'+naziv+'</b>'+
          '<span class="tekst" id="'+id+'-opis">'+opis+'</span></span></label>';
      }).join("")+'</div></fieldset>';
  }

  function izdanje(r){
    if((r.status_objave??"objavljen")!=="objavljen")return {};
    const izvor=tekst(r.izdanje),casopis=tekst(r.casopis);
    const zapis=(casopis && izvor.startsWith(casopis)?izvor.slice(casopis.length):izvor).replace(/^[,\s]+|\.$/g,"");
    const godina=String(r.godina||"");
    // Broj i godina ostaju odvojeni od stranica i kada su stranice usred zapisa izdavača.
    const uvoz=zapis.match(/^((?:\d{1,3})?(?:\(\d{1,3}\))?),?\s*(?:\d{1,5}\s*[-–—]\s*\d{1,5},\s*)?((?:19|20)\d{2})$/);
    const broj=zapis.match(/^(?:\d{1,3}\s*)?(?:\(\d{1,3}\))?,?\s*\(?((?:19|20)\d{2})\)?(?:,\s*\d{1,3})?(?=$|[,;])/);
    if((uvoz && uvoz[2]!==godina) || (broj && broj[1]!==godina))return {};
    const raspon=zapis.match(/(?:^|[,;]\s*|\b(?:str|pp)\.\s*)(\d{1,5})\s*[-–—]\s*(\d{1,5})(?=[,;.]|$)/);
    const stranice=raspon && +raspon[1]<=+raspon[2] && !/^(?:19|20)\d{2}$/.test(raspon[1])?raspon[1]+"–"+raspon[2]:"";
    return {broj_godina:uvoz?[uvoz[1],godina].filter(Boolean).join(", "):broj?.[0],stranice};
  }

  function prijedlozi(r){
    const x=r.prikaz||{}, m=r.prijedlog_obrasca;
    const izvor=m && m.naslov===r.naslov && m.casopis===r.casopis && m.godina===r.godina && m.doi===r.doi?m:{};
    const sifra=tekst(izvor.jezik).toLowerCase().split("-")[0];
    const jezik=r.hrvatski?"Hrvatski":Object.hasOwn(jezici,sifra)?jezici[sifra]:"";
    const kljuc=tekst(r.svezak_kljuc);
    const isbn=/^(?:\d[- ]?){9}(?:(?:\d[- ]?){3})?[\dX]$/i.test(kljuc)?kljuc:"";
    const doi=tekst(r.doi);
    const dokaz=/^10\.\d{4,9}\/[^\s<>]+$/i.test(doi)?"Zapis rada · DOI "+doi:
      /^\d+$/.test(r.crosbi?.id)?"CroRIS · CROSBI "+r.crosbi.id:"";
    const vrsta=Object.hasOwn(vrste,r.vrsta) && tekst(r.naslov)?vrste[r.vrsta]:"";
    const sazetak=tekst(r.sazetak);
    const polja={issn:izvor.issn,isbn:izvor.isbn||isbn,izdavac:izvor.izdavac,...izdanje(r),jezik,
      vrsta_rada:vrsta,dokaz,opis:sazetak?"Sažetak rada. "+sazetak:""};
    return Object.fromEntries(Object.entries(polja).filter(([k,v])=>tekst(v) && !String(x[k]??"").trim() &&
      v.length<=(k==="opis"?16000:500)));
  }

  function odabir(polja,nazivi,izbor=new Map()){
    if(!polja.length)return "";
    return '<div class="or-izbor"><h4>Prijedlozi za prazna polja</h4>'+
      '<p class="tekst">Provjerite podatke iz zapisa rada i označite što želite preuzeti.</p>'+
      '<div class="or-redci">'+polja.map(([k,v])=>
        '<label class="kvacica"><input type="checkbox" data-prijedlog="'+k+'"'+((izbor.get(k)??(k!=="opis"))?" checked":"")+
        '><span><b>'+e(nazivi[k])+'</b> '+(k==="opis"?"Preuzmi sažetak za uređivanje":e(v))+'</span></label>'+
        (k==="opis"?'<details class="or-sazetak"><summary>Pročitaj sažetak</summary><p class="tekst">'+e(v)+'</p></details>':"")
      ).join("")+'</div><button type="button" class="gumb mali" data-popuni-obrazac>Preuzmi označeno</button></div>';
  }

  function prikaz(r,nazivi){
    function polje(k,dugo=false){
      const uputa=k==="doprinos_pristupnika" && r.samostalni && +r.broj_autora===1?
        "Kako je nastala ideja za rad? Opišite svoje korake od pripreme do zaključaka.":upute[k];
      const a='data-prikaz="'+k+'" placeholder="'+e(uputa)+'"',v=e(r.prikaz?.[k]);
      return '<label class="polje">'+e(nazivi[k])+(dugo?'<textarea rows="4" maxlength="16000" '+a+'>'+v+'</textarea>':
        '<input maxlength="500" '+a+' value="'+v+'">')+'</label>';
    }
    const c=r.crosbi,polja=Object.entries(prijedlozi(r));
    const tragovi=[c?.jezik_naslova && "Jezik naslova · "+c.jezik_naslova,c?.discipline && "Discipline · "+c.discipline].filter(Boolean);
    return '<details class="rl-detalji or-obrazac" data-rad="'+e(r.oznaka)+'"><summary>Podaci za obrazac rada i osobni doprinos'+
      '<span class="sitno" data-or-naslov>'+(polja.length?" · Dostupni prijedlozi":"")+'</span></summary>'+
      '<div class="stupac g16"><div data-or-izbor>'+odabir(polja,nazivi)+'</div><p class="tekst" role="status" data-or-poruka></p>'+
      '<h4>Podaci o izdanju</h4><div class="dva">'+["issn","isbn","izdavac","broj_godina","stranice","jezik"].map(k=>polje(k)).join("")+'</div>'+
      '<h4>Kategorizacija i dokaz</h4>'+
      (tragovi.length?'<p class="tekst">CroRIS · '+e(tragovi.join(" · "))+'<br>Jezik cijelog rada i kategoriju časopisa provjerite zasebno.</p>':"")+
      '<div class="dva">'+polje("vrsta_rada")+polje("predmetna_kategorija")+'</div>'+polje("dokaz")+polje("obrazlozenje",true)+
      '<h4>Opis i doprinos</h4><p class="tekst">Primjeri u praznim poljima služe kao pomoć pri pisanju. Navedite samo provjerene doprinose.</p>'+
      polje("opis",true)+'<div class="dva">'+polje("doprinos_polju",true)+polje("doprinos_pristupnika",true)+'</div>'+
      polje("opsirno",true)+'</div></details>';
  }

  function osvjezi(box,r,nazivi){
    if(!box)return;
    const izbor=new Map([...box.querySelectorAll("[data-prijedlog]")].map(el=>[el.dataset.prijedlog,el.checked]));
    const polja=Object.entries(prijedlozi(r)),panel=box.querySelector("[data-or-izbor]");
    box.querySelector("[data-or-naslov]").textContent=polja.length?" · Dostupni prijedlozi":"";
    const novi=document.createElement("div");
    novi.innerHTML=odabir(polja,nazivi,izbor);
    // Gumb ostaje isti i kad izlazak iz ručno uređenog polja osvježi prijedloge.
    if(panel.firstChild && novi.firstChild)panel.querySelector(".or-redci").replaceWith(novi.querySelector(".or-redci"));
    else panel.replaceChildren(...novi.childNodes);
    box.querySelector("[data-or-poruka]").textContent="";
  }

  function povezi(api,nazivi){
    document.addEventListener("click",ev=>{
      const cilj=ev.target.closest("[data-or-do]")?.dataset.orDo;
      if(cilj){
        const polje=ev.target.closest("#uredjivac")?.querySelector(cilj==="dokazi"?
          '[data-a="ucitaj-prilog"],[data-a="dodaj-dokaz"]':'[data-k="'+CSS.escape(cilj)+'"]');
        polje?.focus({preventScroll:true});
        (polje?.closest("label")||polje)?.scrollIntoView({block:"center"});
        return;
      }
      const box=ev.target.closest("[data-popuni-obrazac]")?.closest(".or-obrazac");
      if(!box)return;
      const r=api.get().radovi.find(x=>x.oznaka===box.dataset.rad);
      if(!r)return;
      const ponuda=prijedlozi(r),poruka=box.querySelector("[data-or-poruka]"),unos={};
      for(const check of box.querySelectorAll("[data-prijedlog]:checked")){
        const k=check.dataset.prijedlog;
        if(!Object.hasOwn(ponuda,k))continue;
        const el=box.querySelector('[data-prikaz="'+k+'"]');
        if(!el.value.trim())el.value=unos[k]=ponuda[k];
      }
      const broj=Object.keys(unos).length;
      if(!broj){poruka.textContent="Označite prijedlog za prazno polje.";return;}
      r.prikaz={...r.prikaz,...unos};
      const spremljeno=api.save();
      osvjezi(box,r,nazivi);
      poruka.textContent=spremljeno?"Podaci su spremljeni. Pregledajte i po potrebi uredite tekst.":
        "Preglednik nije spremio izmjenu. Preuzmite ZIP prije zatvaranja stranice.";
      box.querySelector('[data-prikaz="'+Object.keys(unos)[0]+'"]').focus({preventScroll:true});
    });
  }
  const api={prijedlozi,prikaz,osvjezi,povezi,uputa,obiljezja};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else Z.obrazacRada=api;
})(typeof window!=="undefined"?window.ZVANJE:null);
