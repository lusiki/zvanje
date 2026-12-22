/* Samo izmišljeni zapisi. Ova provjera ne otvara stvarnu pohranu preglednika. */
"use strict";
const assert = require("node:assert/strict");
const P = require("../sustav/pohrana.js");
const S = require("../sustav/spremiste.js");
const D = require("../sustav/datoteke.js");

function kljucevi(prefiks, id="primjer") {
  return [prefiks+P.kljuc(id), prefiks+P.kljucKopija(id), prefiks+"zvanje_predmet_v1"];
}

function opseg(sp, prefiks, puni) {
  const [k, kopije, stari] = kljucevi(prefiks);
  const cilj = [k,kopije,stari,k+":v1",k+":izvor:"+P.otisak("prvi"),k+":izvor:"+P.otisak("drugi")];
  const drugi = kljucevi(prefiks ? "" : "racun:ana:");
  const sacuvaj = [...drugi,drugi[0]+":izvor:1",...kljucevi("racun:drugi:"),
    k+"2",k+"2:kopije",k+"2:izvor:1",k+":izvori",k+":stanje",prefiks+"zadnja-kopija","druga-aplikacija"];
  for (const x of [...cilj,...sacuvaj]) assert.equal(sp.pisi(x,"vrijednost "+x),true);
  if (puni) puni();
  assert.equal(sp.izbrisiPredmet(k,drugi[1],stari),false);
  assert.equal(sp.izbrisiPredmet(k,kopije,drugi[2]),false);
  assert.equal(sp.izbrisiPredmet("","",""),false);
  for (const x of cilj) assert.equal(sp.citaj(x),"vrijednost "+x);
  assert.equal(sp.izbrisiPredmet(k,kopije,stari),true);
  for (const x of cilj) assert.equal(sp.citaj(x),null);
  for (const x of sacuvaj) assert.equal(sp.citaj(x),"vrijednost "+x);
  assert.equal(sp.izbrisiPredmet(k,kopije,stari),true);
}

function lokalno() {
  const zapisi = new Map();
  return {
    get length() { return zapisi.size; },
    key: i => [...zapisi.keys()][i] ?? null,
    getItem: k => zapisi.get(k) ?? null,
    setItem: (k,v) => zapisi.set(k,v),
    removeItem: k => zapisi.delete(k)
  };
}
for (const prefiks of ["","racun:ana:"]) {
  opseg(S.memorija(),prefiks);
  const ls = lokalno();
  opseg(S.lokalno(()=>ls),prefiks,()=>{ ls.setItem = () => { throw Error("Puna pohrana"); }; });
}

const parametri = kljucevi("");
const greska = () => { throw Error("Zabranjeno"); };
assert.equal(S.lokalno(greska).izbrisiPredmet(...parametri),false);
for (const kvar of [{getItem:greska}, {removeItem:greska}, {removeItem:()=>{}}, {key:greska}]) {
  const ls = Object.assign(lokalno(),kvar);
  ls.setItem(parametri[0],"predmet");
  ls.setItem(parametri[1],"kopija");
  assert.equal(S.lokalno(()=>ls).izbrisiPredmet(...parametri),false);
}

// Zakašnjeli upis već je zatražio vezu. Do povratka veze kartica je postala zastarjela.
async function zakasnjeliUpis() {
  let dozvola = true, otvoreno = 0;
  const zahtjev = {result:{transaction() { otvoreno++; throw Error("Neočekivana transakcija"); }}};
  globalThis.indexedDB = {open:()=>zahtjev};
  try {
    await assert.rejects(D.izbrisiPredmet(""),/oznaka predmeta/);
    D.postaviProvjeruUpisa(id=>dozvola && id==="primjer");
    const upis = D.spremi("primjer","Prilog.txt","text/plain",new ArrayBuffer(4));
    dozvola = false;
    zahtjev.onsuccess();
    await assert.rejects(upis,/Predmet je obrisan/);
    assert.equal(otvoreno,0);

    // Transakcija je zatražena dok brisanje iz druge kartice još traje.
    // Kad stigne rezultat prve operacije, dozvola više ne vrijedi.
    let upisano=0, prekinuto=0;
    zahtjev.result.transaction=()=>{
      const spremiste={
        getKey() {
          const citanje={};
          queueMicrotask(()=>{ dozvola=false; citanje.onsuccess(); });
          return citanje;
        },
        put() { upisano++; throw Error("Upis nakon brisanja"); }
      };
      return {
        objectStore:()=>spremiste,
        abort() { prekinuto++; this.onabort(); }
      };
    };
    dozvola=true;
    await assert.rejects(D.spremi("primjer","Prilog.txt","text/plain",new ArrayBuffer(4)),/Predmet je obrisan/);
    assert.equal(prekinuto,1);
    assert.equal(upisano,0);
  } finally { delete globalThis.indexedDB; }
}
zakasnjeliUpis().then(()=>{
  console.log("Počni ispočetka · odvojeni računi, otisci, puna pohrana i zastarjela kartica · prošlo");
}).catch(err=>{console.error(err); process.exitCode=1;});
