/* Prijedlozi na temelju postojeće ocjene i popisa isprava. Bez promjena predmeta.
   Automatski se smije otvoriti samo prazan obrazac za pregled izvora. */
(function(root) {
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const M=node?require("./motor.js"):root.ZVANJE.motor;
  const E=node?require("./evidencija.js"):root.ZVANJE.evidencija;
  const N=node?require("./nastava.js"):root.ZVANJE.nastava;
  const otvoren=u=>u && (u.stanje==="otvoreno" || u.stanje==="za_potvrdu");
  const korak=(ekran,id,naslov,razlog,akcija,cilj,opcije)=>({ekran,id,naslov,razlog,akcija,cilj,...opcije});

  function doprinosi({predmet:p,put,pravila}) {
    const u=put?.uvjet("doprinosi");
    if (!otvoren(u)) return [];
    const rezultat=[];
    const popis=pravila?.rezimi?.[put.rezim]?.doprinosi?.popis;
    for (const [i,d] of p.doprinosi.entries()) {
      if (d.rezim!==put.rezim || !d.ubrojen) continue;
      const oc=put.doprinosi?.[i];
      const id="doprinos-"+i, stanje='[data-a="stanje-doprinosa"][data-i="'+i+'"]';
      if (put.vrsta==="reizbor" && !d.nakon_izbora) {
        rezultat.push(korak("doprinosi",id,"Provjerite razdoblje za "+d.oznaka,
          "Označeni doprinos nije evidentiran nakon posljednjeg izbora. Provjerite datum u izvoru.",
          "Provjerite razdoblje",d.dodan_u_aplikaciji?'[data-a="doprinos-kvacica"][data-i="'+i+'"]':stanje));
      } else if (oc?.neispunjeno && oc.prebrojano?.popis==="mentorstva") {
        rezultat.push(korak("opci",id,"Provjerite obrane za "+d.oznaka,
          "Broj obrana u odabranom razdoblju · "+oc.prebrojano.broj+" od potrebnih "+oc.prebrojano.najmanje+". Provjerite popis i datume.",
          "Prikažite obrane","#mentorstva"));
      } else if (otvoren(oc||d)) {
        const novi=!d.dokazi?.length && /^[ABC]\d+$/.test(d.oznaka);
        const razlog=u.otvoreni?.includes(d.oznaka)
          ?"Doprinos je označen, ali još se ne broji. Provjerite što izvor potvrđuje."
          :novi?"Doprinos je u radnom zbroju. Povežite ga s izvorom prije potvrde cijelog kriterija."
            :"Provjerite pokriva li dokaz cijeli kriterij. Djelomičan dokaz možete ostaviti na provjeri.";
        rezultat.push(korak("doprinosi",id,"Provjerite doprinos "+d.oznaka,
          razlog,
          novi?"Dodajte dokaz za "+d.oznaka:"Pregledajte "+d.oznaka,
          novi?'[data-kriterij="'+d.oznaka+'"] [data-dk]:not([data-dk-postojeci])':stanje,
          novi?{klik:true}:{}));
      }
      if (rezultat.length===2) break;
    }
    if (!u.scenarij?.ispunjeno && u.stanje==="otvoreno") {
      const i=p.doprinosi.findIndex((d,i)=>d.rezim===put.rezim && !d.ubrojen && d.stanje==="dokumentirano"
        && (put.vrsta!=="reizbor" || d.nakon_izbora) && !put.doprinosi?.[i]?.neispunjeno);
      if (i>=0 && !rezultat.length) {
        const kod=p.doprinosi[i].oznaka;
        rezultat.push(korak("doprinosi","doprinos-"+i,"Želite li ubrojiti "+kod+"?",
          "Dokumentirani doprinos nije označen za zbroj. Označite Ubroji samo ako ga želite prijaviti.",
          "Do odabira za "+kod,'[data-a="ubroji-doprinos"][data-i="'+i+'"]'));
      }
      if(popis) rezultat.push(korak("doprinosi","doprinos-katalog","Odaberite kriterij",
        "Potrebno je "+u.potrebno+". Označite ispunjene kriterije. Dokaze možete dodati uz svaki od njih.",
        "Pronađite kriterij","#dk-trazi"));
    }
    return rezultat;
  }

  function opci({predmet:p,put,pravila}) {
    if (!put) return [];
    const rezultat=[], ostalo=[], uvjeti=p.opci_uvjeti || {};
    const n=put.uvjet("nastava");
    if (otvoren(n)) {
      const reizbor=put.vrsta==="reizbor", sati=uvjeti.nastava?.redovi?.length || uvjeti.nastava?.zbrojevi?.length;
      const novo=n.ostvareno_broj==null && !sati && !E.izvor(p,"11").files.length;
      const polje=reizbor?"normi_nakon_izbora":"normi_kumulativno";
      const opis="Za ovaj postupak provjeravaju se godišnje norme "+(reizbor?"nakon posljednjeg izbora":"kumulativno")+". ";
      if(N.cekaCitanje(p,n))rezultat.push(korak("opci","opci-nastava","Izračunajte normu iz priloga",
        opis+"Pregledajte prepoznate sate i provjerite osnovu prije prijenosa normi.","Do izračuna iz priloga",'[data-nt="izracun"]'));
      else rezultat.push(korak("opci","opci-nastava","Provjerite nastavnu normu",
        opis+(novo?"Iz potvrde možete preuzeti podatke i provjeriti ih prije spremanja.":
          n.ostvareno_broj==null?(sati?"Provjerite kolegije i osnovu izračuna ili unesite godišnje norme iz potvrde.":"Usporedite priloženu potvrdu s brojem normi u predmetu."):
          "Upisano je "+n.ostvareno+", a potrebno "+n.potrebno+". Provjerite podatke i stanje dokaza."),
        novo?"Dodajte potvrdu":"Provjerite nastavu",
        novo?'[data-opci-dokaz="nastava"]:not([data-dk-postojeci])':'[data-a="nastava"][data-k="'+polje+'"]',
        novo?{klik:true}:{}));
    }
    const kljucevi={doktorat:["doktorat","5"],upisnik:["upisnik","7"],nastupno:["nastupno_predavanje","nastupno"],
      anketa:["anketa","12"],croris:["croris","13"],dodatni:["dodatni_uvjeti","14"]};
    const razlozi={
      doktorat:"Usporedite naziv i datum stjecanja doktorata s ispravom.",
      upisnik:"Usporedite podatke o upisu s izvatkom ili potvrdom.",
      nastupno:"Provjerite ocjenu i datum nastupnog predavanja u ispravi.",
      anketa:"Provjerite odnosi li se ocjena nastave na traženo razdoblje.",
      croris:"Poveznica na profil omogućuje uvoz radova. Zasebno provjerite je li profil ažuran.",
      dodatni:"Provjerite s ustanovom koji se dodatni kriteriji primjenjuju na vaš postupak."
    };
    for (const [id,[k,stavka]] of Object.entries(kljucevi)) {
      const u=put.uvjet(id);
      if (!otvoren(u)) continue;
      const zapis=uvjeti[k], novi=!zapis?.vrijednost && !zapis?.redovi?.length && id!=="dodatni" && !E.izvor(p,stavka).files.length;
      const koraci=zapis?.vrijednost || zapis?.dokazi?.length || zapis?.redovi?.length ? rezultat:ostalo;
      koraci.push(korak("opci","opci-"+id,u.naziv,razlozi[id],novi?"Dodajte dokaz":"Prikažite uvjet",
        novi?'[data-opci-dokaz="'+k+'"]:not([data-dk-postojeci])':'[data-uvjet="'+k+'"]',novi?{klik:true}:{}));
    }
    const h=put.uvjet("horizontalni");
    if (otvoren(h)) {
      const popis=pravila?.rezimi?.[put.rezim]?.horizontalni?.popis;
      const red=popis?.find(k=>p.horizontalni?.some(x=>x.oznaka===k.oznaka && x.ubrojen && otvoren(x)));
      (red?rezultat:ostalo).push(korak("opci","opci-horizontalni",red?"Provjerite kriterij "+red.oznaka:"Odaberite horizontalne kriterije",
        "Potrebno je "+h.potrebno+". Usporedite dokaz s opisom kriterija prije uključivanja u zbroj.",
        "Prikažite kriterije",red?'[data-uvjet="'+red.oznaka+'"]':"#horizontalni"));
    }
    if (!p.postupak.datum_pokretanja && p.odbor?.stavke?.some(s=>s.id==="2" && s.dokazi.length)) {
      rezultat.unshift(korak("opci","opci-pokretanje","Provjerite datum pokretanja postupka",
        "Uz odluku postoji prilog. Ako potvrđuje datum pokretanja, upišite ga za izračun rokova.",
        "Prikažite datum",'[data-a="postupak"][data-k="datum_pokretanja"]'));
    }
    return rezultat.concat(ostalo).slice(0,3);
  }

  function dopune({predmet:p,ocjena,put,rucno}) {
    if (!put && !rucno) return [];
    const redovi=E.pregled(p,ocjena);
    const otvorene=new Set(E.otvoreno(p,ocjena,redovi).filter(d=>d.prati).map(d=>d.id));
    const sve=redovi.filter(d=>otvorene.has(d.id) && d.kategorija!=="Ustanova");
    const provjera=sve.find(d=>d.logs.length?d.more:d.code==="provjera" && d.files.length);
    const pribaviti=sve.find(d=>!d.logs.length && d.code==="otvoreno" && (d.prim===true || d.vrsta==="Obvezno"));
    const rezultat=[];
    if (provjera) rezultat.push(korak("dopune","dopuna-"+provjera.id,provjera.naziv,
      provjera.logs.length?"Uz predanu stavku postoje i druge datoteke. Provjerite što je stvarno predano.":
      "U predmetu već postoji prilog. Provjerite što potvrđuje prije promjene stanja. Predaju bilježite zasebno.",
      "Provjerite priloge","#ev-detalji",{dopuna:provjera.id}));
    if (pribaviti) rezultat.push(korak("dopune","dopuna-"+pribaviti.id,pribaviti.naziv,
      pribaviti.id==="1"?"Zahtjev je još otvoren. Pregledajte tekst i primatelja. Slanje obavljate sami.":
        "Ova je stavka još otvorena. Provjerite tko izdaje ispravu i po potrebi pripremite dopis.",
      "Otvorite stavku","#ev-detalji",{dopuna:pribaviti.id}));
    if (rucno && !rezultat.length) rezultat.push(korak("dopune","dopuna-rucno","Pronađite ispravu",
      "Popis je orijentacijski. Pronađite ispravu po nazivu i provjerite s ustanovom treba li vam.",
      "Pretražite popis","#ev-trazi"));
    return rezultat;
  }

  function izvjesce({predmet:p,put,rucno,vlastiti}) {
    if (!put && !rucno) return [];
    const rezultat=[], pr=p.pristupnik, odbor=p.odbor || {};
    const ime=!!pr.ime && pr.ime!=="Ime i prezime";
    if ((!ime || !pr.ustanova) && (vlastiti || rucno)) {
      rezultat.push(korak(rucno?"izvjesce":"pocetak","izvjesce-naslovnica","Dopunite naslovnicu",
        "Ime i ustanova prenose se u nacrt izvješća. Sačuvani podatak možete ispraviti na jednom mjestu.",
        ime?"Upišite ustanovu":"Upišite ime",'[data-a="pristupnik"][data-k="'+(ime?"ustanova":"ime")+'"]'));
    }
    const prilozi=(odbor.stavke||[]).flatMap(s=>s.dokazi);
    if (ime && prilozi.some(d=>!d.opis && !d.nepotpuno)) {
      rezultat.push(korak("izvjesce","izvjesce-analiza","Pregledajte podatke iz priloženih isprava",
        "Isprave su već učitane. Pregled možete pokrenuti bez ponovnog učitavanja i odabrati što želite uvesti.",
        "Do pregleda isprava","#analiza-start"));
    } else if (!prilozi.length && !M.radoviZaVrednovanje(p).length && !odbor.radovi && !odbor.zivotopis) {
      rezultat.push(korak("izvjesce","izvjesce-isprave","Odaberite stavku za prvu ispravu",
        "Odabir stavke povezuje dokument s dijelom nacrta. Prije uvoza možete pregledati prijedloge.",
        "Odaberite stavku","#rl-odabir"));
    }
    if (rucno && M.radoviZaVrednovanje(p).length) {
      rezultat.push(korak("izvjesce","izvjesce-pregled-radova","Provjerite radove u nacrtu",
        "Bibliografski podaci već su uneseni. Provjerite njihov prikaz i dopunite opis svojeg doprinosa.",
        "Pregledajte radove",'[data-rucno="radovi"] > summary'));
    } else if (rucno && !odbor.radovi) {
      rezultat.push(korak("izvjesce","izvjesce-radovi","Opišite radove u nacrtu",
        "Za ovo polje nema automatskog bodovanja. Bibliografske podatke i opis možete unijeti izravno u izvješće.",
        "Uredite radove",'[data-odbor="radovi"]'));
    }
    const nedovrseno=put?.uvjeti.filter(u=>otvoren(u)).length;
    rezultat.push(korak("izvjesce","izvjesce-izvoz","Pregledajte postavke i preuzmite nacrt",
      nedovrseno?"Broj uvjeta koji još čekaju dokaz ili provjeru · "+nedovrseno+". Nacrt možete preuzeti odmah i dopuniti ga poslije.":
      "Provjerite opseg izvješća. Word možete urediti, a ZIP čuva i učitane isprave.",
      "Do preuzimanja",'[data-a="izradi-izvjesce"]'));
    return rezultat;
  }

  function vodicUvjeti(ctx) {
    return {doprinosi:doprinosi(ctx),opci:opci(ctx),dopune:dopune(ctx),izvjesce:izvjesce(ctx)};
  }
  if (node) module.exports=vodicUvjeti;
  else root.ZVANJE.vodicUvjeti=vodicUvjeti;
})(typeof window==="undefined"?globalThis:window);
