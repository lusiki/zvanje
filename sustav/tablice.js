/* Prijedlozi za tri tablice radnog lista. Čitanje ne mijenja predmet ni ocjenu uvjeta. */
(function (Z) {
  "use strict";
  const clean = s => s.normalize("NFC").replace(/\s+/g," ").trim();
  const lower = s => s.toLocaleLowerCase("hr");
  const number = s => Number(s.replace(",","."));
  const year = (a,b) => +b === +a + 1 ? a + "./" + b + "." : "";

  // Ime mora odgovarati nositelju potvrde, čak i kad su u tekstu navedeni drugi autori.
  function samePerson(raw, name) {
    if (!raw) return false;
    const person = raw.replace(/^(?:(?:izv|prof|doc|dr|sc|art|mr|mag)\.[ /]+)+/iu,"");
    return lower(person.trim()) === name;
  }

  function citations(text, name) {
    const header = /Potvrda o zastupljenosti i citiranosti radova\s/iu.exec(text);
    if (!header) return [];
    const body = text.slice(header.index);
    const person = body.slice(0,600).match(/(?:Ime i prezime: *|znanstvenika\/ce )([^,:]{2,160}?) (?:Ustanova|Institucija):/iu);
    if (!samePerson(person?.[1],name)) return [];
    const section = body.match(/ Citiranost radova:? (.{1,800})/iu)?.[1];
    if (!section) return [];
    const date = text.slice(0,header.index).match(/\b\d{1,2}\. *\d{1,2}\. *\d{4}\./u)?.[0];
    const out = [];
    function add(baza, count, h, note) {
      if (+h > +count) return;
      out.push({type:"citiranost",row:{baza,citati:count,h_indeks:+h},
        note:(date ? "Potvrda od " + date + " " : "") + note});
    }
    const table = /^Broj citata H[-–]indeks Broj citata bez samocitata H[-–]indeks bez samocitata /iu;
    if (table.test(section)) {
      // U ovoj tablici samo se prva dva stupca odnose na sve citate.
      const cells = /(Web of Science Core Collection|Scopus|Google Scholar) (\d{1,9}) (\d{1,5}) (?:\d{1,9}|podatak nedostupan|-) (?:\d{1,5}|podatak nedostupan|-)(?= |$)/giu;
      for (const m of section.replace(table,"").matchAll(cells)) {
        add(m[1],m[2],m[3],"Ukupni broj citata i h-indeks iz prva dva stupca.");
      }
    } else {
      const blocks = /(Web of Science®? \(Core Collection, Citation Report\)|Scopus(?: \(View citation overview\))?|Google Scholar): *Broj citata: *(\d{1,9}), *h[-–]inde(?:x|ks): *(\d{1,5})(?= |$)/giu;
      for (const m of section.matchAll(blocks)) {
        const baza = /^Web /i.test(m[1]) ? "Web of Science Core Collection" : m[1].split(" (")[0];
        add(baza,m[2],m[3],"Broj citata i h-indeks prema potvrdi knjižnice.");
      }
    }
    return out;
  }

  function teaching(text, name, ustanova) {
    const identity = text.match(/Potvrdu da je ([^,]{2,160}),/iu);
    if (!samePerson(identity?.[1],name)) return [];
    const total = text.match(/u izvođenju nastave u trajanju od sveukupno (\d+(?:[.,]\d+)?) radn(?:ih|a|i) sat(?:i|a)? iz sljedećih kolegija/iu);
    if (!total) return [];
    const body = text.slice(total.index).split(/Potvrda se izdaje/iu)[0];
    const years = [...body.matchAll(/u akademskoj godini (\d{4})\.? *\/ *(\d{4})\.? \(ukupno (\d+(?:[.,]\d+)?) radn(?:ih|a|i) sat(?:i|a)?\)/giu)];
    const out = [];
    let sum = 0;
    for (const [i,head] of years.entries()) {
      const godina = year(head[1],head[2]);
      if (!godina) return [];
      const block = body.slice(head.index,years[i+1]?.index);
      const courses = block.split("•").slice(1);
      let subtotal = 0;
      for (const item of courses) {
        const m = item.match(/^ *([^•]{1,180}?), *ukupno: *(\d+(?:[.,]\d+)?) radn(?:ih|a|i) sat(?:i|a)?(?= |$)/iu);
        if (!m || !m[1].trim()) return [];
        const radni_sati = number(m[2]);
        subtotal += radni_sati;
        out.push({type:"nastava",row:{ustanova,godina,kolegij:m[1].trim(),norma_sati:null,radni_sati},
          note:"Potvrda iskazuje radne sate. Norma-sati ostaju prazni."});
      }
      // Nepotpun prijepis ne smije izgledati kao cjelovita satnica.
      if (!Number.isFinite(subtotal) || Math.abs(subtotal-number(head[3])) > 1e-6) return [];
      sum += subtotal;
    }
    return Math.abs(sum-number(total[1])) <= 1e-6 ? out : [];
  }

  function surveys(text, name, ustanova) {
    const identity = text.match(/Potvrdu o institucijskom istraživanju kvalitete nastavnog rada ([^,]{2,160}),/iu);
    if (!samePerson(identity?.[1],name)) return [];
    const body = text.slice(identity.index).split(/Potvrda se izdaje/iu)[0];
    const out = [];
    const rows = / \d{1,3}\. ([^,]{1,160}), (sveučilišni [^()]{1,160}) \((zimski|ljetni) semestar ak\. god\. (\d{4})\.? *\/ *(\d{4})\.?\)\. Anketu je ispunilo (\d{1,3}(?:[.,]\d+)?) *% studenata, prosječna ocjena nastavnika je (\d(?:[.,]\d+)?) *\.(?= |$)/giu;
    for (const m of body.matchAll(rows)) {
      const godina = year(m[4],m[5]), ocjena = number(m[7]);
      if (!godina || number(m[6]) > 100 || ocjena < 1 || ocjena > 5) continue;
      const semestar = lower(m[3]) + " " + godina;
      out.push({type:"anketa",
        row:{ustanova,semestar,kolegij:m[1].trim(),oblik:"",studij:m[2].trim(),ocjena,odgovora:null},
        note:"Odaziv " + m[6] + " %. Broj odgovora nije naveden."});
    }
    return out;
  }

  function procitaj(text, fullName, slotString) {
    if (typeof text !== "string" || typeof fullName !== "string") return [];
    const name = lower(clean(fullName));
    if (!name.includes(" ") || name === "ime i prezime") return [];
    const src = clean(text);
    if (slotString === "8") return citations(src,name);
    if (slotString !== "11" && slotString !== "12") return [];
    const issuer = src.match(/\),? ([^(),:;]{2,140}) izdaje sljedeću Potvrdu /iu);
    if (!issuer) return [];
    return slotString === "11" ? teaching(src,name,issuer[1].trim()) : surveys(src,name,issuer[1].trim());
  }

  Z.tablice = {procitaj};
})(window.ZVANJE);
