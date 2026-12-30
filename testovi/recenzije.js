/* Izmišljeni zapisi i izvornici za provjeru redovnog i prijelaznog postupka. */
"use strict";
const assert=require("node:assert/strict");
const {primjer,pravila,M,Izvjesce,DANAS}=require("./pomocno.js");
const E=require("../sustav/evidencija.js"),R=require("../sustav/recenzije.js");
const O=require("../sustav/odbor.js"),Zip=require("../sustav/jszip.min.js");
const p=structuredClone(primjer);
const izvor=(id,naziv)=>({id,prilog:"p-"+id,sha256:id.repeat(64),naziv});
const a=izvor("a","urednik-a.pdf"), b=izvor("b","urednik-b.pdf"), c=izvor("c","projekt.pdf");
const doprinos=(rezim,oznaka,dokazi)=>{
  const k=Object.values(pravila.rezimi[rezim].doprinosi.popis).flat().find(x=>x.oznaka===oznaka);
  return {rezim,oznaka,naziv:k.naziv,skupina:oznaka[0],stanje:"dokumentirano",ubrojen:true,nakon_izbora:true,dokazi};
};
const ocjena=()=>M.ocijeniPredmet(p,pravila,DANAS);
const pregled=()=>E.pregled(p,ocjena()).find(x=>x.id==="15");
const tekst=async buf=>{
  const zip=await Zip.loadAsync(buf,{checkCRC32:true});
  return (await zip.file("word/document.xml").async("string")).replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
};
async function run(){
  p.doprinosi=[];
  const prazno=pregled().stanje;
  for (const [rezim,oznake] of [["redovni",["B6","A10","A9"]],["prijelazni",["B7","A9","A8"]]]) {
    for (const oznaka of oznake) {
      p.doprinosi=[doprinos(rezim,oznaka,[c])];
      assert.equal(pregled().stanje,prazno);
      assert.deepEqual(pregled().files,[]);
    }
  }
  p.doprinosi=[doprinos("redovni","B13",[a,b]),doprinos("prijelazni","B6",[a]),doprinos("redovni","B6",[c])];
  assert.deepEqual(pregled().files,[a,b]);
  // Ručne tvrdnje ostaju valjane dok korisnik ne odabere primjenu popisa.
  assert.equal(ocjena().odabrani.doprinosi[0].stanje,"dokumentirano");
  p.recenzije=Array.from({length:5},(_,i)=>({uid:"u"+i,oznaka:"R"+(i+1),casopis:i<3?"Časopis Primjer":"Godišnjak Test",
    datum:"2024-12-0"+(i+1),vrsta:"potvrda",izvori:i?[a.sha256]:[a.sha256,b.sha256,b.sha256]}));
  const prvi=p.recenzije[0];
  const pregledaj=()=>ocjena().odabrani.recenzije;
  assert.deepEqual(M.provjeriPredmet(p,pravila,DANAS),[]);
  assert.equal(pregledaj().broj,5);
  assert.equal(pregledaj().casopisi,2);
  assert.equal(pregledaj().potvrde,2);
  const istoIme={...p,doprinosi:[doprinos("redovni","B13",[a,{...b,naziv:a.naziv}])]};
  assert.deepEqual(M.ocijeniPredmet(istoIme,pravila,DANAS).odabrani.recenzije.redovi[0].izvori,
    ["urednik-a.pdf · aaaaaaaa","urednik-a.pdf · bbbbbbbb"]);
  assert.equal(ocjena().odabrani.doprinosi[0].stanje,"dokumentirano");
  for(const [i,promjena] of [{vrsta:"poziv"},{vrsta:"dovrsena"},{izvori:[c.sha256]},{datum:"2022-03-15"},
      {datum:"2027-01-02"},{datum:null},{oznaka:"r-2"},{casopis:"   "}].entries()){
    p.recenzije[0]={...prvi,...promjena};
    assert.equal(pregledaj().broj,4,"Pogrešan zbroj za slučaj "+i);
    assert.equal(ocjena().odabrani.doprinosi[0].stanje,"otvoreno");
    assert.equal(ocjena().odabrani.doprinosi[2].stanje,"dokumentirano");
  }
  p.recenzije_primijeni=false;
  assert.equal(ocjena().odabrani.doprinosi[0].stanje,"dokumentirano");
  p.recenzije_primijeni=true;
  p.recenzije[0]=prvi;
  const postupak=p.postupak;
  p.postupak={...postupak,datum_pokretanja:"2024-12-04"};
  assert.equal(M.ocijeniPut(pravila.putovi.visi_redovni,p,pravila,DANAS).recenzije.broj,4);
  p.postupak={...postupak,datum_posljednjeg_izbora:null};
  assert.equal(pregledaj().broj,0);
  p.postupak={...postupak,sadasnje:"nema",ciljno:"docent",datum_posljednjeg_izbora:null};
  const natjecaj=M.ocijeniPut(pravila.putovi.natjecaj_prijelazni,p,pravila,DANAS);
  assert.equal(natjecaj.recenzije.najmanje,3);
  assert.equal(natjecaj.recenzije.broj,5);
  assert.equal(natjecaj.doprinosi[1].stanje,"dokumentirano");
  p.postupak=postupak;
  await R.provjeriUvoz(p,async f=>f===b);
  assert.equal(pregledaj().broj,1);
  await R.provjeriUvoz(p,async()=>true);
  assert.equal(pregledaj().broj,5);
  assert.ok(M.provjeriPredmet({...p,recenzije:[{...prvi,izvori:"x"}]},pravila,DANAS).length);
  const oc=ocjena(),meta={evidencija:E.popis(p,oc),izmjena:0,otisak:"test",danas:DANAS};
  for (const opsirno of [false,true]) {
    const word=await tekst(await O.izradiMedjuspremnik(p,oc,pravila,{...meta,opsirno}));
    assert.ok(word.includes(pregledaj().sazetak));
    assert.ok(word.includes("Godišnjak Test"));
    const file=word.slice(word.lastIndexOf("Recenzije znanstvenih radova")).split("Urednička uloga")[0];
    assert.ok(file.includes("urednik-a.pdf")&&!file.includes("projekt.pdf"));
  }
  const short=await tekst(await Izvjesce.izradiMedjuspremnik(p,oc,pravila,meta));
  assert.ok(short.includes(pregledaj().sazetak));
  p.recenzije=[];
  assert.equal(ocjena().odabrani.doprinosi[0].stanje,"otvoreno");
  console.log("Recenzije · odvajanje projekata i knjiga, različiti radovi, potvrde, razdoblja i Word · prošlo");
}
run().catch(err=>{console.error(err);process.exitCode=1;});
