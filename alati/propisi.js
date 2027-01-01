// Održavanje izvan aplikacije. Izvor i ograničenje učestalosti upita:
// https://narodne-novine.nn.hr/nn_api_hr.aspx
"use strict";
const fs = require("node:fs");
const {setTimeout: cekaj} = require("node:timers/promises");
const {parseArgs} = require("node:util");
const postavke = require("./propisi.json");
const nn = "https://narodne-novine.nn.hr/";
const eli = "http://data.europa.eu/eli/ontology#";
const dan = 86400000;

function klijent(dohvati = fetch, pauza = cekaj) {
  let prvi = true;
  return async (metoda, upit) => {
    const opcije = upit ? {method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({part:"SL", ...upit})} : {method:"GET"};
    for (let i=0; ; ++i) {
      // I ponovljeni pozivi ulaze u ograničenje od tri zahtjeva u sekundi.
      if (!prvi) await pauza(360);
      prvi = false;
      let res;
      try {
        res = await dohvati(nn + "api/" + metoda, {...opcije, redirect:"error", signal:AbortSignal.timeout(20000)});
        if (res.ok) return await res.json();
        await res.body?.cancel();
        throw new Error("HTTP " + res.status);
      } catch (e) {
        const nakon = res?.headers.get("retry-after");
        const ms = nakon && !/^\d+$/.test(nakon) ? Date.parse(nakon)-Date.now() : Number(nakon || 0)*1000;
        if (i>=2 || (res && res.status<500 && res.status!==429) || ms>60000)
          throw new Error("NN /api/" + metoda + " · " + (e.cause?.code || e.message));
        await pauza(Math.max(ms||0, 1000*2**i));
      }
    }
  };
}

// U pojedinim vezama eli:amends izvor izostavlja jednu kosu crtu u adresi.
function oznaka(url) {
  return /^https?:\/{1,2}narodne-novine\.nn\.hr\/eli\/sluzbeni\/(\d{4}\/\d+\/\d+[a-z]*)(?:\/hrv)?\/?$/i.exec(url)?.[1];
}
const valjanId = id => /^\d{4}\/[1-9]\d*\/\d+[a-z]*$/i.test(id);
function valjanDatum(datum) {
  return typeof datum==="string" && /^\d{4}-\d\d-\d\d$/.test(datum) &&
    Number.isFinite(Date.parse(datum)) && new Date(datum).toISOString().slice(0,10)===datum;
}
function procitaj(graf, id) {
  if (!Array.isArray(graf)) throw Error("Očekivan je niz JSON-LD za " + id);
  const cvor = tip => graf.find(x=>x?.["@type"]?.includes(eli+tip) && oznaka(x["@id"])===id);
  const akt = cvor("LegalResource"), tekst = cvor("LegalExpression");
  const naslov = tekst?.[eli+"title"]?.[0]?.["@value"]?.trim();
  const datum = akt?.[eli+"date_publication"]?.[0]?.["@value"];
  if (!naslov || !valjanDatum(datum))
    throw Error("Nedostaje naslov, datum ili potvrda oznake " + id);
  const veze = new Set(), upucivanja = new Set();
  for (const [k,v] of Object.entries(akt)) {
    if (!k.startsWith(eli) || !Array.isArray(v)) continue;
    // Primjerice, pravna osnova pravilnika o prehrani studenata isti je zakon.
    // Pozivanje na njega prikaži zasebno kad se naslov ne odnosi na izbore.
    const kamo = ["based_on","cites","related_to"].includes(k.slice(eli.length)) ? upucivanja : veze;
    for (const x of v) {
      const drugi = oznaka(x?.["@id"]);
      if (drugi && drugi!==id) kamo.add(drugi);
    }
  }
  return {naslov, datum, veze:[...veze], upucivanja:[...upucivanja]};
}
function tema(naslov) {
  const s = naslov.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replace(/[^a-z]+/g," ");
  return /visok\w* obrazov\w* i znanstven\w* djelatnost|znanstven\w* djelatnost\w* i visok\w* obrazov|maticn\w+ odbor/.test(s) ||
    /znanstven\w+ podrucj\w+ polj\w+ i gran|podrucj\w+ polj\w+ i gran\w+ znanost/.test(s) ||
    (/kriterij|uvjet|izbor|reizbor/.test(s) && /sveucilisn|znanstven\w* (?:i umjetnick\w+ kriterij|nastavn|zvanj|radn)|umjetnick\w* nastavn/.test(s));
}
function popis(niz, provjeri, ime) {
  if (!Array.isArray(niz) || !niz.length || !niz.every(provjeri))
    throw Error("Prazan ili neispravan popis · " + ime);
  return [...new Set(niz)];
}
const broj = x => Number.isSafeInteger(x) && x>0;

async function provjeri({api = klijent(), pravila = postavke, cache = {}, sada = Date.now(), napredak = ()=>{}} = {}) {
  const {od, praceni, pregledani} = pravila;
  if (!/^\d{4}\/[1-9]\d*$/.test(od) || !praceni.length ||
      ![...praceni,...Object.keys(pregledani)].every(valjanId) ||
      Object.values(pregledani).some(s=>typeof s!=="string" || !s.trim())) throw Error("Provjerite alati/propisi.json");
  if (!cache || typeof cache!=="object" || Array.isArray(cache) || !Object.keys(cache).every(valjanId))
    throw Error("Provjerite predmemoriju.");
  const [godina, prvi] = od.split("/").map(Number);
  const godine = popis(await api("index"), broj, "godine");
  const kraj = Math.max(...godine);
  if (!godine.includes(godina)) throw Error("Nema početne godine " + godina);
  const rezultat = {od, do:od, zadnji:"", brojevi:0, akata:0, izCache:0, zaPregled:[], napomene:[], greske:[]};
  const vidjeni = new Set();
  // Ne nastavljaj slati upite nakon neuspjelih ponavljanja. Sačuvaj ranije nalaze u izvještaju.
  function prekid(id, e) {
    rezultat.greske.push(id + " · " + e.message);
    return rezultat;
  }
  for (let year=kraj; year>=godina; year--) {
    let izdanja;
    try {
      if (!godine.includes(year)) throw Error("Nedostaje godina " + year);
      izdanja = popis(await api("editions",{year}), broj, year).sort((a,b)=>b-a);
      if (year===godina && !izdanja.includes(prvi)) throw Error("Nedostaje početni broj " + od);
    } catch (e) { return prekid(year, e); }
    if (year===kraj) rezultat.do = year + "/" + izdanja[0];
    for (const number of izdanja) {
      if (year===godina && number<prvi) continue;
      const br = year + "/" + number;
      let akti;
      try {
        akti = popis(await api("acts",{year,number}), x=>typeof x==="string" && /^\d+[a-z]*$/i.test(x), br);
      } catch (e) { return prekid(br, e); }
      rezultat.brojevi++;
      for (const act_num of akti) {
        const id = br + "/" + act_num;
        vidjeni.add(id);
        let x = cache[id];
        // Brojevi izdanja i popis akata uvijek dolaze s NN. Novi akt u starom broju
        // vidi se odmah. Starije metapodatke ponovno čitamo nakon 30 dana.
        if (x && typeof x.naslov==="string" && x.naslov.trim() &&
            [x.veze,x.upucivanja].every(v=>Array.isArray(v) && v.every(valjanId)) &&
            valjanDatum(x.datum) && Number.isFinite(x.kad) && x.kad<=sada && sada-x.kad<30*dan && sada-Date.parse(x.datum)>7*dan)
          rezultat.izCache++;
        else {
          let graf;
          try { graf = await api("act",{year,number,act_num,format:"JSON-LD"}); }
          catch (e) { return prekid(id, e); }
          try {
            x = cache[id] = {...procitaj(graf,id), kad:sada};
          } catch (e) {
            rezultat.greske.push(id + " · " + e.message);
            if (rezultat.greske.length>=5) return rezultat;
            continue;
          }
        }
        rezultat.akata++;
        if (x.datum>rezultat.zadnji) rezultat.zadnji = x.datum;
        if (praceni.includes(id) || Object.hasOwn(pregledani,id)) continue;
        const veza = x.veze.find(v=>praceni.includes(v));
        const uputa = x.upucivanja.find(v=>praceni.includes(v));
        const unos = {id, naslov:x.naslov, datum:x.datum, veza:veza || uputa};
        if (veza || tema(x.naslov)) rezultat.zaPregled.push(unos);
        else if (uputa) rezultat.napomene.push(unos);
      }
      napredak(br,rezultat);
    }
  }
  for (const id of new Set([...Object.keys(cache),...praceni,...Object.keys(pregledani)])) {
    const [g,b] = id.split("/").map(Number);
    if ((g>godina || g===godina && b>=prvi) && !vidjeni.has(id)) rezultat.greske.push("Nedostaje akt " + id);
  }
  if (!rezultat.akata || sada-Date.parse(rezultat.zadnji)>14*dan || Date.parse(rezultat.zadnji)>sada+dan)
    rezultat.greske.push("Provjerite ažurnost objava na NN.");
  return rezultat;
}

const sigurno = s => s.replace(/[\r\n\t]+/g," ").replace(/[^\p{L}\p{N} .,()–/-]/gu," ");
function izvjestaj(r) {
  const redci = ["## Narodne novine · moguća promjena propisa", "",
    "Službeni dio od " + r.od + " do " + r.do + " · brojeva " + r.brojevi + " · pregledanih akata " + r.akata +
    " · iz predmemorije " + r.izCache + " · zadnja objava " + (r.zadnji||"nepoznata") + ".", ""];
  if (r.greske.length) redci.push("**Provjera nije dovršena.** Provjerite službeni izvor i ponovite dohvat.", "",
    ...r.greske.map(g=>"- " + sigurno(g)), "");
  const stavka = x=>"- [" + x.id + "](" + nn + "eli/sluzbeni/" + x.id + "/hrv/html) · " + x.datum + " · " +
    sigurno(x.naslov) + (x.veza ? " · veza s aktom " + x.veza : " · naslov");
  if (r.zaPregled.length) {
    redci.push("**Provjerite utjecaj na kriterije, rokove i izvješća.** Zabilježite odluku u `alati/propisi.json` prema uputama u `alati/propisi.md`.", "");
    redci.push(...r.zaPregled.map(stavka));
  } else if (!r.greske.length) redci.push("U dostupnim metapodacima nema novih upozorenja.");
  if (r.napomene.length) redci.push("", "### Ostala pozivanja na praćene propise", "",
    "Pravna osnova, citat ili poveznica bez podudaranja u naslovu.", "", ...r.napomene.map(stavka));
  redci.push("", "Provjeravaju se naslovi i ELI veze. Pravila aplikacije ostaju nepromijenjena.", "");
  return {kod:r.greske.length ? 1 : r.zaPregled.length ? 2 : 0, tekst:redci.join("\n")};
}

async function main() {
  const {values:{cache:put}} = parseArgs({options:{cache:{type:"string"}}});
  const cache = put && fs.existsSync(put) ? JSON.parse(fs.readFileSync(put,"utf8")) : {};
  const r = await provjeri({cache, napredak:(br,r)=>console.log("NN " + br + " · pregledano " + r.akata)});
  if (put && !r.greske.length) fs.writeFileSync(put, JSON.stringify(cache));
  return izvjestaj(r);
}
function prikazi({tekst,kod}) {
  process.exitCode = kod;
  console.log(tekst);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,tekst+"\n");
}
if (require.main===module) main().then(prikazi, e=>prikazi({kod:1,tekst:"## Narodne novine · nepotpuna provjera\n\n" + sigurno(e.message)}));
module.exports = {klijent,procitaj,tema,provjeri,izvjestaj};
