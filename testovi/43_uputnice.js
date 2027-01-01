/* Izmišljeni radovi i vlastite formulacije. Broj rada nije identitet zapisa. */
"use strict";
const assert=require("node:assert/strict");
const T=require("./pomocno.js"), U=require("../sustav/uputnice.js"), Zip=require("../sustav/jszip.min.js");
const odbor=require("../sustav/odbor.js"), kratko=require("../sustav/izvjesce.js");
const a={...T.rad({oznaka:"N1"}),uid:"rad-a",naslov:"Kretanje zaposlenosti"};
const b={...T.rad({oznaka:"N2",skupina:null,ubrojen:false}),uid:"rad-b",naslov:"Ponuda poslova"};
const c={...T.rad({oznaka:"N3"}),uid:"rad-c",izvan_vrednovanja:true};
const p=T.predmet({radovi:[a,b,c],doprinosi:[]});
const n={verzija:1,izvadak:"Izvadak",formulacija:"Vidi [[rad:rad-a]] i [[rad:rad-b]].",tumacenje:"Povezano s [[rad:rad-b]].",uvrsti:true};
const d={prilog:"primjer",naziv:"Primjer.txt",sha256:"a".repeat(64),id:"izvor",nacrt_izvora:n};
p.odbor={zakljucak:"Prema radu [[rad:rad-a]].",analize:{znanost:"Vidi [[rad:rad-b]]."},opsirno:true,
  stavke:[{id:"14",naziv:"Dodatni kriteriji",stanje:"otvoreno",tekst:"",obrazlozenje:"Dodatan prikaz u [[rad:rad-b]].",dokazi:[d]}]};
const meta={danas:"2031-02-01",izmjena:0,otisak:"primjer",evidencija:[]};
assert.equal(U.tekst(p,n.formulacija),"Vidi N1 i N2.");
assert.equal(U.tekst(p,"Prema N1"),"Prema N1");
assert.deepEqual(U.upozorenja(p),[]);
const stari=T.rad({oznaka:"S4"});
const s="Vidi [[rad:"+U.id(stari)+"]].";
assert.equal(U.tekst({radovi:[{...stari,oznaka:"S7"}]},s),"Vidi S7.");
assert.ok(U.provjeri({radovi:[{...stari,naslov:"Drugo"}]},s).length);
assert.ok(U.provjeri(p,"[[rad:rad-c]]")[0].includes("izdvojen"));
assert.ok(U.provjeri(p,"[[rad:nepostojeci]]")[0].includes("više nije"));
assert.ok(U.provjeri(p,"[[rad:rad-a]")[0].includes("oštećena"));
assert.ok(U.provjeri({radovi:[a,{...a,oznaka:"T"}]},p.odbor.zakljucak).length);
assert.ok(U.provjeri({radovi:[a,{...b,oznaka:"N1"}]},p.odbor.zakljucak).length);
assert.ok(U.provjeri({radovi:[a,{...b,oznaka:" N1 "}]},p.odbor.zakljucak).length);
assert.ok(U.provjeri({radovi:[{...a,uid:["rad-a"]}]},p.odbor.zakljucak).length);
const nacrt=T.kopija(p);
nacrt.odbor.stavke[0].dokazi[0].nacrt_izvora={...n,formulacija:"Nema [[rad:xyz]].",uvrsti:false};
assert.deepEqual(U.upozorenja(nacrt),[]);

async function xml(doc){
  return (await Zip.loadAsync(await doc,{checkCRC32:true})).file("word/document.xml").async("string");
}
async function provjera(p,izdvojen){
  const prije=T.kopija(p), o=T.ocijeni(p);
  const docs=[
    odbor.izradiMedjuspremnik(p,o,T.pravila,meta),
    odbor.izradiMedjuspremnik(p,o,T.pravila,{...meta,opsirno:true}),
    odbor.rucnoMedjuspremnik(p,meta),
    kratko.izradiMedjuspremnik(p,o,T.pravila,meta),
    odbor.rucnoMedjuspremnik(p,{...meta,opsirno:true})
  ];
  for(const [i,doc] of docs.entries()){
    const data=await xml(doc);
    const svi=[...data.matchAll(/w:bookmarkStart w:name="(rad_\d+)"/g)].map(m=>m[1]);
    const ciljevi=[...data.matchAll(/w:anchor="(rad_\d+)"/g)].map(m=>m[1]);
    assert.equal(new Set(svi).size,svi.length);
    assert.ok(ciljevi.every(c=>svi.includes(c)));
    const opsirno=i===1||i===4;
    assert.equal(ciljevi.length,(izdvojen?0:1)+(i===3||izdvojen?0:1)+2+(opsirno?2:0));
    const t=data.replace(/<[^>]+>/g,"");
    assert.doesNotMatch(t,/\[\[rad:|rad-a|rad-b/);
    const zaA=izdvojen?"[Provjeriti poveznicu na rad]":a.oznaka;
    assert.ok(t.includes("Vidi "+zaA+" i "+b.oznaka+"."),i);
    if(i!==3)assert.ok(t.includes("Prema radu "+zaA+"."));
    assert.equal(t.includes("Dodatan prikaz u "+b.oznaka+"."),opsirno);
    if(izdvojen)assert.ok(!t.includes("Kretanje zaposlenosti"));
    for(const rad of p.radovi.filter(r=>!r.izvan_vrednovanja)){
      const {sidro}=U.kazalo(p).get(rad.uid);
      const cilj=data.split('w:bookmarkStart w:name="'+sidro+'"')[1].split('w:bookmarkEnd')[0];
      assert.ok(cilj.includes(rad.oznaka));
      assert.ok(cilj.includes(rad.naslov)||cilj.includes(rad.kratki_naslov));
      const oznaka=data.split('w:anchor="'+sidro+'"')[1].split("</w:hyperlink>")[0];
      assert.ok(oznaka.includes(">"+rad.oznaka+"<"));
    }
  }
  assert.deepEqual(p,prije);
}
(async()=>{
  await provjera(p,false);
  a.oznaka="N7";b.oznaka="N1";p.radovi.reverse();
  await provjera(p,false);
  a.izvan_vrednovanja=true;
  assert.ok(U.upozorenja(p).some(x=>x.startsWith("Zaključak")));
  await provjera(p,true);
  console.log("Uputnice · pet nacrta, redoslijed, dvojbene oznake i izdvojeni rad · prošlo");
})().catch(err=>{console.error(err);process.exitCode=1;});
