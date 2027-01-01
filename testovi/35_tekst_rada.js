/* Izmišljeni radovi. Dva odlomka imaju odvojene nacrte i potvrde. */
"use strict";
const assert=require("node:assert/strict");
const T=require("./pomocno.js"), R=require("../sustav/tekst-rada.js");
const odbor=require("../sustav/odbor.js"), Zip=require("../sustav/jszip.min.js");
const r=T.rad({oznaka:"N7"}), p=T.predmet({radovi:[r],doprinosi:[]});
const meta={danas:T.DANAS,izmjena:0,otisak:"primjer",evidencija:[]};
const red=T.pravila.rezimi.redovni, c=R.kontekst(p,red);
const [kat,dop]=R.kljucevi;
const bodovi=()=>T.ocijeni(p).odabrani.bodovi.radno.ukupno;
const prije=bodovi();
const katTekst="Usporedba broja i sveska.",dopTekst="Procjena učinka rasporeda linija na putovanje.";
const nacrt="Ovo je privatna bilješka.";
r.prikaz.doprinos_pristupnika="Zaseban osobni doprinos.";
r.prikaz.obrazlozenje="Ranije obrazloženje";
assert.equal(R.stanje(r,c,kat).tekst,r.prikaz.obrazlozenje);
assert.ok(R.promijeni(r,c,kat,"nacrt",katTekst));
assert.equal(r.prikaz.obrazlozenje,"Ranije obrazloženje");
assert.ok(R.promijeni(r,c,dop,"nacrt",""));
assert.ok(R.stanje(r,c,dop).nacrt);
assert.equal(R.stanje(r,c,dop).tekst,"");
assert.deepEqual(T.M.provjeriPredmet(p,T.pravila,T.DANAS),[]);
assert.equal(R.promijeni(r,c,dop,"potvrdi","   "),false);
assert.ok(R.promijeni(r,c,kat,"potvrdi",katTekst));
assert.ok(R.promijeni(r,c,dop,"potvrdi",dopTekst));
assert.ok(R.promijeni(r,c,dop,"nacrt",nacrt));
assert.equal(r.prikaz.doprinos_polju,dopTekst);
assert.equal(r.prikaz.doprinos_pristupnika,"Zaseban osobni doprinos.");
assert.deepEqual(bodovi(),prije);
assert.equal(R.promijeni(r,c,"skupina","potvrdi","a1"),false);
const zapis=T.P.sigurnosnaKopija(p,null);
const kopija=T.P.procitajKopiju(JSON.stringify(zapis),x=>T.M.provjeriPredmet(x,T.pravila,T.DANAS)).predmet;
assert.deepEqual(T.M.provjeriPredmet(kopija,T.pravila,T.DANAS),[]);
assert.equal(R.stanje(kopija.radovi[0],c,dop).tekst,nacrt);
kopija.radovi[0].tekst_rada[dop].nacrt=42;
assert.ok(T.M.provjeriPredmet(kopija,T.pravila,T.DANAS).length);
assert.ok(R.stanje({...r,sazetak:"Novi sažetak"},c,dop).staro);
assert.ok(!R.stanje({...r,sazetak:"Novi sažetak"},c,kat).staro);
assert.ok(R.stanje(r,{...c,rezim:T.pravila.rezimi.prijelazni},kat).staro);
assert.ok(R.stanje(r,{...c,sifra:"5.02"},dop).staro);
assert.ok(R.stanje({...r,skupina:"a3"},c,kat).staro);
assert.ok(!R.stanje({...r,ubrojen:false},c,kat).staro);
async function sadrzaj(doc){
  const z=await Zip.loadAsync(await doc,{checkCRC32:true});
  return (await z.file("word/document.xml").async("string")).replace(/<[^>]+>/g," ").replace(/\s+/g," ");
}
async function provjeri(){
  for(const stanje of ["ubrojen","izvan","bez skupine","izmjena","sažetak","kvartil","izdvojen","ručni"]){
    const q=T.kopija(p),rad=q.radovi[0];
    if(stanje==="izvan")rad.ubrojen=false;
    if(stanje==="bez skupine")Object.assign(rad,{ubrojen:false,skupina:null,kvartil:null});
    if(stanje==="izmjena")rad.naslov="Promijenjen naslov";
    if(stanje==="sažetak")rad.sazetak="Promijenjen je samo sažetak.";
    if(stanje==="kvartil")rad.kvartil="Q1";
    if(stanje==="izdvojen")rad.izvan_vrednovanja=true;
    const o=T.ocijeni(q);
    if(stanje==="ručni")R.promijeni(rad,R.kontekst(q),kat,"potvrdi",katTekst);
    const docs=stanje==="ručni"?[odbor.rucnoMedjuspremnik(q,meta)]:[
      odbor.izradiMedjuspremnik(q,o,T.pravila,meta),
      odbor.izradiMedjuspremnik(q,o,T.pravila,{...meta,opsirno:true}),
      T.Izvjesce.izradiMedjuspremnik(q,o,T.pravila,meta)];
    for(const doc of docs){
      const s=await sadrzaj(doc);
      assert.equal(s.includes(nacrt),false,stanje);
      const vrijedi=!["izmjena","izdvojen"].includes(stanje);
      assert.equal(s.split(dopTekst).length-1,Number(vrijedi&&stanje!=="sažetak"),stanje+" · doprinos");
      assert.equal(s.split(katTekst).length-1,Number(vrijedi&&!["bez skupine","kvartil"].includes(stanje)),stanje+" · kategorija");
    }
  }
  const vise=T.kopija(p), drugi=T.rad({oznaka:"N9"});
  vise.radovi.push(drugi);
  assert.ok(R.promijeni(drugi,c,dop,"nacrt","Drugi rad čeka provjeru."));
  const tekst=await sadrzaj(odbor.izradiMedjuspremnik(vise,T.ocijeni(vise),T.pravila,meta));
  assert.ok(tekst.includes(dopTekst) && !tekst.includes("Drugi rad čeka provjeru."));
  assert.ok(R.promijeni(r,c,dop,"povuci",nacrt));
  assert.equal(r.prikaz.doprinos_polju,"");
  assert.equal(R.stanje(r,c,dop).tekst,nacrt);
  assert.equal(r.prikaz.obrazlozenje,katTekst);
  const povucen=await sadrzaj(odbor.izradiMedjuspremnik(p,T.ocijeni(p),T.pravila,meta));
  assert.ok(povucen.includes(katTekst) && !povucen.includes(dopTekst) && !povucen.includes(nacrt));
  console.log("Tekst rada · nacrt, potvrda, promjena izvora i Word · prošlo");
}
provjeri().catch(err=>{console.error(err);process.exitCode=1;});
