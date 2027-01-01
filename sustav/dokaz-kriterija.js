/* Doprinosi, nastava, obrane i opći uvjeti. Izvornik se može spremiti odmah.
   Potvrda podatka i izrada pripadajućeg PDF-a zasebna su odluka. */
(function (Z) {
  "use strict";
  const D=Z.datoteke, P=Z.pohrana;
  const e=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const sazet=s=>String(s??"").replace(/\s+/g," ").trim();
  const opis={web:"Tekst javne stranice",tekst:"Ručno zalijepljen tekst",pdf:"PDF s javne poveznice",datoteka:"Priložena datoteka"};
  const zaglavlje=z=>[opis[z.vrsta],z.naslov,z.url].filter(Boolean).join("\n")+"\n\n";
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
  async function datoteka(file,progress,url="",samoPrilog=false) {
    const vrsta=url?"pdf":"datoteka";
    const ime=file.name;
    const valid=D.provjeri(ime,file.type,file.size);
    if (!valid.ok) throw Error(valid.poruka);
    const z={tekst:"",vrsta,url,naslov:ime,file,ocr:false,kratko:false};
    if (samoPrilog) return z;
    const poruka=s=>{
      if(/^OCR · /.test(s)) z.ocr=true;
      if(/^(Pročitano |OCR nije uspio)/.test(s)) z.kratko=true;
      progress(s);
    };
    try {
      if (/\.(txt|docx)$/i.test(ime)) {
        z.tekst=await Z.citanje.extract(file,ime,{report:true});
        if (/\.txt$/i.test(ime) && file.size>600000) z.kratko=true;
      } else if (/\.pdf$/i.test(ime) || /^image\//.test(D.vrsta(ime,file.type))) {
        z.tekst=await Z.ocr.read(file,ime,{maxPages:80,report:true,progress:poruka});
      }
      if(z.tekst.length>=600000) z.kratko=true;
    } catch {
      // Neuspjelo čitanje teksta ne smije spriječiti prilaganje izvorne datoteke.
      z.tekst="";
    }
    return z;
  }

  async function ucitaj(nacin,unos,progress,samoPrilog=false,signal) {
    let izvor;
    if (nacin==="file") izvor=await datoteka(unos,progress,"",samoPrilog);
    else if (nacin==="projekt") izvor=Z.projekt.izvor(unos,await Z.veze.crosbi({projekt:unos},signal));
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
    if (!izvor.file && !izvor.tekst) throw Error("Nema čitljivog teksta. Učitajte dokument ili zalijepite tekst.");
    izvor.dohvaceno=sad();
    if (!izvor.file) {
      // Ne spremamo HTML, izvršni sadržaj, kolačiće ni vanjske resurse.
      izvor.file=new File([zaglavlje(izvor),izvor.tekst],"Izvadak.txt",{type:"text/plain"});
    }
    izvor.bajtovi=await izvor.file.arrayBuffer();
    izvor.sha256=await Z.citanje.sha(izvor.bajtovi);
    return izvor;
  }
  function obnoviIzvor(izvor,d) {
    if (!d) return;
    if (d.sha256 && d.sha256!==izvor.sha256) throw Error("Sadržaj priloga razlikuje se od spremljenog. Vratite izvornu arhivu.");
    izvor.spremljen=d.prilog;
    if (d.naziv) {
      izvor.spremljeniNaziv=d.naziv;
      if (izvor.vrsta==="datoteka") izvor.naslov=d.naziv;
    }
    const meta=d.izvor_dokaza;
    if (!meta || !["web","tekst","pdf"].includes(meta.vrsta) || typeof meta.naslov!=="string" ||
        typeof meta.dohvaceno!=="string" || !oznakaDatuma(meta.dohvaceno)) return;
    let url="";
    try { if (d.url) url=Z.veze.adresa(d.url); }
    catch { return; }
    if (!url && meta.vrsta!=="tekst") return;
    const podaci={vrsta:meta.vrsta,naslov:meta.naslov.slice(0,240),dohvaceno:meta.dohvaceno,url};
    if (meta.vrsta!=="pdf") {
      // Opis i adresa u zaglavlju snimke nisu dio izvornog teksta za citiranje.
      const pocetak=zaglavlje(podaci);
      if (!izvor.tekst.startsWith(pocetak)) return;
      izvor.tekst=izvor.tekst.slice(pocetak.length);
    } else if (!/\.pdf$/i.test(izvor.file.name)) return;
    Object.assign(izvor,podaci);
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
  async function spremi(izvor,stavka,obrazac,ctx,aktivno) {
    const {predmet,rezim,dan}=ctx, k=stavka.kriterij;
    const promjena=obrazac.promjena;
    const d=promjena?promjena.stara:predmet.doprinosi.find(x=>x.rezim===rezim && x.oznaka===k.oznaka);
    const ponovljen=d?.dokazi?.some(x=>jePotvrda(x) && x.potvrda.sha256===izvor.sha256);
    // Novi odabir iz istog popisa obrana dobiva vlastitu potvrdu samo za nove zapise.
    const obraneA1=k.oznaka==="A1" && obrazac.obrane?.length;
    if (ponovljen && (!obraneA1 || obrazac.obrane.some(r=>Z.mentorstvaUvoz.postoji(r,predmet.mentorstva))))
      throw Error("Ovaj je izvor već potvrđen za odabrani kriterij. Spremljeni zapis možete otvoriti uz kriterij.");
    const provjeri=()=>{
      if (!aktivno() || app.predmet()!==predmet || app.rezim()!==rezim)
        throw Error("Predmet ili postupak se promijenio. Ponovno otvorite dokaz.");
    };
    provjeri();
    const id=P.noviId(), postoji=d?.dokazi?.find(x=>x.prilog && x.sha256===izvor.sha256 && !jePotvrda(x) && !x.izvor_potvrde);
    const izvorId=postoji?.id || P.noviId();
    const sufiks=k.oznaka+"-"+izvor.sha256.slice(0,8)+(k.oznaka==="mentorstvo" || ponovljen?"-"+id.slice(-6):"");
    // Kod uzastopnih potvrda iz istog dokumenta u arhivi je dovoljan jedan izvornik.
    const zajednicki=!postoji && await D.zajednickiIzvor(D.priloziPredmeta(predmet),izvor.sha256,Z.citanje.sha,izvor.spremljen);
    if(!postoji && izvor.spremljen && !zajednicki) throw Error("Izvorni prilog nije dostupan. Provjerite izvornik u arhivi.");
    const imeIzvora=postoji?.naziv || izvor.spremljeniNaziv || (izvor.vrsta==="web"||izvor.vrsta==="tekst" ? "Izvadak-"+sufiks+".txt" : D.sigurnoIme(izvor.file.name));
    const zapis={verzija:1,potvrdjeno:true,oznaka:k.oznaka,naziv:k.naziv,trazi:obrazac.trazi||k.trazi,propis:k.izvor,rezim,
      ime:ctx.ime,ustanova:predmet.pristupnik.ustanova || "",naslov:izvor.naslov,url:izvor.url,vrsta:izvor.vrsta,
      datoteka:imeIzvora,izvor_id:izvorId,sha256:izvor.sha256,dohvaceno:izvor.dohvaceno,potvrdjeno_u:sad(),
      isjecak:obrazac.isjecak,obrazlozenje:obrazac.obrazlozenje,potpun:obrazac.potpun,
      ocr:!!izvor.ocr,ograniceno:!!izvor.kratko};
    // Isti skup polja prije i poslije JSON kopije za pregled isprava.
    if (obrazac.nakon!==undefined) zapis.nakon_izbora=obrazac.nakon;
    if (obrazac.veza!==undefined) zapis.veza=obrazac.veza;
    if (promjena) zapis.podrucje=promjena.podrucje;
    if (obrazac.satnica) zapis.satnica=obrazac.satnica;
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
      if (zajednicki) {
        lista.push({...privitak(zajednicki,izvorId,izvor.sha256,dan),naziv:imeIzvora,izvor_potvrde:id});
      } else if (postoji) {
        const orig=await D.dohvati(postoji.prilog);
        if (!orig || await Z.citanje.sha(orig.podaci)!==izvor.sha256) throw Error("Izvorni prilog nije dostupan. Uklonite neispravnu vezu ili vratite arhivu s prilozima.");
        if (!postoji.id) lista[lista.indexOf(postoji)]={...postoji,id:izvorId};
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
        izvor.spremljeniNaziv=imeIzvora;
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
      app.primijeni(d,nova,undefined,obrazac.obrane);
    } catch (err) {
      dodani.forEach(app.ocisti);
      throw err;
    }
  }

  function gumb(kod,prilog) {
    return '<button type="button" class="gumb mali dk-gumb" data-dk="'+e(kod)+'" '+
      (prilog?'data-dk-postojeci="'+e(prilog.prilog)+'" aria-label="Provjeri prilog '+e(prilog.naziv)+' za '+e(kod)+'">Provjeri':
        'aria-label="Dodaj dokaz za '+e(kod)+'">Dodaj dokaz')+'</button>';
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
    if (!opci && !odabrani) return;
    const indeks=opener.dataset.obrana==null?null:Number(opener.dataset.obrana);
    const dialog=document.createElement("dialog");
    dialog.className="dk"; dialog.setAttribute("aria-labelledby","dk-naslov");
    const trazi=s=>dialog.querySelector(s), polje=ime=>trazi('[name="'+ime+'"]');
    const aktivno=()=>dialog.open && opener.isConnected;
    const zatvori=()=>dialog.close();
    dialog.addEventListener("close",()=>dialog.remove(),{once:true});
    document.body.appendChild(dialog);
    dialog.innerHTML='<header><h2 id="dk-naslov" tabindex="-1">Provjeri dokaz</h2><button class="gumb mali" type="button" data-zatvori>Zatvori</button></header>'+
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
    const projekt=/projek(?:t|at)/i.test(odabrani?.naziv||"");
    const kontrola=new AbortController();
    dialog.addEventListener("close",()=>kontrola.abort(),{once:true});
    function citacProjekta() {
      const cfg=document.documentElement.dataset;
      const javni=cfg.veze===undefined && Z.veze.stranicaProjekta();
      return javni?link(Z.veze.javniCitac,"Mrežni čitač Zvanja"):
        cfg.lokalno==="true"?"Lokalni čitač":cfg.veze==="true"&&cfg.racun?"Poslužitelj Zvanja":"";
    }
    function pomocProjekta() {
      const id=Z.projekt.broj(polje("url").value), citac=citacProjekta();
      const otvori=link(id?Z.projekt.poveznica(id):"https://www.croris.hr/projekti/",id?"Otvori projekt u CroRIS-u":"Pronađi projekt u CroRIS-u");
      trazi(".dk-url button").textContent=id || !polje("url").value.trim() ?
        (citac?"Dohvati projekt":"Unesi tekst projekta"):"Provjeri poveznicu";
      trazi(".dk-projekt-uputa").innerHTML=otvori+". "+(citac?
        citac+" šalje CroRIS-u samo broj projekta. Za druge izvore unesite javnu adresu bez pristupnog koda.":
        "Za rad bez čitača otvorite javni zapis i zalijepite tekst na ovom uređaju.");
    }
    let adresa=profil,rucno="",izvor,izvori=[],upozorenja=[],prilog=false;
    function pocetak() {
      javi("");
      trazi("h2").textContent=opci?"Dodaj dokaz":"Dodaj dokaz · "+cilj;
      korak.innerHTML=(odabrani?uvjet(odabrani):'<p>Odaberite dokument za nastavu ili opće uvjete. Prije spremanja provjerite kojem uvjetu pripada.</p>')+
        '<fieldset><div class="dk-upload"><label class="gumb puni ucitaj">Odaberi datoteke'+
        '<input class="vh" type="file" name="file" multiple aria-describedby="dk-format" accept="'+e(D.PRIHVACA)+'"></label>'+
        '<span class="sitno" id="dk-format">Možete odabrati više dokumenata odjednom. PDF, Word (.docx), tekst ili slika do 64 MiB po datoteci.</span></div>'+
        (profil && adresa===profil?'<p class="tekst">Profil je preuzet s Početka. Provjerite adresu prije dohvata. Sama poveznica ne potvrđuje ažurnost profila.</p>':"")+
        '<form class="dk-url"><label class="polje">'+(projekt?"CroRIS ID projekta ili javna poveznica":"Javna poveznica na stranicu ili PDF")+
        '<input type="text" inputmode="url" autocapitalize="off" spellcheck="false" required name="url" placeholder="'+(projekt?"123 ili https://…":"https://…")+'" autocomplete="off"></label>'+
        '<button class="gumb" type="submit">Provjeri poveznicu</button></form>'+
        (projekt?'<p class="sitno dk-projekt-uputa"></p>':'<p class="sitno">Unesite javnu adresu bez lozinke i pristupnog koda. Poveznica će biti vidljiva u izvješću.</p>')+
        '<details><summary>Zalijepi tekst izvora</summary>'+
        '<label class="polje">Kopirajte dio izvora. Ako ostavite poveznicu u gornjem polju, spremit ćemo je kao neprovjerenu.'+
        '<textarea name="tekst" maxlength="240000" rows="5"></textarea></label>'+
        '<button type="button" class="gumb" data-tekst>Pregledaj tekst</button></details></fieldset>';
      polje("url").value=adresa;
      polje("tekst").value=rucno;
      if(projekt) {
        polje("url").oninput=pomocProjekta;
        pomocProjekta();
      }
      trazi("form").onsubmit=ev=>{
        ev.preventDefault();
        const unos=polje("url").value, id=projekt && Z.projekt.broj(unos);
        if(id) {
          polje("url").value=Z.projekt.poveznica(id);
          if(!citacProjekta()) {
            trazi("details").open=true;
            polje("tekst").focus();
          } else procitaj("projekt",id);
        } else if(projekt && (/^\d+$/.test(unos.trim()) || /croris\.hr\/projekti\//i.test(unos))) {
          javi("Unesite broj projekta ili javnu poveznicu na jedan projekt u CroRIS-u.",true);
          polje("url").focus();
        } else procitaj("web",unos);
      };
      polje("file").onchange=ev=>{ if (ev.target.files.length) procitaj("file",[...ev.target.files]); };
      trazi("[data-tekst]").onclick=()=>{
        const id=projekt && Z.projekt.broj(polje("url").value);
        procitaj("tekst",{url:id?Z.projekt.poveznica(id):polje("url").value,tekst:polje("tekst").value});
      };
      dialog.scrollTop=0; polje("file").focus({preventScroll:true});
    }
    async function dokumenti(files) {
      // Više izdanja čuvamo zajedno. Čitanje pojedinog izvornika dostupno je nakon spremanja.
      if (files.length>1) {
        const zapisi=[], vidjeni=new Set();
        if (files.reduce((s,f)=>s+f.size,0)>D.NAJVECA_ARHIVA) throw Error("Odaberite manju skupinu dokumenata. Cijela arhiva može imati do 400 MB.");
        for (const [i,f] of files.entries()) {
          if (!aktivno()) return [];
          javi("Pripremam prilog "+(i+1)+" od "+files.length+"…");
          try {
            const z=await ucitaj("file",f,javi,true);
            if (vidjeni.has(z.sha256)) upozorenja.push(f.name+" · isti sadržaj već je na popisu.");
            else {vidjeni.add(z.sha256); zapisi.push(z);}
          } catch (err) { upozorenja.push(err.message); }
        }
        if (!zapisi.length) throw Error(upozorenja.join(" "));
        if (zapisi.length===1) return dokumenti([zapisi[0].file]);
        return zapisi;
      }
      const file=files[0];
      if (prilog || !/\.(pdf|png|jpe?g|webp|heic|tiff?)$/i.test(file.name)) return [await ucitaj("file",file,javi)];
      // Veliki sken ne mora zadržati korisnika koji želi samo sačuvati izvornik.
      const brzo=document.createElement("button");
      brzo.type="button"; brzo.className="gumb mali"; brzo.textContent="Nastavi bez čitanja teksta";
      korak.append(brzo);
      const preskoci=new Promise(resolve=>{
        brzo.onclick=()=>{brzo.remove(); resolve(null);};
      });
      const citanje=ucitaj("file",file,s=>{
        if (!brzo.isConnected) throw Error("Prekinuto čitanje teksta.");
        javi(s);
      });
      const zapis=await Promise.race([citanje,preskoci]);
      if (zapis) return [zapis];
      const z=await ucitaj("file",file,javi,true);
      z.preskocen=true;
      return [z];
    }
    async function procitaj(nacin,unos) {
      adresa=polje("url").value;
      rucno=polje("tekst").value;
      trazi("fieldset").disabled=true;
      javi(nacin==="projekt"?"Dohvaćam javne podatke o projektu…":nacin==="web"?"Dohvaćam javni izvor…":"Čitam dokument…");
      upozorenja=[];
      prilog=nacin==="prilog";
      try {
        if (prilog) {
          const z=await D.dohvati(unos);
          if (!z) throw Error("Prilog nije na ovom uređaju. Vratite arhivu s prilozima ili odaberite datoteku.");
          unos=[new File([z.podaci],z.naziv,{type:z.vrsta})];
          nacin="file";
        }
        izvori=nacin==="file"?await dokumenti(unos):[await ucitaj(nacin,unos,javi,false,kontrola.signal)];
        if (!aktivno()) return;
        izvor=izvori[0];
        if (prilog) {
          const d=opci?Z.opciDokaz.red(predmet,odabrani.podrucje,cilj,indeks):
            predmet.doprinosi.find(x=>x.rezim===rezim && x.oznaka===cilj);
          obnoviIzvor(izvor,d?.dokazi?.find(x=>x.prilog===opener.dataset.dkPostojeci));
        }
        pregled();
      } catch (err) {
        if (!dialog.open) return;
        pocetak();
        trazi("details").open=nacin==="tekst" || nacin==="projekt";
        if(nacin==="projekt") polje("tekst").focus();
        javi(err.message+(nacin==="projekt"?" Otvorite projekt u CroRIS-u i zalijepite tekst.":""),true);
      }
    }
    const analiza=kriterij=>opci?Z.opciAnaliza.analiziraj({tekst:izvor.tekst,katalog,kljuc:kriterij?.kljuc,
      ime:ctx.ime,datumIzbora:predmet.postupak.datum_posljednjeg_izbora}):Z.dokazAnaliza.analiziraj({tekst:izvor.tekst,kriterij,
      ime:ctx.ime,datumIzbora:predmet.postupak.datum_posljednjeg_izbora});
    async function spremiPriloge() {
      const odabir=katalog.find(x=>x.oznaka===polje("kod").value);
      if (!odabir || trazi("fieldset").disabled) return;
      trazi("fieldset").disabled=true;
      javi("Spremam priloge…");
      try {
        const promjena=await app.prilozi({ctx,odabir,indeks,izvori,opis:polje("opis")?.value.trim()||"",aktivno});
        zatvori();
        app.gotovo(odabir.oznaka,promjena);
      } catch (err) {
        trazi("fieldset").disabled=false;
        javi(err.message||"Prilog nije spremljen. Pokušajte ponovno.",true);
      }
    }
    function pregled() {
      javi("");
      const id=izvor.vrsta==="web" && Z.projekt.broj(izvor.url);
      const zapisProjekta=id && izvor.naslov==="CroRIS · projekt "+id;
      if (opci && !zapisProjekta && izvor.vrsta==="web" && /^https:\/\/(?:www\.)?croris\.hr\//i.test(izvor.url) && !izvor.tekst.includes(izvor.url)) {
        // Javna adresa nalazi se u zaglavlju spremljene tekstne snimke.
        izvor.tekst=izvor.url+"\n\n"+izvor.tekst;
      }
      const vise=izvori.length>1;
      const prijedlozi=odabrani || !izvor.tekst ? [] : analiza(null).alternative;
      const najbolji=odabrani || prijedlozi.find(x=>!ponovi?.gotovi.includes(x.kljuc)) || katalog.find(k=>k.oznaka==="nastava");
      const naslov=opci?"Provjerite podatke":cilj+" · "+odabrani.naziv;
      trazi("h2").textContent=naslov;
      const odabir=opci?(odabrani?'<details class="od-odabir"><summary><span></span> · Promijeni uvjet</summary>':"")+
        '<label class="polje">'+(odabrani?"Odabrani uvjet":"Provjerite odabir uvjeta")+
        '<select name="kod">'+katalog.map(k=>'<option value="'+e(k.oznaka)+'">'+
          (k.podrucje!=="horizontalni"?"":e(k.oznaka)+' · ')+e(k.naziv)+'</option>').join("")+'</select></label>'+(odabrani?"</details>":""):
        '<input type="hidden" name="kod" value="'+e(cilj)+'">';
      const popis=vise?'<div><strong>Odabrani prilozi ('+izvori.length+')</strong><ul class="dk-prilozi">'+
        izvori.map(x=>'<li><span>'+e(x.naslov)+'</span><span class="sitno">'+e(D.velicinaTekst(x.file.size))+'</span></li>').join("")+
        '</ul></div>':izvorInfo(izvor);
      const nemaTeksta=izvor.preskocen?"Preskočili ste čitanje teksta.":izvor.ocr?
        "Sken je ostao nečitljiv. Pokušajte s jasnijom slikom stranice ili zalijepite tekst.":"Nema čitljivog teksta.";
      const napomena=vise?"Za pojedinačni pregled nakon spremanja odaberite „Provjeri” uz prilog.":
        !izvor.tekst?nemaTeksta+(prilog?" Izvornik je već spremljen.":" Izvornik možete spremiti i bez izvatka."):"";
      const vecOpisan=!opci && predmet.doprinosi.some(x=>x.rezim===rezim && x.oznaka===cilj && sazet(x.ostvareno));
      const neobvezno=opci || prilog || vecOpisan?"":'<label class="polje">Opis doprinosa (neobvezno)'+
        '<textarea rows="2" name="opis" maxlength="900" placeholder="Primjerice, vaša uloga i razdoblje aktivnosti"></textarea></label>';
      const samoIzvor=opci && izvor.tekst;
      const spremanje=prilog && !opci?"":'<div class="dk-spremanje">'+neobvezno+
        '<div class="gumbi"><button type="button" class="gumb'+(samoIzvor?"":" puni")+'" data-dk-spremi>'+
        (vise?"Spremi priloge ("+izvori.length+")":izvor.tekst?"Spremi samo izvor":"Spremi prilog")+'</button>'+
        '<span class="sitno">'+(opci?"Bez promjene upisanih vrijednosti.":"Bez promjene zbroja.")+'</span></div></div>';
      korak.innerHTML=(ponovi?'<p class="od-spremljeno" role="note">Spremljeno · '+e(ponovi.naziv)+'. Odaberite sljedeći uvjet.</p>':"")+
        '<fieldset>'+odabir+popis+
        (zapisProjekta?'<div class="dk-projekt">'+e(izvor.tekst)+'</div><p class="sitno">'+
          (!izvor.tekst.includes("\nPočetak provedbe projekta:") || !izvor.tekst.includes("\nKraj provedbe projekta:")?"Razdoblje je nepotpuno. ":"")+
          'Provjerite podatke u izvorniku. Za svoju ulogu i ishod prijave priložite zasebnu ispravu. Spremanje izvora ne potvrđuje kriterij.</p>':"")+
        (upozorenja.length?'<div class="dk-greska">Preskočeno<ul>'+upozorenja.map(t=>'<li>'+e(t)+'</li>').join("")+'</ul></div>':"")+
        (napomena?'<p class="tekst">'+e(napomena)+'</p>':"")+
        (izvor.kratko?'<p>Pročitan je samo dio izvora. Provjerite obuhvaća li relevantne stranice.</p>':"")+
        (izvor.ocr && izvor.tekst?'<p>Tekst je prepoznat sa slike. Usporedite ga s izvornikom.</p>':"")+
        spremanje+
        (izvor.tekst?'<div class="fi-prijedlog"></div><details class="dk-puni"><summary>Pročitaj tekst izvora i označi drugi izvadak</summary>'+
        '<textarea aria-label="Tekst izvora" readonly rows="7" name="izvor"></textarea>'+
        '<button type="button" class="gumb mali" data-odaberi>Upotrijebi označeni tekst</button></details>'+
        '<div class="dk-podaci"></div>':"")+
        '<button type="button" class="dk-natrag" data-natrag>Odaberi drugi izvor</button></fieldset>';
      polje("kod").value=najbolji?.oznaka||najbolji?.kljuc||"";
      trazi("[data-natrag]").onclick=()=>{ponovi=null; pocetak();};
      if (!prilog) trazi("[data-dk-spremi]").onclick=spremiPriloge;
      if (opci) polje("kod").onchange=prikaziKriterij;
      if (izvor.tekst) {
        polje("izvor").value=izvor.tekst;
        trazi("[data-odaberi]").onclick=()=>{
          const t=polje("izvor"), tekst=t.value.slice(t.selectionStart,t.selectionEnd).trim();
          if (!polje("isjecak")) {polje("kod").focus(); return;}
          if (!tekst || tekst.length>1400) {javi("Označite odlomak do 1400 znakova.",true); return;}
          polje("isjecak").value=tekst;
          polje("isjecak").dispatchEvent(new Event("input",{bubbles:true}));
          trazi(".dk-puni").open=false;
          polje("isjecak").focus();
        };
      }
      if (opci || izvor.tekst) prikaziKriterij();
      dialog.scrollTop=0;
      (opci && !odabrani?polje("kod"):trazi("h2")).focus({preventScroll:true});
    }

    function prikaziKriterij() {
      javi("");
      const prijedlog=trazi(".fi-prijedlog");
      if(prijedlog) prijedlog.innerHTML=Z.formulacijeUI.uzDokaz(izvor.tekst,
        opci?katalog.find(x=>x.kljuc===polje("kod").value):odabrani,predmet);
      const naslov=trazi(".od-odabir summary span");
      if (naslov) naslov.textContent=polje("kod").selectedOptions[0]?.textContent||"Odabrani uvjet";
      const okvir=trazi(".dk-podaci");
      try { obrazacKriterija(okvir); }
      catch {
        if (okvir) okvir.innerHTML='<p class="tekst">Automatski pregled nije uspio. '+(prilog?"Izvornik je već spremljen.":"Izvornik možete spremiti i bez pregleda.")+'</p>';
      }
      const samo=trazi(".dk-spremanje");
      if (opci && samo && izvori.length===1) {
        const kod=polje("kod").value, vecSpremljen=prilog && kod===cilj;
        const gumb=samo.querySelector("button"), uputa=samo.querySelector(".sitno");
        const sati=okvir?.querySelector(".od-sati:not([hidden])");
        const obrane=okvir?.querySelector(".mu-pregled");
        if (okvir) {
          if ((sati || obrane) && !vecSpremljen) okvir.after(samo);
          else trazi(".dk-puni").before(samo);
        }
        gumb.onclick=vecSpremljen?zatvori:spremiPriloge;
        gumb.textContent=vecSpremljen?"Nastavi poslije":sati?"Spremi samo izvor bez upisa sati":
          obrane?"Spremi samo izvor bez upisa obrana":"Spremi prilog za kasnije";
        if (vecSpremljen) uputa.textContent="Prilog je već spremljen. Zatvaranjem se odbacuju nepotvrđene izmjene.";
        else if (kod!=="mentorstvo" || indeks!=null)
          uputa.textContent="Spremate samo izvor. Polja i potvrdne kućice možete ostaviti praznima.";
        if (kod==="nastava") uputa.textContent+=" Za sate i norme odaberite „Izračunaj iz priloga” u Nastavi.";
      }
      if (trazi(".dk-puni")) {
        const odabir=!!polje("isjecak");
        trazi("[data-odaberi]").hidden=!odabir;
        trazi(".dk-puni summary").textContent=odabir?"Pročitaj tekst izvora i označi drugi izvadak":"Pročitaj tekst izvora";
      }
    }
    function obrazacKriterija(okvir) {
      const kod=polje("kod").value;
      if (opci) {
        const napomena=trazi(".dk-spremanje .sitno");
        if (napomena) napomena.textContent=kod==="mentorstvo" && indeks==null ?
          "Bez potvrde pojedinih obrana izvor se čuva uz A1 u Doprinosima.":"Bez promjene upisanih vrijednosti.";
        if (!okvir) return;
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
      const k=stavka.kriterij, d=predmet.doprinosi.find(x=>x.rezim===rezim && x.oznaka===kod);
      async function potvrdi(obrazac) {
        const polja=trazi("fieldset");
        if (polja.disabled) return;
        polja.disabled=true;
        javi("Izrađujem PDF i spremam izvor…");
        try {
          await spremi(izvor,stavka,obrazac,ctx,aktivno);
        } catch (err) {
          polja.disabled=false;
          javi(err.message||"Dokaz nije spremljen. Pokušajte ponovno.",true);
          return;
        }
        zatvori();
        app.gotovo(kod);
      }
      if (kod==="A1" && Z.mentorstvaUvoz?.pregled({ctx,izvor,okvir,javi,kriterij:k,spremi:potvrdi})) {
        // Za prepoznate obrane glavna je radnja spremanje odabranih zapisa.
        const samo=trazi("[data-dk-spremi]");
        if (samo) {
          samo.classList.remove("puni");
          samo.textContent="Spremi samo izvor bez upisa obrana";
          polje("opis")?.closest("label").remove();
          trazi(".dk-spremanje").querySelector("span").remove();
          okvir.after(trazi(".dk-spremanje"));
        }
        return;
      }
      const a=analiza(k);
      okvir.innerHTML='<div class="dk-pdf"><h3>Potvrda za izvješće'+(prilog?"":" (neobvezno)")+'</h3>'+
        '<p class="sitno">Provjerite izvadak i odaberite što potvrđujete. Spremit ćete izvor i zaseban PDF s potvrdom.</p></div>'+
        (ctx.izPopisa[kod]?'<p>Za provjeru broja radova upišite pojedinačne obrane u odjeljku Nastava i opći uvjeti.</p>':"")+
        '<form class="dk-potvrda"><label class="polje">Izvadak iz izvora'+
        '<textarea required rows="3" maxlength="1400" name="isjecak" placeholder="Označite odlomak u tekstu izvora."></textarea></label>'+
        (a.podudaranje==="nema"?'<p class="tekst">Nismo pronašli izvadak za '+e(kod)+'. Možete ga označiti u tekstu izvora.</p>':
          '<details class="dk-rezultat"'+(a.podudaranje==="jasno"?"":" open")+'><summary>Što provjeriti u izvatku</summary>'+
          '<p>'+e(a.povezano.join(" "))+'</p><ul>'+a.provjeriti.map(x=>'<li>'+e(x)+'</li>').join("")+'</ul></details>')+
        (!polje("opis")?'<label class="polje">Opis za potvrdu (neobvezno)<textarea rows="2" name="opis" maxlength="900"></textarea></label>':"")+
        (sazet(d?.ostvareno)?'<p class="sitno">Vaš postojeći opis doprinosa ostaje sačuvan.</p>':"")+
        '<label class="kvacica"><input type="checkbox" name="potvrdi" required>Potvrđujem da se izvadak odnosi na mene i podupire '+e(kod)+'.</label>'+
        '<div class="dk-izbor"><label class="kvacica"><input type="checkbox" name="nakon">Ostvareno nakon posljednjeg izbora</label>'+
        '<label class="kvacica"><input type="checkbox" name="potpun">Potvrđujem da je cijeli kriterij ispunjen.</label>'+
        '<label class="kvacica"><input type="checkbox" name="ubroji">Ubroji '+e(kod)+' u moj zbroj</label></div>'+
        '<p class="sitno dk-ucinci"></p><div class="gumbi"><button type="submit" class="gumb puni">Spremi dokaz i PDF</button></div></form>';
      polje("isjecak").value=a.isjecak;
      polje("nakon").checked=!!d?.nakon_izbora;
      polje("ubroji").checked=!!d?.ubrojen;
      function osvjezi() {
        const pun=polje("potpun").checked || d?.stanje==="dokumentirano";
        trazi(".dk-ucinci").textContent=(pun?"Stanje kriterija bit će „Dokumentirano”.":"Kriterij ostaje na provjeri dok ne potvrdite cijeli uvjet.")+
          (!polje("ubroji").checked?" Spremit ćete dokaz bez ubrajanja.":!pun?" Ubrojen je samo uvjetno.":"");
      }
      osvjezi();
      const forma=trazi(".dk-potvrda");
      const izmjena=ev=>{
        javi("");
        if (ev.target.tagName==="TEXTAREA") {
          polje("potvrdi").checked=false;
          polje("potpun").checked=false;
          if (ev.target.name==="isjecak" && trazi(".dk-rezultat")) trazi(".dk-rezultat").hidden=true;
        }
        osvjezi();
      };
      forma.oninput=izmjena;
      if (!prilog) polje("opis").oninput=izmjena;
      forma.onsubmit=async ev=>{
        ev.preventDefault();
        if (!polje("potvrdi").checked || trazi("fieldset").disabled) return;
        const isjecak=polje("isjecak").value.trim();
        if (!isjecak || isjecak.length>1400 || !izvor.tekst.includes(isjecak)) {
          javi("Izvadak mora biti doslovan dio izvora. Označite ga u tekstu izvora.",true); return;
        }
        const veza=isjecak===a.isjecak ? a.povezano[0] || "" : "";
        await potvrdi({isjecak,obrazlozenje:polje("opis").value.trim()||isjecak,veza,nakon:polje("nakon").checked,
          potpun:polje("potpun").checked,ubroji:polje("ubroji").checked});
      };
    }
    dialog.showModal();
    if (ponovi) {izvor=ponovi.izvor; izvori=[izvor]; pregled(); return;}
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
      const satnica=z.oznaka==="nastava" && z.satnica;
      const status=obrana?"Obrana":z.oznaka==="datum_pokretanja"?"Datum odluke":z.potpun?"Cijeli kriterij":"Dio kriterija";
      return '<div class="dk-zapis" data-dk-grupa="'+e(podrucje)+'" data-dk-i="'+e(i)+'" data-zapis="'+e(p.id)+'">'+
        '<div class="dk-potpis">Potvrda autora · '+e(oznakaDatuma(z.potvrdjeno_u))+' · '+status+'</div>'+
        izvorInfo(z)+(p.nepotpuno?'<p class="dk-greska">Nedostaje izvor ili PDF. Vratite cjelovitu ZIP arhivu ili uklonite zapis i ponovno dodajte dokaz.</p>':"")+
        (satnica?'<p class="od-sadrzaj">'+e(z.obrazlozenje)+'</p>':"")+
        '<details><summary>'+(opci?"Pogledajte izvadak i potvrđene podatke":"Kako izvor podupire "+e(z.oznaka)+"?")+'</summary>'+
        '<blockquote>'+e(z.isjecak)+'</blockquote>'+(z.veza?'<p class="sitno">'+e(z.veza)+'</p>':"")+
        (satnica || sazet(z.obrazlozenje)===sazet(z.isjecak)?"":'<p class="od-sadrzaj">'+e(z.obrazlozenje)+'</p>')+
        (p.nepotpuno?"":'<div class="gumbi"><span class="sitno">Spremljeni izvor</span>'+(x?app.veza(x):"Nije priložen")+'</div>')+'</details>'+
        '<div class="gumbi">'+(p.nepotpuno?"":app.veza(p)+'<button type="button" class="gumb mali" data-dk-radnja="preuzmi">Preuzmi PDF</button>')+
        (x?Z.formulacijeUI.gumb(x):"")+'<button type="button" class="dk-natrag" data-dk-radnja="ukloni">Ukloni zapis</button></div><p role="status"></p></div>';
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
    document.addEventListener("click",ev=>{
      const b=ev.target.closest("button[data-dk],button[data-opci-dokaz],button[data-dk-radnja]");
      if (!b) return;
      if (!b.hasAttribute("data-dk-radnja")) otvori(b);
      else radnja(b);
    });
  }
  // JSON sadrži podatke o dokazu, ali ne i same datoteke. Iste mogu već biti na uređaju.
  async function provjeriUvoz(predmet,ids) {
    await Z.recenzije.provjeriUvoz(predmet,async a=>{
      if(ids.has(a.prilog)) return true;
      const z=await D.dohvati(a.prilog).catch(()=>null);
      return !!z && await Z.citanje.sha(z.podaci)===a.sha256;
    });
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
  Z.dokazKriterija={povezi,gumb,prikaz,ostali,provjeriUvoz,obnoviIzvor};
})(window.ZVANJE);
