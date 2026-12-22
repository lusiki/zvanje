/* Uvoz potvrđenih uvjeta s prilozima provjerava se na izmišljenom predmetu. */
"use strict";
const assert = require("node:assert/strict");
const {createHash} = require("node:crypto");
const T = require("./pomocno.js");
const {P, M, provjera} = T;
const D = require("../sustav/datoteke.js");

const vrijeme = "2026-03-26T14:04:03.000Z";
const provjeri = p => M.provjeriPredmet(p, T.pravila, T.DANAS);
const povrat = p => P.procitajKopiju(JSON.stringify(P.sigurnosnaKopija(p,null,vrijeme)), provjeri);
const bajtovi = id => D.utf8("Ogledni sadržaj isprave " + id);
const sha = data => createHash("sha256").update(data).digest("hex");

function par(podrucje, oznaka, id = oznaka) {
  const x = {id:"x-"+id, naziv:"Potvrda.txt", vrsta:"text/plain", prilog:"izvor-"+id, izvor_potvrde:"p-"+id};
  const p = {id:"p-"+id, naziv:"Dokaz.pdf", vrsta:"application/pdf", prilog:"pdf-"+id};
  for (const a of [x,p]) a.sha256 = sha(bajtovi(a.prilog));
  p.potvrda = {
    verzija:1,potvrdjeno:true,podrucje,oznaka,rezim:"redovni",potpun:true,
    vrsta:"datoteka",naslov:x.naziv,url:"",izvor_id:x.id,sha256:x.sha256,
    dohvaceno:vrijeme,potvrdjeno_u:vrijeme,isjecak:"Ogledni izvadak",obrazlozenje:"Potvrđeni podatak"
  };
  return [x,p];
}
function ogledni() {
  const p = T.predmet({radovi:[],doprinosi:[],mentorstva:[]});
  p.opci_uvjeti = {};
  for (const k of ["nastava","doktorat","upisnik","nastupno_predavanje","anketa","croris","dodatni_uvjeti","datum_pokretanja"]) {
    p.opci_uvjeti[k] = {stanje:"za_potvrdu",dokazi:par("opci",k)};
  }
  p.opci_uvjeti.nastava.normi_kumulativno = 3.5;
  p.horizontalni = T.pravila.rezimi.redovni.horizontalni.popis.map(k=>({
    oznaka:k.oznaka,stanje:"za_potvrdu",ubrojen:false,dokazi:par("horizontalni",k.oznaka)
  }));
  p.mentorstva = [{uid:"m1",student:"Student Primjer",datum:"2025-02-25",dokazi:par("mentorstvo","mentorstvo")}];
  p.mentorstva[0].dokazi[1].potvrda.rezim = "prijelazni";
  return p;
}

provjera("Potvrde svih općih i horizontalnih uvjeta te mentorstvo u arhivi", () => {
  const p = ogledni();
  assert.deepEqual(provjeri(p),[]);
  const prilozi = D.priloziPredmeta(p);
  assert.equal(prilozi.length,2*(8+p.horizontalni.length+1));
  assert.equal(new Set(prilozi.map(x=>x.id)).size, prilozi.length);
  const zip = D.sloziZip([
    {ime:"predmet.json",podaci:D.utf8(JSON.stringify(P.sigurnosnaKopija(p,null,vrijeme)))},
    ...prilozi.map(a=>({ime:"prilozi/"+a.id+"__"+a.naziv,podaci:bajtovi(a.id)}))
  ]);
  const [podaci,...datoteke] = D.procitajZip(zip);
  const kopija = P.procitajKopiju(D.izUtf8(podaci.podaci),provjeri);
  assert.equal(kopija.ok,true);
  assert.deepEqual(kopija.predmet,p);
  for (const a of D.priloziPredmeta(kopija.predmet)) {
    const x = datoteke.find(s=>s.ime==="prilozi/"+a.id+"__"+a.naziv);
    assert.equal(sha(x.podaci),a.sha256);
  }
});
provjera("Postojeće isprave, stare potvrde A1 i ručni unosi ostaju čitljivi", () => {
  const p = T.predmet();
  p.doprinosi[0].dokazi = par(undefined,"A1");
  const d = p.opci_uvjeti.doktorat.dokazi = par("opci","doktorat");
  delete d[0].izvor_potvrde;
  d.reverse();
  p.mentorstva[0].dokazi = [{naziv:"Obrana.pdf",prilog:"obrana"}];
  p.horizontalni = [{oznaka:"H1",stanje:"otvoreno"}];
  assert.deepEqual(provjeri(p),[]);
  assert.equal(P.dopuniIdentitete(p),true);
  assert.equal(P.dopuniIdentitete(p),false);
  assert.equal(povrat(p).ok,true);
  p.doprinosi[0].dokazi[1].potvrda.rezim = "prijelazni";
  assert.equal(povrat(p).ok,false);
});
provjera("Usporedne izmjene svih vrsta priloga", () => {
  const p = ogledni(), a = T.kopija(p), b = T.kopija(p);
  for (const [q,s] of [[a,"a"],[b,"b"]]) {
    q.mentorstva[0].dokazi.push(...par("mentorstvo","mentorstvo","mentor-"+s));
    q.horizontalni[0].dokazi.push(...par("horizontalni","H1","projekt-"+s));
    q.opci_uvjeti.nastava.dokazi.push(...par("opci","nastava","norme-"+s));
  }
  const r = P.spoji(p,a,b);
  assert.deepEqual(r.sukobi,[]);
  assert.deepEqual(provjeri(r.rezultat),[]);
  assert.equal(D.priloziPredmeta(r.rezultat).length,D.priloziPredmeta(p).length+12);
});

for (const [naziv,kvari] of [
  ["nedostaje izvor", v=>v.shift()],
  ["nedostaje potvrda", v=>v.pop()],
  ["neodgovarajuća oznaka", v=>v[1].potvrda.oznaka="H9"],
  ["drugo područje", v=>v[1].potvrda.podrucje="doprinos"],
  ["nema oznake područja", v=>delete v[1].potvrda.podrucje],
  ["nepotvrđeni prijedlog", v=>v[1].potvrda.potvrdjeno=false],
  ["pogrešna veza na izvor", v=>v[1].potvrda.izvor_id=v[1].id],
  ["pogrešna povratna veza", v=>v[0].izvor_potvrde="nepoznato"],
  ["pogrešan sažetak izvora", v=>v[0].sha256=v[1].sha256],
  ["neispravan sažetak PDF-a", v=>v[1].sha256="0"],
  ["potvrda i izvor su isti prilog", v=>v[0].prilog=v[1].prilog],
  ["ponovljen identifikator", v=>v.push({...v[1]})],
  ["pogrešna vrsta potvrde", v=>v[1].vrsta="text/plain"],
  ["neispravan zapis", v=>v[0]=null]
]) provjera("Odbija se uvoz · "+naziv, () => {
  for (const cilj of [p=>p.opci_uvjeti.anketa,p=>p.horizontalni[0],p=>p.mentorstva[0]]) {
    const p = ogledni();
    kvari(cilj(p).dokazi);
    assert.equal(povrat(p).ok,false);
  }
});
provjera("Isti prilog kod različitih uvjeta mora imati isti sažetak", () => {
  const p = ogledni();
  const a = p.opci_uvjeti.anketa.dokazi, b = p.opci_uvjeti.nastava.dokazi;
  a[0].prilog = b[0].prilog;
  assert.equal(povrat(p).ok,false);
  a[0].sha256 = a[1].potvrda.sha256 = b[0].sha256;
  assert.equal(povrat(p).ok,true);
});
process.exitCode = T.sazetak("Dokazi u nastavi i općim uvjetima") ? 0 : 1;
