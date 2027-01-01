/* Izmišljeni ispisi za provjeru radnog prijedloga. */
"use strict";
const path=require("node:path"),assert=require("node:assert/strict"),T=require("./pomocno.js");
const Z={motor:T.M,pravila:T.pravila};
global.window={ZVANJE:Z};
for(const file of ["bibliografija","boduj"])require(path.join(T.KORIJEN,"sustav",file+".js"));
const B=Z.bibliografija;
const test=T.provjera;
const sample=T.predmet({radovi:[],postupak:{datum_pokretanja:"2026-11-30"}});
const cro=`Ispis radova za osobu: Ana Primjer
Matični broj znanstvenika: 000000
Prilog u časopisu
Izvorni znanstveni rad
1. Primjer, Ana
Cijene jabuka // Zbornik Primjer, 3 (2024), 1; 30-45. doi: 10.9999/test.123
Ukupan broj publikacija: 1`;
const row=B.parse(cro,sample.pristupnik).papers[0].row;
const wos=`Title: Cijene jabuka
Author(s): Primjer, A (Primjer, Ana)
Source: ZBORNIK PRIMJER Volume: 3 Issue: 1 Pages: 30-45 DOI: 10.9999/test.123 Published Date: 2024
Accession Number: WOS:001234567
Document Type: Article
WoSCC - JIF:
Economics 2024 Q2
Finance 2024 Q3
WoSCC - JCI:
Economics 2024 Q1`;
const scopus=`Primjer A.
Apple prices [Cijene jabuka]
(2024) Zbornik Primjer, 3 (1), pp. 30 - 45
https://www.scopus.com/pages/publications/987654
Document Type: Article
Publication Stage: Final
Source: Scopus
Economics Q1`;
const econ=`Radovi zastupljeni u bazi podataka EconLit
Primjer, Ana. “Cijene jabuka.” Zbornik Primjer, vol. 3, no. 1, Jan. 2024, pp. 30–45. EBSCOhost`;
const proquest=`Cijene jabuka
Primjer, Ana.
ProQuest document link
Publication year: 2024
Source type: Scholarly Journal
Language of publication: Croatian
Document type: Journal Article
DOI: https://doi.org/10.9999/test.123
ProQuest document ID: 12345
Database: ProQuest One Academic`;
const doc=(text,slot="8")=>({text,slot,file:{naziv:"Dokaz.pdf"}});
const run=(text=wos,r={},po={})=>Z.boduj.procijeni({...row,...r},Array.isArray(text)?text:[doc(text)],
  {...sample,postupak:{...sample.postupak,...po}});
const transitional={odabrani_put:"visi_prijelazni"};
test("Potvrde knjižnice · formati datuma WoS-a za isti rad",()=>{
  const datum=s=>run(wos.replace("Published Date: 2024",s));
  for(const s of ["Published: NOV 2024","Published: 2024","Published Date: nov 2024","Published:\nMAR\n2024"])
    assert.deepEqual(datum(s),run(),s);
  for(const s of ["Published: ??? 2024","Published: NOV","Published: 2024/25","Published: 2024–2025",
    "Published: 20240","Early Access: 2024","Published: 2024 2023","Published: NOV 2023",
    "Early Access Published: NOV 2024","First Published: NOV 2024\nPublished: MAR 2025",
    "Published: 2024, 2025","Published: NOV 2024\nPublished: FEB 2025"])
    assert.equal(datum(s).patch,null,s);
  assert.match(datum("Published: NOV 2023").reason,/godina 2023/);
  const zapis=wos.replace("Published Date: 2024","Published: FEB 2024");
  assert.equal(run(zapis.replace("test.123","test.456")).patch,null);
  assert.equal(run(zapis.replace("Primjer, Ana","Primjer, Iva")).patch,null);
  assert.equal(run(zapis.replaceAll("2024 Q","2023 Q")).patch.kvartil,null);
});
test("Radni prijedlog čuva ulaz, a motor određuje bodove",()=>{
  const before=JSON.stringify([row,sample]);
  const {patch,source,reason}=run();
  assert.equal(source,"Dokaz.pdf");
  assert.match(reason,/WoSCC/);
  assert.equal(patch.skupina,"a1");
  assert.equal(patch.kvartil,"Q2");
  assert.equal(patch.stanje,"za_potvrdu");
  assert.equal(patch.ubrojen,true);
  assert.equal(patch.samostalni,true);
  const r=B.record({...row,...patch},"R1","test");
  assert.equal(r.recenziran,null);
  assert.equal(r.ranije_bodovan,null);
  assert.equal(r.autorstvo_dokumentirano,false);
  assert.equal(T.M.bodoviRada(r,T.pravila.rezimi.redovni),2);
  assert.equal(JSON.stringify([row,sample]),before);
});
test("Različite tablice na redovnom i prijelaznom putu",()=>{
  const q=wos.replace("Q2","Q1");
  const a=run(q).patch,b=run(q,{},transitional).patch;
  assert.equal(T.M.bodoviRada({...row,...a},T.pravila.rezimi.redovni),2.5);
  assert.equal(T.M.bodoviRada({...row,...b},T.pravila.rezimi.prijelazni),2);
});
test("Posebno se označava donja granica kad godina kvartila nije mjerodavna",()=>{
  for(const s of [wos.replaceAll("2024 Q","2023 Q"),scopus]){
    const {patch,reason}=run(s);
    assert.equal(patch.kvartil,null);
    assert.equal(patch.kvartil_procjena,true);
    assert.equal(patch.wos_scopus,true);
    assert.match(reason,/JCR\/SJR/);
    assert.equal(T.M.bodoviRada({...row,...patch},T.pravila.rezimi.redovni),1);
  }
});
test("EconLit i ProQuest uz provjeru prijelazne zbirke",()=>{
  assert.equal(run(econ).patch.skupina,"a2");
  assert.equal(run(proquest).patch.hrvatski,true);
  assert.equal(run(proquest,{},transitional).patch,null);
  assert.equal(run(proquest+", Social Science Premium Collection",{},transitional).patch.skupina,"a2");
  assert.equal(run(econ.replace("EconLit","Ostali radovi")).patch,null);
});
test("Ne zbraja ponovljene isprave i ne prenosi kvartil sa susjednog rada",()=>{
  const docs=[doc(econ),doc(scopus),doc(scopus)];
  assert.deepEqual(run(docs),run(scopus));
  const other=wos.replaceAll("Cijene jabuka","Drugi rad").replace("test.123","test.222");
  assert.equal(run(wos.split("WoSCC -")[0]+other).patch.kvartil,null);
});
test("Dokaz odgovara korištenom kvartilu, različiti identifikatori zaustavljaju prijedlog",()=>{
  const first=doc(wos.split("WoSCC -")[0]);
  const second=doc(wos);
  second.file.naziv="Kvartili.pdf";
  assert.equal(run([first,second]).source,"Kvartili.pdf");
  assert.equal(run([first,doc(wos.replace("001234567","002222222"))]).patch,null);
});
test("Provjera datuma i dopuštenog puta",()=>{
  for(const po of [{polje_sifra:"5.02"},{odabrani_put:null},{datum_pokretanja:"2025-11-30"},
    {...transitional,datum_pokretanja:"2031-05-01"},{datum_posljednjeg_izbora:"2024-06-01"}])
    assert.equal(run(wos,{},po).patch,null);
});
test("Bez dvostrukog bodovanja starog rada",()=>{
  const {patch}=run(wos,{},{datum_posljednjeg_izbora:"2025-06-01"});
  const p=T.predmet({radovi:[B.record({...row,...patch},"R1","test")],postupak:{datum_posljednjeg_izbora:"2025-06-01"}});
  assert.equal(T.ocijeni(p).odabrani.broj_radova.priznato,0);
});
test("Izvorni podaci imaju prednost pred pretpostavkama",()=>{
  for(const r of [{ranije_bodovan:true},{recenziran:false},{vrsta:"radni_rad"},{status_objave:"prihvacen"},
      {status_objave:"u_postupku"},{autori:["Drugi Autor"]},{broj_autora:2},{prikaz:{vrsta_rada:"Stručni rad"}}])
    assert.equal(run(wos,r).patch,null);
  for(const x of [[],[doc(wos,"13")],wos.replace("WOS:001234567",""),wos.replace("2024","2023"),
      wos.replace("test.123","test.222"),wos.replace("Primjer, Ana","Primjer, Berta"),wos.replace("Article","Book Review"),
      [doc(wos),doc(scopus.replace("Primjer A.","Primjer B."))],scopus.replace("Final","In Press")])
    assert.equal(run(x).patch,null);
});
test("Poglavlje i međunarodni zbornik ne pribrajaju se uvjetu časopisa",()=>{
  for(const [type,r] of [["Article; Book Chapter",{vrsta:"poglavlje"}],["Proceedings Paper",{zbornik:true,casopis:"International scientific conference"}]]){
    const patch=run(wos.replace("Article",type),r).patch;
    assert.equal(patch.wos_scopus,false);
    assert.equal(patch.kvartil,null);
    assert.equal(T.M.bodoviRada({...row,...r,...patch},T.pravila.rezimi.redovni),1);
  }
});
test("Drugi naslov bez DOI-ja traži jednoznačan broj časopisa",()=>{
  const x=wos.replace("DOI: 10.9999/test.123 ","").replace("Cijene jabuka","Apple prices");
  assert.match(run(x).reason,/samo indeksiranje/);
  assert.equal(run(x.replace("Issue: 1","Issue: 2")).patch,null);
  assert.equal(run(x+"\n"+x.replace("001234567","002222222")).patch,null);
});
if(!T.sazetak("Prijedlozi bodovanja"))process.exitCode=1;
