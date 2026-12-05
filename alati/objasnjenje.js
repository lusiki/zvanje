/*
  OBJAŠNJENJE · stranice s kriterijima, ispisane iz datoteke pravila
  ----------------------------------------------------------------------------
  Za svako polje s unesenim pravilima slaže jednu stranicu u mapi kriteriji, i uz njih popis svih polja.
  Stranice su obične HTML datoteke, čitljive bez aplikacije i bez skripti.

  Ništa na stranici nije upisano rukom. Uvjeti po radnim mjestima dolaze iz motora (brzaProvjera), dakle iz
  istog računa koji vide zasloni, a tablice bodova, ograničenja, kriteriji i rokovi izravno iz datoteke pravila.
  Zato stranica ne može tvrditi drugo od onoga što aplikacija računa. Provjera 09_objasnjenje.js javlja kad
  stranice u mapi više ne odgovaraju pravilima, pa se nakon svake izmjene pravila alat pokreće iznova.

  Pokretanje: node alati/objasnjenje.js
*/
const fs = require("fs"), path = require("path");
const KORIJEN = path.resolve(__dirname, "..");
const M = require(path.join(KORIJEN, "sustav/motor.js"));
const Registar = require(path.join(KORIJEN, "sustav/registar.js"));
const SVA = require(path.join(KORIJEN, "pravila/popis.js"));
const MAPA = "kriteriji";

const e = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const broj = (x) => String(Math.round(x * 1000) / 1000).replace(".", ",");
const veliko = (t) => String(t || "").charAt(0).toUpperCase() + String(t || "").slice(1);
const slug = (naziv) => M.normNaziv(naziv).replace(/\s+/g, "-");
const G = ["a1", "a2", "a3"];

function okvir(naslov, opis, sadrzaj) {
  return [
    "<!doctype html>", '<html lang="hr">', "<head>", '<meta charset="utf-8">', '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>" + e(naslov) + " · Zvanje</title>", '<meta name="description" content="' + e(opis) + '">',
    '<link rel="icon" type="image/png" sizes="192x192" href="../sustav/ikone/ikona-192.png">', '<link rel="stylesheet" href="../sustav/stil.css">',
    "<style>",
    "  .stranica { max-width: 1080px; margin: 0 auto; padding: 56px 32px 96px; }",
    "  .stranica .wrap { max-width: none; }",
    "  .vrh { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px 32px; padding-bottom: 40px; }",
    "  .stranica td .sitno { display: block; }",
    "  .stranica ul.cisto { list-style: none; margin: 0; padding: 0; max-width: 860px; }",
    "  .stranica ul.cisto li { border-top: 1px solid var(--linija); padding: 12px 0; display: flex; flex-direction: column; gap: 2px; }",
    "  .stranica ul.cisto li:last-child { border-bottom: 1px solid var(--linija); }",
    "  .stranica nav.sadrzaj { display: flex; flex-wrap: wrap; gap: 8px 20px; font-size: 15px; }",
    "  @media (max-width: 720px) { .stranica { padding: 28px 20px 64px; } }",
    "</style>", "</head>", "<body>", '<main class="stranica">',
    '<div class="vrh"><a class="znak-rijec" href="../index.html"><svg aria-hidden="true" width="46" height="14" viewBox="0 0 46 14"><circle cx="7" cy="7" r="7" fill="#1D4E9E"/><rect x="16" y="0" width="14" height="14" fill="#C4331C"/><path d="M39 0 L46 14 L32 14 Z" fill="#E2A400"/></svg>zvanje</a><a class="gumb puni" href="../index.html">Provjerite svoj predmet</a></div>',
    '<div class="wrap">', sadrzaj, "</div>", "</main>", "</body>", "</html>", ""
  ].join("\n");
}
const odjeljak = (id, naslov, uvod, sadrzaj) => '<section class="stupac g16" id="' + id + '"><div class="stupac g8"><h2>' + e(naslov) + "</h2>" + (uvod ? '<p class="tekst16" style="max-width:760px">' + uvod + "</p>" : "") + "</div>" + sadrzaj + "</section>";
const tablica = (zaglavlje, redovi, najmanje) => '<div class="klizi" tabindex="0" role="region" aria-label="Tablica"><table class="tablica" style="min-width:' + (najmanje || 560) + 'px"><thead><tr>' + zaglavlje.map((z) => '<th scope="col">' + e(z) + "</th>").join("") + "</tr></thead><tbody>" + redovi.map((r) => "<tr>" + r.map((c, i) => "<td" + (i === 0 ? ' style="font-weight:500"' : ' class="serif"') + ">" + c + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>";

/* Uvjeti jednog ili dvaju putova jedan do drugoga. Redak je uvjet, stupac su kriteriji. Prazno polje znači da se taj uvjet ne traži. */
function usporedba(putovi, pr) {
  const nazivi = [];
  putovi.forEach((p) => p.uvjeti.forEach((u) => { if (nazivi.indexOf(u.naziv) < 0) nazivi.push(u.naziv); }));
  const redovi = nazivi.map((n) => [e(n)].concat(putovi.map((p) => {
    const u = p.uvjeti.filter((x) => x.naziv === n)[0];
    return u ? e(u.potrebno) + '<span class="sitno">' + e(u.izvor) + "</span>" : '<span class="sitno">ne traži se</span>';
  })));
  const napomene = putovi.filter((p) => !p.provjereno).map((p) => pr.rezimi[p.rezim].naziv);
  return tablica(["Uvjet"].concat(putovi.map((p) => pr.rezimi[p.rezim].naziv)), redovi, 520) +
    (napomene.length ? '<p class="sitno">Tablice za ovu razinu prepisane su iz propisa i nisu provjerene na stvarnom predmetu' + (napomene.length < putovi.length ? " (" + e(napomene.join(", ").toLowerCase()) + ")" : "") + ".</p>" : "");
}

const NAZIV_KATEGORIJE = {
  a1_Q1: "a1, članak u časopisu Q1", a1_Q2: "a1, članak u časopisu Q2", a1_Q3: "a1, članak u časopisu Q3", a1_Q4: "a1, članak u časopisu Q4",
  a1_poglavlje: "a1, poglavlje u knjizi", a1_knjiga: "a1, knjiga", a2: "a2, rad", a2_knjiga: "a2, knjiga", a3: "a3, rad", a3_knjiga: "a3, knjiga"
};
const NAZIV_OGRANICENJA = { isti_casopis: "Isti časopis", urednik: "Urednička uloga", zbornici: "Zbornici radova" };
const NAZIV_OSNOVICE = { kumulativno_skupina: "kumulativnog minimuma skupine", kumulativno_ukupno: "ukupnog kumulativnog minimuma", nakon_skupina: "minimuma skupine nakon prethodnog izbora", nakon_ukupno: "ukupnog minimuma nakon prethodnog izbora" };
const udioRijecima = (u) => (Math.abs(u - 0.5) < 1e-9 ? "polovina" : (Math.abs(u - 1 / 3) < 1e-9 ? "trećina" : broj(u * 100) + " %"));
function udioAutora(ljestvica) {
  let od = 1;
  return ljestvica.map((k) => {
    const raspon = k.do_autora >= 9999 ? od + " ili više autora" : (od === k.do_autora ? od + " " + (od === 1 ? "autor" : "autora") : od + " do " + k.do_autora + " autora");
    od = k.do_autora + 1;
    return raspon + ": " + (k.podijeli_s_brojem_autora ? "bodovi podijeljeni s brojem autora" : (k.faktor === 1 ? "puni bodovi" : udioRijecima(k.faktor) + " bodova"));
  });
}
const ROKOVI = [
  ["trajanje_izbora_godina", "Trajanje izbora na radno mjesto", "godina"], ["najranije_pokretanje_godina_prije", "Postupak se može pokrenuti najranije prije isteka izbora", "godina"],
  ["rok_za_dokaze_dana", "Rok za dokaze i za izbor kriterija, od pokretanja postupka", "dana"], ["misljenje_povjerenstva_dana", "Rok za mišljenje stručnog povjerenstva", "dana"],
  ["odluka_vijeca_dana", "Rok za odluku vijeća", "dana"], ["dostava_maticnom_odboru_dana", "Rok za dostavu matičnom odboru", "dana"],
  ["odluka_maticnog_odbora_dana", "Rok za odluku matičnog odbora", "dana"], ["reizbor_dovrsiti_mjeseci", "Rok u kojem se reizbor mora dovršiti", "mjeseci"]
];

function stranicaPolja(zapis, reg) {
  const pr = zapis.pravila, dan = pr.stanje_propisa, izbor = M.dodajGodine(dan, -4);
  const za = (sadasnje) => M.brzaProvjera({ sadasnje: sadasnje, podrucje: zapis.podrucje, polje: zapis.sifra, datum_posljednjeg_izbora: sadasnje === "nema" ? null : izbor }, pr, dan);
  const red = pr.rezimi.redovni, pri = pr.rezimi.prijelazni, polje = zapis.naziv.toLowerCase();
  const dijelovi = [];

  dijelovi.push('<header class="stupac g16"><span class="oznaka">Kriteriji · ' + e(zapis.podrucje_naziv) + " · " + e(zapis.sifra + " " + zapis.naziv) + "</span><h1>Što propis traži za izbor u polju " + e(polje) + '</h1><p class="uvod">Uvjeti za izbor na znanstveno-nastavno radno mjesto i za reizbor, ispisani iz istih tablica kojima računa aplikacija Zvanje. Izvori su ' + e(pr.izvori.zakon) + " i " + e(pr.izvori.kriteriji) + ". Stanje propisa " + M.hrDatum(dan) + ' Ovo je sažetak. Mjerodavan je tekst propisa, a ispunjenje utvrđuju stručno povjerenstvo i nadležna tijela.</p>' +
    '<nav class="sadrzaj" aria-label="Sadržaj stranice"><a href="#kriteriji">Dva skupa kriterija</a><a href="#izbor">Izbor po radnim mjestima</a><a href="#reizbor">Reizbor</a><a href="#bodovi">Bodovanje radova</a><a href="#ogranicenja">Ograničenja</a><a href="#posebni">Posebni kriteriji</a><a href="#rokovi">Rokovi</a><a href="#provjera">Tko je provjerio</a></nav></header>');

  dijelovi.push(odjeljak("kriteriji", "Dva skupa kriterija", "Kriteriji vrijede od " + M.hrDatum(pr.vrijedi_od) + " Postupak pokrenut do " + M.hrDatum(pr.prijelazno_do) + " može se, na zahtjev pristupnika, voditi prema prijelaznim kriterijima. Zato su uvjeti niže ispisani dvaput, jedni do drugih.",
    tablica(["Kriteriji", "Izvor"], [[e(red.naziv), e(red.izvor)], [e(pri.naziv), e(pri.izvor)]], 480)));

  const mjesta = [["nema", "docent"], ["docent", "izvanredni"], ["izvanredni", "redoviti"], ["redoviti", "trajni"]];
  dijelovi.push(odjeljak("izbor", "Izbor po radnim mjestima", "Bodovi su ispisani kao ukupan broj, a u zagradi po skupinama a1, a2 i a3. Višak bodova iz više skupine može pokriti nižu, a obrnuto ne.",
    mjesta.map(([sad, cilj]) => {
      const b = za(sad), putovi = b.putovi.filter((p) => (sad === "nema" ? p.vrsta === "natjecaj" : p.vrsta === "izbor"));
      return '<div class="stupac g12"><h3 id="' + cilj + '">' + e(veliko(pr.razine[cilj].naziv)) + '</h3><p class="tekst">' + e(sad === "nema" ? "Prvi izbor, javnim natječajem." : "Izbor s radnog mjesta " + pr.razine[sad].naziv_genitiv + ".") + "</p>" + usporedba(putovi, pr) + "</div>";
    }).join("")));

  dijelovi.push(odjeljak("reizbor", "Reizbor na postojeće radno mjesto", "Reizbor se provodi kad izbor istekne, a pristupnik nije izabran na više radno mjesto.",
    ["docent", "izvanredni", "redoviti"].map((sad) => {
      const putovi = za(sad).putovi.filter((p) => p.vrsta === "reizbor");
      return putovi.length ? '<div class="stupac g12"><h3>Reizbor ' + e(pr.razine[sad].naziv_genitiv) + "</h3>" + usporedba(putovi, pr) + "</div>" : "";
    }).join("")));

  const kategorije = Object.keys(red.bodovi).concat(Object.keys(pri.bodovi).filter((k) => !(k in red.bodovi)));
  dijelovi.push(odjeljak("bodovi", "Bodovanje radova", "Bodovi po radu prije primjene udjela autora i ograničenja.",
    tablica(["Rad", red.naziv, pri.naziv], kategorije.map((k) => [e(NAZIV_KATEGORIJE[k] || k), k in red.bodovi ? broj(red.bodovi[k]) : "", k in pri.bodovi ? broj(pri.bodovi[k]) : ""]).concat([["Izvor", e(red.bodovi_izvor), e(pri.bodovi_izvor)]]), 480) +
    '<div class="stupac g8"><h3>Udio autora</h3>' + tablica(["Kriteriji", "Pravilo", "Izvor"], [red, pri].map((r) => [e(r.naziv), udioAutora(r.udio_autora).map(e).join("<br>"), e(r.udio_autora_izvor)]), 520) + "</div>" +
    '<div class="stupac g8"><h3>Što se uopće boduje</h3>' + tablica(["Kriteriji", "Pravilo"], [red, pri].map((r) => [e(r.naziv),
      [r.rad.recenzija_obvezna ? "Boduju se samo recenzirani radovi. " + r.rad.recenzija_izvor : "", "Na temelju potvrde uredništva priznaje se najviše " + r.rad.prihvaceni_najvise + " prihvaćeni rad. " + r.rad.prihvaceni_izvor,
        "Iz istog zbornika ili iste knjige priznaje se jedan rad. " + r.rad.jedan_po_svesku_izvor, "Rad bodovan u ranijem izboru ne boduje se ponovno. " + r.rad.ranije_bodovan_izvor].filter(Boolean).map(e).join("<br>")]), 520) + "</div>"));

  dijelovi.push(odjeljak("ogranicenja", "Ograničenja", "Ograničenja smanjuju priznate bodove. Gdje propis ostavlja prostor, ispisano je radno tumačenje koje aplikacija primjenjuje i koje potvrđuje povjerenstvo.",
    tablica(["Ograničenje", "Kriteriji", "Pravilo", "Izvor"], [].concat.apply([], [red, pri].map((r) => Object.keys(r.ogranicenja).map((k) => {
      const o = r.ogranicenja[k];
      return [e(NAZIV_OGRANICENJA[k] || k), e(r.naziv), e("Najviše " + udioRijecima(o.udio) + " " + (NAZIV_OSNOVICE[o.osnovica] || o.osnovica) + "." + (o.izuzete_kategorije && o.izuzete_kategorije.length ? " Ne odnosi se na: " + o.izuzete_kategorije.map((x) => NAZIV_KATEGORIJE[x] || x).join("; ") + "." : "") + (o.opseg ? " " + o.opseg : "")) + (o.tumacenje ? '<span class="sitno">' + e(o.tumacenje) + "</span>" : ""), e(o.izvor)];
    }))), 640)));

  const popisKriterija = (r) => ["A", "B", "C"].map((s) => '<div class="stupac g8"><h3>' + e(r.naziv + ", skupina " + s) + '</h3><ul class="cisto">' + ((r.doprinosi.popis || {})[s] || []).map((k) => '<li><b style="font-weight:500">' + e(k.oznaka + " " + k.naziv) + '</b><span class="tekst">' + e(k.trazi) + '</span><span class="sitno">' + e(k.izvor) + "</span></li>").join("") + "</ul></div>").join("");
  dijelovi.push(odjeljak("posebni", "Posebni kriteriji", e(red.doprinosi.popis_napomena || "") + " Koliko ih se traži za koje radno mjesto, piše u tablicama iznad.",
    popisKriterija(red) + popisKriterija(pri) +
    (red.horizontalni && red.horizontalni.popis ? '<div class="stupac g8"><h3>Horizontalni kriteriji, samo uz redovne kriterije</h3><p class="tekst">Za redovitog profesora traže se ' + red.horizontalni[3].potrebno + " od " + red.horizontalni[3].od + ", a za trajni izbor " + red.horizontalni[4].potrebno + " od " + red.horizontalni[4].od + ". " + e(red.horizontalni[3].izvor) + '</p><ul class="cisto">' + red.horizontalni.popis.map((h) => '<li><b style="font-weight:500">' + e(h.oznaka + " " + h.naziv) + '</b><span class="tekst">Redoviti profesor. ' + e(h.trazi[3]) + '</span><span class="tekst">Trajni izbor. ' + e(h.trazi[4]) + "</span></li>").join("") + "</ul></div>" : "")));

  dijelovi.push(odjeljak("rokovi", "Rokovi", "Rokovi su isti za sva polja. " + e(pr.izvori.zakon) + ".",
    tablica(["Rok", "Trajanje"], ROKOVI.filter((x) => pr.rokovi[x[0]] != null).map((x) => [e(x[1]), pr.rokovi[x[0]] + " " + x[2]]), 420) +
    (pr.nije_uneseno && pr.nije_uneseno.length ? '<div class="stupac g8"><h3>Što aplikacija ne računa</h3><p class="tekst">Propis poznaje i ove mogućnosti. Aplikacija ih navodi, ali ih ne računa.</p><ul class="cisto">' + pr.nije_uneseno.map((n) => '<li><span class="tekst">' + e(n.naziv) + '</span><span class="sitno">' + e(n.izvor) + "</span></li>").join("") + "</ul></div>" : "")));

  const pv = reg.provjera(zapis.sifra);
  dijelovi.push(odjeljak("provjera", "Tko je provjerio ova pravila", "", '<p class="tekst16" style="max-width:760px">' + e("Provjerio " + (pv.tko || "nije navedeno") + (pv.datum ? ", " + M.hrDatum(pv.datum) : "") + " " + pv.opis + " " + (pv.strucnjak_polja ? "Pravila je potvrdio stručnjak iz polja: " + pv.strucnjak_polja + "." : "Stručnjak iz polja još nije potvrdio pravila.")) + '</p><p class="sitno">Stranica je ispisana iz datoteke pravila ' + e(pr.oznaka) + ", inačica " + M.hrDatum(pr.inacica) + ' Uočite li razliku prema propisu, javite je na <a href="https://github.com/lusiki/zvanje/issues">stranici za primjedbe</a>.</p><div class="gumbi"><a class="gumb puni" href="../index.html">Provjerite svoj predmet</a><a class="gumb" href="index.html">Sva polja</a></div>'));

  return okvir("Kriteriji za izbor u polju " + polje, "Što propis traži za izbor na znanstveno-nastavno radno mjesto i reizbor u polju " + polje + ". Bodovi, pragovi, ograničenja, posebni kriteriji i rokovi, s člancima propisa.", dijelovi.join("\n"));
}

function stranicaPopisa(reg) {
  const prvo = reg.zadana;
  const redovi = reg.katalog.map((pod) => {
    const polja = reg.polja().filter((x) => x.podrucje === pod.sifra && x.sifra);
    const popis = polja.length ? polja.map((x) => (x.uneseno ? '<a href="' + slug(x.naziv) + '.html">' + e(x.sifra + " " + x.naziv) + "</a>" : e(x.sifra + " " + x.naziv))).join("<br>") : '<span class="sitno">polja još nisu popisana</span>';
    return [e(pod.naziv), popis, e(pod.mjera) + '<span class="sitno">' + e(pod.izvor) + "</span>"];
  });
  const unesena = reg.unesena();
  return okvir("Kriteriji za izbor na znanstveno-nastavno radno mjesto", "Kriteriji za izbor na znanstveno-nastavno radno mjesto po poljima, prema Nacionalnim kriterijima i Zakonu, s člancima propisa.",
    '<header class="stupac g16"><span class="oznaka">Kriteriji po poljima</span><h1>Kriteriji za izbor na znanstveno-nastavno radno mjesto</h1><p class="uvod">Za svako polje s unesenim pravilima stranica ispisuje što propis traži za svako radno mjesto, kako se boduju radovi i koji rokovi vrijede. Izvori su ' + e(prvo.izvori.zakon) + " i " + e(prvo.izvori.kriteriji) + ". Stanje propisa " + M.hrDatum(prvo.stanje_propisa) + "</p></header>\n" +
    odjeljak("unesena", "Polja s unesenim pravilima", "", unesena.length ? '<div class="gumbi">' + unesena.map((x) => '<a class="gumb" href="' + slug(x.naziv) + '.html">' + e(x.sifra + " " + x.naziv) + "</a>").join("") + "</div>" : '<p class="tekst16">Još nijedno.</p>') + "\n" +
    odjeljak("sva", "Sva područja i polja", "Isti model vrijedi za sva područja, a mjera se razlikuje. Polja bez poveznice još nisu unesena. Koje polje trebate, možete javiti na " + '<a href="https://github.com/lusiki/zvanje/issues">stranici za primjedbe</a>.', tablica(["Područje", "Polja", "Što se broji"], redovi, 560)));
}

function stranice() {
  const reg = Registar.izradi(SVA), out = {};
  out[MAPA + "/index.html"] = stranicaPopisa(reg);
  reg.unesena().forEach((z) => { out[MAPA + "/" + slug(z.naziv) + ".html"] = stranicaPolja(z, reg); });
  return out;
}

if (require.main === module) {
  const s = stranice();
  fs.mkdirSync(path.join(KORIJEN, MAPA), { recursive: true });
  Object.keys(s).forEach((ime) => { fs.writeFileSync(path.join(KORIJEN, ime), s[ime], "utf8"); console.log("ispisano " + ime + " (" + s[ime].length + " znakova)"); });
}
module.exports = { stranice, slug, MAPA };
