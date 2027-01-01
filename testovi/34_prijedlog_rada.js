/* Izmišljeni radovi i nalazi. Prijedlog ostaje odvojen od odluke i zbroja. */
"use strict";
const assert=require("node:assert/strict");
const {predlozi}=require("../sustav/prijedlog-rada.js");
const {rezimi}=require("../pravila/drustvene_ekonomija.js");
const ctx={polje:"ekonomija",sifra:"5.01",rezim:rezimi.redovni};
const rad={
  naslov:"Potrošnja kućanstava u primorskim mjestima", godina:2029,
  casopis:"Ogledni godišnjak",vrsta:"clanak",skupina:"a1",baza:"scopus",kvartil:"Q2",
  stanje:"za_potvrdu",recenziran:true,prikaz:{predmetna_kategorija:"Economics"},
  sazetak:"U radu se analiziraju anketni podaci iz deset mjesta. Rezultati ne pokazuju razliku među mjestima."
};
const nacrt=(x={},c={})=>predlozi({...rad,...x},{...ctx,...c});
const prije=JSON.stringify(rad);
const a=predlozi(rad,ctx);
assert.equal(JSON.stringify(rad),prije);
assert.match(a.obrazlozenje,/a1.*čl\. 30.*Scopus.*Ako.*Q2.*Economics/);
assert.match(a.doprinos_polju,/Rezultati ne pokazuju razliku.*potrošnje.*anketno/);
assert.ok(a.izvori.includes("Sažetak rada"));
assert.ok(a.provjere.some(s=>s.includes("JCR")));
const metoda=nacrt({sazetak:"Znanstveni doprinos ovoga rada je nova mjera sezonske potrošnje. Nalazi upućuju na razlike među mjesecima."});
assert.match(metoda.doprinos_polju,/nova mjera sezonske potrošnje.*razlike među mjesecima/);
const en=nacrt({sazetak:"This paper introduces a new index of commuting costs."});
assert.match(en.doprinos_polju,/doprinos je opisan.*introduces a new index/);
assert.doesNotMatch(en.doprinos_polju,/nije moguće|cilj istraživanja/);
assert.doesNotMatch(nacrt({prikaz:{predmetna_kategorija:"Tematska veza za provjeru – probna tema."}}).obrazlozenje,/probna tema/);
assert.match(nacrt({prikaz:{vrsta_rada:"Pregledni rad"}}).obrazlozenje,/Pregledni rad/);
const prijelazni=nacrt({skupina:"a2",baza:"pq-sspc"},{rezim:rezimi.prijelazni});
assert.match(prijelazni.obrazlozenje,/Prilog I\..*ProQuest.*a2/);
assert.doesNotMatch(prijelazni.obrazlozenje,/Q2/);
assert.match(nacrt({skupina:"a2"}).provjere.join(" "),/Provjerite skupinu/);
assert.match(nacrt({baza:"np",kvartil:null}).obrazlozenje,/nema dovoljno.*kvartil ostaje otvoren/);
assert.doesNotMatch(nacrt({baza:"np",kvartil:null}).obrazlozenje,/Q4/);
assert.match(nacrt({skupina:"a3",baza:"ne"}).obrazlozenje,/izvan skupina a1 i a2/);
assert.match(nacrt({zbornik:true}).obrazlozenje,/zborniku.*st\. 8\..*međunarodni.*zbornika/);
assert.match(nacrt({vrsta:"poglavlje",skupina:"a2"}).obrazlozenje,/Poglavlje.*ugled izdavača.*jedno poglavlje/);
assert.doesNotMatch(nacrt({vrsta:"knjiga"}).obrazlozenje,/Q2|časopis/);
assert.match(nacrt({recenziran:false,status_objave:"u_postupku"}).obrazlozenje,/nije prihvaćen.*nije recenziran/);
assert.match(nacrt({crosbi:{ceka:true}}).obrazlozenje,/nisu potvrđeni/);
assert.doesNotMatch(nacrt({crosbi:{ceka:true}}).obrazlozenje,/predlaže se skupina/);
for(const [x,info,re] of [
  [{ranije_bodovan:true},{},/već bodovan/],
  [{izvan_vrednovanja:true},{},/izdvojen/],
  [{ubrojen:false},{},/zbroj/],
  [{},{iskljuceno:"isti_svezak"},/drug.+sveska/],
  [{},{ulazi:false,ulazi_kumulativno:true},/kumulativni/]
]) {
  const b=nacrt(x,{info});
  assert.equal(b.obrazlozenje,a.obrazlozenje);
  assert.match(b.provjere.join(" "),re);
}
const rucno=nacrt({naslov:"Istraživanje recepcije teksta",sazetak:"",prikaz:{opis:"Analiza podataka obuhvaća odgovore čitatelja. Utvrđeno je da čitatelji razlikuju dva izdanja."}},
  {polje:"sociologija",sifra:"5.06",rezim:null});
assert.doesNotMatch(JSON.stringify(rucno),/ekonomij|Scopus|čl\. 30/);
assert.match(rucno.doprinos_polju,/opisu.*čitatelji.*analiza podataka.*sociologija/);
assert.doesNotMatch(nacrt({},{sifra:"5.06",polje:"sociologija"}).obrazlozenje,/Scopus/);
assert.match(nacrt({sazetak:""}).doprinos_polju,/nije moguće.*izvornost/);
assert.match(nacrt({naslov:"Analiza podataka za jezične korpuse",sazetak:""},{polje:"filologija",sifra:"6.03",rezim:null}).doprinos_polju,/U naslovu.*analiza podataka.*filologija/);
assert.doesNotMatch(nacrt({sazetak:"U radu nije primijenjena regresijska analiza. Rezultati bi mogli pokazati razliku."}).doprinos_polju,/regresijsk|navodi se nalaz/);
assert.doesNotMatch(nacrt({sazetak:"Rezultati pokazuju razlike u tekstu ime@example.invalid."}).doprinos_polju,/@/);
assert.doesNotThrow(()=>predlozi());
const window={ZVANJE:{propisi:require("../sustav/propisi.js")}};
require("node:vm").runInNewContext(require("node:fs").readFileSync(require.resolve("../sustav/prijedlog-rada.js"),"utf8"),{window});
assert.equal(window.ZVANJE.prijedlogRada.predlozi(rad,ctx).doprinos_polju,a.doprinos_polju);
console.log("Prijedlozi za obrazac rada prošli su provjeru.");
