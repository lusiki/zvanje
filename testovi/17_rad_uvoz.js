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
assert.equal(U.izTeksta("Naslov: Test\nLiteratura\nDOI: 10.1234/drugo").doi,undefined);
assert.equal(U.duplikat({doi:"10.0000/ANA"},[doc]),doc);
assert.equal(U.duplikat({naslov:"Fiktivni rad o turizmu!",godina:"2025"},[doc]),doc);
assert.equal(U.duplikat({naslov:doc.naslov,godina:2026},[doc]),undefined);
assert.equal(U.duplikat(doc,[doc],doc),undefined);
console.log("Uvoz rada · poveznice, metapodaci izdavača, JSON-LD, tekst i duplikati · prošlo");
