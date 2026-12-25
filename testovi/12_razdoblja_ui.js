/* Izmjene ranijih izbora, prijenos i provjera prikaza na izmišljenom predmetu. */
const T = require("./pomocno.js");
const { M, pravila, DANAS, predmet, rad, ocijeni, provjera, ocekuj } = T;
const R = require(require("path").join(T.KORIJEN, "sustav/razdoblja.js"));
const zvanje = "2018-06-02", mjesto = "2021-08-20";

function primjer() {
  const p = predmet({
    postupak: { datum_posljednjeg_izbora: mjesto, prethodni_izbori: [], odabrani_put: "visi_redovni" },
    radovi: [rad({ oznaka: "X", godina: 2020 })],
    raniji_bodovi: { a1: 1, a2: 2, a3: 0, glavni_autor: 1 }
  });
  p.raniji_radovi = [];
  return p;
}

function pripremi(p, izmjene) {
  return R.pripremi(p, Object.assign({
    zvanje, granica: zvanje, potvrdjeno: true, prenesi: false,
    radovi: [{ oznaka: "A", skupina: "a1", bodovi: 2.5, ubrojen: true },
      { oznaka: "B", skupina: "a3", bodovi: 2, ubrojen: false }]
  }, izmjene));
}

function odbija(p, izmjene) {
  const prije = JSON.stringify(p);
  let poruka = "";
  try { pripremi(p, izmjene); } catch (e) { poruka = e.message; }
  ocekuj(poruka && JSON.stringify(p) === prije, "Neispravan unos ne smije mijenjati predmet.");
}

provjera("Obje potvrđene odluke dostupne su motoru bez ponavljanja", () => {
  const p = primjer();
  odbija(p, { potvrdjeno: false });
  Object.assign(p, pripremi(p));
  Object.assign(p, pripremi(p));
  ocekuj(!M.provjeriPredmet(p, pravila, DANAS).length);
  ocekuj(M.aktivniIzbori(p.postupak).length === 2);
  ocekuj(M.izborZaRadove(p.postupak) === zvanje && ocijeni(p).odabrani.radovi.X.priznat);
});

provjera("Ispravak i uklanjanje zasebnog datuma čuvaju izvorne odluke", () => {
  const p = primjer(), odluka = { datum: mjesto, opis: "Izvorna odluka" };
  p.postupak.prethodni_izbori.push(odluka);
  Object.assign(p, pripremi(p));
  Object.assign(p, pripremi(p, { zvanje: "2019-02-01" }));
  ocekuj(p.postupak.prethodni_izbori.length === 2 && M.izborZaRadove(p.postupak) === "2019-02-01");
  Object.assign(p, pripremi(p, { zvanje: "" }));
  ocekuj(p.postupak.prethodni_izbori.length === 1 && p.postupak.prethodni_izbori[0] === odluka);
  ocekuj(M.izborZaRadove(p.postupak) === mjesto);
});

provjera("Samo izričit prijenos zamjenjuje tri skupine, broj autorstava ostaje", () => {
  const p = primjer();
  Object.assign(p, pripremi(p));
  ocekuj(p.raniji_bodovi.a1 === 1 && ocijeni(p).odabrani.uvjet("bodovi_kumulativno").neuskladjeni_raniji);
  Object.assign(p, pripremi(p, { prenesi: true }));
  const rb = p.raniji_bodovi;
  ocekuj(rb.a1 === 2.5 && rb.a2 === 0 && rb.a3 === 0 && rb.glavni_autor === 1);
  ocekuj(rb.stanje === "za_potvrdu" && !ocijeni(p).odabrani.uvjet("bodovi_kumulativno").neuskladjeni_raniji);
});

provjera("Prijenos čeka potpun popis i istovjetna razdoblja", () => {
  const p = primjer();
  odbija(p, { prenesi: true, granica: mjesto });
  odbija(p, { prenesi: true, granica: "" });
  odbija(p, { prenesi: true, radovi: [] });
  odbija(p, { prenesi: true, radovi: [{ oznaka: "Y", ubrojen: null }] });
  odbija(p, { zvanje: mjesto });
  odbija(p, { radovi: [{ oznaka: "X", ubrojen: true, skupina: "a3", bodovi: 1 }] });
  odbija(p, { radovi: [{ oznaka: "Y", ubrojen: true, skupina: "a3", bodovi: -1 }] });
});

provjera("Razvrstan rad bez pojedinačnih bodova ostaje na popisu i ne prenosi nepotpun zbroj", () => {
  const p = primjer(), radovi = [
    { oznaka: "R1", naslov: "Prvi primjer", skupina: "a1", bodovi: 1.5, ubrojen: true },
    { oznaka: "R2", naslov: "Drugi primjer", skupina: "a2", bodovi: null, ubrojen: true }
  ];
  Object.assign(p, pripremi(p, { radovi }));
  const kopija = JSON.parse(JSON.stringify(p));
  ocekuj(!M.provjeriPredmet(kopija, pravila, DANAS).length);
  ocekuj(kopija.raniji_radovi[1].bodovi === null && M.bodoviRanijihRadova(kopija.raniji_radovi) === null);
  const html = R.prikaz(kopija, ocijeni(kopija).odabrani, String);
  ocekuj(html.includes("Drugi primjer · a2 · bodovi nisu navedeni") && !html.includes("Zbroj s popisa"));
  ocekuj(!html.includes('data-rz-gumb="prenesi"') && html.includes('data-rz-gumb="korak"'));
  ocekuj(kopija.raniji_bodovi.a1 === 1 && kopija.raniji_bodovi.a2 === 2);
  odbija(kopija, { radovi, prenesi: true });
  odbija(kopija, { radovi: [{...radovi[1], skupina: ""}] });
  kopija.raniji_radovi[1].bodovi = 0;
  Object.assign(kopija, pripremi(kopija, { radovi: kopija.raniji_radovi, prenesi: true }));
  ocekuj(kopija.raniji_bodovi.a1 === 1.5 && kopija.raniji_bodovi.a2 === 0);
});

provjera("Prikaz razlikuje zbrojeve i sigurno ispisuje uneseni naslov", () => {
  const p = primjer(), e = s => String(s).replace(/</g, "&lt;").replace(/"/g, "&quot;");
  Object.assign(p, pripremi(p));
  p.raniji_radovi[0].naslov = 'Izvor "<primjer>"';
  const html = () => R.prikaz(p, ocijeni(p).odabrani, e);
  ocekuj(!html().includes("<primjer>") && html().includes("&lt;primjer>"));
  ocekuj(html().includes("Provjerite upis za a1, a2") && !html().includes("data-a="));
  Object.assign(p, pripremi(p, { prenesi: true }));
  ocekuj(html().includes("Popis se slaže"));
  p.postupak.sadasnje = "nema";
  ocekuj(html() === "");
});

provjera("Smjer do prijenosa ovisi o popisu, odluci i spremljenim bodovima", () => {
  const p = primjer();
  p.raniji_bodovi = {stanje:"otvoreno"};
  const radovi = [{oznaka:"R1",naslov:"Kretanje cijena",skupina:"a1",ubrojen:true,bodovi:null}];
  ocekuj(R.korak(p) == null);
  Object.assign(p, pripremi(p, {radovi,granica:""}));
  ocekuj(R.korak(p).id === "raniji-bodovi");
  p.raniji_radovi[0].bodovi = 1;
  ocekuj(R.korak(p).id === "raniji-granica");
  p.raniji_bodovi.datum_izbora = mjesto;
  ocekuj(R.korak(p).razlog.includes(M.hrDatum(mjesto)) && R.korak(p).razlog.includes(M.hrDatum(zvanje)));
  p.raniji_bodovi.datum_izbora = zvanje;
  ocekuj(R.korak(p).id === "raniji-prijenos");
  Object.assign(p, pripremi(p,{radovi:p.raniji_radovi, prenesi:true}));
  ocekuj(R.korak(p) == null);
});

provjera("Datumi i raniji radovi otvaraju se po potrebi. Za prijenos treba potpun i usklađen popis.", () => {
  const p = primjer(), html = () => R.prikaz(p, ocijeni(p).odabrani, String);
  ocekuj(html().includes('<details id="raniji-datumi"><summary>') && html().includes('<details id="raniji-popis"><summary>'));
  ocekuj(html().includes('data-rz-izmjene hidden') && !html().includes('data-rz-gumb="prenesi"'));
  Object.assign(p, pripremi(p, { granica: mjesto }));
  ocekuj(!html().includes('data-rz-gumb="prenesi"') && R.korak(p).selector.includes("granica"));
  Object.assign(p, pripremi(p));
  ocekuj(html().includes('data-rz-gumb="prenesi"'));
  Object.assign(p, pripremi(p, { prenesi: true }));
  ocekuj(!html().includes('data-rz-gumb="prenesi"'));
});

provjera("Prijenos štiti dokumentirani iznos i odbija ponovljeno bodovanje", () => {
  const p = primjer();
  p.raniji_bodovi.stanje = "za_potvrdu";
  const rad = {oznaka:"R1",naslov:"Turizam i cijene",skupina:"a2",bodovi:1,ubrojen:true};
  odbija(p,{prenesi:true,radovi:[rad,{...rad,oznaka:"R2"}]});
  odbija(p,{prenesi:true,radovi:[{...rad,godina:2020}]});
  p.radovi[0] = {...rad,oznaka:"N1"};
  odbija(p,{prenesi:true,radovi:[rad]});
  p.radovi[0].izvan_vrednovanja = true;
  ocekuj(pripremi(p, {prenesi:true,radovi:[rad]}).raniji_bodovi.a2 === 1);
  delete p.radovi[0].izvan_vrednovanja;
  p.radovi[0].ubrojen = false;
  p.raniji_bodovi.stanje = "dokumentirano";
  odbija(p,{prenesi:true,radovi:[rad]});
  p.raniji_bodovi.stanje = "za_potvrdu";
  p.raniji_bodovi.iz_izvjesca = {naziv:"Pokus.txt"};
  odbija(p,{prenesi:true,radovi:[rad]});
});

process.exitCode = T.sazetak("Unos ranijih izbora") ? 0 : 1;
