/* Izmišljene isprave i izvatci. Pregled podataka ne odlučuje o kriterijima. */
"use strict";
const assert=require("node:assert/strict");
const T=require("./pomocno.js");
const F=require("../sustav/formulacije.js");
const odbor=require("../sustav/odbor.js"), kratko=require("../sustav/izvjesce.js");
const Zip=require("../sustav/jszip.min.js");
const tekst="Ana Primjer je imenovana voditeljicom istraživačkog tima na projektu „Kvadrat”.";
const projekt=F.predlozi(tekst);
assert.match(projekt.formulacija,/Ana Primjer vodi istraživački tim/);
assert.match(projekt.tumacenje,/cijelog projekta/);
assert.equal(projekt.izvadak,tekst);
assert.equal(F.predlozi("").formulacija,"");
assert.equal(F.predlozi("x".repeat(15000)).izvadak.length,12000);
const nastava=F.predlozi("Potvrda o nastavi. Ana Primjer. Akademska godina 2028./2029.\nSveukupno 120 norma-sati i 230 radnih sati");
assert.match(nastava.formulacija,/120 norma-sati i 230 radnih sati/);
assert.match(nastava.tumacenje,/preklapanje/);
const anketa=F.predlozi("Studentska anketa\nKolegij: Algebra\nOcjena: 4,75");
assert.match(anketa.formulacija,/4,75/);
assert.match(anketa.tumacenje,/broj odgovora/);
const poziv=F.predlozi("Pozivamo Vas da recenzirate članak. Naslov rukopisa je Povjerljivi naslov.");
assert.doesNotMatch(poziv.formulacija,/Povjerljivi|obavljena/);
assert.match(poziv.tumacenje,/dovršetka/);
assert.match(F.predlozi("Ana Primjer je recenzirala tri znanstvena rada.").formulacija,/tri znanstvena rada/);
assert.match(F.predlozi("Recenzentica projekta „Pokus” ocijenila je prijavu.").tumacenje,/odvojeno/);
assert.doesNotMatch(F.predlozi("OIB 00000000000\npisarnica@example.invalid").formulacija,/00000000000|@/);
assert.match(F.predlozi("Ana Primjer nije izabrana u uredništvo časopisa.",{kriterij:{oznaka:"B4",naziv:"Uređivanje časopisa"}}).tumacenje,/negativnu/);
const n={verzija:1,izvadak:"Privatni radni izvadak",formulacija:"Pregledana formulacija.",tumacenje:"Razdoblje treba usporediti.",uvrsti:true};
const d={prilog:"primjer",naziv:"Primjer.txt",sha256:"a".repeat(64),id:"izvor",nacrt_izvora:n};
const potvrda={prilog:"potvrda",naziv:"Potvrda.pdf",id:"pdf",potvrda:{izvor_id:d.id,sha256:d.sha256,isjecak:"Potvrđeni izvadak"}};
assert.equal(F.valjan({...n,izvadak:""}),false);
assert.equal(F.valjan({...n,tumacenje:"",uvrsti:false}),true);
assert.equal(F.valjan({...n,formulacija:"x".repeat(4001)}),false);
const skup={doprinosi:[{oznaka:"B4",rezim:"redovni",dokazi:[d,potvrda]}]};
assert.equal(F.izvori(skup).length,1);
assert.deepEqual(F.zaIzvoz({raniji_bodovi:{dokazi:[{prilog:"stari",naziv:"Stari dokaz"}]}}),[]);
assert.equal(F.izvori(skup)[0].potvrda.isjecak,"Potvrđeni izvadak");
assert.equal(F.zaIzvoz(skup,"prijelazni").length,0);
assert.equal(F.zaIzvoz(skup,"redovni").length,1);
potvrda.nepotpuno=true;
assert.equal(F.zaIzvoz(skup,"redovni").length,0);
assert.equal(F.zaIzvoz({radovi:[{izvan_vrednovanja:true,dokazi:[d]}]}).length,0);
assert.equal(F.zaIzvoz({mentorstva:[{dokazi:[d]}],evidencija:{primjer:{dokazi:[d]}}}).length,1);

async function sadrzaj(datoteka){
  const zip=await Zip.loadAsync(await datoteka,{checkCRC32:true});
  return (await zip.file("word/document.xml").async("string")).replace(/<[^>]+>/g," ").replace(/\s+/g," ");
}
async function provjeri(){
  const p=T.predmet({radovi:[],doprinosi:[]});
  const prije=T.ocijeni(p).odabrani;
  const nacrt={...d,id:"drugi",prilog:"drugi",naziv:"Drugi.txt",nacrt_izvora:{...n,formulacija:"Radna formulacija",uvrsti:false}};
  p.odbor={stavke:[{id:"14",naziv:"Dodatni kriteriji",stanje:"otvoreno",tekst:"",dokazi:[d,nacrt]}]};
  const kopija=JSON.parse(JSON.stringify(p)), ocjena=T.ocijeni(kopija);
  assert.equal(ocjena.odabrani.stanje_uvjeta,prije.stanje_uvjeta);
  const meta={danas:"2031-02-01",izmjena:0,otisak:"primjer",evidencija:[]};
  for(const s of [
    await sadrzaj(odbor.izradiMedjuspremnik(kopija,ocjena,T.pravila,meta)),
    await sadrzaj(odbor.rucnoMedjuspremnik(kopija,meta)),
    await sadrzaj(kratko.izradiMedjuspremnik(kopija,ocjena,T.pravila,meta))
  ]){
    assert.ok(s.includes("14. Dodatni kriteriji · Primjer.txt"));
    assert.equal(s.split(n.formulacija).length,2);
    assert.ok(s.includes(n.tumacenje));
    assert.doesNotMatch(s,/Privatni radni izvadak|Radna formulacija/);
  }
  assert.deepEqual(kopija,JSON.parse(JSON.stringify(p)));
  console.log("Formulacije uz izvore i tri inačice izvješća · prošlo");
}
provjeri().catch(err=>{console.error(err);process.exitCode=1;});
