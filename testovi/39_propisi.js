/* Bez mreže. Zadržava se oblik NN /api/act i jednostruka kosa crta u ELI vezi. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {klijent,procitaj,tema,provjeri,izvjestaj} = require("../alati/propisi.js");
const propisi = require("../alati/propisi.json");
const eli = "http://data.europa.eu/eli/ontology#";
const baza = "https://narodne-novine.nn.hr/eli/sluzbeni/";
const sada = Date.parse("2028-01-06T09:00:00Z");
const pravila = {od:"2027/140", praceni:["2027/140/100"], pregledani:{}};

function graf(id,naslov,veza) {
  const datum = id.startsWith("2028") ? "2028-01-04" : "2027-12-16";
  return [
    {"@id":eli+"LegalExpression"},
    {"@id":baza+id, "@type":[eli+"LegalResource"],
      [eli+"date_publication"]:[{"@type":"http://www.w3.org/2001/XMLSchema#date","@value":datum}],
      [eli+"is_realized_by"]:[{"@id":baza+id+"/hrv"}],
      [eli+"amends"]:veza ? [{"@id":baza.replace("://",":/")+veza}] : []},
    {"@id":baza+id+"/hrv", "@type":[eli+"LegalExpression"],
      [eli+"title"]:[{"@value":naslov}]},
    {"@id":baza+id+"/hrv/html","@type":[eli+"Format"]}
  ];
}

// Staro izdanje poslije dobiva još jedan akt, a NN ne jamči redoslijed.
function ogled() {
  const zapisi = {
    "2028/1/1":graf("2028/1/1","Izmjene pravilnika o primjeru","2027/140/100"),
    "2027/140/100":graf("2027/140/100","Pravilnik o radu matičnih odbora"),
    "2027/142/105a":graf("2027/142/105a","Pravilnik o prometu"),
    "2027/142/106":graf("2027/142/106","Izmjene nacionalnih sveučilišnih kriterija")
  };
  const pozivi = [];
  const api = async (metoda, p) => {
    if (metoda==="index") return [2027,2028];
    if (metoda==="editions") return p.year===2028 ? [1] : [140,142,2,140];
    const br = p.year+"/"+p.number+"/";
    if (metoda==="acts") return Object.keys(zapisi).filter(id=>id.startsWith(br)).map(id=>id.slice(br.length));
    assert.equal(metoda,"act");
    assert.equal(p.format,"JSON-LD");
    pozivi.push(br+p.act_num);
    return zapisi[br+p.act_num];
  };
  return {api,zapisi,pozivi};
}

async function test() {
  // Svaki izvor u Propisima treba biti obuhvaćen nadzorom veza.
  const izvori = fs.readFileSync(path.join(__dirname,"../sustav/propisi.js"),"utf8");
  const veze = [...izvori.matchAll(/tekst\("(\d{4})_\d+_(\d+)_(\d+[a-z]*)"/gi)];
  assert.ok(veze.length>=6);
  for (const [,g,b,a] of veze) assert.ok(propisi.praceni.includes([g,b,a].join("/")));
  assert.ok(tema("Nacionalni sveučilišni, znanstveni i umjetnički kriteriji"));
  assert.ok(tema("Izmjene i dopune Zakona o visokom obrazovanju i znanstvenoj djelatnosti"));
  assert.ok(tema("Pravilnik o područjima, poljima i granama znanosti i umjetnosti"));
  assert.ok(tema("PRAVILNIK O USTROJU I RADU MATIČNIH ODBORA"));
  assert.ok(tema("Izbor u znanstvena zvanja"));
  assert.ok(!tema("Odluka o izboru članova povjerenstva za promet"));

  const pauze = [], zahtjevi = [];
  const pozz = klijent(async (url,opcije)=>{
    zahtjevi.push({url,...opcije});
    if (zahtjevi.length===1) return new Response(null,{status:429, headers:{"Retry-After":"2"}});
    return Response.json([2028]);
  }, async ms=>pauze.push(ms));
  await pozz("index");
  await pozz("editions",{year:2028});
  assert.equal(zahtjevi[0].method,"GET");
  assert.equal(zahtjevi[2].url,"https://narodne-novine.nn.hr/api/editions");
  assert.equal(zahtjevi[2].method,"POST");
  assert.deepEqual(JSON.parse(zahtjevi[2].body),{part:"SL",year:2028});
  assert.deepEqual(pauze,[2000,360,360]);
  await assert.rejects(klijent(async()=>new Response(null,{status:404}))("index"), /HTTP 404/);
  const {api,zapisi,pozivi} = ogled(), cache = {};
  assert.throws(()=>procitaj(zapisi["2028/1/1"],"2028/1/2"),/oznake/);
  const r = await provjeri({api,pravila,cache,sada});
  assert.equal(r.brojevi,3);
  assert.equal(r.akata,4);
  assert.equal(r.do,"2028/1");
  assert.deepEqual(r.zaPregled.map(x=>x.id),["2028/1/1","2027/142/106"]);
  assert.equal(r.zaPregled[0].veza,"2027/140/100");
  assert.equal(izvjestaj(r).kod,2);
  assert.ok(izvjestaj(r).tekst.includes(baza+"2028/1/1/hrv/html"));
  const slucaj = ogled();
  const akt = slucaj.zapisi["2028/1/1"][1];
  akt[eli+"based_on"] = akt[eli+"amends"];
  delete akt[eli+"amends"];
  const pozivanje = await provjeri({sada,pravila:{...pravila,pregledani:{"2027/142/106":"Pregledan primjer"}},api:slucaj.api});
  assert.equal(izvjestaj(pozivanje).kod,0);
  assert.equal(pozivanje.napomene[0].id,"2028/1/1");
  assert.ok(izvjestaj(pozivanje).tekst.includes(baza+"2028/1/1/hrv/html"));
  const prekid = await provjeri({sada,pravila,api:(metoda,p)=>{
    if (metoda==="acts" && p.year===2027) throw Error("HTTP 429");
    return api(metoda,p);
  }});
  assert.equal(izvjestaj(prekid).kod,1);
  assert.ok(izvjestaj(prekid).tekst.includes("HTTP 429"));
  assert.ok(izvjestaj(prekid).tekst.includes(baza+"2028/1/1/hrv/html"));
  pozivi.length = 0;
  const pregledani = {"2027/142/106":"Pregledan primjer","2028/1/1":"Pregledana izmjena"};
  const opcije = {api,pravila:{...pravila,pregledani},cache,sada};
  const mirno = await provjeri(opcije);
  assert.equal(mirno.izCache,3);
  assert.deepEqual(pozivi,["2028/1/1"]);
  assert.equal(izvjestaj(mirno).kod,0);
  zapisi["2027/142/107"] = graf("2027/142/107","Ispravak pravilnika o radu matičnih odbora");
  assert.equal((await provjeri(opcije)).zaPregled[0].id,"2027/142/107");
  const staro = await provjeri({...opcije,sada:sada+31*86400000});
  assert.equal(staro.izCache,0);
  assert.equal(izvjestaj(staro).kod,1);

  delete zapisi["2027/142/105a"];
  zapisi["2028/1/1"] = [];
  const nedovrseno = await provjeri(opcije);
  assert.equal(izvjestaj(nedovrseno).kod,1);
  assert.ok(izvjestaj(nedovrseno).tekst.includes("Nedostaje akt 2027/142/105a"));
  assert.ok(izvjestaj(nedovrseno).tekst.includes("2028/1/1"));
  assert.ok(!izvjestaj(nedovrseno).tekst.includes("nema novih upozorenja"));
  await assert.rejects(provjeri({...opcije,api:async()=>[]}), /popis/);
  await assert.rejects(provjeri({...opcije,api:async()=>[2028]}), /početne godine/);
  await assert.rejects(provjeri({...opcije,cache:{drugi:"zapis"}}), /predmemoriju/);
  await assert.rejects(provjeri({...opcije,pravila:{...pravila,pregledani:{"2028/1/1":" "}}}), /propisi.json/);
}
test().then(()=>console.log("NN · prošlo praćenje propisa, ponovni dohvat i upozorenja"),e=>{console.error(e);process.exitCode=1;});
