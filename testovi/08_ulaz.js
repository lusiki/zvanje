/*
  ULAZ · brza provjera, što nedostaje, kalendar, registar pravila, uvoz po DOI-ju i spremište
  ----------------------------------------------------------------------------
  Sve što je dodano u inačici 2.5 ispred samog računa. Glavno pravilo je da ti dijelovi ne računaju ništa sami:
  brza provjera mora dati iste uvjete kao puna ocjena, popis onoga što nedostaje mora biti samo drugačije
  poredana ocjena, a kalendar mora nositi iste datume kao rokovi.
*/
const fs = require("fs"), path = require("path");
const T = require("./pomocno.js");
const { M, pravila, provjera, ocekuj, KORIJEN } = T;
const Registar = require(path.join(KORIJEN, "sustav/registar.js"));
const U = require(path.join(KORIJEN, "sustav/uvoz.js"));
const S = require(path.join(KORIJEN, "sustav/spremiste.js"));
const SVA = require(path.join(KORIJEN, "pravila/popis.js"));
const DANAS = "2026-12-05";
const reg = Registar.izradi(SVA);

/* ---------- Brza provjera ---------- */
const MJESTA = ["nema", "docent", "izvanredni", "redoviti"];
const SLJEDECE = { nema: "docent", docent: "izvanredni", izvanredni: "redoviti", redoviti: "trajni" };
MJESTA.forEach((sad) => {
  provjera("brza provjera · " + sad + " · isti uvjeti kao puna ocjena istog predmeta", () => {
    const od = { sadasnje: sad, podrucje: "5", polje: "5.01", datum_posljednjeg_izbora: "2022-03-15" };
    const b = M.brzaProvjera(od, pravila, DANAS);
    ocekuj(b.pravila_unesena && b.putovi.length > 0, "nema putova");
    ocekuj(b.postupak.ciljno === SLJEDECE[sad], "ciljno " + b.postupak.ciljno);
    /* Predmet s radovima i doprinosima i s istim odgovorima: što se traži ne smije ovisiti o tome što je ostvareno. */
    const puni = T.predmet({ postupak: Object.assign({}, b.postupak) });
    const oc = M.ocijeniPredmet(puni, pravila, DANAS);
    ocekuj(oc.putovi.map((p) => p.oznaka).join() === b.putovi.map((p) => p.oznaka).join(), "putovi " + b.putovi.map((p) => p.oznaka).join() + " prema " + oc.putovi.map((p) => p.oznaka).join());
    b.putovi.forEach((bp) => {
      const pp = oc.put(bp.oznaka);
      bp.uvjeti.forEach((u) => {
        const v = pp.uvjeti.filter((x) => x.kljuc === u.kljuc && x.naziv === u.naziv)[0];
        ocekuj(!!v, bp.oznaka + ": uvjet " + u.naziv + " ne postoji u punoj ocjeni");
        ocekuj(v.potrebno === u.potrebno && v.izvor === u.izvor, bp.oznaka + " · " + u.naziv + ": brza provjera " + u.potrebno + ", puna ocjena " + v.potrebno);
      });
      ocekuj(bp.uvjeti.length === pp.uvjeti.length, bp.oznaka + ": brza provjera ima " + bp.uvjeti.length + " uvjeta, puna ocjena " + pp.uvjeti.length);
    });
  });
});
provjera("brza provjera · bez prethodnog izbora otvara samo natječaj", () => {
  const b = M.brzaProvjera({ sadasnje: "nema", podrucje: "5", polje: "5.01", datum_posljednjeg_izbora: "2020-01-01" }, pravila, DANAS);
  ocekuj(b.putovi.every((p) => p.vrsta === "natjecaj"), b.putovi.map((p) => p.oznaka).join());
  ocekuj(b.rokovi.izbor === null && b.rokovi.istek === null && b.postupak.datum_posljednjeg_izbora === null, "datum izbora ne smije vrijediti bez izbora");
});
provjera("brza provjera · rokovi slijede iz pravila", () => {
  const b = M.brzaProvjera({ sadasnje: "docent", podrucje: "5", polje: "5.01", datum_posljednjeg_izbora: "2023-06-10" }, pravila, DANAS);
  ocekuj(b.rokovi.istek === M.dodajGodine("2023-06-10", pravila.rokovi.trajanje_izbora_godina), "istek " + b.rokovi.istek);
  ocekuj(b.rokovi.najranije_pokretanje === M.dodajGodine(b.rokovi.istek, -pravila.rokovi.najranije_pokretanje_godina_prije), "najranije " + b.rokovi.najranije_pokretanje);
});
provjera("prazan predložak zadržava ključ i ne nudi rokove po pravilima drugog polja", () => {
  const prazan = require(path.join(KORIJEN, "predmet/prazan.js"));
  ocekuj(prazan.id === T.primjer.id && prazan.vlastiti && !prazan.radovi.length && !prazan.doprinosi.length);
  ocekuj(T.P.otisak(JSON.stringify(T.primjer)) === "7f7e846cee18b711:12637");
  ocekuj(M.kalendar(prazan, pravila, DANAS).dogadjaji.length === 0);
  const od = {sadasnje:"docent", datum_posljednjeg_izbora:"2023-02-20", podrucje:"5", polje:"5.02"};
  const k = M.kalendar({postupak:M.postupakIzOdgovora(od)}, pravila, DANAS);
  ocekuj(k.dogadjaji.length === 2 && !k.dogadjaji.some(d => d.kljuc === "kraj-prijelaznih"));
});
provjera("trajni izbor čuva datum bez pretpostavljenog isteka i roka za napredovanje", () => {
  const b = M.brzaProvjera({ sadasnje: "trajni", datum_posljednjeg_izbora: "2023-06-10" }, pravila, DANAS);
  ocekuj(b.rokovi.izbor === "2023-06-10" && !b.rokovi.istek && !b.rokovi.najranije_pokretanje);
  ocekuj(!M.kalendar(b, pravila, DANAS).dogadjaji.some(d => ["najranije-pokretanje", "istek-izbora"].includes(d.kljuc)));
});
provjera("brza provjera · polje bez pravila ne daje ni putove ni bodove, a rokove daje", () => {
  const b = M.brzaProvjera({ sadasnje: "docent", podrucje: "5", polje: "5.02", datum_posljednjeg_izbora: "2022-03-15" }, pravila, DANAS);
  ocekuj(!b.pravila_unesena && b.putovi.length === 0 && b.rokovi.istek === "2027-03-15", JSON.stringify([b.pravila_unesena, b.putovi.length, b.rokovi.istek]));
});
provjera("brza provjera · prazan odgovor nije prvi izbor ni odabir polja", () => {
  const b = M.brzaProvjera({}, pravila, DANAS), p = b.postupak;
  ocekuj([p.sadasnje, p.ciljno, p.vrsta_mjesta, p.podrucje_sifra, p.polje_sifra].every(x => x === ""));
  ocekuj(!p.zaposlenik && !p.natjecaj_otvoren && !b.pravila_unesena && !b.putovi.length);
  const samoPolje = M.brzaProvjera({ podrucje: "5", polje: "5.01" }, pravila, DANAS);
  ocekuj(!samoPolje.putovi.length && !samoPolje.postupak.ciljno && !samoPolje.postupak.natjecaj_otvoren);
  const samoMjesto = M.brzaProvjera({ sadasnje: "docent", datum_posljednjeg_izbora: "2023-02-20" }, pravila, DANAS);
  ocekuj(!samoMjesto.putovi.length && samoMjesto.rokovi.najranije_pokretanje === "2027-02-20" && samoMjesto.rokovi.istek === "2028-02-20");
  const podrucje = reg.polja().find(z => !z.sifra);
  ocekuj(!M.nepotpunPostupak(M.postupakIzOdgovora({ sadasnje: "docent", podrucje: podrucje.podrucje }), pravila));
});
provjera("nedovršeni osobni predmet · čuva radove bez bodovanja do odabira postupka", () => {
  const potpuni = M.postupakIzOdgovora({ sadasnje: "docent", podrucje: "5", polje: "5.01", datum_posljednjeg_izbora: "2023-02-20" });
  const provjeri = p => M.provjeriPredmet(p, pravila, DANAS);
  for (const k of ["sadasnje", "ciljno", "vrsta_mjesta", "podrucje_sifra", "polje_sifra"]) {
    const p = T.predmet({ postupak: { ...potpuni, [k]: "", nepotpun: true }, radovi: [T.rad()] });
    ocekuj(provjeri(p).length, "nije osobni predmet · " + k);
    p.vlastiti = true;
    ocekuj(M.nepotpunPostupak(p.postupak, pravila) && !provjeri(p).length, k);
    const zapis = T.P.omotnica(p.id, "izvor", p.revizija, 1, p, null, M.gradnja(pravila));
    const r = T.P.procitaj(JSON.stringify(zapis), p.id, "izvor", provjeri);
    ocekuj(r.stanje === "u_redu" && r.omotnica.predmet.radovi.length === 1, "ponovno otvaranje · " + k);
    const o = T.ocijeni(r.omotnica.predmet, DANAS);
    ocekuj(o.nadjeno.nepotpun && !o.nadjeno.putovi.length && !o.pravila_unesena && !o.putovi.length && !o.odabrani, k);
    ocekuj(o.rokovi.istek === (k === "sadasnje" ? null : "2028-02-20"), "rokovi · " + k);
    p.postupak.odabrani_put = "visi_redovni";
    ocekuj(provjeri(p).length && !T.ocijeni(p).odabrani, "put uz nepotpun odabir · " + k);
    p.postupak.odabrani_put = null;
    delete p.postupak.nepotpun;
    ocekuj(provjeri(p).length, "zapis bez oznake · " + k);
    p.postupak.nepotpun = true;
    delete p.postupak[k];
    ocekuj(provjeri(p).length, "nedostaje ključ · " + k);
    p.postupak = { ...potpuni, odabrani_put: "visi_redovni" };
    ocekuj(!M.nepotpunPostupak(p.postupak, pravila) && !provjeri(p).length && T.ocijeni(p).odabrani, "nakon odabira · " + k);
  }
});
provjera("brza provjera · nijedan odgovor ne ruši račun", () => {
  const datumi = [null, "", "2022-03-15", "2031-01-01", "1999-12-31", "2024-02-29", "nije datum", "2022-13-40", 5, {}];
  let n = 0;
  reg.polja().forEach((z) => MJESTA.concat(["trajni", "", null, "nepoznato"]).forEach((sad) => datumi.forEach((d) => {
    const b = M.brzaProvjera({ sadasnje: sad, podrucje: z.podrucje, polje: z.sifra, datum_posljednjeg_izbora: d }, reg.zaPolje(z.sifra) || reg.zadana, DANAS);
    ocekuj(Array.isArray(b.putovi) && typeof b.pravila_unesena === "boolean", "nečitljiv rezultat");
    ocekuj(b.pravila_unesena === (z.uneseno && MJESTA.includes(sad)), "polje " + z.sifra + ", mjesto " + sad + ", brza provjera " + b.pravila_unesena);
    n += 1;
  })));
  ocekuj(n > 1000, "premalo kombinacija: " + n);
  ocekuj(M.brzaProvjera(null, pravila, DANAS).putovi.length === 0 && M.brzaProvjera({}, pravila, null).putovi.length === 0, "prazni odgovori");
});

/* ---------- Što nedostaje ---------- */
const slucajevi = [T.kopija(T.primjer), T.predmet({ radovi: [], doprinosi: [], mentorstva: [] }), T.predmet({ postupak: { sadasnje: "izvanredni", ciljno: "redoviti" } }), T.predmet({ postupak: { sadasnje: "redoviti", ciljno: "trajni" } }),
  T.predmet({ postupak: { sadasnje: "nema", ciljno: "docent", zaposlenik: false, natjecaj_otvoren: true, datum_posljednjeg_izbora: null, prethodni_izbori: [] } })];
const sl = T.slucajno(20261205);
for (let i = 0; i < 120; i++) {
  const radovi = Array.from({ length: sl.cijeli(0, 14) }, () => T.rad({ skupina: sl.izbor(["a1", "a1", "a2", "a3", null]), kvartil: sl.izbor(["Q1", "Q2", "Q3", "Q4"]), stanje: sl.izbor(["dokumentirano", "za_potvrdu", "otvoreno"]), broj_autora: sl.cijeli(1, 8), ubrojen: sl.da(0.85), datum_objave: "202" + sl.cijeli(2, 6) + "-0" + sl.cijeli(1, 9) + "-15" }));
  slucajevi.push(T.predmet({ radovi, raniji_bodovi: { a1: sl.cijeli(0, 12), a2: sl.cijeli(0, 8), a3: sl.cijeli(0, 4), glavni_autor: sl.cijeli(0, 4), stanje: sl.izbor(["dokumentirano", "za_potvrdu", "otvoreno"]) } }));
}
provjera("što nedostaje · svaki uvjet je u točno jednoj skupini, na svakom putu " + slucajevi.length + " predmeta", () => {
  let putova = 0;
  slucajevi.forEach((p, i) => T.ocijeni(p, DANAS).putovi.forEach((q) => {
    const n = M.stoNedostaje(q);
    ocekuj(n.otvoreno.length + n.za_potvrdu.length + n.dokumentirano === n.ukupno && n.ukupno === q.uvjeti.length, "predmet " + i + ", put " + q.oznaka + ": " + JSON.stringify([n.otvoreno.length, n.za_potvrdu.length, n.dokumentirano, q.uvjeti.length]));
    ocekuj(n.ispunjeno === (q.stanje_uvjeta !== "otvoreno"), "predmet " + i + ", put " + q.oznaka + ": ispunjeno " + n.ispunjeno + ", stanje uvjeta " + q.stanje_uvjeta);
    ocekuj((n.otvoreno.length === 0 && n.za_potvrdu.length === 0) === (q.stanje_uvjeta === "dokumentirano"), "predmet " + i + ", put " + q.oznaka + ": dokumentiranost");
    n.otvoreno.concat(n.za_potvrdu).forEach((u) => {
      const izvor = q.uvjeti.filter((x) => x.kljuc === u.kljuc && x.naziv === u.naziv)[0];
      ocekuj(izvor && izvor.potrebno === u.potrebno && izvor.ostvareno === u.ostvareno && (izvor.napomena || "") === u.napomena, "uvjet " + u.naziv + " nije prepisan iz ocjene");
    });
    putova += 1;
  }));
  ocekuj(putova > 400, "premalo putova: " + putova);
});
provjera("što nedostaje · bez puta ne ruši", () => { const n = M.stoNedostaje(null); ocekuj(n.ukupno === 0 && !n.ispunjeno && n.otvoreno.length === 0); });

/* ---------- Kalendar ---------- */
function redci(tekst) { return tekst.split("\r\n"); }
function razmotaj(tekst) { return tekst.replace(/\r\n /g, ""); }
provjera("kalendar · primjer daje ispravnu datoteku s rokovima koji tek dolaze", () => {
  const k = M.kalendar(T.primjer, pravila, DANAS), r = M.rokovi(T.primjer, pravila, DANAS);
  ocekuj(k.tekst.indexOf("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n") === 0 && /END:VCALENDAR\r\n$/.test(k.tekst), "okvir datoteke");
  ocekuj(!/[^\r]\n/.test(k.tekst), "svaki redak mora završiti s CRLF");
  ocekuj(redci(k.tekst).every((l) => Buffer.byteLength(l, "utf8") <= 75), "redak dulji od 75 okteta");
  ocekuj((k.tekst.match(/BEGIN:VEVENT/g) || []).length === k.dogadjaji.length && (k.tekst.match(/END:VEVENT/g) || []).length === k.dogadjaji.length, "broj događaja");
  ocekuj(k.dogadjaji.every((d) => d.datum >= DANAS), "prošli datum u kalendaru");
  ocekuj(k.dogadjaji.map((d) => d.datum).join() === k.dogadjaji.map((d) => d.datum).sort().join(), "događaji nisu poredani");
  const istek = k.dogadjaji.filter((d) => d.kljuc === "istek-izbora")[0];
  ocekuj(istek && istek.datum === r.istek, "istek u kalendaru " + (istek && istek.datum) + ", u rokovima " + r.istek);
  ocekuj(k.dogadjaji.some((d) => d.kljuc === "kraj-prijelaznih" && d.datum === pravila.prijelazno_do), "kraj prijelaznih kriterija");
  ocekuj(!k.dogadjaji.some((d) => d.kljuc === "najranije-pokretanje"), "najraniji dan pokretanja je prošao i ne smije biti u kalendaru");
  const cijeli = razmotaj(k.tekst);
  ocekuj(cijeli.indexOf("DTSTART;VALUE=DATE:" + r.istek.replace(/-/g, "") + "\r\nDTEND;VALUE=DATE:" + M.dodajDane(r.istek, 1).replace(/-/g, "")) > 0, "cjelodnevni događaj mora završiti sutradan");
  ocekuj(/Zakon\\, čl\. 41\./.test(cijeli), "zarez u opisu mora biti označen");
  ocekuj(M.kalendar(T.primjer, pravila, DANAS).tekst === k.tekst, "isti ulaz mora dati isti tekst");
});
provjera("kalendar · nakon pokretanja postupka nosi i rok za dokaze", () => {
  const p = T.predmet({ postupak: { datum_pokretanja: "2026-12-01" } }), k = M.kalendar(p, pravila, "2026-12-05");
  const d = k.dogadjaji.filter((x) => x.kljuc === "rok-za-dokaze")[0];
  ocekuj(d && d.datum === M.dodajDane("2026-12-01", pravila.rokovi.rok_za_dokaze_dana), JSON.stringify(k.dogadjaji.map((x) => x.kljuc + " " + x.datum)));
});
provjera("kalendar · kad su svi rokovi prošli, datoteka je prazna, ali ispravna", () => {
  const k = M.kalendar(T.primjer, pravila, "2040-01-01");
  ocekuj(k.dogadjaji.length === 0 && k.tekst.indexOf("BEGIN:VEVENT") < 0 && /^BEGIN:VCALENDAR[\s\S]*END:VCALENDAR\r\n$/.test(k.tekst));
});
provjera("kalendar · bez izbora i bez dana ne ruši", () => {
  const k = M.kalendar({ postupak: M.postupakIzOdgovora({ sadasnje: "nema" }) }, pravila, null);
  ocekuj(Array.isArray(k.dogadjaji) && k.tekst.indexOf("BEGIN:VCALENDAR") === 0);
  ocekuj(M.kalendar({ postupak: M.postupakIzOdgovora({ sadasnje: "docent", datum_posljednjeg_izbora: "2024-02-29" }) }, pravila, DANAS).dogadjaji.length >= 2, "izbor na prijestupni dan");
});

/* ---------- Registar pravila ---------- */
provjera("registar · katalog područja i unesena pravila se slažu", () => { const n = reg.neuskladjeno(); ocekuj(!n.length, n.join(" ")); });
provjera("registar · svako uneseno polje ima pravila, provjeru i put do njih", () => {
  ocekuj(reg.unesena().length >= 1, "nijedno polje nije uneseno");
  reg.unesena().forEach((z) => {
    const pr = reg.zaPolje(z.sifra), pv = reg.provjera(z.sifra);
    ocekuj(pr && pr.polja.indexOf(z.sifra) >= 0, "polje " + z.sifra);
    ocekuj(pv && pv.tko && M.jeDatum(pv.datum) && pv.opis.length > 20, "polje " + z.sifra + " nema podatke o provjeri: " + JSON.stringify(pv));
    ocekuj(M.brzaProvjera({ sadasnje: "docent", podrucje: z.podrucje, polje: z.sifra, datum_posljednjeg_izbora: "2022-03-15" }, pr, DANAS).pravila_unesena, "polje " + z.sifra + " motor ne smatra unesenim");
  });
  ocekuj(reg.zaPolje("5.02") === null && reg.zaPolje(null) === null && reg.zaPolje("") === null && reg.provjera("9.99") === null, "polje bez pravila");
});
provjera("registar · dvije datoteke za isto polje, pravila bez popisa polja i pravila bez kataloga", () => {
  const a = { oznaka: "a", polja: ["5.01"], katalog_podrucja: pravila.katalog_podrucja }, b = { oznaka: "b", polja: ["5.01", "5.02"] }, c = { oznaka: "c" };
  const r = Registar.izradi([a, b, c, null, "smeće"]);
  ocekuj(r.zaPolje("5.01") === a && r.zaPolje("5.02") === b && r.zadana === a, "prva datoteka mora ostati zadana i zadržati svoje polje");
  ocekuj(b.katalog_podrucja === a.katalog_podrucja, "pravila bez kataloga dobivaju zajednički");
  ocekuj(r.neuskladjeno().some((x) => /5\.02/.test(x)) && r.neuskladjeno().some((x) => /ne navode koja polja/.test(x)), r.neuskladjeno().join(" "));
  ocekuj(Registar.izradi([]).zadana === null && Registar.izradi(null).polja().length === 0, "prazan registar");
});
provjera("registar · index.html, popis za Node i mapa pravila navode iste datoteke", () => {
  const html = fs.readFileSync(path.join(KORIJEN, "index.html"), "utf8");
  const uStranici = Array.from(html.matchAll(/<script src="pravila\/([^"?]+\.js)(?:\?v=[\d.]+)?"><\/script>/g), m=>m[1]).sort();
  const uMapi = fs.readdirSync(path.join(KORIJEN, "pravila")).filter((f) => /\.js$/.test(f) && f !== "popis.js").sort();
  ocekuj(uStranici.join() === uMapi.join(), "index.html: " + uStranici.join() + ", mapa: " + uMapi.join());
  ocekuj(SVA.length === uMapi.length && uMapi.every((f) => SVA.indexOf(require(path.join(KORIJEN, "pravila", f))) >= 0), "pravila/popis.js ne navodi iste datoteke kao mapa");
  ocekuj(html.indexOf("sustav/registar.js") > html.indexOf("pravila/" + uMapi[uMapi.length - 1]), "registar se mora učitati nakon pravila");
});

/* ---------- Uvoz po DOI-ju ---------- */
provjera("uvoz · DOI se prepoznaje u uobičajenim oblicima, a ništa drugo ne prolazi", () => {
  [["10.1016/j.jmoneco.2023.01.004", "10.1016/j.jmoneco.2023.01.004"], [" https://doi.org/10.1000/xyz123 ", "10.1000/xyz123"], ["http://dx.doi.org/10.1000/ABC", "10.1000/ABC"], ["doi: 10.5555/12345678", "10.5555/12345678"], ["DOI:10.1000/a(b)c", "10.1000/a(b)c"]]
    .forEach(([ulaz, izlaz]) => ocekuj(U.doi(ulaz) === izlaz, ulaz + " daje " + U.doi(ulaz)));
  ["", null, undefined, "nije doi", "10.1/abc", "11.1000/abc", "10.1000/", "10.1000/a b", "javascript:alert(1)", "https://example.org/10.1000/abc", "10.1000/" + "x".repeat(300), '10.1000/a"b', "10.1000/a<b>"]
    .forEach((x) => ocekuj(U.doi(x) === "", String(x).slice(0, 40) + " ne smije proći, a daje " + U.doi(x)));
});
provjera("uvoz · adresa upita uvijek ostaje na registru", () => {
  ["10.1000/abc", "10.1000/a/b/c", "10.1000/a?b=c#d", "10.1000/a%2Fb", "10.1000/@evil.example/x", "10.1000/a..b/c.d"].forEach((d) => {
    const a = U.adresa(d), u = new URL(a);
    ocekuj(a.indexOf(U.REGISTAR) === 0 && u.origin === "https://api.crossref.org" && u.search === "" && u.hash === "" && u.username === "", d + " daje " + a);
    ocekuj(u.pathname.indexOf("/works/10.1000/") === 0, d + " mijenja putanju: " + u.pathname);
  });
  /* Dio od samih točaka preglednik čita kao drugu mapu, i kad je kodiran. Takav tekst nije DOI i upit se ne šalje. */
  ["10.1000/../../x", "10.1000/./x", "10.1000/a/..", "10.1000//x", "nije doi", "", null].forEach((d) => ocekuj(U.adresa(d) === "", String(d) + " daje adresu " + U.adresa(d)));
});
const ODGOVOR = { status: "ok", message: { DOI: "10.1000/xyz123", type: "journal-article", title: ["Tržište rada &amp; plaće <i>u malom</i> gospodarstvu"], "container-title": ["Ekonomski pregled"],
  author: [{ given: "Ana", family: "Primjer", sequence: "first" }, { given: "B.", family: "Uzorak" }, { name: "Institut za primjere" }], published: { "date-parts": [[2023, 5, 10]] }, issued: { "date-parts": [[2022]] },
  volume: "74", issue: "3", page: "345-372", abstract: "<jats:title>Abstract</jats:title><jats:p>Prva  rečenica.\nDruga rečenica.</jats:p>", language: "hr", URL: "https://doi.org/10.1000/xyz123" } };
provjera("uvoz · odgovor registra čita se u polja rada", () => {
  const u = U.izCrossrefa(ODGOVOR), p = u.polja;
  ocekuj(u.ok, u.poruka);
  ocekuj(p.naslov === "Tržište rada & plaće u malom gospodarstvu", p.naslov);
  ocekuj(p.autori.join("|") === "Ana Primjer|B. Uzorak|Institut za primjere" && p.broj_autora === 3, p.autori.join("|"));
  ocekuj(p.casopis === "Ekonomski pregled" && p.godina === 2023 && p.datum_objave === "2023-05-10" && p.izdanje === "Ekonomski pregled 74(3), 345–372, 2023.", JSON.stringify([p.casopis, p.godina, p.datum_objave, p.izdanje]));
  ocekuj(p.vrsta === "clanak" && p.zbornik === undefined && p.hrvatski === true && p.sazetak === "Prva rečenica. Druga rečenica." && p.doi === "10.1000/xyz123", JSON.stringify([p.vrsta, p.hrvatski, p.sazetak, p.doi]));
  ocekuj(U.opisPolja(p).join(", ") === "naslov, autori, publikacija, godina, datum objave, izdanje, vrsta rada, sažetak, jezik", U.opisPolja(p).join(", "));
  ocekuj(U.izCrossrefa(ODGOVOR.message).polja.naslov === p.naslov, "čita se i sama poruka, bez omotnice");
  ocekuj(U.izCrossrefa({ message: { title: ["N"], abstract: "<jats:p>Sažetak rada počinje ovom riječju. Abstract thinking follows.</jats:p>" } }).polja.sazetak === "Sažetak rada počinje ovom riječju. Abstract thinking follows.", "riječ na početku sažetka ne smije nestati");
});
provjera("uvoz · vrste rada, datumi i nepotpuni odgovori", () => {
  const s = (o) => U.izCrossrefa({ message: Object.assign({ title: ["Naslov"] }, o) });
  ocekuj(s({ type: "proceedings-article", ISBN: ["978-1-23"] }).polja.zbornik === true && s({ type: "proceedings-article", ISBN: ["978-1-23"] }).polja.svezak_kljuc === "978-1-23", "rad u zborniku");
  ocekuj(s({ type: "book-chapter" }).polja.vrsta === "poglavlje" && s({ type: "monograph" }).polja.vrsta === "knjiga" && s({ type: "posted-content" }).polja.vrsta === "radni_rad" && s({ type: "dataset" }).polja.vrsta === undefined, "vrste");
  ocekuj(s({ issued: { "date-parts": [[2021, 2, 30]] } }).polja.datum_objave === undefined && s({ issued: { "date-parts": [[2021, 2, 30]] } }).polja.godina === 2021, "nepostojeći dan ne postaje datum");
  ocekuj(s({ issued: { "date-parts": [[2021, 7]] } }).polja.datum_objave === undefined && s({ issued: { "date-parts": [[1800]] } }).polja.godina === undefined && s({ issued: { "date-parts": [[null]] } }).polja.godina === undefined, "djelomični datumi");
  ocekuj(s({}).polja.autori === undefined && s({}).polja.casopis === undefined && s({ language: "en" }).polja.hrvatski === false && s({}).polja.hrvatski === undefined, "prazna polja ostaju neupisana");
  ocekuj(s({ author: Array.from({ length: 500 }, (_, i) => ({ family: "A" + i })) }).polja.autori.length === U.NAJVISE_AUTORA && s({ author: Array.from({ length: 500 }, (_, i) => ({ family: "A" + i })) }).polja.broj_autora === 500, "dugačak popis autora");
  ocekuj(s({ author: [{ given: "A, B", family: "C" }] }).polja.autori[0].indexOf(",") < 0, "zarez u imenu razdvojio bi autore");
});
provjera("uvoz · nečitljiv ili zlonamjeran odgovor ne ruši i ne unosi oznake", () => {
  [null, undefined, "", "tekst", 5, [], [1], {}, { message: null }, { message: [] }, { message: { title: [] } }, { message: { title: [{}] } }, { message: { title: ["   "] } }].forEach((x) => { const u = U.izCrossrefa(x); ocekuj(u.ok === false && u.poruka.length > 5 && !u.polja, JSON.stringify(x)); });
  const u = U.izCrossrefa({ message: { title: ["<script>alert(1)</script>Naslov <img src=x onerror=alert(2)>"], "container-title": ["<b>Časopis</b>"], author: [{ given: "<i>A</i>", family: { a: 1 } }], abstract: { a: 1 }, volume: { a: 1 }, page: ["1-2"], type: ["journal-article"], DOI: "javascript:alert(1)" } });
  ocekuj(u.ok && !/[<>]/.test(u.polja.naslov + u.polja.casopis) && u.polja.doi === undefined && u.polja.sazetak === undefined, JSON.stringify(u.polja));
  ocekuj(JSON.stringify(u.polja).indexOf("[object") < 0, JSON.stringify(u.polja));
});

/* ---------- Spremište ---------- */
provjera("spremište · ugovor u memoriji", () => {
  const m = S.memorija();
  ocekuj(S.jeSpremiste(m) && m.dostupno() === true && m.citaj("a") === null && m.pisi("a", "1") === true && m.citaj("a") === "1" && m.pisi("a", "2") && m.citaj("a") === "2" && m.brisi("a") === true && m.citaj("a") === null && m.brisi("nema") === true);
  ocekuj(m.citaj("toString") === null && m.citaj("__proto__") === null, "nasljeđena svojstva nisu zapisi");
});
provjera("spremište · puna pohrana odbija upis i čuva prijašnji zapis", () => {
  const m = S.memorija(30);
  ocekuj(m.pisi("k", "kratko") === true && m.pisi("k", "x".repeat(100)) === false && m.citaj("k") === "kratko" && m.pisi("novi", "x".repeat(100)) === false && m.citaj("novi") === null);
});
provjera("spremište · pohrana preglednika koja baca greške ne ruši aplikaciju", () => {
  const baca = S.lokalno(() => { throw new Error("zabranjeno"); });
  ocekuj(baca.citaj("a") === null && baca.pisi("a", "1") === false && baca.brisi("a") === false && baca.dostupno("k") === false);
  const zapisi = {}, radi = S.lokalno(() => ({ getItem: (k) => (k in zapisi ? zapisi[k] : null), setItem: (k, v) => { zapisi[k] = String(v); }, removeItem: (k) => { delete zapisi[k]; } }));
  ocekuj(radi.dostupno("k") === true && Object.keys(zapisi).length === 0 && radi.pisi("a", "1") && radi.citaj("a") === "1" && radi.brisi("a") && radi.citaj("a") === null);
});
provjera("spremište · zamjena traži cijeli ugovor", () => {
  let greska = null; try { S.postavi({ citaj() {} }); } catch (err) { greska = err; }
  ocekuj(greska && /ugovor/.test(greska.message) && S.jeSpremiste(S.trenutno), "nepotpuno spremište mora biti odbijeno");
  const prije = S.trenutno, m = S.memorija(); ocekuj(S.postavi(m) === m && S.trenutno === m); S.postavi(prije);
});
provjera("spremište · omotnica predmeta prolazi kroz spremište i čita se natrag", () => {
  const m = S.memorija(), p = T.kopija(T.primjer), kljuc = T.P.kljuc(p.id), otisak = T.P.otisak(JSON.stringify(T.primjer));
  p.pristupnik.ime = "Izmijenjeno Ime";
  ocekuj(m.pisi(kljuc, JSON.stringify(T.P.omotnica(p.id, otisak, p.revizija, 3, p, null, M.gradnja(pravila)))), "upis");
  const r = T.P.procitaj(m.citaj(kljuc), p.id, otisak, (x) => M.provjeriPredmet(x, pravila, DANAS));
  ocekuj(r.stanje === "u_redu" && r.omotnica.redni === 3 && r.omotnica.predmet.pristupnik.ime === "Izmijenjeno Ime", r.stanje + " " + (r.razlog || ""));
});

/* ---------- Stranica i oznaka inačice ---------- */
provjera("stranica · sve datoteke koje index.html i manifest navode postoje", () => {
  const html = fs.readFileSync(path.join(KORIJEN, "index.html"), "utf8");
  const veze = (html.match(/(?:src|href)="([^"#:]+)"/g) || []).map((x) => x.replace(/^.*="/, "").replace(/"$/, ""));
  ocekuj(veze.length >= 12, "premalo veza: " + veze.length);
  veze.forEach((v) => ocekuj(fs.existsSync(path.join(KORIJEN, v.split("?")[0])), "index.html navodi " + v + ", a datoteke nema"));
  for (const ime of ["motor", "sucelje", "recenzije", "nastava", "povijest", "zaposlenje", "evidencija", "analiza"]) {
    ocekuj(veze.includes("sustav/" + ime + ".js?v=" + M.INACICA.oznaka), "Neusklađena inačica za " + ime);
  }
  ocekuj(!/(?:src|href)="https?:/.test(html), "index.html ne smije ništa učitavati s drugog poslužitelja");
  const man = JSON.parse(fs.readFileSync(path.join(KORIJEN, "manifest.webmanifest"), "utf8"));
  ocekuj(man.name && man.start_url && man.display === "standalone" && man.icons.length >= 2, "manifest");
  man.icons.forEach((i) => { const b = fs.readFileSync(path.join(KORIJEN, i.src)); ocekuj(b.slice(1, 4).toString() === "PNG" && b.readUInt32BE(16) === +i.sizes.split("x")[0], "ikona " + i.src + " nije PNG navedene veličine"); });
});
provjera("stranica · README i bilješke o provjeri nose istu oznaku inačice kao motor", () => {
  const oznaka = M.INACICA.oznaka;
  ocekuj(/^\d+\.\d+(?:\.\d+)?$/.test(oznaka) && M.jeDatum(M.INACICA.datum), "oznaka " + oznaka);
  ocekuj(fs.readFileSync(path.join(KORIJEN, "README.md"), "utf8").indexOf("Build " + oznaka + " ") >= 0, "README ne spominje Build " + oznaka);
  ocekuj(fs.readFileSync(path.join(KORIJEN, "PROVJERA.md"), "utf8").indexOf("Build " + oznaka) >= 0, "PROVJERA.md ne spominje Build " + oznaka);
});

provjera("smjer razvoja · prikaz prati zapis o odlukama", () => {
  const {render, output} = require("../alati/smjer.js");
  const html = render();
  ocekuj(fs.readFileSync(output, "utf8") === html, "Osvježite prikaz naredbom node alati/smjer.js");
});

process.exitCode = T.sazetak("Ulaz") ? 0 : 1;
