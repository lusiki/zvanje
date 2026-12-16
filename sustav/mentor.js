/* Lokalni uvoz jedne obrane iz zapisa MODS, samostalnog ili unutar OAI-PMH. */
(function (Z) {
  "use strict";
  const ns = "http://www.loc.gov/mods/v3";
  const fail = error => ({row:null, error});
  const clean = s => String(s || "").normalize("NFC").replace(/\s+/g," ").trim();
  const key = s => clean(s).toLocaleLowerCase("hr");
  const val = el => clean(el?.textContent);
  const children = (el, name) => Array.from(el?.children || []).filter(x => x.namespaceURI === ns && x.localName === name);
  const hr = n => /^(hr|hrv)$/i.test(n.getAttribute("lang"));
  function nameOf(person) {
    const parts = children(person,"namePart");
    const given = parts.filter(p => p.getAttribute("type") === "given").map(val).join(" ");
    const family = parts.filter(p => p.getAttribute("type") === "family").map(val).join(" ");
    if (given && family) return clean(given + " " + family);
    if (parts.length === 1 && !parts[0].hasAttribute("type")) {
      return val(parts[0]).split(/\s*,\s*/).reverse().join(" ");
    }
    return "";
  }
  function roles(person) {
    return children(person,"role").flatMap(r => children(r,"roleTerm")).map(n => key(val(n)));
  }
  function thesisType(s) {
    if (/^završni rad\b|^undergraduate thesis$|^bachelor'?s? thesis$/.test(s)) return "završni rad";
    if (/^diplomski rad\b|^master'?s? thesis$/.test(s)) return "diplomski rad";
    if (/^(?:završni )?specijalistički rad\b|^specialist thesis$/.test(s)) return "specijalistički rad";
    if (/^doktorski rad\b|^doktorska disertacija\b|^doctoral (?:thesis|dissertation)$/.test(s)) return "doktorski rad";
    return "";
  }
  function procitaj(text, fullName) {
    const candidate = key(fullName);
    if (!candidate) return fail("Prije uvoza mentorstva upišite ime i prezime pristupnika.");
    if (typeof text !== "string" || !text.trim() || text.length > 1024*1024 || /<!\s*(?:DOCTYPE|ENTITY)\b/i.test(text)) {
      return fail("Odaberite jedan XML zapis MODS do 1 MB bez deklaracije DTD ili entiteta.");
    }
    let doc;
    try {
      // Upute za stil prikaza repozitorija nisu podaci o obrani.
      const source = text.trim().replace(/<\?xml-stylesheet\b[\s\S]*?\?>/gi,"");
      doc = new DOMParser().parseFromString(source,"application/xml");
    } catch (e) { return fail("XML zapis nije moguće pročitati."); }
    if (doc.doctype || doc.getElementsByTagNameNS("*","parsererror").length) return fail("XML zapis nije ispravan.");
    const records = Array.from(doc.getElementsByTagNameNS(ns,"mods")).filter(m => !m.hasAttribute("ID") || !/^FILE\d+$/i.test(m.getAttribute("ID")));
    if (records.length !== 1) return fail("Odaberite XML s jednim bibliografskim zapisom MODS za obranjeni rad.");
    const m = records[0];
    const people = children(m,"name").filter(x => x.getAttribute("type") === "personal");
    const authors = people.filter(x => roles(x).some(r => ["author","autor","aut"].includes(r)));
    const student = authors.length === 1 ? nameOf(authors[0]) : "";
    if (!student) return fail("Provjerite autora rada u izvornom zapisu.");
    // Oznaka „thesis advisor” zajednička je mentoru i komentoru. Ulogu potvrđuje zaseban naziv.
    const found = new Set();
    people.filter(p => key(nameOf(p)) === candidate).forEach(p => {
      for (const role of roles(p)) {
        if (role === "mentor") found.add("mentor");
        if (/^(komentor|sumentor|komentor\s*\/\s*sumentor|co-supervisor|co-advisor)$/.test(role)) found.add("komentor");
      }
    });
    if (found.size !== 1) return fail("Provjerite ime pristupnika i njegovu ulogu. Zapis mora jasno razlikovati mentora od komentora.");
    const uloga = Array.from(found)[0];
    const dates = children(m,"originInfo").flatMap(x => children(x,"dateOther")).filter(x => x.getAttribute("type") === "defended").map(val);
    const datum = dates[0];
    if (dates.length !== 1 || !/^\d{4}-\d\d-\d\d$/.test(datum) || !Number.isFinite(Date.parse(datum)) || new Date(datum).toISOString().slice(0,10) !== datum) {
      return fail("Provjerite datum obrane u zapisu MODS. Potreban je točan dan, mjesec i godina.");
    }
    const titles = children(m,"titleInfo").filter(t => !t.getAttribute("type") || t.getAttribute("usage") === "primary");
    const main = titles.find(t => t.getAttribute("usage") === "primary") || titles.find(hr) || titles[0];
    const naslov = [val(children(main,"title")[0]),val(children(main,"subTitle")[0])].filter(Boolean).join(": ");
    const types = new Set(children(m,"genre").map(x => thesisType(key(val(x)))).filter(Boolean));
    if (!naslov || types.size !== 1) return fail("Provjerite naslov i vrstu rada u zapisu MODS.");
    const vrsta = Array.from(types)[0];
    const org = children(m,"name").find(x => x.getAttribute("type") === "corporate" && roles(x).some(r => r === "degree granting institution" || r === "dgg"));
    const parts = children(org,"namePart");
    const ustanova = (parts.some(hr) ? parts.filter(hr) : parts).map(val).filter(Boolean).reduce((a,b) => !a || b.startsWith(a) ? b : a + ", " + b,"");
    if (!ustanova) return fail("Provjerite ustanovu koja je dodijelila akademski naziv.");
    return {row:{student,naslov,datum,ustanova,uloga,vrsta,dodan_u_aplikaciji:true},error:null};
  }
  Z.mentor = {procitaj};
})(window.ZVANJE);
