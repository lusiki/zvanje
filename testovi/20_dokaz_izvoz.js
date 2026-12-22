/* Stvarni Word iz izmišljenog predmeta, bez pristupa mreži ili datotekama dokaza. */
"use strict";
const assert = require("node:assert/strict");
const T = require("./pomocno.js");
const O = require("../sustav/odbor.js");
const Izvoz = require("../sustav/dokaz-izvoz.js");
const Zip = require("../sustav/jszip.min.js");
const meta = {izmjena:0, otisak:"test", danas:T.DANAS};
const url = "https://dokaz.example.org/program?id=1&lang=hr";
const adresa = url.replace("&","&amp;");
function zapis(d, id, izmjene={}) {
  return {prilog:id,naziv:"Potvrda-"+d.oznaka+"-"+id+".pdf",vrsta:"application/pdf",potvrda:{
    verzija:1,potvrdjeno:true,oznaka:d.oznaka,rezim:d.rezim,vrsta:"web",potpun:true,
    potvrdjeno_u:"2026-03-26T14:04:03.000Z", naslov:"Program <nastave> & sudionici", url,
    isjecak:"Ogledni izvadak "+id, obrazlozenje:"Ogledno obrazloženje "+id,
    tekst:"CIJELA SNIMKA STRANICE", ...izmjene
  }};
}
async function procitaj(buffer) {
  const zip = await Zip.loadAsync(await buffer,{checkCRC32:true});
  const xml = await zip.file("word/document.xml").async("string");
  const rels = await zip.file("word/_rels/document.xml.rels").async("string");
  assert.doesNotMatch(xml+rels,/ZABRANJENO|CIJELA SNIMKA|javascript:|<nastave>|<script>/);
  assert(!Object.keys(zip.files).some(p=>p.endsWith(".pdf")));
  return {xml,rels};
}
async function uvjeti() {
  const p = T.predmet({postupak:{sadasnje:"izvanredni",ciljno:"redoviti"}});
  const izvor = k => "https://primjer.example.org/isprave/"+k;
  const potvrda = (podrucje,oznaka,izmjene={}) => zapis({oznaka,rezim:"redovni"},oznaka,
    {podrucje,url:izvor(oznaka),...izmjene});
  const opci = ["nastava","anketa","doktorat","upisnik","croris","dodatni_uvjeti","datum_pokretanja"];
  for (const k of [...opci,"nastupno_predavanje"]) {
    p.opci_uvjeti[k]={...p.opci_uvjeti[k],dokazi:[potvrda("opci",k)]};
  }
  p.opci_uvjeti.nastava.dokazi.push(
    potvrda("opci","nastava"),
    {...potvrda("opci","nastava",{isjecak:"ZABRANJENO"}),prilog:"prazno",nepotpuno:true},
    potvrda("opci","upisnik",{isjecak:"ZABRANJENO"}),
    potvrda("opci","nastava",{isjecak:"ZABRANJENO",potvrdjeno:false}),
    potvrda("horizontalni","H4",{isjecak:"ZABRANJENO"})
  );
  p.horizontalni=[{oznaka:"H1",naziv:"Projektni tim",stanje:"dokumentirano",ubrojen:false,
    dokazi:[potvrda("horizontalni","H1"),potvrda("horizontalni","H2",{isjecak:"ZABRANJENO"})]}];
  p.mentorstva=[{student:"Iva Proba",naslov:"Primjer rada",datum:"2025-03-05",uloga:"mentor",
    dokazi:[potvrda("mentorstvo","mentorstvo"),potvrda("opci","mentorstvo",{isjecak:"ZABRANJENO"})]}];
  const prije=JSON.stringify(p), oc=T.ocijeni(p);
  for (const doc of [
    () => O.izradiMedjuspremnik(p,oc,T.pravila,meta),
    () => O.izradiMedjuspremnik(p,oc,T.pravila,{...meta,opsirno:true}),
    () => T.Izvjesce.izradiMedjuspremnik(p,oc,T.pravila,meta),
    () => O.rucnoMedjuspremnik(p,meta)
  ]) {
    const {xml,rels}=await procitaj(doc());
    for (const k of [...opci,"mentorstvo","H1"]) {
      assert.equal(xml.split("Ogledni izvadak "+k).length,2,"Jedan izvadak uz "+k);
      assert.equal(xml.split("Ogledno obrazloženje "+k).length,2,"Jedan podatak uz "+k);
      assert(rels.includes(izvor(k)),"Nedostaje poveznica uz "+k);
    }
    assert.match(xml,/Autor potvrđuje podatke o obrani rada i svojoj ulozi\./);
    assert.match(xml,/Autor potvrđuje datum pokretanja postupka/);
    assert.match(xml,/Kriterij nije ubrojen/);
  }
  assert.equal(JSON.stringify(p),prije);
  p.postupak.odabrani_put="visi_prijelazni";
  const drugi=await procitaj(O.izradiMedjuspremnik(p,T.ocijeni(p),T.pravila,meta));
  assert.match(drugi.xml,/Potvrda je dana prema drugim kriterijima/);
  assert.doesNotMatch(drugi.xml,/Ogledni izvadak H1|Ogledni izvadak nastupno_predavanje/);
  Object.assign(p.postupak,{sadasnje:"nema",ciljno:"docent",zaposlenik:false,odabrani_put:"natjecaj"});
  const prvi=await procitaj(O.izradiMedjuspremnik(p,T.ocijeni(p),T.pravila,meta));
  assert.match(prvi.xml,/Ogledni izvadak nastupno_predavanje/);
  assert.doesNotMatch(prvi.xml,/Ogledni izvadak anketa|Ogledni izvadak croris/);
}
async function test() {
  assert.equal(Izvoz.adresa(url),url);
  for (const x of ["javascript:tekst","https://ime:lozinka@dokaz.example.org","file:///test","https://localhost","https://127.0.0.1"]) {
    assert.equal(Izvoz.adresa(x),"");
  }
  const p = T.kopija(T.primjer);
  const a = p.doprinosi.find(d=>d.rezim==="redovni" && d.oznaka==="A1");
  const b = p.doprinosi.find(d=>d.rezim==="redovni" && d.oznaka==="B4");
  const c = p.doprinosi.find(d=>d.rezim==="redovni" && d.oznaka==="C10");
  const prijelazni = p.doprinosi.find(d=>d.rezim==="prijelazni" && d.oznaka==="A1");
  const potvrda = zapis(a,"web");
  a.dokazi = [
    potvrda,T.kopija(potvrda),
    zapis(a,"tekst",{vrsta:"tekst",potpun:false,url:"javascript:tekst",isjecak:"<script> "+ "x".repeat(900)+"ZABRANJENO"}),
    ...[{potvrdjeno:false},{potvrdjeno:"true"},{oznaka:"B2"},{rezim:"prijelazni"},{verzija:2}]
      .map((o,i)=>zapis(a,"zanemari"+i,{...o,isjecak:"ZABRANJENO"}))
  ];
  b.dokazi = [zapis(b,"casopis",{podrucje:"doprinos",vrsta:"pdf",url:"https://dokaz.example.org/urednici.pdf",naslov:"Urednici"})];
  c.ubrojen = false;
  c.dokazi = [zapis(c,"prilog",{vrsta:"datoteka",url:"",naslov:"Doprinos.pdf",potpun:false})];
  prijelazni.dokazi = [zapis(prijelazni,"datoteka",{vrsta:"datoteka",url:"",naslov:"Odluka.pdf"})];
  const prije = JSON.stringify(p);
  const oc = T.ocijeni(p);
  for (const doc of [
    () => O.izradiMedjuspremnik(p,oc,T.pravila,meta),
    () => O.izradiMedjuspremnik(p,oc,T.pravila,{...meta,opsirno:true}),
    () => T.Izvjesce.izradiMedjuspremnik(p,oc,T.pravila,meta),
    () => O.rucnoMedjuspremnik(p,meta)
  ]) {
    const {xml,rels} = await procitaj(doc());
    for (const tekst of ["A1 (redovni kriteriji)","26. 3. 2026.","Potvrda-A1-web.pdf","Ogledno obrazloženje web",
      "B4 (redovni kriteriji)","Ogledni izvadak casopis","C10 (redovni kriteriji)","Ogledni izvadak prilog",
      "Autor potvrđuje ispunjenje","Ispunjenost ostaje za provjeru","Tekst koji je unio autor","&lt;script&gt;","[…]"]) {
      assert(xml.includes(tekst),"Nedostaje tekst „"+tekst+"“.");
    }
    assert.equal(xml.split("Ogledni izvadak web").length,2);
    assert(xml.includes(adresa) && rels.includes(adresa));
    assert(rels.includes("https://dokaz.example.org/urednici.pdf"));
  }
  assert.equal(JSON.stringify(p),prije);
  p.postupak.odabrani_put = "visi_prijelazni";
  const {xml,rels} = await procitaj(O.izradiMedjuspremnik(p,T.ocijeni(p),T.pravila,meta));
  assert.match(xml,/A1 \(prijelazni kriteriji\)/);
  assert.match(xml,/Ogledni izvadak datoteka/);
  assert.doesNotMatch(xml+rels,/Ogledni izvadak web|dokaz\.example\.org/);
  await uvjeti();
  console.log("Dokazi o doprinosima, nastavi, općim uvjetima i obranama · izvješća i poveznice · prošlo");
}
test().catch(error=>{console.error(error);process.exitCode=1;});
