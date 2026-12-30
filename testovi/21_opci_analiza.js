/* Samo izmišljeni izvori. Testira se prijedlog, ne ocjena ispunjenosti uvjeta. */
"use strict";
const assert=require("node:assert/strict");
const {analiziraj,provjeraOiba}=require("../sustav/opci-analiza");
const nule="0".repeat(10);
assert.deepEqual(provjeraOiba("OIB: "+nule+" 1"),[]);
assert.deepEqual(provjeraOiba("Matični broj: "+nule),[]);
const provjere=analiziraj({tekst:"OIB "+nule+"\nOIB: "+nule+"3"}).provjeriti;
assert.match(provjere[0],/11 znamenki/);
assert.match(provjere[1],/Kontrolna znamenka/);
assert.ok(!provjere.join("").includes(nule));
const {rezimi}=require("../pravila/drustvene_ekonomija");
const ime="Ana Proba";
const svi={
nastava:"Ana Proba ostvarila je kumulativno 4,5 godišnjih normi, od posljednjeg izbora 2,5 norme. Udio radnog vremena 80 %.",
doktorat:"Ana Proba obranila je doktorski rad dana 15. 3. 2025.",
upisnik:"Ana Proba\nMatični broj znanstvenika: 001234",
anketa:"Studentska anketa o nastavi. Prosječna ocjena: 4,68",
nastupno_predavanje:"Nastupno predavanje održano 15. 3. 2025. pozitivno je ocijenjeno.",
croris:"Ana Proba\nCroRIS profil: https://www.croris.hr/osobe/12345",
dodatni_uvjeti:"Ana Proba ispunjava dodatne kriterije ustanove.",
datum_pokretanja:"Odluka o pokretanju postupka donesena je 15. 3. 2025.",
mentorstvo:"Student: Ivan Primjer\nNaslov rada: Utjecaj cijena\nVrsta rada: diplomski rad\nDatum obrane: 15. 3. 2025.\nUstanova: Ekonomski fakultet\nMentorica: Ana Proba",
H1:"Ana Proba je članica projektnog tima 2025.",
H2:"Ana Proba imenovana je voditeljicom projekta 2025.",
H3:"Ana Proba bila je mentorica obranjenog doktorskog rada.",
H4:"Ana Proba ima 32 citata bez autocitata.",
H5:"Ana Proba objavila je sveučilišni udžbenik.",
H6:"Ana Proba bila je glavna urednica časopisa Primjer.",
H7:"Ana Proba bila je mentorica sedam diplomskih radova."
};
const katalog=Object.keys(svi).map(kljuc=>({kljuc,naziv:kljuc}));
const citaj=(tekst,kljuc,datumIzbora)=>analiziraj({tekst,ime,katalog,kljuc,datumIzbora});
const podaci=(k,s)=>citaj(s,k).polja;
const vrijednost=(k,s)=>podaci(k,s).vrijednost;
const nastavne=s=>podaci("nastava",s);
const datum=s=>vrijednost("datum_pokretanja",s);
const obrana=s=>podaci("mentorstvo",s);

for (const [k,s] of Object.entries(svi)) {
  const a=citaj(s,k), prijedlog=citaj(s,null);
  assert.equal(prijedlog.alternative[0]?.kljuc,k,k);
  assert.ok(a.isjecak && s.includes(a.isjecak) && a.isjecak.length<=1400,k);
  assert.ok(a.provjeriti.length && a.povezano.length,k);
  assert.deepEqual(prijedlog.polja,a.polja,k);
  assert.ok(Object.keys(a.polja).length,k);
}
for (const {oznaka} of rezimi.redovni.horizontalni.popis)
  assert.equal(podaci(oznaka,svi[oznaka]).ostvareno,svi[oznaka]);
assert.deepEqual(podaci("H4","Ana Proba ima 45 citata u bazi Scopus."),{});
assert.deepEqual(podaci("H1","Ana Proba nije članica projektnog tima."),{});
assert.deepEqual(podaci("H4","Potrebno je najmanje 20 citata bez autocitata."),{});

assert.deepEqual(nastavne(svi.nastava),{normi_kumulativno:4.5,normi_nakon_izbora:2.5,udio:80});
assert.deepEqual(nastavne("Norme kumulativno: 3,50\nNorme nakon posljednjeg izbora: 1,25\nUdio radnog vremena: 50%"),
  {normi_kumulativno:3.5,normi_nakon_izbora:1.25,udio:50});
assert.deepEqual(nastavne("Norme kumulativno\n3,50\nNorme nakon posljednjeg izbora\n1,25\nUdio radnog vremena\n50 %"),
  {normi_kumulativno:3.5,normi_nakon_izbora:1.25,udio:50});
assert.deepEqual(nastavne("Ostvareno je ukupno 2,5 godišnjih normi, od toga 1,5 nakon prethodnog izbora."),
  {normi_kumulativno:2.5,normi_nakon_izbora:1.5});
assert.deepEqual(nastavne("Norme nakon izbora: 1.5. Kumulativno: 3.75 normi"),{normi_kumulativno:3.75,normi_nakon_izbora:1.5});
assert.deepEqual(nastavne("Ukupno 2 godišnje norme nakon prethodnog izbora"),{normi_nakon_izbora:2});
assert.deepEqual(nastavne("Ana Proba ostvarila je kumulativno 0 normi."),{normi_kumulativno:0});
assert.deepEqual(nastavne("Ana Proba je ostvarila 50 % godišnje norme kumulativno."),{});
for (const s of ["Ukupno 500 sati nastave", "Ukupno 22 norme sati", "Nastavna norma iznosi 60 sati kumulativno.",
  "Ana Proba ostvarila je 3 godišnje norme.", "Uvjet je najmanje 2 norme kumulativno.",
  "Ana Proba nije ostvarila 2 godišnje norme nakon izbora.", "Udio radnog vremena iznosi 110 %.",
  "Kumulativno 3 norme\nKumulativno 2 norme", "Ukupno -1 norma."])
  assert.deepEqual(nastavne(s),{},s);

assert.equal(vrijednost("upisnik",svi.upisnik),"001234");
assert.equal(vrijednost("upisnik","MBZ: 012345"),"012345");
assert.equal(vrijednost("upisnik","Upisnik znanstvenika i umjetnika. OIB: 12345678901."),undefined);
assert.equal(vrijednost("doktorat",svi.doktorat),"15. 3. 2025.");
assert.equal(vrijednost("doktorat",svi.H3),undefined);
assert.equal(vrijednost("croris",svi.croris),"https://www.croris.hr/osobe/12345");
assert.equal(vrijednost("croris","https://www.croris.hr/osobe/profil/12345"),"https://www.croris.hr/osobe/profil/12345");
assert.equal(vrijednost("croris","CroRIS ID: 12345"),"12345");
assert.equal(vrijednost("croris","https://www.croris.hr.example.org/osobe/12345"),undefined);
assert.equal(vrijednost("anketa",svi.anketa),"4,68");
const redak="Studentska anketa\nKolegij: Osnove statistike\nZimski semestar ak. godine 2024./2025.\nProsječna ocjena: 4,68";
assert.equal(vrijednost("anketa",redak),"4,68 · Osnove statistike · zimski 2024./2025.");
assert.equal(vrijednost("anketa",redak.replace("2025.","2027.")),"4,68 · Osnove statistike");
assert.equal(vrijednost("anketa",redak+"\nKolegij: Drugi predmet\nProsječna ocjena: 4,58"),undefined);
assert.equal(vrijednost("anketa","Studentska anketa\nKolegij: Osnove statistike\nOdaziv 4,68 %"),undefined);
assert.equal(vrijednost("anketa","Anketni list za procjenu nastavnika (V4)\nAna Proba\nProsjek: 4,68"),undefined);
assert.equal(vrijednost("anketa","Studentska anketa. Prosječna ocjena: 5,7."),undefined);
assert.equal(vrijednost("anketa","Studentska anketa. Negativna ocjena: 2,1."),undefined);
assert.equal(vrijednost("dodatni_uvjeti","Ana Proba ne ispunjava dodatne uvjete ustanove."),undefined);
assert.equal(vrijednost("nastupno_predavanje","Nastupno predavanje će se održati 1. 9. 2027."),undefined);

for (const tekst of [svi.datum_pokretanja, "Datum odluke o pokretanju: 15. 3. 2025.",
  "Odluka o pokretanju postupka\nDatum: 2025-03-15",
  "Odluka o pokretanju postupka izbora donesena je 15. ožujka 2025.",
  "Fakultetsko vijeće je na sjednici održanoj 15. ožujka 2025. donijelo odluku o pokretanju postupka.",
  "Datum pokretanja postupka: 2025-03-15", "Postupak je pokrenut dana 15. ožujka 2025.",
  "Dana 15. ožujka 2025. godine donesena je odluka o pokretanju postupka.",
  "Zahtjev od 2. 2. 2025. Odluka o pokretanju postupka od 15.03.2025. Rok za dokaze 12.05.2025."])
  assert.equal(datum(tekst),"2025-03-15",tekst);
for (const tekst of ["Datum zahtjeva za pokretanje postupka: 3. 12. 2025.", "Datum pokretanja: 31. 2. 2025.",
  "Odluka o pokretanju postupka\nDatum zahtjeva: 15. 3. 2025.", "Najraniji mogući datum pokretanja: 1. 1. 2027.",
  "Prijedlog odluke o pokretanju postupka od 14. 2. 2025.", "Rok za dostavu dokaza je 2026-09-10.",
  "Datum pokretanja postupka: 1. 1. 2025.\nDatum pokretanja postupka: 3. 2. 2026."])
  assert.equal(datum(tekst),undefined,tekst);

assert.deepEqual(obrana(svi.mentorstvo),{student:"Ivan Primjer",naslov:"Utjecaj cijena",vrsta:"diplomski rad",
  datum:"2025-03-15",ustanova:"Ekonomski fakultet",uloga:"mentor"});
assert.equal(obrana(svi.mentorstvo.replace("Student: Ivan Primjer","Ime i prezime studenta: Primjer, Ivan")).student,"Ivan Primjer");
assert.equal(obrana(svi.mentorstvo.replace("Mentorica:","Mentor: Ivo Uzorak\nKomentorica:")).uloga,"komentor");
assert.equal(obrana(svi.mentorstvo.replace("Ana Proba","Iva Primjer")).uloga,undefined);
assert.equal(obrana(svi.mentorstvo.replace("15. 3.","31. 2.")).datum,undefined);
assert.ok(citaj(svi.mentorstvo,"mentorstvo","2026-01-10").provjeriti.some(x=>x.includes("nisu nakon")));
const dvije=svi.mentorstvo+"\n"+svi.mentorstvo.replace("Ivan Primjer","Iva Primjer");
assert.deepEqual(obrana(dvije),{});
assert.ok(citaj(dvije,"mentorstvo").provjeriti.some(x=>x.includes("više obrana")));
const zajedno=Object.values(svi).join("\n");
assert.equal(vrijednost("anketa",zajedno),"4,68");
assert.equal(vrijednost("upisnik",zajedno),"001234");
assert.deepEqual(citaj("Bez prepoznatljivih podataka.").alternative,[]);
assert.deepEqual(citaj("","__proto__").polja,{});
console.log("Opći uvjeti · nastava, obrana, odluka, horizontalni kriteriji i nejasni navodi · prošlo");
