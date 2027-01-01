/* DOCX i knjiga dokaza iz izmišljenog predmeta, bez pristupa mreži ili pregledniku. */
"use strict";
const path=require("node:path"),assert=require("node:assert/strict"),T=require("./pomocno.js");
const load=name=>require(path.join(T.KORIJEN,"sustav",name+".js"));
const O=load("odbor"),K=load("knjiga"),V=load("prije-izvoza"),Zip=load("jszip.min");
const committee={opsirno:true,povjerenstvo:true};
async function read(data){
  const zip=await Zip.loadAsync(data,{checkCRC32:true});
  const xml=await zip.file("word/document.xml").async("string");
  const text=xml.replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
  const names=[...xml.matchAll(/w:bookmarkStart w:name="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(names).size,names.length);
  for(const [,anchor,field] of xml.matchAll(/w:anchor="([^"]+)"|PAGEREF ([^ ]+) /g))assert.ok(names.includes(anchor||field),anchor||field);
  assert.doesNotMatch(text,/\[object Object\]|\b(NaN|Infinity|undefined)\b/);
  const scope=V.podjela([...xml.matchAll(/<w:p(?: [^>]*)?>([\s\S]*?)<\/w:p>/g)].map(([,p])=>({
    s:[...p.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m=>m[1]).join("").trim(),
    razina:Number(/w:pStyle w:val="Heading(\d+)"/.exec(p)?.[1]||0),
    sidra:[...p.matchAll(/w:bookmarkStart w:name="([^"]+)"/g)].map(m=>m[1])
  })));
  return {xml,text,block:key=>scope.odjeljci.get(key)||""};
}
const report=async(p,m=committee)=>{
  const before=JSON.stringify(p),result=await read(await O.izradiMedjuspremnik(p,T.ocijeni(p),T.pravila,m));
  assert.equal(JSON.stringify(p),before,"Izrada nacrta promijenila je predmet.");
  return result;
};
const doc=(prilog,uloga="",props={})=>({id:prilog,prilog,uloga,naziv:prilog+".pdf",vrsta:"application/pdf",...props});
function example(){
  const r=T.rad({oznaka:"N1",dokazi:[doc("CroRIS-ispis","croris"),doc("PrivatniDokaz","rad",{privatno:true,opis:"Povjerljiv sadržaj."})]});
  r.prikaz.opsirno="Istraživanje uspoređuje tri tržišta.";
  const p=T.predmet({radovi:[r,T.rad({oznaka:"N2",ubrojen:false})],doprinosi:[
    {oznaka:"B4",naziv:"Uređivanje časopisa",rezim:"redovni",skupina:"B",ubrojen:true,stanje:"dokumentirano",
      ostvareno:"Uredništvo oglednog časopisa.",obrazlozenje:"U impresumu je navedeno uredništvo.",dokazi:[doc("Impresum","urednistvo")]},
    {oznaka:"C10",naziv:"Rad u udruzi",rezim:"redovni",skupina:"C",ubrojen:false,stanje:"otvoreno"},
    {oznaka:"A15",naziv:"Nastava",rezim:"redovni",skupina:"A",ubrojen:true,stanje:"dokumentirano"}
  ]});
  p.odbor={povjerenstvo:true,zivotopis:"Opis stručnog usavršavanja.",zakljucak:"Odluka je na povjerenstvu.",
    stavke:[{id:"5",naziv:"Doktorski rad",tekst:"Interni podsjetnik.",obrazlozenje:"Naslov iz isprave.",stanje:"za_potvrdu"}]};
  p.raniji_radovi=[{oznaka:"R0",autori:["A. Primjer","B. Primjer"],naslov:"O cijenama",izvor:"Glasnik",godina:2018,skupina:"a2",
    bodovi:0.75,ubrojen:true,obrazlozenje:"Ocjena ranije publikacije."}];
  p.opci_uvjeti.nastava.redovi=[["2024./25.","A"],["2024./2025.","A"],["2025./26.","B"],["2025./26.","C"]]
    .map(([godina,kolegij])=>({ustanova:"Ogledno učilište",studij:"Fiktivni studij",godina,kolegij,norma_sati:12,radni_sati:20}));
  p.opci_uvjeti.anketa.redovi=[{kolegij:"B",ocjena:4.7,odgovora:13,odaziv:32.5},{kolegij:"C",ocjena:null,odgovora:0,odaziv:0}];
  p.evidencija={projekti:{dokazi:[doc("PotvrdaProjekta","projekt")],biljeska:"Privatna evidencija."}};
  return p;
}
async function run(){
  const p=example(),o=T.ocijeni(p),pdf=await load("pdf-lib.min").PDFDocument.create();
  pdf.addPage();pdf.addPage();
  const data=await pdf.save(),book=await K.izradi(p,{rezim:o.odabrani.rezim,dohvati:async k=>k==="CroRIS-ispis"?data:null});
  const full=await report(p,{...committee,knjiga:book.manifest,evidencija:[{naziv:"Interna evidencija"}]}),
    draft=await report(p,{opsirno:true}),basic=await report(p,{opsirno:false});
  T.provjera("Nacrt za povjerenstvo ne prenosi podsjetnike, privatne isprave ni radni list",()=>{
    assert.doesNotMatch(full.text,/RADNI LIST ZA DOPUNE|Dopuna \d+|Interni podsjetnik|Interna evidencija|Privatna evidencija|PrivatniDokaz|Povjerljiv sadržaj/);
    assert.match(full.text,/Naslov iz isprave\./);
    assert.match(full.text,/Opis stručnog usavršavanja/);
    assert.match(full.text,/Odluka je na povjerenstvu/);
    assert.match(draft.text,/RADNI LIST ZA DOPUNE.*Interni podsjetnik/);
    assert.match(full.xml,/PAGEREF prilog_17 /);
    assert.match(basic.text,/A\. Primjer, B\. Primjer\. O cijenama/);
    assert.doesNotMatch(basic.text,/Istraživanje uspoređuje tri tržišta/);
  });
  T.provjera("Matrica razlikuje primjenjivost, neocijenjene i evidentirane kriterije",()=>{
    const s=full.block("posebni");
    for(const g of Object.values(T.pravila.rezimi.redovni.doprinosi.popis).flat())assert.ok(s.includes(g.oznaka+" "+g.naziv),g.oznaka);
    assert.match(s,/A15 .*?nije primjenjivo A15 vrijedi samo za docenta/);
    assert.match(s,/A2 .*?nije ocijenjeno/);
    assert.match(s,/C10 .*?nije prijavljeno/);
    assert.match(full.block("doprinos_1"),/U impresumu je navedeno uredništvo\..*Prilog 13\./);
  });
  T.provjera("Poveznice rade po vrsti, s potvrđenim rasponom i ispravama iz evidencije",()=>{
    const range=K.raspon(book.manifest.find(e=>e.prilog==="CroRIS-ispis"));
    assert.match(range,/^\d+–\d+$/);
    const rad=full.block("rad_1");
    assert.ok(rad.includes("svezak str. "+range));
    assert.match(rad,/Prilog 17\./);
    assert.doesNotMatch(rad,/Prilog 6\./);
    assert.match(full.block("prilog_17"),/CroRIS-ispis\.pdf/);
    assert.match(full.block("prilog_11"),/PotvrdaProjekta\.pdf/);
    assert.doesNotMatch(full.block("prilog_6"),/CroRIS-ispis/);
    assert.doesNotMatch(full.block("rad_2"),/Istraživanje uspoređuje tri tržišta/);
    assert.doesNotMatch(full.block("doprinos_1"),/svezak str\./);
  });
  T.provjera("Preklapanje zadržava prijenos, a druga godina ima vlastiti međuzbroj",()=>{
    assert.match(full.text,/Moguće preklapanje 2 — — —/);
    assert.match(full.text,/2025\.\/26\. 2 24,00 40,00/);
    assert.match(full.text,/Fiktivni studij/);
    assert.match(full.text,/4,70 13 32,5 %/);
    assert.match(full.text,/Odaziv je iskazan za 2 od 2 izvedbi/);
  });
  T.provjera("Usporedba prati proširenu analizu, kriterij i raniji rad, uključujući opseg i promjenu osnove",()=>{
    const q=T.kopija(p);
    q.radovi[0].prikaz.opsirno="Izmijenjena analiza.";
    q.doprinosi[0].obrazlozenje="Izmijenjena ocjena.";
    q.raniji_radovi[0].obrazlozenje="Izmijenjeno vrednovanje.";
    const changes=V.usporedba(p,q,T.ocijeni);
    assert.equal(changes.length,3);
    for(const {x} of changes)assert.ok(x.ukljucen);
    q.radovi[0].prikaz.vrijedi_za="a2|";
    const list=V.odlomci(q,o.odabrani.rezim,o.odabrani);
    assert.equal(list.find(x=>x.tip.includes("Dodatna analiza")).ukljucen,false);
    q.odbor={opsirno:false};
    assert.equal(V.odlomci(q,o.odabrani.rezim).find(x=>x.tip==="Obrazloženje kriterija").ukljucen,false);
  });
  T.provjera("Usporedba bilježi svako bibliografsko polje, sate, ocjene, odaziv, uloge i sastav povjerenstva",()=>{
    const changed=(modify,tip)=>{
      const q=T.kopija(p);modify(q);
      const rows=V.usporedba(p,q,T.ocijeni);
      assert.ok(rows.some(({x})=>x.tip.includes(tip)),tip+" · "+rows.map(r=>r.x.tip).join(", "));
    };
    for (const [k,v] of Object.entries({issn:"ISSN",isbn:"ISBN",izdavac:"Izdavač",jezik:"Jezik",stranice:"Stranice",
      vrsta_rada:"Vrsta rada",broj_godina:"Broj i godina",predmetna_kategorija:"Relevantnost kategorije"}))
      changed(q=>q.radovi[0].prikaz[k]="Izmjena polja "+k,v);
    for (const k of ["norma_sati","radni_sati","studij","kontaktni_sati"])
      changed(q=>q.opci_uvjeti.nastava.redovi[1][k]=k==="studij"?"Studij X":17,"Nastavno opterećenje");
    for (const k of ["ocjena","odgovora","odaziv"])changed(q=>q.opci_uvjeti.anketa.redovi[0][k]=0,"Studentska anketa");
    changed(q=>q.mentorstva[0].uloga="komentor","Obrana i uloga");
    changed(q=>q.mentorstva[0].izvan_a1=true,"Obrana i uloga");
    changed(q=>q.odbor.clan2="Ogledni član","Podaci o postupku");
  });
  const reviews=T.kopija(p),secretHash="1".repeat(64);
  reviews.odbor.stavke.push({id:"15",naziv:"Recenzije",
    dokazi:[doc("ObavijestRecenzentu","recenzija",{sha256:secretHash,privatno:true})]});
  reviews.recenzije=[{uid:"proba",oznaka:"R3",casopis:"Ogledni časopis",vrsta:"potvrda",datum:"2025-03-19",izvori:[secretHash]}];
  const privateReview=await report(reviews);
  T.provjera("Oznaka privatnosti vrijedi i za ranije izračunan sažetak recenzija",()=>{
    assert.ok(T.ocijeni(reviews).odabrani.recenzije.redovi[0].izvori.includes("ObavijestRecenzentu.pdf"));
    assert.doesNotMatch(privateReview.text,/ObavijestRecenzentu/);
    assert.ok(privateReview.text.includes("Izvor nije priložen ovom primjerku."));
  });
  const unpaired=await report(p);
  T.provjera("Neupareni Word ne izmišlja stranice sveska",()=>assert.doesNotMatch(unpaired.text,/svezak str\./));
  const excerpt=T.kopija(p);
  excerpt.knjiga={"CroRIS-ispis":{pregledano:true,mjesto:"Tablica 4, redak 2",izvadak:"Provjereni navod iz zapisa."},
    Impresum:{pregledano:false,mjesto:"Nepotvrđeno mjesto",izvadak:"Nedovršeni navod."},
    PrivatniDokaz:{pregledano:true,mjesto:"Skriveno mjesto",izvadak:"Privatni navod."}};
  const quoted=await report(excerpt,{...committee,knjiga:book.manifest});
  T.provjera("Izvorni položaj, pregled autora i stranice knjige prikazuju se zasebno",()=>{
    const index=quoted.block("dokazne_isprave");
    const pages=K.raspon(book.manifest.find(e=>e.prilog==="CroRIS-ispis"));
    for (const t of ["Mjesto u izvorniku","Stranice u knjizi dokaza","Tablica 4, redak 2","Provjereni navod iz zapisa.",
      "Izvor pregledao autor.",pages])assert.ok(index.includes(t),t);
    assert.doesNotMatch(quoted.text,/Nepotvrđeno mjesto|Nedovršeni navod|Skriveno mjesto|Privatni navod/);
  });
  const mixed=T.kopija(p);
  mixed.odbor.stavke.push({id:"16",naziv:"Životopis i ostali prilozi",dokazi:[
    doc("Zivotopis","postupak"),doc("CijeliTekst","rad"),doc("PotvrdaMentorstva","mentorstvo")]},
    {id:"8",naziv:"Bibliometrija",dokazi:[doc("StatusCasopisa","baza"),doc("Pokazatelj","citati")]});
  const sorted=await report(mixed);
  T.provjera("Skupni unos razlikuje izvore životopisa i citiranosti od ostalih priloga",()=>{
    const cv=sorted.block("zivotopis"), citations=sorted.block("citati");
    assert.ok(cv.includes("Prilog 15.")&&!/Prilog (10|17)\./.test(cv));
    assert.ok(citations.includes("Prilog 7.")&&!citations.includes("Prilog 6."));
    assert.ok(sorted.block("prilog_17").includes("CijeliTekst.pdf"));
    assert.ok(sorted.block("prilog_10").includes("PotvrdaMentorstva.pdf"));
    assert.ok(sorted.block("prilog_6").includes("StatusCasopisa.pdf"));
  });
  const selected=T.predmet({radovi:[T.rad({oznaka:"R1",kvartil:"Q1"}),T.rad({oznaka:"R2",kvartil:"Q2"})],
    mentorstva:Array.from({length:8},(_,i)=>({student:"Student "+(i+1),naslov:"Tema "+(i+1),vrsta:"diplomski rad",
      datum:"2024-06-03",uloga:"mentor",izvan_a1:i===7}))});
  const conditional=await report(selected);
  T.provjera("Razlikuje izdvojenu obranu od sedam uvrštenih obrana bez dvostrukog priznavanja A1",()=>{
    const annex=conditional.block("prilog_10");
    assert.ok(annex.includes("7 od 8 evidentiranih obrana"));
    assert.ok(annex.includes("Student 8 Tema 8 diplomski rad mentor Izdvojeno po odabiru korisnika"));
    assert.ok(conditional.block("doprinos_1").includes("Uključeno u provjeru kriterija 7 od 8"));
  });
  T.provjera("Ovisnost o pojedinačnim radovima sačuvana je u zaključku i bez radnog lista",()=>{
    assert.ok(conditional.block("zakljucak").includes("4.3. Provjera osjetljivosti bodova"));
    for (const id of ["R1","R2"])assert.ok(conditional.block("zakljucak").includes("Bez rada "+id));
    assert.doesNotMatch(conditional.text,/RADNI LIST ZA DOPUNE/);
  });
  const other=T.kopija(p);other.postupak.odabrani_put="visi_prijelazni";
  const alternate=await report(other);
  T.provjera("Za prijelazni postupak prikazuje se njegov vlastiti katalog",()=>{
    assert.doesNotMatch(alternate.block("posebni"),/A15 |U impresumu je navedeno/);
    assert.doesNotMatch(alternate.text,/Impresum\.pdf/);
    for(const k of Object.values(T.pravila.rezimi.prijelazni.doprinosi.popis).flat())assert.ok(alternate.block("posebni").includes(k.oznaka+" "+k.naziv),k.oznaka);
  });
  const manual=await read(await O.rucnoMedjuspremnik(p,committee));
  T.provjera("Ručna inačica bez pravila ne preuzima radni list i ne tvrdi da su pragovi dosegnuti",()=>{
    assert.doesNotMatch(manual.text,/RADNI LIST ZA DOPUNE|Interni podsjetnik|PrivatniDokaz|Raspodjela bodova i pragovi/);
    assert.match(manual.text,/Ručni nacrt za provjeru/);
  });
  if(!T.sazetak("Izvješće za povjerenstvo i odvojeni svezak"))process.exitCode=1;
}
run().catch(e=>{console.error(e);process.exitCode=1;});
