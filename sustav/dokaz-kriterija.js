/* Zajednički pregled i pohrana dokaza uz doprinose, nastavu, obrane i opće uvjete. U predmet se zapisuje tek pregledan i potvrđen izvor.
   Čuvamo izvorni dokument ili čisti tekst stranice i zaseban zapis o autorovoj potvrdi. */
(function (Z) {
  "use strict";
  const D=Z.datoteke, P=Z.pohrana;
  const e=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const sazet=s=>String(s??"").replace(/\s+/g," ").trim();
  const opis={web:"Tekst javne stranice",tekst:"Ručno zalijepljen tekst",pdf:"PDF s javne poveznice",datoteka:"Priložena datoteka"};
  const sad=()=>new Date().toISOString();
  const oznakaDatuma=s=>Number.isFinite(Date.parse(s)) ? new Date(s).toLocaleDateString("hr-HR") : "";
  let app;

  function link(url, label) {
    if (!url) return "";
    try {
      const naslov=Z.veze.adresa(url);
      return '<a href="'+e(naslov)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+
        e(label || naslov)+'</a>';
    } catch { return ""; }
  }
  async function datoteka(file,progress,url="") {
    const vrsta=url?"pdf":"datoteka";
    const ime=file.name;
    const valid=D.provjeri(ime,"",file.size);
    if (!valid.ok) throw Error(valid.poruka);
    if (!/\.(pdf|docx|txt|png|jpe?g|webp)$/i.test(ime)) throw Error("Odaberite PDF, DOCX, TXT, PNG, JPEG ili WEBP.");
    let tekst="",ocr=false,kratko=false;
    const poruka=s=>{ if(/^Pročitano /.test(s)) kratko=true; progress(s); };
    if (/\.pdf$/i.test(ime)) {
      if (!(await file.slice(0,1024).text()).includes("%PDF-")) throw Error("Datoteka nije čitljiv PDF.");
      tekst=await Z.citanje.readPdf(file,{report:true,maxPages:80,progress:poruka});
    } else if (/\.(txt|docx)$/i.test(ime)) {
      tekst=await Z.citanje.extract(file,ime,{report:true});
      if (/\.txt$/i.test(ime) && file.size>600000) kratko=true;
    }
    if (/\.(png|jpe?g|webp)$/i.test(ime) || (/\.pdf$/i.test(ime) && !tekst.trim())) {
      poruka("Prepoznajem tekst sa slike…");
      ocr=true;
      tekst=await Z.ocr.read(file,ime,{maxPages:24,progress:poruka});
    }
    return {tekst,vrsta,url,naslov:ime,file,ocr,kratko:kratko || tekst.length>=(ocr?80000:600000)};
  }

  async function ucitaj(nacin,unos,progress) {
    let izvor;
    if (nacin==="file") izvor=await datoteka(unos,progress);
    else if (nacin==="web") {
      const odgovor=await Z.veze.dohvati(unos,{izvorniPdf:true});
      if (odgovor.pdf) {
        const ime=decodeIme(odgovor.url);
        izvor=await datoteka(new File([odgovor.pdf],ime,{type:"application/pdf"}),progress,odgovor.url);
      } else {
        const info=Z.veze.procitaj(odgovor.html,odgovor.url);
        izvor={tekst:info.text,url:odgovor.url,vrsta:"web",kratko:info.text.length>=240000,
          naslov:(info.h1||info.title||new URL(odgovor.url).hostname).slice(0,240)};
      }
    } else {
      const url=unos.url.trim()?Z.veze.adresa(unos.url):"";
      izvor={tekst:unos.tekst,vrsta:"tekst",url,naslov:"Ručno uneseni izvadak"};
    }
    izvor.tekst=izvor.tekst.replace(/\r\n?/g,"\n").replace(/\u0000/g,"").trim();
    if (!izvor.tekst) throw Error("Nema čitljivog teksta. Učitajte čitljiv dokument ili zalijepite tekst.");
    izvor.dohvaceno=sad();
    if (!izvor.file) {
      // Ne spremamo HTML, izvršni sadržaj, kolačiće ni vanjske resurse.
      const header=[opis[izvor.vrsta],izvor.naslov,izvor.url].filter(Boolean).join("\n");
      izvor.file=new File([header+"\n\n",izvor.tekst],"Izvadak.txt",{type:"text/plain"});
    }
    izvor.bajtovi=await izvor.file.arrayBuffer();
    izvor.sha256=await Z.citanje.sha(izvor.bajtovi);
    return izvor;
  }
  function decodeIme(url) {
    try {
      const ime=decodeURIComponent(new URL(url).pathname.split("/").pop());
      if (/\.pdf$/i.test(ime)) return D.sigurnoIme(ime);
    } catch { /* Koristimo opći naziv ako adresa nema čitljivo ime datoteke. */ }
    return "Isprava.pdf";
  }
  const privitak=(z,id,sha256,dan)=>({id,naziv:z.naziv,prilog:z.id,vrsta:z.vrsta,velicina:z.velicina,sha256,dodano:dan});
  const jePotvrda=x=>x?.potvrda?.potvrdjeno===true && x.potvrda.verzija===1;
  function provjeriDuplikat(d,izvor) {
    if (d?.dokazi?.some(x=>jePotvrda(x) && x.potvrda.sha256===izvor.sha256))
      throw Error("Ovaj je izvor već potvrđen za odabrani kriterij. Spremljeni zapis možete otvoriti uz kriterij.");
  }

  async function spremi(izvor,stavka,obrazac,ctx,aktivno) {
    const {predmet,rezim,dan}=ctx, k=stavka.kriterij;
    const promjena=obrazac.promjena;
    const d=promjena?promjena.stara:predmet.doprinosi.find(x=>x.rezim===rezim && x.oznaka===k.oznaka);
    provjeriDuplikat(d,izvor);
    const provjeri=()=>{
      if (!aktivno() || app.predmet()!==predmet || app.rezim()!==rezim)
        throw Error("Predmet ili postupak se promijenio. Ponovno otvorite dokaz.");
    };
    provjeri();
    const id=P.noviId(), postoji=d?.dokazi?.find(x=>x.prilog && x.sha256===izvor.sha256 && !jePotvrda(x));
    const izvorId=postoji?.id || P.noviId();
    const sufiks=k.oznaka+"-"+izvor.sha256.slice(0,8)+(k.oznaka==="mentorstvo"?"-"+id.slice(-6):"");
    // Kod uzastopnih potvrda iz istog dokumenta u arhivi je dovoljan jedan izvornik.
    const zajednicki=!postoji && izvor.spremljen && D.priloziPredmeta(predmet).find(x=>x.id===izvor.spremljen && x.sha256===izvor.sha256);
    const imeIzvora=postoji?.naziv || zajednicki?.naziv || (izvor.vrsta==="web"||izvor.vrsta==="tekst" ? "Izvadak-"+sufiks+".txt" : D.sigurnoIme(izvor.file.name));
    const zapis={verzija:1,potvrdjeno:true,oznaka:k.oznaka,naziv:k.naziv,trazi:obrazac.trazi||k.trazi,propis:k.izvor,rezim,
      ime:ctx.ime,ustanova:predmet.pristupnik.ustanova || "",naslov:izvor.naslov,url:izvor.url,vrsta:izvor.vrsta,
      datoteka:imeIzvora,izvor_id:izvorId,sha256:izvor.sha256,dohvaceno:izvor.dohvaceno,potvrdjeno_u:sad(),
      isjecak:obrazac.isjecak,obrazlozenje:obrazac.obrazlozenje,potpun:obrazac.potpun,nakon_izbora:obrazac.nakon,
      veza:obrazac.veza,ocr:!!izvor.ocr,ograniceno:!!izvor.kratko};
    if (promjena) zapis.podrucje=promjena.podrucje;
    const pdf=await Z.dokazPdf.izradi(zapis);
    const pdfIme="Dokaz-"+sufiks+".pdf", valid=D.provjeri(pdfIme,"application/pdf",pdf.size);
    if (!valid.ok) throw Error(valid.poruka);
    const sadrzaj=await pdf.arrayBuffer(), pdfHash=await Z.citanje.sha(sadrzaj);
    const dodani=[], spremanje=async (ime,tip,podaci)=>{
      const z=await D.spremi(ctx.id,ime,tip,podaci);
      dodani.push(z.id);
      return z;
    };
    try {
      provjeri();
      const lista=[...(d?.dokazi || [])];
      if (postoji || zajednicki) {
        const orig=await D.dohvati(postoji?.prilog || zajednicki.id);
        if (!orig || await Z.citanje.sha(orig.podaci)!==izvor.sha256) throw Error("Izvorni prilog nije dostupan. Uklonite neispravnu vezu ili vratite arhivu s prilozima.");
        if (zajednicki) lista.push({...privitak(orig,izvorId,izvor.sha256,dan),izvor_potvrde:id});
        else if (!postoji.id) lista[lista.indexOf(postoji)]={...postoji,id:izvorId};
      } else {
        const z=await spremanje(imeIzvora,D.vrsta(imeIzvora,""),izvor.bajtovi);
        lista.push({...privitak(z,izvorId,izvor.sha256,dan),izvor_potvrde:id});
      }
      const z=await spremanje(pdfIme,"application/pdf",sadrzaj);
      lista.push({...privitak(z,id,pdfHash,dan),potvrda:zapis});
      provjeri();
      if (promjena) {
        promjena.nova.dokazi=lista;
        app.primijeni(d,promjena.nova,promjena);
        izvor.spremljen=lista.find(x=>x.id===izvorId).prilog;
        return;
      }
      const nova={...(d || app.novi(stavka,rezim)),dokazi:lista};
      if (!sazet(nova.ostvareno)) {
        nova.ostvareno=sazet(obrazac.obrazlozenje);
        nova.opis_iz_potvrde=id;
      }
      nova.nakon_izbora=obrazac.nakon;
      nova.ubrojen=obrazac.ubroji;
      if (obrazac.potpun) { nova.stanje="dokumentirano"; delete nova.razdoblje_provjera; }
      else if (!d || d.stanje==="otvoreno") nova.stanje="za_potvrdu";
      app.primijeni(d,nova);
    } catch (err) {
      dodani.forEach(app.ocisti);
      throw err;
    }
  }

  function uvod() {
    return '<div class="dk-dodaj stupac g16">'+
      '<p class="tekst16">Priložite dokument ili poveznicu za jednu aktivnost, primjerice mentorstvo ili recenziju. Prije spremanja provjerite koji kriterij Zvanje predlaže.</p>'+
      '<div class="gumbi"><button class="gumb puni" type="button" data-dk="">Dodaj doprinos iz dokaza</button>'+
      '<button class="gumb" type="button" id="dk-rucno" aria-controls="katalog" aria-expanded="false">Unesi ručno</button></div></div>';
  }
  function katalog(otvoriPopis) {
    const popis=document.getElementById("katalog"), gumb=document.getElementById("dk-rucno");
    popis.hidden=!otvoriPopis;
    gumb.setAttribute("aria-expanded",String(otvoriPopis));
    gumb.textContent=otvoriPopis?"Zatvori popis":"Unesi ručno";
    const cilj=otvoriPopis?document.getElementById("dk-trazi"):gumb;
    cilj.focus({preventScroll:true});
    cilj.scrollIntoView({block:"nearest"});
  }
  function gumb(kod,prilog) {
    return '<button type="button" class="gumb mali dk-gumb" data-dk="'+e(kod)+'" '+
      (prilog?'data-dk-postojeci="'+e(prilog.prilog)+'" aria-label="Provjeri prilog '+e(prilog.naziv)+' za '+e(kod)+'">Provjeri':
        'aria-label="Dodaj poveznicu ili dokument za '+e(kod)+'">+ Dokaz')+'</button>';
  }
  function uvjet(k) {
    return '<div class="dk-uvjet"><strong>'+(k.podrucje && k.podrucje!=="horizontalni"?"":e(k.oznaka)+' · ')+e(k.naziv)+'</strong><p>'+e(k.trazi)+
      '</p><span class="sitno">'+e(k.izvor)+'</span></div>';
  }
  const izvorInfo=z=>'<div class="dk-izvor"><span class="sitno">'+e(opis[z.vrsta])+
    (z.vrsta==="tekst" && z.url?" · poveznica nije provjerena":"")+' · '+e(oznakaDatuma(z.dohvaceno))+'</span><strong>'+
    e(z.naslov)+'</strong>'+link(z.url)+'</div>';
  function otvori(opener,ponovi) {
    const opci=opener.hasAttribute("data-opci-dokaz");
    const ctx=app.kontekst(opci);
    if (!ctx) return;
    const {predmet,rezim,katalog}=ctx;
    const cilj=opci?opener.dataset.opciDokaz:opener.dataset.dk;
    const odabrani=katalog.find(k=>k.oznaka===cilj);
    const indeks=opener.dataset.obrana==null?null:Number(opener.dataset.obrana);
    const dialog=document.createElement("dialog");
    dialog.className="dk"; dialog.setAttribute("aria-labelledby","dk-naslov");
    const trazi=s=>dialog.querySelector(s), polje=ime=>trazi('[name="'+ime+'"]');
    const aktivno=()=>dialog.open && opener.isConnected;
    const zatvori=()=>dialog.close();
    dialog.addEventListener("close",()=>dialog.remove(),{once:true});
    document.body.appendChild(dialog);
    dialog.innerHTML='<header><h2 id="dk-naslov">Provjeri dokaz</h2><button class="gumb mali" type="button" data-zatvori>Zatvori</button></header>'+
      '<div class="dk-korak"></div><p role="status" aria-live="polite"></p>';
    const korak=trazi(".dk-korak"), poruka=trazi('[role="status"]');
    const javi=(s,greska=false)=>{
      poruka.textContent=s;
      poruka.classList.toggle("dk-greska",greska);
      if (s && dialog.open) poruka.scrollIntoView({block:"nearest"});
    };
    trazi("[data-zatvori]").onclick=zatvori;
    // Ponudi samo javni CroRIS ID. Ne prenosi parametre poveznice i ne pokreći dohvat.
    const osoba=opci && cilj==="croris" && !ponovi && Z.crosbi?.osoba(predmet.pristupnik.croris);
    const profil=osoba?"https://www.croris.hr/osobe/"+osoba:"";
    let adresa=profil,rucno="",izvor;
    function pocetak() {
      javi("");
      trazi("h2").textContent="Provjeri dokaz";
      korak.innerHTML=(odabrani?uvjet(odabrani):opci?'<p>Potražit ćemo podatke o nastavi, općim uvjetima i obranama. Svaki uvjet potvrđujete zasebno.</p>':'<p>U tekstu ćemo potražiti izraze za kriterije A, B i C. Vi birate kriterij i potvrđujete izvadak.</p>')+
        (profil && adresa===profil?'<p class="tekst">Profil je preuzet s Početka. Provjerite adresu prije dohvata. Sama poveznica ne potvrđuje ažurnost profila.</p>':"")+
        '<fieldset><form class="dk-url"><label class="polje">Javna poveznica na stranicu ili PDF'+
        '<input type="text" inputmode="url" autocapitalize="off" spellcheck="false" required name="url" placeholder="https://…" autocomplete="off"></label>'+
        '<button class="gumb puni" type="submit">Provjeri poveznicu</button></form>'+
        '<p class="sitno">Koristite javnu adresu bez lozinke i pristupnog koda. Poveznica će biti vidljiva u izvješću.</p>'+
        '<label class="polje dk-upload">Ili odaberite dokument s uređaja<input type="file" name="file" accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp">'+
        '<span class="sitno">PDF, Word (.docx), tekst ili slika do 25 MB</span></label>'+
        '<details><summary>Ne mogu otvoriti stranicu. Želim zalijepiti tekst.</summary>'+
        '<label class="polje">Kopirajte dio izvora. Ako ostavite poveznicu u gornjem polju, spremit ćemo je kao neprovjerenu.'+
        '<textarea name="tekst" maxlength="240000" rows="5"></textarea></label>'+
        '<button type="button" class="gumb" data-tekst>Pregledaj tekst</button></details></fieldset>';
      polje("url").value=adresa;
      polje("tekst").value=rucno;
      trazi("form").onsubmit=ev=>{ev.preventDefault(); procitaj("web",polje("url").value);};
      polje("file").onchange=ev=>{ if (ev.target.files[0]) procitaj("file",ev.target.files[0]); };
      trazi("[data-tekst]").onclick=()=>procitaj("tekst",{url:polje("url").value,tekst:polje("tekst").value});
      dialog.scrollTop=0; polje("url").focus({preventScroll:true});
    }
    async function procitaj(nacin,unos) {
      adresa=polje("url").value;
      rucno=polje("tekst").value;
      trazi("fieldset").disabled=true;
      javi(nacin==="web"?"Dohvaćam javni izvor…":"Čitam dokument…");
      try {
        if (nacin==="prilog") {
          const prilog=await D.dohvati(unos);
          if (!prilog) throw Error("Prilog nije na ovom uređaju. Vratite arhivu s prilozima ili odaberite datoteku.");
          unos=new File([prilog.podaci],prilog.naziv,{type:prilog.vrsta});
          nacin="file";
        }
        izvor=await ucitaj(nacin,unos,javi);
        if (!aktivno()) return;
        pregled();
      } catch (err) {
        if (!dialog.open) return;
        pocetak();
        trazi("details").open=nacin==="tekst";
        javi(err.message,true);
      }
    }
    const analiza=kriterij=>opci?Z.opciAnaliza.analiziraj({tekst:izvor.tekst,katalog,kljuc:kriterij?.kljuc,
      ime:ctx.ime,datumIzbora:predmet.postupak.datum_posljednjeg_izbora}):Z.dokazAnaliza.analiziraj({tekst:izvor.tekst,kriterij,katalog,
      ime:ctx.ime,datumIzbora:predmet.postupak.datum_posljednjeg_izbora});
    function pregled() {
      javi("");
      if (opci && izvor.vrsta==="web" && /^https:\/\/(?:www\.)?croris\.hr\//i.test(izvor.url) && !izvor.tekst.includes(izvor.url)) {
        // Javna adresa nalazi se u zaglavlju spremljene tekstne snimke.
        izvor.tekst=izvor.url+"\n\n"+izvor.tekst;
      }
      const prijedlozi=odabrani ? [] : analiza(null).alternative;
      const najbolji=odabrani || prijedlozi.find(x=>!ponovi?.gotovi.includes(x.kljuc));
      const oznaka=opci?"uvjet":"kriterij";
      trazi("h2").textContent=opci?"Provjerite podatke":"Pregled dokaza";
      korak.innerHTML=(ponovi?'<p class="od-spremljeno" role="note">Spremljeno · '+e(ponovi.naziv)+'. Odaberite sljedeći uvjet.</p>':"")+izvorInfo(izvor)+
        (izvor.kratko?'<p>Pročitan je samo dio izvora. Provjerite obuhvaća li relevantne stranice.</p>':"")+
        (izvor.ocr?'<p>Tekst je prepoznat sa slike. Usporedite ga s izvornikom.</p>':"")+
        '<fieldset><details class="dk-puni"><summary>Pročitaj tekst izvora i označi drugi izvadak</summary>'+
        '<textarea aria-label="Tekst izvora" readonly rows="7" name="izvor"></textarea>'+
        '<button type="button" class="gumb mali" data-odaberi>Upotrijebi označeni tekst</button></details>'+
        '<label class="polje">'+(odabrani?"Odabrani "+oznaka:najbolji?"Predloženi "+oznaka:"Odaberite "+oznaka)+
        (rezim==="redovni"?" · redovni":" · prijelazni")+
        '<select name="kod"><option value="">Odaberite '+oznaka+'…</option>'+katalog.map(k=>'<option value="'+e(k.oznaka)+'">'+
          (opci && k.podrucje!=="horizontalni"?"":e(k.oznaka)+' · ')+e(k.naziv)+'</option>').join("")+'</select></label>'+
        '<div class="dk-podaci"></div><button type="button" class="dk-natrag" data-natrag>Odaberi drugi izvor</button></fieldset>';
      polje("izvor").value=izvor.tekst;
      polje("kod").value=najbolji?.oznaka||najbolji?.kljuc||"";
      polje("kod").onchange=prikaziKriterij;
      trazi("[data-natrag]").onclick=()=>{ponovi=null; pocetak();};
      trazi("[data-odaberi]").onclick=()=>{
        const t=polje("izvor"), tekst=t.value.slice(t.selectionStart,t.selectionEnd).trim();
        if (!polje("isjecak")) {polje("kod").focus(); return;}
        if (!tekst || tekst.length>1400) {javi("Označite odlomak do 1400 znakova.",true); return;}
        polje("isjecak").value=tekst;
        polje("isjecak").dispatchEvent(new Event("input"));
        trazi(".dk-puni").open=false;
        polje("isjecak").focus();
      };
      prikaziKriterij();
      dialog.scrollTop=0;
      polje("kod").focus({preventScroll:true});
    }

    function prikaziKriterij() {
      javi("");
      const kod=polje("kod").value, okvir=trazi(".dk-podaci");
      if (opci) {
        const odabir=katalog.find(x=>x.kljuc===kod);
        if (!odabir) {okvir.innerHTML="";return;}
        Z.opciDokaz.pregled({ctx,odabir,indeks,izvor,okvir,javi,
          promijeni(kljuc) {polje("kod").value=kljuc; prikaziKriterij();},
          async spremi(obrazac,nastavi) {
            if (trazi("fieldset").disabled) return;
            trazi("fieldset").disabled=true;
            javi("Izrađujem PDF i spremam izvor…");
            try {
              await spremi(izvor,{kriterij:odabir},obrazac,ctx,aktivno);
            } catch (err) {
              trazi("fieldset").disabled=false;
              throw err;
            }
            zatvori();
            app.gotovo(kod,obrazac.promjena);
            const gumb=document.querySelector('button[data-opci-dokaz=""]');
            if (nastavi && gumb) otvori(gumb,{izvor,naziv:odabir.naziv,gotovi:[...(ponovi?.gotovi||[]),kod]});
          }
        });
        return;
      }
      const stavka=app.stavka(rezim,kod);
      if (!stavka) {okvir.innerHTML=""; return;}
      const k=stavka.kriterij, a=analiza(k), d=predmet.doprinosi.find(x=>x.rezim===rezim && x.oznaka===kod);
      const mogucnosti=a.alternative.map(x=>'<button type="button" class="gumb mali" data-drugi="'+e(x.oznaka)+'" title="'+e(x.naziv)+'">'+e(x.oznaka)+'</button>');
      okvir.innerHTML=uvjet(k)+
        (mogucnosti.length?'<div class="gumbi"><span class="sitno">Pogledajte i</span>'+mogucnosti.join("")+'</div>':"")+
        '<div class="dk-rezultat"><strong>'+(a.podudaranje==="jasno"?"Što povezuje izvor i "+e(kod):
          a.podudaranje==="djelomicno"?"Moguća veza s "+e(kod):"Nema jasne veze s "+e(kod))+'</strong>'+
        '<p>'+e(a.povezano.join(" "))+'</p><ul>'+a.provjeriti.map(x=>'<li>'+e(x)+'</li>').join("")+'</ul></div>'+
        (ctx.izPopisa[kod]?'<p>Za brojanje ovog kriterija upišite i pojedinačne obrane u odjeljku Nastava i opći uvjeti.</p>':"")+
        '<form class="dk-potvrda"><label class="polje">Izvadak iz izvora'+
        '<textarea required rows="3" maxlength="1400" name="isjecak" placeholder="Kopirajte odlomak iz teksta izvora."></textarea></label>'+
        '<label class="polje">Što ovaj izvadak dokazuje za '+e(kod)+'?'+
        '<textarea required rows="2" maxlength="900" name="obrazlozenje" placeholder="Opišite svoju ulogu, razdoblje i rezultat."></textarea></label>'+
        (sazet(d?.ostvareno)?'<p class="sitno">Vaš postojeći opis doprinosa ostaje sačuvan.</p>':"")+
        '<label class="kvacica"><input type="checkbox" name="potvrdi" required>Potvrđujem da se izvadak odnosi na mene i podupire '+e(kod)+'.</label>'+
        '<div class="dk-izbor"><label class="kvacica"><input type="checkbox" name="nakon">Ostvareno nakon posljednjeg izbora</label>'+
        '<label class="kvacica"><input type="checkbox" name="potpun">Potvrđujem da je cijeli kriterij ispunjen.</label>'+
        '<label class="kvacica"><input type="checkbox" name="ubroji">Ubroji '+e(kod)+' u moj zbroj</label></div>'+
        '<p class="sitno dk-ucinci"></p><div class="gumbi"><button type="submit" class="gumb puni">Spremi dokaz i PDF</button></div></form>';
      okvir.querySelectorAll("[data-drugi]").forEach(b=>b.onclick=()=>{polje("kod").value=b.dataset.drugi; prikaziKriterij();});
      polje("isjecak").value=a.isjecak;
      polje("obrazlozenje").value=a.prijedlog.slice(0,900);
      polje("nakon").checked=!!d?.nakon_izbora;
      polje("ubroji").checked=!!d?.ubrojen;
      function osvjezi() {
        const pun=polje("potpun").checked || d?.stanje==="dokumentirano";
        trazi(".dk-ucinci").textContent=(pun?"Stanje kriterija bit će „Dokumentirano”.":"Kriterij ostaje na provjeri dok ne potvrdite cijeli uvjet.")+
          (!polje("ubroji").checked?" Spremit ćete dokaz bez ubrajanja.":!pun?" Ubrojen je samo uvjetno.":"")+
          " Izvor i PDF čuvaju se u predmetu i njegovoj ZIP arhivi.";
      }
      osvjezi();
      const forma=trazi(".dk-potvrda");
      forma.oninput=ev=>{
        javi("");
        if (ev.target.tagName==="TEXTAREA") {
          polje("potvrdi").checked=false;
          polje("potpun").checked=false;
          if (ev.target.name==="isjecak") {
            trazi(".dk-rezultat").hidden=true;
            if (polje("obrazlozenje").value===a.prijedlog.slice(0,900)) polje("obrazlozenje").value="";
          }
        }
        osvjezi();
      };
      forma.onsubmit=async ev=>{
        ev.preventDefault();
        if (!polje("potvrdi").checked || trazi("fieldset").disabled) return;
        const isjecak=polje("isjecak").value.trim(), obrazlozenje=polje("obrazlozenje").value.trim();
        if (!isjecak || isjecak.length>1400 || !izvor.tekst.includes(isjecak)) {
          javi("Izvadak mora biti doslovan dio izvora. Označite ga u tekstu izvora.",true); return;
        }
        if (!obrazlozenje) {javi("Ukratko opišite što izvadak dokazuje.",true); return;}
        const veza=isjecak===a.isjecak ? a.povezano[0] || "" : "";
        const obrazac={isjecak,obrazlozenje,veza,nakon:polje("nakon").checked,potpun:polje("potpun").checked,ubroji:polje("ubroji").checked};
        trazi("fieldset").disabled=true;
        javi("Izrađujem PDF i spremam izvor…");
        try {
          await spremi(izvor,stavka,obrazac,ctx,aktivno);
        } catch (err) {
          trazi("fieldset").disabled=false;
          javi(err.message||"Dokaz nije spremljen. Pokušajte ponovno.",true);
          return;
        }
        zatvori();
        app.gotovo(kod);
      };
    }
    dialog.showModal();
    if (ponovi) {izvor=ponovi.izvor; pregled(); return;}
    pocetak();
    if (opener.dataset.dkPostojeci) procitaj("prilog",opener.dataset.dkPostojeci);
  }

  const pripada=(x,p)=>x.id===p.potvrda.izvor_id && x.sha256===p.potvrda.sha256 && !jePotvrda(x);
  function ostali(lista=[]) {
    const potvrde=lista.filter(jePotvrda);
    return lista.filter(x=>!jePotvrda(x) && !potvrde.some(p=>pripada(x,p)));
  }
  function prikaz(d,i,podrucje="doprinos") {
    const lista=d?.dokazi||[];
    return lista.filter(jePotvrda).map(p=>{
      const z=p.potvrda, x=lista.find(x=>pripada(x,p));
      const obrana=podrucje==="mentorstvo",opci=podrucje!=="doprinos";
      const status=obrana?"Obrana":z.oznaka==="datum_pokretanja"?"Datum odluke":z.potpun?"Cijeli kriterij":"Dio kriterija";
      return '<div class="dk-zapis" data-dk-grupa="'+e(podrucje)+'" data-dk-i="'+e(i)+'" data-zapis="'+e(p.id)+'">'+
        '<div class="dk-potpis">Potvrda autora · '+e(oznakaDatuma(z.potvrdjeno_u))+' · '+status+'</div>'+
        izvorInfo(z)+(p.nepotpuno?'<p class="dk-greska">Nedostaje izvor ili PDF. Vratite cjelovitu ZIP arhivu ili uklonite zapis i ponovno dodajte dokaz.</p>':"")+
        '<details><summary>'+(opci?"Pogledajte izvadak i potvrđene podatke":"Kako izvor podupire "+e(z.oznaka)+"?")+'</summary>'+
        '<blockquote>'+e(z.isjecak)+'</blockquote>'+(z.veza?'<p class="sitno">'+e(z.veza)+'</p>':"")+
        (sazet(z.obrazlozenje)===sazet(z.isjecak)?"":'<p class="od-sadrzaj">'+e(z.obrazlozenje)+'</p>')+
        (p.nepotpuno?"":'<div class="gumbi"><span class="sitno">Spremljeni izvor</span>'+(x?app.veza(x):"Nije priložen")+'</div>')+'</details>'+
        '<div class="gumbi">'+(p.nepotpuno?"":app.veza(p)+'<button type="button" class="gumb mali" data-dk-radnja="preuzmi">Preuzmi PDF</button>')+
        '<button type="button" class="dk-natrag" data-dk-radnja="ukloni">Ukloni zapis</button></div><p role="status"></p></div>';
    }).join("");
  }
  async function radnja(b) {
    const red=b.closest(".dk-zapis");
    const podrucje=red.dataset.dkGrupa, i=red.dataset.dkI, opci=podrucje!=="doprinos";
    const d=opci?Z.opciDokaz.red(app.predmet(),podrucje,i,+i):app.predmet().doprinosi[+i];
    const p=d?.dokazi?.find(x=>x.id===red.dataset.zapis && jePotvrda(x));
    if (!p) return;
    try {
      if (b.dataset.dkRadnja==="preuzmi") {
        const z=await D.dohvati(p.prilog);
        if (!z) throw Error("PDF nije dostupan na uređaju. Vratite predmet iz ZIP arhive.");
        if (await Z.citanje.sha(z.podaci)!==p.sha256) throw Error("Sadržaj datoteke razlikuje se od spremljene potvrde.");
        app.preuzmi(new Blob([z.podaci],{type:"application/pdf"}),D.sigurnoIme(p.naziv));
        return;
      }
      const x=d.dokazi.find(x=>pripada(x,p) && x.izvor_potvrde===p.id);
      if (!confirm("Ukloniti potvrdu za "+(opci?p.potvrda.naziv:d.oznaka)+(x?" i pripadajući izvor":"")+"?"+
          (opci?" Podaci ostaju u obrascu.":""))) return;
      const dokazi=d.dokazi.filter(q=>q!==p && q!==x);
      const nova={...d,dokazi};
      if (d.opis_iz_potvrde===p.id) {
        delete nova.opis_iz_potvrde;
        if (d.ostvareno===sazet(p.potvrda.obrazlozenje)) {
          const drugi=dokazi.find(jePotvrda);
          nova.ostvareno=drugi?sazet(drugi.potvrda.obrazlozenje):"";
          if (drugi) nova.opis_iz_potvrde=drugi.id;
        }
      }
      if (podrucje!=="mentorstvo") {
        if (!dokazi.length) {nova.stanje="otvoreno"; if (podrucje!=="opci") nova.ubrojen=false;}
        else if (p.potvrda.potpun && !dokazi.some(q=>jePotvrda(q) && !q.nepotpuno && q.potvrda.potpun)) nova.stanje="za_potvrdu";
      }
      const promjena=opci?{podrucje,k:p.potvrda.oznaka,indeks:+i,stara:d,nova}:null;
      app.primijeni(d,nova,promjena);
      app.ocisti(p.prilog);
      if (x) app.ocisti(x.prilog);
      app.gotovo(p.potvrda.oznaka,promjena);
    } catch (err) {red.querySelector('[role="status"]').textContent=err.message;}
  }
  function povezi(veze) {
    app=veze;
    document.addEventListener("keydown",ev=>{
      if(ev.key==="Escape" && ev.target.closest?.("#katalog")) {
        ev.preventDefault();
        katalog(false);
      }
    });
    document.addEventListener("click",ev=>{
      if(ev.target.id==="dk-rucno" || ev.target.id==="dk-zatvori-popis") {
        katalog(ev.target.id==="dk-rucno" && ev.target.getAttribute("aria-expanded")!=="true");
        return;
      }
      const b=ev.target.closest("button[data-dk],button[data-opci-dokaz],button[data-dk-radnja]");
      if (!b) return;
      if (!b.hasAttribute("data-dk-radnja")) otvori(b);
      else radnja(b);
    });
    document.addEventListener("input",ev=>{
      if (ev.target.id!=="dk-trazi") return;
      const norm=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
      const upit=norm(ev.target.value).replace(/\brecenzij\w*\b/g,"recenz");
      const oznaka=/^[abc]\s*\d+$/.test(upit) ? upit.replace(/\s/g,"") : "";
      let ima=false;
      document.querySelectorAll("#katalog .katalog").forEach(ul=>{
        let uSkupini=false;
        for (const li of ul.children) {
          const sifra=norm(li.querySelector(".sifra").textContent);
          li.hidden=oznaka ? sifra!==oznaka : !(sifra+" "+norm(li.querySelector("b").textContent)).includes(upit);
          if (!li.hidden) uSkupini=ima=true;
        }
        ul.parentElement.hidden=!uSkupini;
      });
      document.querySelector("#dk-nema").hidden=ima;
    });
  }
  // JSON sadrži podatke o dokazu, ali ne i same datoteke. Iste mogu već biti na uređaju.
  async function provjeriUvoz(predmet,ids) {
    const svi=[...predmet.doprinosi,...Object.values(predmet.opci_uvjeti),...(predmet.horizontalni||[]),...predmet.mentorstva];
    for (const d of svi.filter(Boolean)) {
      for (const p of (d.dokazi || []).filter(jePotvrda)) {
        const x=d.dokazi.find(x=>pripada(x,p));
        delete p.nepotpuno;
        for (const a of [x,p]) {
          if (a && ids.has(a.prilog)) continue;
          const z=a && await D.dohvati(a.prilog).catch(()=>null);
          if (!z || await Z.citanje.sha(z.podaci)!==a.sha256) {
            p.nepotpuno=true;
            if ("ubrojen" in d) d.ubrojen=false;
            if (d.stanje==="dokumentirano") d.stanje="za_potvrdu";
            break;
          }
        }
      }
    }
    if (predmet.mentorstva.some(m=>m.dokazi?.some(x=>x.nepotpuno) && !m.dokazi.some(x=>jePotvrda(x) && !x.nepotpuno))) {
      for (const d of predmet.doprinosi) if (d.oznaka==="A1" && d.stanje==="dokumentirano") d.stanje="za_potvrdu";
    }
  }
  Z.dokazKriterija={povezi,uvod,gumb,prikaz,ostali,provjeriUvoz};
})(window.ZVANJE);
