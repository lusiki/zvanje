/* Provjera sadržaja stvarno izvezenog Worda, samo iz izmišljenih podataka. */
"use strict";
const path = require("node:path");
const assert = require("node:assert/strict");
const T = require("./pomocno.js");
const O = require(path.join(T.KORIJEN,"sustav/odbor.js"));
const Zip = require(path.join(T.KORIJEN,"sustav/jszip.min.js"));

async function procitaj(buffer) {
  const zip = await Zip.loadAsync(buffer,{checkCRC32:true});
  const xml = await zip.file("word/document.xml").async("string");
  const rels = await zip.file("word/_rels/document.xml.rels").async("string");
  const meta = await zip.file("docProps/core.xml").async("string");
  const tekst = xml.replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
  const cijeli = xml + rels + meta;
  assert.ok(!/\b(?:NaN|undefined|Infinity)\b|\[object Object\]/.test(cijeli),"Neispravna vrijednost u datoteci.");
  assert.ok(!Object.keys(zip.files).some(p=>p.endsWith(".pdf")),"Word mora sadržavati samo kazalo isprava.");
  return {xml,rels,meta,tekst,cijeli};
}

function sadrzi(tekst,...dijelovi) {
  for (const d of dijelovi) assert.ok(tekst.includes(d),"Nedostaje tekst „" + d + "“.");
}
function neSadrzi(tekst,...dijelovi) {
  for (const d of dijelovi) assert.ok(!tekst.includes(d),"Neočekivan tekst „" + d + "“.");
}
function prilog(tekst,n) {
  const pocetak = tekst.indexOf("PRILOG " + n + ".");
  const kraj = tekst.indexOf(n===17 ? "RADNI LIST ZA DOPUNE" : "PRILOG " + (n+1) + ".",pocetak);
  assert.ok(pocetak >= 0 && kraj > pocetak,"Redoslijed priloga " + n);
  return tekst.slice(pocetak,kraj);
}
async function izradi(p) {
  const prije = JSON.stringify(p), e = T.ocijeni(p);
  const izlaz = await O.izradiMedjuspremnik(p,e,T.pravila,{izmjena:27});
  assert.equal(JSON.stringify(p),prije,"Izvoz ne smije mijenjati predmet.");
  return {...await procitaj(izlaz), put:e.odabrani};
}
const dokaz = (id,naziv) => ({prilog:id,naziv,vrsta:"application/pdf",velicina:101});

async function pokreni() {
  const prvi = T.rad({oznaka:"R1",kvartil:"Q1",stanje:"za_potvrdu",broj_autora:3,
    dokazi:[dokaz("a","potvrda.pdf"),dokaz("b","potvrda.pdf")]});
  prvi.baza = "scopus";
  prvi.doi = "10.0000/primjer";
  prvi.sazetak = "Sažetak o ponudi & potražnji.";
  prvi.prikaz.doprinos_polju = "Analiza tržišnih cijena.";
  prvi.prikaz.doprinos_pristupnika = "Obrada anketnih odgovora.";
  prvi.pitanja = [{tekst:"Provjeriti prihvat u bazu."}];
  const drugi = T.rad({oznaka:"R2",status_objave:"prihvacen",datum_prihvata:"2024-08-12"});
  drugi.baza = "np";
  drugi.wos_scopus = false;
  drugi.datoteka = "skrovito/podmapa/otisak.pdf";
  drugi.url = "file:///skrovito/podmapa/otisak.pdf";
  const treci = T.rad({oznaka:"R3",ubrojen:false});
  treci.razlog_iskljucenja = "Izostavljen na zahtjev.";
  const p = T.predmet({radovi:[prvi,drugi,treci]});
  p.pristupnik = {ime:"Izmišljena Osoba",ustanova:"Učilište za primjer",spol:"ž",polje:"ekonomija"};
  p.opci_uvjeti.nastava.redovi = [{kolegij:"Ogledni kolegij",norma_sati:32,radni_sati:62}];
  p.opci_uvjeti.anketa.redovi = [{kolegij:"Anketni kolegij",ocjena:4.34,odgovora:13}];
  p.opci_uvjeti.nastava.dokazi = [dokaz("n","raspored.pdf")];
  p.mentorstva = [{student:"Student Primjer",datum:"2024-05-01",dokazi:[dokaz("m","obrana.pdf")]}];
  p.horizontalni = [{oznaka:"H1",dokazi:[dokaz("h","djelatnost.pdf")]}];
  p.citiranost = [{baza:"Baza X",citati:17,h_indeks:2,dokazi:[dokaz("c","citati.pdf")]}];
  p.odbor = {zivotopis:"Od početka do danas.",clan1:"Član Primjer",doktorat:"Ogledna disertacija.",
    stavke:[
      {id:"5",naziv:"Doktorski rad",tekst:"Čeka se ovjera.",stanje:"za_potvrdu",
        dokazi:[{...dokaz("d","diploma.pdf"),sha256:"1".repeat(64)}],
        datoteke:[{naziv:"duplikat.pdf",sha256:"1".repeat(64)}]},
      {id:"8",naziv:"Bibliometrija",stanje:"otvoreno",dokazi:[dokaz("b8","metrika.pdf")]},
      {id:"11",naziv:"Nastava",stanje:"otvoreno",dokazi:[dokaz("n","raspored.pdf")]},
      {id:"16",naziv:"Životopis",stanje:"otvoreno",dokazi:[dokaz("z","pregled.pdf")]}
    ]};
  const glavni = await izradi(p);
  T.provjera("Word čuva naziv baze i razlikuje nepoznatu indeksiranost od odgovora ne",()=>{
    sadrzi(glavni.tekst,"Indeksiranost publikacije · Scopus","WoSCC ili Scopus – DA",
      "Indeksiranost publikacije · Nije primjenjivo ili nema potvrde","WoSCC ili Scopus – —");
  });
  T.provjera("Četiri cjeline, tablice, povratne poveznice i sva kazala",()=>{
    const {tekst,xml} = glavni;
    sadrzi(tekst,"ŽIVOTOPIS PRISTUPNICE","Od početka do danas.","Ogledna disertacija.","Član Primjer",
      "2.4. Analiza","3.2. Posebni kriteriji","4. ZAKLJUČAK","RADNI LIST ZA DOPUNE","Broj izmjena u aplikaciji 27");
    const oznake = [...xml.matchAll(/w:bookmarkStart w:name="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(oznake).size,oznake.length);
    for (const [,cilj] of xml.matchAll(/w:anchor="([^"]+)"/g)) assert.ok(oznake.includes(cilj),cilj);
    for (let n=1;n<=17;n++) {
      sadrzi(xml,'w:name="prilog_'+n+'"',"PAGEREF prilog_"+n+" ");
      prilog(tekst,n);
    }
  });
  T.provjera("Bodovi u dokumentu odgovaraju odabranom postupku i uključuju provjeru osjetljivosti",()=>{
    const {tekst,put} = glavni;
    sadrzi(tekst,"Radni zbroj iznosi " + T.M.fmt(put.bodovi.radno.ukupno),
      "kumulativni zbroj iznosi " + T.M.fmt(put.uvjet("bodovi_kumulativno").ostvareno_broj),
      "Vrijednost kategorije","broj autora 3","Bez rada R1","Bez rada R2","R3 Rad R3");
    neSadrzi(tekst,"Bez rada R3");
  });
  T.provjera("Opis, osobni doprinos, prihvaćeni rad i pitanja za provjeru",()=>{
    sadrzi(glavni.tekst,"Sažetak o ponudi &amp; potražnji.","Analiza tržišnih cijena.","Doprinos pristupnice",
      "Obrada anketnih odgovora.","Provjeriti prihvat u bazu.","Prihvaćeno za objavu 12. 8. 2024.",
      "Ogledni kolegij","Anketni kolegij","4,34","Baza X");
  });
  T.provjera("Različite datoteke istog naziva ostaju, ista se u prilogu navodi jednom",()=>{
    const {tekst} = glavni;
    assert.equal(prilog(tekst,6).split("potvrda.pdf").length-1,2);
    assert.equal(prilog(tekst,8).split("raspored.pdf").length-1,1);
    sadrzi(prilog(tekst,7),"citati.pdf","metrika.pdf");
    sadrzi(prilog(tekst,10),"obrana.pdf");
    sadrzi(prilog(tekst,15),"djelatnost.pdf","pregled.pdf");
    sadrzi(prilog(tekst,16),"diploma.pdf");
    sadrzi(prilog(tekst,17),"otisak.pdf");
    const list = tekst.lastIndexOf("RADNI LIST ZA DOPUNE");
    sadrzi(tekst.slice(list),"diploma.pdf","za potvrdu","raspored.pdf","pregled.pdf","Čeka se ovjera.");
    neSadrzi(tekst.slice(0,list),"Čeka se ovjera.");
  });
  T.provjera("Svojstva Worda i poveznice ne otkrivaju interne podatke",()=>{
    neSadrzi(glavni.meta,p.pristupnik.ime,p.pristupnik.ustanova);
    neSadrzi(glavni.cijeli,"skrovito","podmapa","file:///","1".repeat(64));
    sadrzi(glavni.rels,"https://doi.org/10.0000/primjer");
  });
  T.provjera("Ne prihvaća se obračun drugog postupka",()=>{
    const ocjena = T.ocijeni(p);
    const drugiPut = T.kopija(p);
    drugiPut.postupak.odabrani_put = "reizbor";
    assert.throws(()=>O.dokument(drugiPut,ocjena,T.pravila),/Odaberite/);
  });
  const bezIznosa = T.predmet();
  bezIznosa.raniji_radovi = [{oznaka:"R0",naslov:"Istraživanje iz ranijeg izbora",godina:2018,skupina:"a2",bodovi:null,ubrojen:true}];
  const ranije = await izradi(bezIznosa);
  const kratko = await procitaj(await T.Izvjesce.izradiMedjuspremnik(bezIznosa,T.ocijeni(bezIznosa),T.pravila,{izmjena:0,danas:T.DANAS}));
  T.provjera("Izvješća čuvaju raniju skupinu i razlikuju nepoznat iznos od nule",()=>{
    const popis = prilog(ranije.tekst,4);
    sadrzi(popis,"Istraživanje iz ranijeg izbora","a2 nisu navedeni");
    neSadrzi(popis,"Pojedinačni zapisi ranijih radova zajedno nose");
    sadrzi(kratko.tekst,"Ranija skupina a2 · bodovi nisu navedeni");
  });
  const procijenjeno = T.predmet({raniji_bodovi:{a1:3.25,a2:0.75,a3:0,stanje:"za_potvrdu",izracun_iz_popisa:true}});
  const ranijiRad = {godina:2019,ubrojen:true,skupina:"a1"};
  const osnova = {rezim:"redovni",broj_autora:2,vrsta:"clanak"};
  procijenjeno.raniji_radovi = [
    {...ranijiRad,oznaka:"P1",naslov:"Model potrošnje",bodovi:1,procjena_bodova:{...osnova,donja:true,kvartil:null}},
    {...ranijiRad,oznaka:"P2",naslov:"Cijene goriva",bodovi:2.25,procjena_bodova:{...osnova,prilagodjeno:true,kvartil:"Q1"}},
    {...ranijiRad,oznaka:"P3",naslov:"Uvoz sirovina",skupina:"a2",bodovi:0.75}
  ];
  const izracun = T.ocijeni(procijenjeno);
  const opsirno = await procitaj(await O.izradiMedjuspremnik(procijenjeno,izracun,T.pravila,{opsirno:true}));
  const sazetak = await procitaj(await T.Izvjesce.izradiMedjuspremnik(procijenjeno,izracun,T.pravila,{izmjena:0,danas:T.DANAS}));
  const samoPopis = T.kopija(procijenjeno);
  samoPopis.raniji_bodovi = {stanje:"otvoreno",a1:null,a2:null,a3:null};
  const bezPrijenosa = await procitaj(await T.Izvjesce.izradiMedjuspremnik(samoPopis,T.ocijeni(samoPopis),T.pravila,{izmjena:0,danas:T.DANAS}));
  T.provjera("Procjena, ispravak i izvorni iznos ostaju različiti u oba Word izvješća",()=>{
    for (const doc of [opsirno,sazetak]) {
      sadrzi(doc.tekst,"Radna procjena ranijih bodova prema popisu radova","donja procjena","kvartil za provjeru","prilagođena procjena");
      neSadrzi(doc.tekst,"Preuzeti bodovi:","priznati bodovi 1,00","priznati bodovi 2,25");
    }
    const popis=prilog(opsirno.tekst,4);
    sadrzi(popis,"Radni zbroj s procjenama iznosi 4,00","a1 1,00 · donja procjena","a1 2,25 · prilagođena procjena · Q1","a2 0,75");
    neSadrzi(popis,"U ranijem zbroju 1,00","U ranijem zbroju 2,25");
    sadrzi(sazetak.tekst,"Ranija skupina a2 · priznati bodovi 0,75");
    sadrzi(bezPrijenosa.tekst,"Radne procjene iz priloga 4 nisu prenesene u karijerni zbroj.");
    neSadrzi(bezPrijenosa.tekst,"Ta izvješća još nisu u spisu.","Radna procjena ranijih bodova prema popisu radova");
  });
  const izmjena = T.kopija(p);
  Object.assign(izmjena.radovi[0].prikaz,{vrijedi_za:"a1|Q2",dokaz:"Stara potvrda.",
    obrazlozenje:"Staro obrazloženje.",predmetna_kategorija:"Stara kategorija."});
  const izmijenjen = await izradi(izmjena);
  T.provjera("Promijenjeni kvartil traži novo obrazloženje, a doprinos ostaje",()=>{
    neSadrzi(izmijenjen.tekst,"Stara potvrda.","Staro obrazloženje.","Stara kategorija.");
    sadrzi(izmijenjen.tekst,"Uskladiti s promijenjenim podacima rada.","Obrada anketnih odgovora.");
  });
  const uvoz = T.predmet({
    postupak:{odabrani_put:"visi_redovni",datum_posljednjeg_izbora:"2022-03-15",prethodni_izbori:[]},
    raniji_bodovi:{a1:null,a2:null,a3:null,stanje:"otvoreno"},
    radovi:[
      {...T.rad({oznaka:"N1",ubrojen:false,skupina:null}),crosbi:{ceka:true}},
      {...T.rad({oznaka:"N2",ubrojen:false,skupina:null,ranije_bodovan:true,godina:2020}),crosbi:{ceka:true}},
      T.rad({oznaka:"N3",godina:2020,ranije_bodovan:false}),
      T.rad({oznaka:"N4",ubrojen:false})
    ]
  });
  uvoz.odbor = {clan1:"Član Primjer",datumZahtjeva:"15. 4. 2026."};
  uvoz.raniji_radovi = [{oznaka:"R1",naslov:"Rad N2",skupina:"a2",bodovi:null,ubrojen:true}];
  uvoz.pristupnik.jedinica = "";
  const ocjena = T.ocijeni(uvoz);
  const standard = await izradi(uvoz);
  const prosireni = await procitaj(await O.izradiMedjuspremnik(uvoz,ocjena,T.pravila,{opsirno:true}));
  const kratki = await procitaj(await T.Izvjesce.izradiMedjuspremnik(uvoz,ocjena,T.pravila,{}));
  const rucniUvoz = await procitaj(await O.rucnoMedjuspremnik(uvoz));
  T.provjera("CroRIS nacrt, prepoznat raniji rad, samo kumulativni i izostavljeni rad imaju različite oznake",()=>{
    for (const doc of [standard,prosireni]) {
      sadrzi(doc.tekst,"Nacrti iz CroRIS-a čekaju provjeru (1)","Popis iz priloga 4 sam po sebi ne prenosi bodove.",
        "N2 Rad N2. Rad je označen kao ranije vrednovan","za nacrte iz CroRIS-a (N1)");
      sadrzi(prilog(doc.tekst,3),"Rad N1, 2024 — Za provjeru","Rad N2, 2020 — Ranije vrednovan",
        "Rad N3, 2020 a1 Q3 Samo kumulativno","Rad N4, 2024 a1 Q3 Izostavljen");
      neSadrzi(doc.tekst,"Potvrdite podatke preuzete iz CroRIS-a.","ostvareno čeka");
    }
    sadrzi(kratki.tekst,"Za provjeru bez NE — — — — —","Ranije vrednovan bez NE — — — — —","Samo kumulativno");
    sadrzi(rucniUvoz.tekst,"Nacrt iz CroRIS-a za provjeru","Ranije vrednovan");
  });
  T.provjera("Pregled i sažeti Word koriste datum s Početka i razlikuju nedostajuće bodove od nedostajućeg izvješća",()=>{
    const podaci = Object.fromEntries(T.Izvjesce.pregled(uvoz,ocjena,T.pravila,{}).podaci);
    assert.equal(podaci["Ustanova koja provodi izbor"],uvoz.pristupnik.ustanova);
    assert.equal(podaci["Datum zahtjeva"],uvoz.odbor.datumZahtjeva);
    sadrzi(podaci["Prethodni izbori"],"15. 3. 2022.");
    sadrzi(podaci["Stručno povjerenstvo"],"Član Primjer");
    sadrzi(kratki.tekst,podaci["Prethodni izbori"],"Ranije vrednovani radovi izdvojeni su iz novog obračuna.", "Za karijerni zbroj provjerite i prenesite ranije iznose po skupinama.");
    neSadrzi(kratki.tekst,"Ta izvješća još nisu u spisu.","Pristupnik nema prethodni izbor");
    const bezDatuma = T.kopija(uvoz);
    bezDatuma.postupak.datum_posljednjeg_izbora = null;
    const nedovrsen = T.Izvjesce.pregled(bezDatuma,T.ocijeni(bezDatuma),T.pravila,{});
    sadrzi(Object.fromEntries(nedovrsen.podaci)["Prethodni izbori"],"još nije upisan");
  });
  const dvaIzbora = await izradi(T.predmet({
    postupak:{datum_znanstvenog_izbora:"2018-03-01",datum_posljednjeg_izbora:"2021-08-03",
      prethodni_izbori:[{datum:"2018-03-01"},{datum:"2021-08-03"}]},
    radovi:[T.rad({oznaka:"P1",godina:2019}),T.rad({oznaka:"P2",godina:2021}),T.rad({oznaka:"P3",godina:2023})]
  }));
  T.provjera("Dva datuma izbora dijele isti zbroj na razdoblja, granična godina traži provjeru",()=>{
    sadrzi(dvaIzbora.tekst,"do izbora na radno mjesto 3. 8. 2021. 1 P1 1,00",
      "Nakon izbora na radno mjesto 3. 8. 2021. 1 P3 1,00",
      "Provjeriti datum objave ili prihvata 1 P2 1,00 Ukupno 3 — 3,00");
    neSadrzi(glavni.tekst,"Raspodjela radnog zbroja prema datumima izbora");
  });
  for (const put of Object.keys(T.pravila.putovi)) {
    const natjecaj = put.startsWith("natjecaj");
    const prazan = T.predmet({postupak:{odabrani_put:put,natjecaj_otvoren:true,
      ...(natjecaj ? {sadasnje:"nema",ciljno:"docent",datum_posljednjeg_izbora:null,prethodni_izbori:[]} : {})},
      radovi:[],doprinosi:[],mentorstva:[]});
    prazan.pristupnik = {};
    prazan.opci_uvjeti = {};
    prazan.dopune = [];
    prazan.raniji_radovi = [];
    prazan.raniji_bodovi = {stanje:"otvoreno",a1:null,a2:null,a3:null};
    const rezultat = await izradi(prazan);
    T.provjera("Nedovršen predmet – "+put,()=>{
      sadrzi(rezultat.tekst,rezultat.put.naziv,"[Ime i prezime]","Unijeti znanstvene radove",
        "Povjerenstvo unosi svoj prijedlog","Dopune još nisu unesene.");
      neSadrzi(rezultat.cijeli,"Svi upisani radovi","obrana.pdf",p.pristupnik.ime);
      if (natjecaj) sadrzi(rezultat.tekst,"Javni natječaj i prijava","Nema evidentiranih prethodnih izbora.");
    });
  }
  const rucni = T.kopija(p);
  rucni.pristupnik.polje = "Ogledno područje istraživanja";
  rucni.odbor.radovi = "Opis znanstvene djelatnosti.";
  rucni.odbor.doprinosi = "Opis posebnih doprinosa.";
  const obrazac = await procitaj(await (await O.rucno(rucni)).arrayBuffer());
  const prazan = await procitaj(await O.rucnoMedjuspremnik({}));
  const uUnosu = await procitaj(await O.rucnoMedjuspremnik({
    vlastiti:true, postupak:{...T.M.postupakIzOdgovora({}),nepotpun:true},
    pristupnik:{ime:"Izmišljena Osoba"}, radovi:[T.rad({oznaka:"R17"})]
  }));
  T.provjera("Prije odabira mjesta i polja prenosi se rad bez pretpostavki o izboru",()=>{
    sadrzi(uUnosu.tekst,"Izmišljena Osoba","Rad R17","Upisati područje i polje.","Upisati postupak i radno mjesto.");
    neSadrzi(uUnosu.tekst.toLowerCase(),"docent","ekonomija","prvi izbor","radni zbroj","redovni kriteriji");
  });
  T.provjera("Ručni nacrt bez pretpostavljenih kriterija prikazuje tekstove i učitane isprave",()=>{
    sadrzi(obrazac.tekst,"Ručni nacrt","Ogledno područje istraživanja","Opis znanstvene djelatnosti.",
      "Opis posebnih doprinosa.","diploma.pdf","Čeka se ovjera.","potvrda.pdf","4. ZAKLJUČAK");
    neSadrzi(obrazac.tekst,"Radni zbroj","Redovni kriteriji","Bodovi nakon","Provjera osjetljivosti");
    sadrzi(prazan.tekst,"[Ime i prezime]","Upisati područje i polje.");
    neSadrzi(prazan.cijeli,"diploma.pdf",rucni.pristupnik.polje);
  });
  if (!T.sazetak("Izvješće stručnog povjerenstva")) process.exitCode = 1;
}
pokreni().catch(e=>{ console.error(e); process.exitCode = 1; });
