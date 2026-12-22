/* Izvoz sažetka potvrde autora. Izvornik i cijela potvrda ostaju u prilozima.
   Nema dohvata, izmjene ocjene ni slanja sadržaja na poslužitelj. */
(function (Z) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const M = node ? require("./motor.js") : Z.motor;
  const vrste = {web:"Mrežna stranica", pdf:"PDF s mreže", datoteka:"Priložena datoteka", tekst:"Tekst koji je unio autor"};
  const tekst = x => typeof x === "string" ? x.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uD800-\uDFFF\uFFFE\uFFFF]/gu,"").replace(/\s+/g," ").trim() : "";
  const naziv = x => tekst(x).split(/[\\/]/).pop();
  function skrati(s, n) {
    const niz = Array.from(s);
    return niz.length > n ? niz.slice(0,n).join("").trimEnd()+" […]" : s;
  }
  function adresa(s) {
    if (typeof s !== "string" || !/^https:\/\//i.test(s)) return "";
    try { return (node ? require("./veze.js") : Z.veze).adresa(s); }
    catch { return ""; }
  }

  // Svaki obrazac predaje vlastitu instancu knjižnice docx i pismo dokumenta.
  function odlomci(d, D, font) {
    const out = [], vidjeno = new Set();
    const run = (text, opt={}) => new D.TextRun({text,font,size:21,...opt});
    const p = (children, keepNext=false) => out.push(new D.Paragraph({
      children, keepNext, widowControl:true, spacing:{before:40,after:50,line:270}
    }));
    for (const a of Array.isArray(d.dokazi) ? d.dokazi : []) {
      const z = a?.potvrda;
      if (a?.nepotpuno) continue;
      if (z?.verzija !== 1 || z.potvrdjeno !== true || z.oznaka !== d.oznaka || z.rezim !== d.rezim ||
          !/^[ABC]\d{1,3}[a-z]?$/i.test(z.oznaka) || !["redovni","prijelazni"].includes(z.rezim) ||
          !Object.hasOwn(vrste,z.vrsta)) continue;
      const pdf = naziv(a.naziv), id = a.sha256 || a.prilog || pdf;
      const izvadak = tekst(z.isjecak), razlog = tekst(z.obrazlozenje);
      if (!/\.pdf$/i.test(pdf) || !izvadak || !razlog || vidjeno.has(id)) continue;
      vidjeno.add(id);
      const datum = M.hrDatum(tekst(z.potvrdjeno_u).slice(0,10));
      const izjava = z.potpun === true ? "Autor potvrđuje ispunjenje kriterija." :
        "Autor potvrđuje povezanost dokaza s kriterijem. Ispunjenost ostaje za provjeru.";
      const oznaka = z.oznaka+" ("+z.rezim+" kriteriji)";
      p([run(oznaka+" · ",{bold:true}), run([izjava,datum,pdf].filter(Boolean).join(" · "))],true);
      const url = adresa(z.url);
      const naslov = z.vrsta === "datoteka" ? naziv(z.naslov) : tekst(z.naslov);
      const izvor = [run([vrste[z.vrsta],skrati(naslov || naziv(z.datoteka),130)].filter(Boolean).join(" · "))];
      if (url) izvor.push(run(" · "), new D.ExternalHyperlink({link:url,children:[run(url,{color:"203F61",underline:{}})]}));
      p(izvor,true);
      if (!tekst(d.ostvareno).includes(izvadak)) p([run("„"+skrati(izvadak,320)+"“",{italics:true})]);
      if (izvadak!==razlog && !tekst(d.ostvareno).includes(razlog)) p([run("Obrazloženje autora. ",{bold:true}),run(skrati(razlog,360))]);
    }
    return out;
  }

  if (node) module.exports = {odlomci,adresa};
  else Z.dokazIzvoz = {odlomci,adresa};
})(typeof window !== "undefined" ? window.ZVANJE : null);
