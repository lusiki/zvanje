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
      const [uvod,...courses] = block.split(/[•▪●]/u);
      const nazivStudija=s=>s.match(/(?:^|\s)o\s+((?:sveučilišni|stručni)\s+[^•;]{3,170})$/iu)?.[1]?.trim();
      let subtotal = 0, studij=nazivStudija(uvod);
      for (const item of courses) {
        const m = item.match(/^ *([^•]{1,180}?), *ukupno: *(\d+(?:[.,]\d+)?) radn(?:ih|a|i) sat(?:i|a)?(?= |$)/iu);
        if (!m || !m[1].trim()) return [];
        const radni_sati = number(m[2]);
        subtotal += radni_sati;
        out.push({type:"nastava",row:{ustanova,godina,kolegij:m[1].trim(),norma_sati:null,radni_sati,...(studij?{studij}:{})},
          note:"Potvrda iskazuje radne sate. Norma-sati ostaju prazni."});
        studij=nazivStudija(item.slice(m[0].length))||studij;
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
      out.push({type:"anketa",navod:m[0].trim(),
        row:{ustanova,semestar,kolegij:m[1].trim(),oblik:"",studij:m[2].trim(),ocjena,odgovora:null,odaziv:number(m[6])},
        note:"Odaziv " + m[6] + " %. Broj odgovora nije naveden."});
    }
    return out;
  }

  // U skeniranim tablicama prijelomi redaka određuju pripadnost brojeva kolegiju.
  const academic = /^((?:19|20)\d{2})\.? *\/ *\.?((?:19|20)\d{2})\.?(?: |$)/u;
  const linesOf = text => text.split(/[\r\n\f]+/).map(clean).filter(Boolean);
  const totalHours = s => number(s.replace(/\.(?=\d{3}(?:$|,))/u,""));

  function courseLine(line) {
    // Kratke mrlje u praznoj ćeliji godine prije okomite crte ili ispred same godine.
    return clean(line.replace(/^(?:\p{L}{1,2} ){1,2}\| (?=\p{Lu})/u,"")
      .replace(/^(?:\p{L}{1,2} ){1,2}(?:\| )?(?=(?:19|20)\d{2}\.? *\/)/u,"")
      .replace(/[|[\]\\_]+/gu," "));
  }

  function twoColumns(lines, ustanova) {
    const rows = [];
    let godina = "", norm = 0, work = 0;
    for (let line of lines) {
      const total = line.match(/^ukupno *:? *(\d{1,6}(?:\.\d{3})?(?:[.,]\d{1,2})?) norma[- ]sati *\/ *(\d{1,6}(?:\.\d{3})?(?:[.,]\d{1,2})?) radnih sati\b/iu);
      if (total) {
        if (Math.abs(norm-totalHours(total[1])) > 1e-6 || Math.abs(work-totalHours(total[2])) > 1e-6) return [];
        const titles = new Set(rows.map(r=>r.kolegij));
        return rows.map(row=>{
          // Bez vidljive crte traži se potvrda istog naziva u drugoj godini.
          const title = row.kolegij.replace(/^\p{L}?\p{Ll} (?=\p{Lu})/u,"");
          if (titles.has(title)) row.kolegij = title;
          // Jedno ili dva velika slova ispred naziva mrlja su samo kad se takav naziv javlja jednom,
          // a isti naziv bez njih stoji u drugom retku. Kratica koja se ponavlja ostaje dio naziva.
          const kratko = row.kolegij.replace(/^\p{Lu}{1,2} (?=\p{Lu})/u,"");
          if (kratko !== row.kolegij && titles.has(kratko) && rows.filter(r=>r.kolegij === row.kolegij).length === 1) row.kolegij = kratko;
          return {type:"nastava",row,ocr:true,
            note:"Oba zbroja odgovaraju potvrdi. Provjerite nazive kolegija i pojedinačne sate."};
        });
      }
      const period = line.match(academic);
      if (!period && /^\d{4}/u.test(line)) return [];
      if (period) {
        godina = year(period[1],period[2]);
        if (!godina) return [];
        line = line.slice(period[0].length);
      }
      if (!godina) continue;
      const cells = line.match(/^(.{2,180}?) (\d{1,4}(?:[.,]\d{1,2})?) (\d{1,4}(?:[.,]\d{1,2})?)$/u);
      if (!cells) {
        // Dugi naziv može se nastaviti ispod retka s brojevima.
        if (!period && rows.length && /^\p{Ll}[\p{L} -]{1,90}$/u.test(line)) {
          rows.at(-1).kolegij += " " + line;
          continue;
        }
        return [];
      }
      const kolegij = cells[1].replace(/^[-–—~]+ | [-–—~>]+$/gu,"");
      const norma_sati = number(cells[2]), radni_sati = number(cells[3]);
      if (!/\p{L}{2}/u.test(kolegij) || norma_sati <= 0 || radni_sati <= 0) return [];
      norm += norma_sati;
      work += radni_sati;
      rows.push({ustanova,godina,kolegij,norma_sati,radni_sati});
    }
    return [];
  }

  function workColumn(lines, ustanova) {
    const out = [];
    for (const line of lines) {
      if (/potvrda se izdaje/iu.test(line)) break;
      const period = line.match(academic);
      if (!period) continue;
      const godina = year(period[1],period[2]);
      // Prije naziva su podaci o studiju i brojevi semestara. Zadržava se samo posljednji stupac.
      const cells = line.slice(period[0].length).match(/(?:^| )(?:\d[\d.,]{0,16}|[sS]) (\p{Lu}[\p{L}\d (),./–-]{1,180}) (\d{1,4}(?:[.,]\d{1,2})?)$/u);
      if (!godina || !cells || number(cells[2]) <= 0) continue;
      out.push({type:"nastava",ocr:true,check:false,
        row:{ustanova,godina,kolegij:cells[1],norma_sati:null,radni_sati:number(cells[2])},
        note:"Provjerite svaki redak jer nema kontrolnog zbroja. Potvrda navodi samo radne sate."});
    }
    return out;
  }

  function courseTable(text, name) {
    // Očuvaj položaj redaka dok se traži zaglavlje koje može zauzeti više redaka.
    const raw = linesOf(text).join("\n"), src = raw.replace(/\n/g," ");
    if ((src.match(/P *O *T *V *R *D *A kojom /giu)||[]).length !== 1) return [];
    const identity = src.match(/P *O *T *V *R *D *A kojom (?:se potvr[đd]uje|potvr[đd]ujemo) da je ([^,()]{2,160}?)(?:,? *\(OIB [\d ]+\))? (?:izvodio|izvodila|održao|održala) /iu);
    if (!identity || !samePerson(identity[1].replace(/\bse\. /iu,"sc. "),name)) return [];
    const start = identity.index+identity[0].length;
    const body = src.slice(start);
    const rowsAfter = header => linesOf(raw.slice(start+header[0].length)).map(courseLine).filter(Boolean);
    const issuer = s => s.replace(/^(Fakultet)u /iu,"$1 ").replace(/^((?:Sve|Vele)učilišt)u /iu,"$1e ")
      .replace(/om fakultetu\b/iu,"i fakultet");
    const head = body.match(/^nastavu na (.{2,145}?) u akademskim godinama.{0,105}?norma[- ]sati *\|? *radni sati/iu);
    if (head) return twoColumns(rowsAfter(head),issuer(head[1]));
    const work = body.match(/^.{0,95}?\bna ([^:,]{2,145}?) nastavu\b.{0,110}?studij semestar kolegiji? radni sati/iu);
    return work ? workColumn(rowsAfter(work),issuer(work[1])) : [];
  }

  // Opća ocjena je M iz retka B10, a broj odgovora N iz istog retka.
  // Broj sudionika služi kao gornja granica. Ne prenosi se kao broj odgovora.
  function evaluationTable(text, name) {
    const lines = linesOf(text), out = [];
    const indices = [];
    lines.forEach((s,i)=>{ if (/^Studentsko vrednovanje rada nastavnika na kolegiju$/iu.test(s)) indices.push(i); });
    for (const [k,i] of indices.entries()) {
      const ustanova = lines[i-1];
      if (!ustanova || !/(?:učilište|fakultet|akademija|škola)/iu.test(ustanova)) continue;
      if (!/^Anketni list za procjenu nastavnika/iu.test(lines[i+1]) || !samePerson(lines[i+2],name)) continue;
      const course = lines[i+3]?.match(/^(.{2,180}) [-–—] (\p{L}.{1,70})$/u);
      const period = lines[i+4]?.match(/^(zimski|ljetni) semestar ak\. god(?:ine|\.) (.+)$/iu);
      const years = period?.[2].match(academic);
      const godina = years && year(years[1],years[2]);
      if (!course || !godina) continue;
      const page = lines.slice(i+5,indices[k+1]).join(" ").split(/Tablica 3|Anketni list za procjenu nastavnika/iu)[0];
      const group = page.match(/Nastavna grupa: ([\p{L}\d_-]{1,50})(?= |$)/iu)?.[1];
      const count = page.match(/Broj studenata koji su sudjelovali u anketi: *(\d{1,5})(?= |$)/iu);
      if (!count) continue;
      const table = page.split(/\bM sd D N\b/iu)[1];
      const cells = table?.match(/\b10\. Koju biste op[ćc]u ocjenu dali ovom nastavniku\/nastavnici u cjelini\? ([1-5][.,]?\d\d|[-–—]) (?:[0-9][.,]?\d\d|[-–—]) (?:[1-5]|[-–—]) (\d{1,5})(?= |$)/iu);
      if (!cells && +count[1] !== 0) continue;
      const odgovora = cells ? +cells[2] : 0;
      const missingPoint = !!cells && /^\d{3}$/.test(cells[1]);
      const ocjena = cells && /\d/.test(cells[1]) ? number(cells[1])/(missingPoint ? 100 : 1) : null;
      if (odgovora > +count[1] || (ocjena === null) !== (odgovora === 0) || ocjena > 5) continue;
      const oblik = course[2] + (group ? " (grupa "+group+")" : "");
      // Zaokružena sredina cijelih ocjena može odstupati najviše pola stotinke.
      const impossible = odgovora > 0 && Math.abs(ocjena - Math.round(ocjena*odgovora)/odgovora) > 0.005001;
      let note = odgovora ? "Provjerite opću ocjenu i broj odgovora na pitanje B10." : "Nema odgovora na pitanje B10. Ocjena ostaje prazna.";
      if (missingPoint) note = "Nedostaje decimalni znak u zapisu „"+cells[1]+"“. Provjerite ocjenu B10.";
      if (impossible) note = "Prosječna ocjena B10 ne odgovara broju odgovora. Provjerite oba podatka.";
      out.push({type:"anketa",ocr:true,check:!missingPoint && !impossible,note,navod:cells?.[0]||"",
        row:{ustanova,semestar:lower(period[1])+" "+godina,kolegij:course[1],oblik,studij:"",ocjena,odgovora}});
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
    // Između oznake zahtjeva i izdavatelja može stajati datum zahtjeva.
    const issuer = src.match(/\)(?: od \d{1,2}\. \p{L}+ \d{4}\. godine)?,? ([^(),:;]{2,140}) izdaje sljedeću Potvrdu /iu);
    if (issuer) return slotString === "11" ? teaching(src,name,issuer[1].trim()) : surveys(src,name,issuer[1].trim());
    return slotString === "11" ? courseTable(text,name) : evaluationTable(text,name);
  }

  Z.tablice = {procitaj};
})(window.ZVANJE);
