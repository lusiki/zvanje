/*
  OBJAŠNJENJE · stranice s kriterijima odgovaraju pravilima
  ----------------------------------------------------------------------------
  Stranice u mapi kriteriji ispisuje alat alati/objasnjenje.js iz datoteke pravila. Ovdje se provjerava da su
  stranice na disku iste kao one koje alat daje sada. Ako su se pravila promijenila, a stranice nisu ispisane
  iznova, provjera pada i kaže koju naredbu treba pokrenuti.
*/
const fs = require("fs"), path = require("path");
const T = require("./pomocno.js");
const { M, provjera, ocekuj, KORIJEN } = T;
const Alat = require(path.join(KORIJEN, "alati/objasnjenje.js"));
const Registar = require(path.join(KORIJEN, "sustav/registar.js"));
const reg = Registar.izradi(require(path.join(KORIJEN, "pravila/popis.js")));
const stranice = Alat.stranice();
const tekstIz = (html) => html.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const hr = (x) => String(Math.round(x * 1000) / 1000).replace(".", ",");

Object.keys(stranice).forEach((ime) => provjera("stranica " + ime + " na disku jednaka je onoj koju alat daje sada", () => {
  const p = path.join(KORIJEN, ime);
  ocekuj(fs.existsSync(p), "datoteke nema. Pokrenite: node alati/objasnjenje.js");
  ocekuj(fs.readFileSync(p, "utf8") === stranice[ime], "stranica je zastarjela. Pokrenite: node alati/objasnjenje.js");
}));
provjera("u mapi nema stranica koje alat ne ispisuje", () => {
  const naDisku = fs.readdirSync(path.join(KORIJEN, Alat.MAPA)).map((f) => Alat.MAPA + "/" + f).sort();
  ocekuj(naDisku.join() === Object.keys(stranice).sort().join(), "na disku: " + naDisku.join() + ", alat: " + Object.keys(stranice).sort().join());
});
provjera("svako uneseno polje ima svoju stranicu, na adresi koju aplikacija očekuje", () => {
  reg.unesena().forEach((z) => ocekuj(!!stranice[Alat.MAPA + "/" + M.normNaziv(z.naziv).replace(/\s+/g, "-") + ".html"], "polje " + z.naziv));
  ocekuj(Object.keys(stranice).length === reg.unesena().length + 1, "broj stranica");
});
Object.keys(stranice).forEach((ime) => provjera("stranica " + ime + " je čitljiva i samostalna", () => {
  const html = stranice[ime], tekst = tekstIz(html);
  ocekuj(/^<!doctype html>\n<html lang="hr">/.test(html) && /<\/html>\n$/.test(html), "okvir stranice");
  const smece = tekst.match(/\b(undefined|NaN|Infinity)\b|\[object Object\]|\bnull\b/g);
  ocekuj(!smece, "u tekstu stranice: " + (smece || []).slice(0, 3).join(", "));
  ocekuj(html.indexOf("<script") < 0, "stranica ne smije nositi skripte");
  // Vanjske poveznice smiju se otvoriti samo odabirom čitatelja.
  const izvori = [...html.matchAll(/<a href="(https:\/\/narodne-novine\.nn\.hr\/[^"]+)" target="_blank" rel="noopener noreferrer">/g)];
  const putanje = izvori.map(x => x[1].split("/").pop());
  const obvezno = ["2022_10_119_1834.html","2026_09_110_1308.html","2026_04_42_506.html","2024_01_3_70.html","2024_07_82_1407.html","2024_01_3_69.html"];
  ocekuj(obvezno.every(akt => putanje.includes(akt)), "nedostaje izvor ili izmjena propisa");
  ocekuj([42,43,56,59,60].every(str => putanje.includes("pdf#page="+str)), "nedostaju prijelazne odredbe ili prilozi");
  const bezVeza=html.replace(/<a href="https:\/\/(?:narodne-novine\.nn\.hr\/[^"]+" target="_blank" rel="noopener noreferrer"|github\.com\/lusiki\/zvanje\/issues")/g, "");
  ocekuj(!/(?:src|href)="https?:\/\//.test(bezVeza), "stranica ne smije učitavati ništa s drugog poslužitelja");
  (html.match(/(?:src|href)="(\.\.\/[^"#]+|[a-z0-9-]+\.html)"/g) || []).forEach((v) => { const cilj = v.replace(/^.*="/, "").replace(/"$/, ""); ocekuj(fs.existsSync(path.join(KORIJEN, Alat.MAPA, cilj)), "veza na " + cilj + " ne vodi nikamo"); });
  ocekuj(html.indexOf('href="../index.html"') > 0, "stranica mora voditi u aplikaciju");
}));
reg.unesena().forEach((z) => provjera("stranica polja " + z.naziv + " nosi brojeve iz pravila", () => {
  const pr = z.pravila, tekst = tekstIz(stranice[Alat.MAPA + "/" + Alat.slug(z.naziv) + ".html"]);
  const G = ["a1", "a2", "a3"], tri = (o) => G.map((g) => hr(o[g])).join(" / "), zbroj = (o) => hr(G.reduce((s, g) => s + o[g], 0));
  [1, 2, 3, 4].forEach((L) => {
    const r = pr.rezimi.redovni.izbor[L], t = pr.rezimi.prijelazni.izbor[L];
    ocekuj(tekst.indexOf(zbroj(r.kumulativno) + " (" + tri(r.kumulativno) + ")") >= 0, "redovni kumulativni prag razine " + L);
    if (r.nakon) ocekuj(tekst.indexOf(zbroj(r.nakon) + " (" + tri(r.nakon) + ")") >= 0, "redovni prag nakon izbora razine " + L);
    ocekuj(tekst.indexOf(zbroj(t.nakon) + " (" + tri(t.nakon) + ")") >= 0, "prijelazni prag razine " + L);
  });
  [1, 2, 3].forEach((L) => { const r = pr.rezimi.redovni.reizbor[L]; ocekuj(tekst.indexOf(zbroj(r.kumulativno) + " (" + tri(r.kumulativno) + ")") >= 0 && tekst.indexOf(zbroj(r.nakon) + " (" + tri(r.nakon) + ")") >= 0, "reizbor razine " + L); });
  ["redovni", "prijelazni"].forEach((rezim) => ["A", "B", "C"].forEach((s) => pr.rezimi[rezim].doprinosi.popis[s].forEach((k) => ocekuj(tekst.indexOf(k.oznaka + " " + k.naziv) >= 0, rezim + " kriterij " + k.oznaka))));
  ocekuj(tekst.indexOf(M.hrDatum(pr.prijelazno_do)) >= 0 && tekst.indexOf(M.hrDatum(pr.stanje_propisa)) >= 0, "datumi");
  ocekuj(!/Tko je provjerio|Stranica je ispisana iz datoteke pravila|href="#provjera"/.test(tekst), "bez podataka o izradi stranice");
}));

process.exitCode = T.sazetak("Objašnjenje") ? 0 : 1;
