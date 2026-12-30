/* Izmišljeni primjeri pojedinačnih tragova. Nijedan od njih ne potvrđuje cijeli uvjet. */
"use strict";
const assert = require("node:assert/strict");
const {analiziraj} = require("../sustav/dokaz-analiza");
const {rezimi} = require("../pravila/drustvene_ekonomija");
const katalog = r=>Object.values(rezimi[r].doprinosi.popis).flat();
const ime="Ana Proba";
const redovni={
  A1:"mentorica triju diplomskih radova", A2:"mentorica doktorske disertacije",
  A3:"rad u koautorstvu sa studentom", A4:"koautorica s doktorandom", A5:"usavršavanje u inozemstvu",
  A6:"autorica sveučilišnog udžbenika", A7:"uveden je novi kolegij", A8:"otvoreni e-kolegij",
  A9:"recenzentica studijskog programa", A10:"recenzentica knjige", A11:"koordinira nastavne baze",
  A12:"gostujuća nastavnica", A13:"kolegij na engleskom jeziku", A14:"program cjeloživotnog obrazovanja",
  A15:"održala 25 kontaktnih sati nastave",
  B1:"izlaganje na znanstvenom skupu", B2:"objavljeni radovi u otvorenom pristupu",
  B3:"keynote speaker at a conference", B4:"urednica časopisa", B5:"urednica zbornika",
  B6:"recenzentica projekta", B7:"članica programskog odbora konferencije", B8:"festival znanosti",
  B9:"međunarodna nagrada za znanstveni rad", B10:"domaćin inozemnom doktorandu",
  B11:"prijava projekta", B12:"predavačica na doktorskom studiju", B13:"recenzirala je pet znanstvenih članaka",
  C1:"izabrana za dekanicu fakulteta", C2:"imenovana u Senat", C3:"predsjednica povjerenstva",
  C4:"voditeljica odbora instituta", C5:"koordinatorica programa Erasmus", C6:"članica odbora",
  C7:"članica odbora instituta", C8:"članica matičnog odbora", C9:"članica radne skupine Ministarstva",
  C10:"predsjednica udruge", C11:"dobitnica nagrade Sveučilišta", C12:"povjerenstvo za reakreditaciju",
  C13:"osnivačica tvrtke"
};
const prijelazni={
  A1:redovni.A1,A2:redovni.A3,A3:redovni.A5,A4:"autorica knjige",A5:redovni.A7,
  A6:redovni.A2,A7:redovni.A4,A8:redovni.A9,A9:redovni.A10,A10:redovni.A11,
  B1:redovni.B1,B2:redovni.B3,B3:"istraživačica na projektu",B4:"suradnica u centru izvrsnosti",
  B5:redovni.B5,B6:redovni.B13,B7:redovni.B6,B8:redovni.B7,B9:"objavila tri stručna rada",
  B10:redovni.B9,B11:redovni.B8,
  C1:redovni.C1,C2:"voditeljica katedre",C3:redovni.C2,C4:"suradnica na razvojnom projektu",
  C5:"članica odbora Alumni",C6:redovni.A14,C7:"prijenos znanja",C8:redovni.C8,
  C9:"member of the editorial board of the journal",C10:redovni.C11
};
for(const [rezim,primjeri] of Object.entries({redovni,prijelazni})) {
  const popis=katalog(rezim);
  for(const kriterij of popis) {
    const tekst=ime+" — "+primjeri[kriterij.oznaka]+", 2024.";
    const prijedlozi=analiziraj({tekst,ime,kriterij:null,katalog:popis}).alternative;
    assert.equal(prijedlozi[0]?.oznaka,kriterij.oznaka,rezim+" "+tekst);
    const r=analiziraj({tekst,ime,kriterij,katalog:popis});
    assert.equal(r.podudaranje,"jasno",[rezim,kriterij.oznaka,kriterij.naziv].join(" "));
    assert.ok(r.povezano[0].includes(kriterij.oznaka));
    assert.equal(r.isjecak,tekst);
    assert.ok(r.provjeriti.length);
    assert.equal(r.prijedlog,tekst);
  }
}

function pokus(tekst,oznaka="A1",rezim="redovni") {
  const popis=katalog(rezim);
  return analiziraj({tekst,ime,kriterij:popis.find(k=>k.oznaka===oznaka)||null,katalog:popis,datumIzbora:"2021-02-01"});
}

const rec=ime+" "+redovni.B13+" 15. 3. 2025.";
assert.equal(pokus(rec,null).alternative[0].oznaka,"B13");
assert.equal(pokus(rec,null,"prijelazni").alternative[0].oznaka,"B6");
assert.ok(pokus(rec,"B13").povezano.some(t=>t.includes("pet znanstvenih članaka")));
assert.equal(pokus(rec,"A1").podudaranje,"nema");
assert.equal(pokus(rec,"A1").prijedlog,"");
assert.equal(pokus(rec,"A1").alternative[0].oznaka,"B13");
// Termin obrane nije opterećenje u nastavi. U odabranom kriteriju ne tražimo drugi cilj.
const obrana="Ana Proba, mentorica diplomskog rada. Obrana je održana u 12 sati.";
assert.equal(pokus(obrana,null).alternative[0].oznaka,"A1");
assert.ok(!pokus(obrana,null).alternative.some(k=>k.oznaka==="A15"));
const a1=katalog("redovni").find(k=>k.oznaka==="A1");
assert.deepEqual(analiziraj({tekst:rec,ime,kriterij:a1}).alternative,[]);

// Naslov stranice govori o uredništvu, a osoba je ondje navedena kao recenzentica.
const recenzentica="Ana Proba recenzirala je pet znanstvenih članaka za časopis Primjer u 2025. godini.";
for(const granica of ["\n",". "]) {
  const tekst="Uredništvo časopisa Primjer"+granica+recenzentica;
  assert.equal(pokus(tekst,null).alternative[0].oznaka,"B13");
  assert.equal(pokus(tekst,"B13").prijedlog,recenzentica);
  const urednistvo=pokus(tekst,"B4");
  assert.equal(urednistvo.podudaranje,"djelomicno");
  assert.equal(urednistvo.prijedlog,"");
  assert.equal(urednistvo.alternative[0].oznaka,"B13");
}

const ob=redovni.A1+" 5. 3. 2025.";
const ulomak="Proba, Ana\r\n"+ob;
const cijeli="Članovi udruge\r\n"+ulomak+"\r\nPrijava do 2026.";
assert.equal(pokus(cijeli).isjecak,ulomak);
assert.equal(pokus("Oglas\n".repeat(12000)+ulomak).isjecak,ulomak);
assert.equal(pokus("Ana Proba mentorica").podudaranje,"djelomicno");
assert.equal(pokus("Ana Proba predala je pet članaka odboru.","C6").prijedlog,"");
assert.equal(pokus(ob).prijedlog,"");
assert.ok(pokus(ob).provjeriti.some(t=>t.includes("ime")));
assert.equal(pokus("Ana Proba nije bila "+ob).prijedlog,"");
assert.equal(pokus("Ana Proba, "+redovni.A1+" 1. 2. 2021.").prijedlog,"");
assert.equal(pokus("Ana Proba, "+redovni.A1+" 2021-01-15").prijedlog,"");
assert.ok(pokus("Ana Proba, "+redovni.A1+" 2021-02-02").prijedlog);
assert.equal(pokus("").isjecak,"");
assert.equal(pokus("Tko smo mi\nO nama\nKontakti",null).alternative.length,0);
const mnogo=("Poglavlje 1. "+ime+" je "+ob+"\n").repeat(20);
assert.ok(pokus(mnogo).isjecci.every(s=>mnogo.includes(s) && s.length<=480));
assert.ok(pokus(mnogo).isjecci.length<=3);
console.log("Dokaz · svi kriteriji u oba režima, izvornik, prijedlozi i upozorenja · prošlo");
