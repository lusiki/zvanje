/* Izmišljeni primjeri, bez mreže ili osobnih podataka. */
const assert = require("node:assert/strict");
const U = require("../sustav/uvoz.js");
assert.equal(U.doi("https://doi.org/10.0000%2Falpha?token=izostavi#ref"),"10.0000/alpha");
assert.deepEqual(U.izStranice({meta:()=>[],title:"Naslov stranice"}),{naslov:"Naslov stranice"});
assert.equal(U.doiIzPoveznice("https://test.example/article/10.0000%2Falpha.pdf?token=izostavi"),"10.0000/alpha");
assert.equal(U.doiIzPoveznice("https://test.example/doi/full/10.0000/alpha?token=izostavi"),"10.0000/alpha");
assert.equal(U.doiIzPoveznice("https://test.example/?doi=10.0000%2Fbeta&ref=izostavi"),"10.0000/beta");
assert.equal(U.doiIzPoveznice("https://test.example/?ref=10.0000/beta"),"");
const meta = { citation_title:["Plaće i cijene"], citation_author:["Proba, Ana","Marko Primjer"],
  citation_publication_date:["2024/03/15"],citation_journal_title:["Časopis test"],citation_volume:["17"],citation_issue:["2"],
  citation_firstpage:["31"],citation_lastpage:["42"],citation_doi:["10.0000/pokus"],citation_abstract:["Primjer sažetka."] };
const paper = U.izStranice({meta:k=>meta[k]||[], h1:"Ne uzimaj", title:"Izdavač"});
assert.deepEqual(paper, { naslov:"Plaće i cijene",autori:["Ana Proba","Marko Primjer"],broj_autora:2,
  godina:2024,datum_objave:"2024-03-15",casopis:"Časopis test",izdanje:"Časopis test 17(2), 31–42, 2024.",
  vrsta:"clanak",doi:"10.0000/pokus",sazetak:"Primjer sažetka." });
const jsonld = [{"@type":"WebPage",name:"Journal site"},{"@type":"ScholarlyArticle",headline:"Drugi rad",
  author:[{givenName:"Ime",familyName:"Prezime"}],identifier:{value:"https://doi.org/10.0000/ab"},datePublished:"2022-05-01",
  isPartOf:{"@type":"PublicationIssue",issueNumber:"2",isPartOf:{"@type":"PublicationVolume",volumeNumber:"42",isPartOf:{"@type":"Periodical",name:"Primjer"}}},
  pageStart:1,pageEnd:12,abstract:"Opis."}];
const zapis = U.izStranice({meta:()=>[],jsonld});
assert.equal(zapis.doi,"10.0000/ab");
assert.equal(zapis.izdanje,"Primjer 42(2), 1–12, 2022.");
assert.equal(zapis.autori[0],"Ime Prezime");
assert.equal(zapis.sazetak,"Opis.");
const prijelom=U.izStranice({meta:()=>[],text:"Sažetak\nPrvi redak sažetka.\nNastavak na novom retku.\nKljučne riječi\nprimjer"});
assert.equal(prijelom.sazetak,"Prvi redak sažetka. Nastavak na novom retku.");
assert.equal(U.izCrossrefa({title:["Naslov"],subtitle:["Podnaslov"]}).polja.naslov,"Naslov: Podnaslov");
assert.equal(U.izCrossrefa({title:["Naslov: Podnaslov"],subtitle:["Podnaslov"]}).polja.naslov,"Naslov: Podnaslov");
const doc=U.izTeksta([
  "Naslov rada: Fiktivni rad o turizmu","Autori: Ana Proba; Marko Primjer","Časopis: Pokus",
  "Vol. 9, br. 4, str. 20–30","Datum objave: 3. 4. 2025.","DOI: 10.0000/ana","Sažetak",
  "Istraživanje lokalne turističke ponude.","Ključne riječi: turizam","Literatura","DOI: 10.1234/izvor"
].join("\n"));
assert.equal(doc.naslov,"Fiktivni rad o turizmu");
assert.equal(doc.broj_autora,2);
assert.equal(doc.sazetak,"Istraživanje lokalne turističke ponude.");
assert.equal(doc.doi,"10.0000/ana");
assert.equal(doc.datum_objave,"2025-04-03");
assert.equal(doc.izdanje,"Pokus 9(4), 20–30, 2025.");
// U izvornom redoslijedu objekata PDF-a podnožje može stajati na samom početku.
const pdf=U.izTeksta([
  "Probni vjesnik, 2024, 17(3), 101–120\t101","UDK 123.45:678.9","001.23","https://doi.org/10.0000/probni.17.3",
  "Izvorni znanstveni rad","Primljeno: 8.9.2022.","Prihvaćeno: 9.10.2023.",
  "Tržište rada i obrazovanje","Analiza ponude i potražnje za","novim zanimanjima",
  "Žana Probić*, Ivo Primjer**, Ana Testić***","Sažetak","Rad opisuje zapo-","šljavanje mladih.",
  "Ključne riječi: zanimanja","Uvod","U tekstu je drugi DOI: 10.0000/drugirad."
].join("\n"));
assert.deepEqual(pdf,{
  naslov:"Tržište rada i obrazovanje: Analiza ponude i potražnje za novim zanimanjima",
  autori:["Žana Probić","Ivo Primjer","Ana Testić"],broj_autora:3,casopis:"Probni vjesnik",
  godina:2024,datum_prihvata:"2023-10-09",izdanje:"Probni vjesnik 17(3), 101–120, 2024.",
  vrsta:"clanak",doi:"10.0000/probni.17.3",sazetak:"Rad opisuje zapošljavanje mladih."
});
const journal=U.izTeksta([
  "Research Article","Trends in the public sector","Mary Example¹ and Peter Sample²",
  "Abstract","A short summary.","Keywords: trends","Sample Review 8(2) (2021) 32 - 51"
].join("\n"));
assert.equal(journal.izdanje,"Sample Review 8(2), 32–51, 2021.");
assert.equal(journal.naslov,"Trends in the public sector");
assert.deepEqual(journal.autori,["Mary Example","Peter Sample"]);
const potpisi=U.izTeksta("A study of university enrolment\nAna Testić\nIvo Primjer\nAbstract\nSample text.");
assert.equal(potpisi.naslov,"A study of university enrolment");
assert.deepEqual(potpisi.autori,["Ana Testić","Ivo Primjer"]);
const bezGodine=U.izTeksta("Primljeno: 9.4.2025.\nPrihvaćeno: 30.2.2026.\nJoš neobjavljen rad\nAna Primjer\nSažetak\nTekst sažetka.");
assert.equal(bezGodine.godina,undefined);
assert.equal(bezGodine.datum_prihvata,undefined);
assert.equal(bezGodine.naslov,"Još neobjavljen rad");
assert.deepEqual(bezGodine.autori,["Ana Primjer"]);
assert.equal(U.izTeksta("Naslov: Test\nLiteratura\nDOI: 10.1234/drugo").doi,undefined);
assert.equal(U.duplikat({doi:"10.0000/ANA"},[doc]),doc);
assert.equal(U.duplikat({naslov:"Fiktivni rad o turizmu!",godina:"2025"},[doc]),doc);
assert.equal(U.duplikat({naslov:doc.naslov,godina:2026},[doc]),undefined);
assert.equal(U.duplikat(doc,[doc],doc),undefined);
console.log("Uvoz rada · poveznice, metapodaci izdavača, JSON-LD, tekst i duplikati · prošlo");
