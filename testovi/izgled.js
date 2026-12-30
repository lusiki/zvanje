/* Izgled. Ljestvica slova, jedna mjera teksta, znakovi stanja te zapis datuma i brojeva u poljima. */
"use strict";
const assert=require("node:assert/strict"), fs=require("fs"), path=require("path");
const mapa=path.join(__dirname,"../sustav");
const citaj=ime=>fs.readFileSync(path.join(mapa,ime),"utf8");
const VELICINE=[12,14,16,19,27,35,48], TEZINE=[400,550,650,700];
const velicina="var\\(--v("+VELICINE.join("|")+")\\)", tezina="var\\(--t("+TEZINE.join("|")+")\\)";

// Ljestvica i mjera zapisane su na jednom mjestu, u slogu koji vrijedi i za ispis.
const stil=citaj("stil.css");
for(const v of VELICINE) assert.match(stil,new RegExp("--v"+v+":\\s*"+v+"px;"),"veličina "+v);
for(const t of TEZINE) assert.match(stil,new RegExp("--t"+t+":\\s*"+t+";"),"težina "+t);
assert.match(stil,/--mjera:\s*36em;/);

// Zaslonski slogovi biraju veličinu i težinu s ljestvice. Ispis ima vlastiti slog.
// Vlastitu mjeru imaju samo znak aplikacije i naslov na ulazu.
const iznimka=/\.znak-rijec(?!\))|\.ulaz-uvod h1/;
const slogovi=fs.readdirSync(mapa).filter(f=>f.endsWith(".css") && f!=="ispis.css");
let pregledano=0;
for(const ime of slogovi){
  const css=citaj(ime).replace(/\/\*[\s\S]*?\*\//g,"");
  assert.ok(!/#e8effa|#eaf0fa/i.test(css),ime+" · svijetloplava izvan oznake --hladna");
  for(const m of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)){
    const birac=m[1].trim().split("\n").pop(), tijelo=m[2];
    if(/@font-face|@page/.test(m[1]) || iznimka.test(birac)) continue;
    for(const d of tijelo.matchAll(/(?:^|[;\s])font-size\s*:\s*([^;]+)/g)){
      pregledano++;
      assert.match(d[1].trim(),new RegExp("^("+velicina+"|0|inherit)$"),ime+" · "+birac+" · font-size:"+d[1]);
    }
    for(const d of tijelo.matchAll(/(?:^|[;\s])font-weight\s*:\s*([^;]+)/g)){
      pregledano++;
      assert.match(d[1].trim(),new RegExp("^"+tezina+"$"),ime+" · "+birac+" · font-weight:"+d[1]);
    }
    for(const d of tijelo.matchAll(/(?:^|[;\s])font\s*:\s*([^;]+)/g)){
      pregledano++;
      const v=d[1].trim();
      assert.ok(v==="inherit" || new RegExp("^("+tezina+"\\s+)?("+velicina+"|1em)(/[\\d.]+(px)?)?\\s+var\\(--(sans|serif)\\)$").test(v),
        ime+" · "+birac+" · font:"+v);
    }
  }
}
assert.ok(pregledano>250,"pregledano je premalo pravila: "+pregledano);

// Predlošci u skriptama ne upisuju vlastitu veličinu ili težinu.
const skripte=fs.readdirSync(mapa).filter(f=>f.endsWith(".js") && !/\.min\.js$|^pdf-local/.test(f));
for(const ime of skripte){
  const js=citaj(ime);
  for(const m of js.matchAll(/style="[^"]*"/g))
    for(const d of m[0].matchAll(/font-(?:size|weight)\s*:\s*([^;"]+)/g))
      assert.match(d[1].trim(),/^var\(--[vt]\d+\)$/,ime+" · "+m[0]);
  // Datum se u polje upisuje kao u tekstu. Kalendar preglednika stoji samo uz takav upis.
  assert.ok(!js.includes("DD/MM/GGGG"),ime+" · stari zapis datuma");
  for(const m of js.matchAll(/<input[^>]*type="date"[^>]*/g)) assert.ok(m[0].includes("izbor-kalendar"),ime+" · kalendar bez upisa datuma");
  // Decimalni broj upisuje se u tekstno polje, sa zarezom.
  assert.ok(!/type="number"[^>]*step="(?:any|0\.\d+)"/.test(js),ime+" · decimalni broj u brojčanom polju");
}

// Znakovi stanja čitaju boje iz istog izvora kao znak aplikacije i dijele jednu mjeru.
const sucelje=citaj("sucelje.js");
const znak=sucelje.slice(sucelje.indexOf("function znak("),sucelje.indexOf("function stanje("));
for(const dio of ['fill="var(--plava)"','fill="var(--zuta)"','stroke="var(--tinta)"','fill="var(--cinober, #C4331C)"','stroke="var(--oznaka)"'])
  assert.ok(znak.includes(dio),"znak stanja · "+dio);
assert.equal((znak.match(/width="12" height="12" viewBox="0 0 12 12"/g)||[]).length,1);
assert.equal((znak.match(/#[0-9A-Fa-f]{6}/g)||[]).join(),"#C4331C");

const M=require("../sustav/motor.js");
assert.equal(M.hrDatum("2022-03-15"),"15. 3. 2022.");
assert.equal(M.hrDatum("2022-12-01"),"1. 12. 2022.");
assert.equal(M.hrDatum(""),"");
console.log("Izgled · ljestvica slova, mjera, znakovi stanja i zapis datuma u "+slogovi.length+" slogova · prošlo");
