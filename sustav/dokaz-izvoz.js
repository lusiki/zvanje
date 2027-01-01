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

  // Zajedničke oznake za zapis u PDF-u i uz odgovarajući redak u izvješću.
  const uvjeti = {
    nastava:"Nastava", doktorat:"Doktorat znanosti", upisnik:"Upisnik znanstvenika i umjetnika",
    nastupno_predavanje:"Nastupno predavanje", anketa:"Vrednovanje nastave", croris:"Profil CroRIS",
    dodatni_uvjeti:"Dodatni kriteriji ustanove", datum_pokretanja:"Datum pokretanja postupka"
  };
  function oznaka(z) {
    const k=z?.oznaka;
    if (typeof k!=="string") return "";
    if (z.podrucje==="opci") return Object.hasOwn(uvjeti,k) ? uvjeti[k] : "";
    if (z.podrucje==="mentorstvo") return k==="mentorstvo" ? "Obrana rada" : "";
    if (z.podrucje==="horizontalni") return /^H[1-7]$/.test(k) && z.rezim==="redovni" ? k : "";
    if ((z.podrucje??"doprinos")==="doprinos" && /^[ABC]\d{1,3}[a-z]?$/i.test(k)) return k;
    return "";
  }
  function izjava(z) {
    if (z.podrucje==="mentorstvo") return "Autor potvrđuje podatke o obrani rada i svojoj ulozi.";
    if (z.oznaka==="datum_pokretanja") return "Autor potvrđuje datum pokretanja postupka prema priloženom izvoru.";
    const uvjet = z.podrucje==="opci" ? "uvjeta" : "kriterija";
    return z.potpun===true ? "Autor potvrđuje ispunjenje "+uvjet+"." :
      "Autor potvrđuje povezanost dokaza s "+(z.podrucje==="opci" ? "uvjetom." : "kriterijem.")+" Ispunjenost ostaje za provjeru.";
  }

  // Svaki obrazac predaje vlastitu instancu knjižnice docx i pismo dokumenta.
  function odlomci(d, D, font, cilj={}) {
    const out = [], vidjeno = new Set();
    const run = (text, opt={}) => new D.TextRun({text,font,size:21,...opt});
    const p = (children, keepNext=false) => out.push(new D.Paragraph({
      children, keepNext, widowControl:true, spacing:{before:40,after:50,line:270}
    }));
    for (const a of Array.isArray(d.dokazi) ? d.dokazi : []) {
      const z = a?.potvrda;
      if (a?.nepotpuno) continue;
      if (z?.verzija !== 1 || z.potvrdjeno !== true || !oznaka(z) || (z.podrucje??"doprinos")!==(cilj.podrucje??"doprinos") ||
          z.oznaka!==(cilj.oznaka || d.oznaka) || (!cilj.podrucje && z.rezim!==d.rezim) ||
          !["redovni","prijelazni"].includes(z.rezim) ||
          !Object.hasOwn(vrste,z.vrsta)) continue;
      const pdf = naziv(a.naziv), id = a.sha256 || a.prilog || pdf;
      const izvadak = tekst(z.isjecak), razlog = tekst(z.obrazlozenje);
      if (!/\.pdf$/i.test(pdf) || !izvadak || !razlog || vidjeno.has(id)) continue;
      vidjeno.add(id);
      const datum = M.hrDatum(tekst(z.potvrdjeno_u).slice(0,10));
      const nazivUvjeta = oznaka(z)+" ("+z.rezim+" kriteriji)";
      let opis = izjava(z);
      if (cilj.podrucje==="horizontalni" && (!d.ubrojen || d.stanje==="otvoreno"))
        opis+=" Kriterij nije ubrojen.";
      if (cilj.rezim && cilj.rezim!==z.rezim && cilj.podrucje==="opci" && z.oznaka!=="datum_pokretanja")
        opis="Potvrda je dana prema drugim kriterijima. Provjerite primjenjivost.";
      p([run(nazivUvjeta+" · ",{bold:true}), run([opis,datum,pdf].filter(Boolean).join(" · "))],true);
      const url = adresa(z.url);
      const naslov = z.vrsta === "datoteka" ? naziv(z.naslov) : tekst(z.naslov);
      const izvor = [run([vrste[z.vrsta],skrati(naslov || naziv(z.datoteka),130)].filter(Boolean).join(" · "))];
      if (url) izvor.push(run(" · "), new D.ExternalHyperlink({link:url,children:[run(url,{color:"203F61",underline:{}})]}));
      p(izvor,true);
      const prikazano=cilj.podrucje ? tekst(cilj.prikazano) : tekst(d.ostvareno);
      if (!prikazano.includes(izvadak)) p([run("„"+skrati(izvadak,320)+"“",{italics:true})]);
      if (izvadak!==razlog && !prikazano.includes(razlog)) {
        const navod=cilj.podrucje ? z.obrazlozenje.split(/\r?\n/).map(tekst).filter(Boolean).join(" / ") : razlog;
        p([run(cilj.podrucje?"Potvrđeni podaci. ":"Obrazloženje autora. ",{bold:true}),run(skrati(navod,360))]);
      }
    }
    return out;
  }

  function opci(ou,put,D,font) {
    const polja={nastupno_predavanje:"nastupno",dodatni_uvjeti:"dodatni"};
    return Object.keys(uvjeti).flatMap(k=>{
      const d=ou[k], u=put?.uvjet(polja[k] || k);
      if (!d || (put && !u && k!=="nastava" && k!=="datum_pokretanja")) return [];
      return odlomci(d,D,font,{podrucje:"opci",oznaka:k,rezim:put?.rezim,prikazano:u?.ostvareno});
    });
  }
  function horizontalni(redovi,put,D,font) {
    if (put && !put.uvjet("horizontalni")) return [];
    return (redovi || []).filter(Boolean).flatMap(d=>odlomci(d,D,font,
      {podrucje:"horizontalni",prikazano:put && d.ubrojen ? d.ostvareno : ""}));
  }
  function mentorstva(redovi,D,font) {
    return (redovi || []).filter(Boolean).flatMap(d=>odlomci(d,D,font,{podrucje:"mentorstvo",oznaka:"mentorstvo"}));
  }
  function formulacije(predmet,put,D,font,mapa) {
    const retci=(node?require("./formulacije.js"):Z.formulacije).zaIzvoz(predmet,put?.rezim);
    if(!retci.length) return [];
    const U=node?require("./uputnice.js"):Z.uputnice;
    mapa=mapa||U.kazalo(predmet);
    const red=(text,bold,keepNext)=>new D.Paragraph({
      keepNext,widowControl:true,spacing:{before:bold?140:40,after:60,line:270},
      children:!bold && U.ima(text)?U.word(D,mapa,tekst(text),{font,size:22}):[new D.TextRun({text:tekst(text),font,size:22,bold})]
    });
    const odlomci=s=>s.split(/\n+/).filter(t=>t.trim()).map(t=>red(t,false,false));
    return [red("Obrazloženja uz isprave i izvatke",true,true),...retci.flatMap(r=>[
      red(r.izvor,true,true),...odlomci(r.formulacija),...odlomci("Tumačenje · "+r.tumacenje)
    ])];
  }
  const API={odlomci,adresa,oznaka,izjava,opci,horizontalni,mentorstva,formulacije};
  if (node) module.exports = API;
  else Z.dokazIzvoz = API;
})(typeof window !== "undefined" ? window.ZVANJE : null);
