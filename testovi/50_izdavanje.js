/* Izmišljeni predmet. Sadržaj izlaza, ponovna uporaba pregleda i izvori. */
"use strict";
const assert=require("node:assert/strict"), T=require("./pomocno");
const I=require("../sustav/izdavanje"),O=require("../sustav/obrada"),D=require("../sustav/odbor");
const Zip=require("../sustav/jszip.min");
const naslov="Razlike u najamninama među gradovima",doi="10.0000/proba";
const rad=Object.assign(T.rad({oznaka:"N1"}),{naslov,doi,izdanje:"Časopis N1, 2024, 17(3), 15–29",prikaz:{},
  sazetak:"Analiza panel-podataka za deset gradova pokazuje da porast najamnina nije bio ravnomjeran.",
  ranije_bodovan:null,stanje:"za_potvrdu",dokazi:[{id:"f",naziv:"Rad.pdf",prilog:"file",privatno:true}]});
const p=T.predmet({radovi:[rad],raniji_bodovi:{},doprinosi:[],mentorstva:[]});
delete p.odbor;
p.raniji_radovi=[];
p.pristupnik.ime="Ime Primjer";
const fields=[["Bibliografski navod","I. Primjer (2024). "+naslov+"."],["Poveznica na rad","https://doi.org/"+doi],
  ["ISSN","Dopuniti prema izvoru."],["Izdavač","Probni izdavač"],["Opis rada","Provjereni sadržaj."],
  ["Dokaz o kategorizaciji rada","Potvrda.\nUz rad priloženo za provjeru\nNaziv starog priloga.pdf"],
  ["Predloženi bodovi","10"],["Predložena kategorija","a1"],["Znanstveni doprinos rada","Nije navedeno."],
  ["Doprinos pristupnika izradi rada","Prijedlog za provjeru. Tekst."]];
const header=[["Ime i prezime pristupnika","Doc. dr. sc. Ime Primjer"]];
const before=structuredClone(p);
assert.deepEqual(I.usporedi(p,[header,fields])[0].fields.map(f=>[f.k,f.value]),
  [["izdavac","Probni izdavač"],["dokaz","Potvrda."],["opis","Provjereni sadržaj."]]);
assert.throws(()=>I.usporedi(p,[[["Ime i prezime","Drugo Ime"]],fields]),/Ime u izvješću/);
assert.equal(I.usporedi(p,[fields,fields]).length,0);
const changed=structuredClone(fields);
changed[1][1]="10.0000/drugi";
assert.equal(I.usporedi(p,[changed]).length,0);
changed[1][1]="";
assert.equal(I.usporedi(p,[changed])[0].match,"naslov i godina");
assert.equal(I.usporedi({...p,radovi:[rad,structuredClone(rad)]},[fields]).length,0);
assert.deepEqual(p,before);
const date="2027-01-01",ev=T.ocijeni(p,date),rule=T.pravila;
const original=JSON.stringify(p);
assert.equal(O.opseg(p,true),"povjerenstvo");
assert.match(I.pregled(p,ev,rule),/povezana isprava/);
assert.match(I.stanjeIzvora(p,ev,rule),/Bez povezane isprave za dijeljenje · N1/);
const prepared=O.pripremi(p,ev,rule),x=prepared.radovi[0].prikaz;
assert.equal(JSON.stringify(p),original);
assert.equal(x.stranice,"15–29");
assert.equal(x.broj_godina,"2024, 17(3)");
assert.match(x.doprinos_polju,/nije bio ravnomjeran/);
assert.match(x.opsirno,/već priznatih/);
assert.ok(!x.dokaz&&!x.doprinos_pristupnika);
p.odbor={opsirno:false,stavke:[{id:"1",naziv:"Zahtjev",tekst:"Interna oznaka.",obrazlozenje:"Tumačenje zahtjeva.",dokazi:[]}],
  analize:{znanost:"Analiza opusa.",nastava:"Analiza nastave.",doprinosi:"Analiza aktivnosti.",zakljucak:"Analiza potrebnih potvrda."},
  zivotopis:"Zapis o obrazovanju.",doktorat:"Zapis o doktoratu.",zakljucak:"Zapis o završnoj ocjeni.",
  misljenje2:"Mišljenje o opusu.",misljenje3:"Mišljenje o nastavi."};
p.radovi[0].prikaz={opsirno:"Izbor uzorka po gradovima.",opis:"Uređeni sadržaj."};
p.doprinosi=[{oznaka:"A5",naziv:"Usavršavanje",skupina:"A",rezim:"redovni",stanje:"za_potvrdu",
  ubrojen:true,dokazi:[],ostvareno:"Program.",obrazlozenje:"Tumačenje programa."}];
assert.equal(I.usporedi(p,[fields])[0].fields.some(f=>f.k==="opis"),false);
assert.equal(O.opseg(p,true),"osnovno");
assert.equal(O.izostavljeno(p,"redovni"),7);
assert.match(I.izbor(p,ev,rule,""),/<b>7<\/b>/);
p.odbor.opsirno=true;
assert.equal(O.opseg(p,true),"opsirno");
p.odbor.povjerenstvo=true;
assert.equal(O.opseg(p,true),"povjerenstvo");
assert.equal(O.opseg(p,false),"opsirno");
const c=p.odbor;
const phrases=[c.zivotopis,c.doktorat,c.zakljucak,c.misljenje2,c.misljenje3,...Object.values(c.analize),
  c.stavke[0].obrazlozenje,p.doprinosi[0].obrazlozenje,p.radovi[0].prikaz.opsirno];
(async()=>{
  const bytes=await D.izradiMedjuspremnik(p,T.ocijeni(p,date),rule,{danas:date,opsirno:true,povjerenstvo:true});
  const xml=await (await Zip.loadAsync(bytes)).file("word/document.xml").async("string");
  const content=xml.replace(/<[^>]+>/g,"");
  for(const s of phrases)assert.ok(content.includes(s),s);
  assert.doesNotMatch(content,/Interna oznaka\.|Rad\.pdf|RADNI LIST ZA DOPUNE/);
  console.log("Izdavanje · izbor opsega, prijenos teksta, podaci o izdanju i 12 odlomaka · prošlo");
})().catch(err=>{console.error(err);process.exitCode=1;});
