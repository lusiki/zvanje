/* Uvoz iz odluke ili izvješća. Prijedlozi žive samo u otvorenom obrascu.
   Prepoznati iznosi ne ulaze u obračun bez zasebne potvrde prijenosa. */
(function(root) {
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const Z=root.ZVANJE, M=node ? require("./motor.js") : Z.motor;
  const groups=["a1","a2","a3"];
  const clean=v=>String(v??"").replace(/\s+/g," ").trim();
  const norm=v=>clean(v).normalize("NFKD").toLowerCase().replace(/\p{M}/gu,"").replace(/đ/g,"d");
  const key=v=>norm(v).replace(/[^\p{L}\d]/gu,"");
  const doi=v=>(clean(v).match(/\b10\.\d{4,9}\/[^\s|<>"]+/i)?.[0]||"").replace(/[.,;:)\]]+$/,"").toLowerCase();
  const number=v=>/^\d{1,3}(?:[.,]\d{1,6})?$/.test(clean(v)) ? Number(clean(v).replace(",",".")) : null;
  const year=v=>Number(clean(v).match(/\b(?:19|20)\d{2}\b/)?.[0])||null;
  const group=v=>norm(v).match(/\ba[\s_-]?([123])\b/)?.[1];
  const textPoints=n=>String(n).replace(".",",");
  const isMissing=v=>v==null||v==="";
  const entryTitle=r=>r.naslov||r.referenca||r.kratki_naslov;
  const excluded=s=>/\b(?:izostavljen|iskljucen|ne (?:boduje|racuna|priznaje|vrednuje|ubraja)|ni(?:je|su) (?:priznat|bodovan|vrednovan|ubrojen|se))/.test(norm(s));
  function matches(rad,radovi) {
    const title=key(entryTitle(rad)), id=doi(rad.doi||rad.referenca||rad.naslov);
    const same=[], byTitle=[];
    for(const r of radovi||[]) {
      const other=doi(r.doi||r.referenca||r.naslov);
      if(id && other) {
        if(id===other) same.push(r);
      } else if(title && title===key(entryTitle(r)) &&
          (!rad.godina || !r.godina || +rad.godina===+r.godina)) byTitle.push(r);
    }
    return same.length?same:byTitle;
  }
  function podudaranje(rad,radovi) {
    const found=matches(rad,radovi);
    return found.length===1 ? found[0]:null;
  }
  // Ručno dopunjen popis mora imati istu zaštitu od dvostrukog zbrajanja kao uvoz.
  function provjeriPrijenos(raniji,sadasnji) {
    const seen=[], current=sadasnji.filter(r=>r.ubrojen && !r.ranije_bodovan && !M.izvanVrednovanja(r));
    for (const r of raniji) {
      if (!r.ubrojen) continue;
      const dupli=matches(r,seen)[0];
      if(dupli) return "Radovi "+dupli.oznaka+" i "+r.oznaka+" podudaraju se. Provjerite popis i izostavite ponovljeni unos.";
      const nov=matches(r,current)[0];
      if(nov) return "Raniji rad "+r.oznaka+" odgovara radu "+nov.oznaka+" označenom za novi zbroj. Provjerite oba zapisa i ubrojite rad samo jednom.";
      seen.push(r);
    }
    return "";
  }
  function detectDate(line) {
    const m=norm(line).match(/(?:datum (?:posljednjeg |prethodnog )?izbora(?: na (?:radno )?mjesto)?|izabran(?:a)?(?: je)?(?: na (?:radno )?mjesto [^.;\d]{2,55})?|odluka o izboru(?: na radno mjesto)?(?: od)?)(?: dana)?\s*[:–-]?\s*(?:(\d{1,2})[./]\s*(\d{1,2})[./]\s*(\d{4})|(\d{4}-\d\d-\d\d))\b/);
    if(!m) return null;
    const value=m[4]||m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
    return M.jeDatum(value)?value:null;
  }
  function totals(line) {
    const n=norm(line);
    if(!/\b(?:ukupno|priznati bodovi|zbroj bodova|bodovi po skupinama)\b/.test(n) ||
      /potreb|minim|prag|primjer|izostav|ne prizn/.test(n)) return null;
    const result={};
    for(const g of groups) {
      const match=[...n.matchAll(new RegExp("\\b"+g+"\\s*[:=–-]?\\s*(\\d{1,3}(?:[.,]\\d{1,6})?)(?=\\s|[,.;)]|$)","g"))];
      if(match.length!==1) return null;
      result[g]=number(match[0][1]);
    }
    return result;
  }

  // Prepoznaj zaglavlja i redoslijed stupaca, uključujući priloge aplikacije.
  function header(cells) {
    const labels=cells.map(norm);
    const pos={
      naslov:labels.findIndex(v=>/^(?:naslov|naziv (?:znanstvenog )?rada|rad i godina|referen[ca]|bibliografski|publikacija i godina)/.test(v)),
      skupina:labels.findIndex(v=>/^(skupin|kategorij|grup|razred)/.test(v)),
      bodovi:labels.findIndex(v=>/^(?:(?:priznat|dodijeljen|ostvaren|uvazen)(?:o(?: bodova)?|i bodovi)|bodovi nakon\b.*)[.:]?$/.test(v)),
      autori:labels.findIndex(v=>/^autor/.test(v)),
      godina:labels.findIndex(v=>/^godin/.test(v)),
      izvor:labels.findIndex(v=>/^(?:casopis|izvor|publikacija)$/.test(v)),
      doi:labels.findIndex(v=>/^doi\b/.test(v))
    };
    if(pos.bodovi===-1) pos.bodovi=labels.findIndex(v=>/^(?:broj )?bod(?:ova|ovi|ovanje)/.test(v));
    return pos.naslov>=0 && pos.skupina>=0 ? pos:null;
  }
  function titleOf(s) {
    const title=clean(s).replace(/^(?:(?:[A-Z]{0,2}\d{1,3})[.)]?\s*[·:|–-]?\s+)?(?:(?:naziv|naslov)(?: rada)?\s*[:–-]\s*|rad\s+pod naslovom\s+)?/i,"")
      .replace(/(?:[·,.;:|–—-]\s*)+$/,"");
    const quote=title.match(/[„“"«]([^“”"»]{3,430})[“”"»]/);
    return clean(quote?quote[1]:title
      .replace(/(?:,\s*|\s*\()(?:19|20)\d{2}\)?\.?\s*$/,"")
      .replace(/(?:[·,.;:|–—-]\s*)+$/,""));
  }
  // Broj stranice u sadržaju i broj bodova iz obrazloženja nisu bodovi rada.
  function nijeRad(line) {
    const t=norm(line).replace(/^(?:[a-z][.)]|\d+(?:\.\d+)*[.)]?)\s+/,"");
    return /(?:\.\s*){3,}\d+\s*$/.test(t) ||
      /^(?:(?:objavljeni |priznati |ostali )?(?:znanstveni )?radovi|obrazlozenje (?:kategorizacije|vrednovanja|bodovanja)|predlozena (?:kategorija|kategorizacija|skupina|ocjena)|ostali uvjeti|stavak \d+|najvise|najmanje|ukupno|sadrzaj|zbroj)\b/.test(t) ||
      /\b(?:kriterija vrednuje se|vrednuje se kao rad (?:prve|druge|trece) skupine|najvise \d+[,.]\d+ \d+[,.]\d+ bodovi)\b/.test(t) ||
      /^(?:prema |temeljem |sukladno |u skladu s |cl\.|nacionaln|na temelju |iz casopisa ).*(?:kriterij|pravilni|vrednuje se|u zbroj|priznaje se|boduje se)/.test(t);
  }
  function suitable(title) {
    return title.length>=3 && title.length<=500 && /\p{L}/u.test(title) &&
      !/^(?:ukupno|zbroj|broj radova|bodovi|radovi|raspodjela|skupina|kategorija|prag|uvjet|autor|tablica|prilog|datum|potrebno|izvor|oznaka|prijenos|priznato|znanstveni radovi|referenca|bodovanje|karijerni zbroj|najmanje)(?:\s|[.:,]|$)/.test(norm(title));
  }
  function explicit(cells,pos) {
    const raw=cells[pos.naslov], title=titleOf(raw);
    const g=group(cells[pos.skupina]);
    const digits=clean(cells[pos.bodovi]).replace(/\s*bod(?:a|ova|ovi)?\.?$/i,"");
    const pts=digits?number(digits):undefined;
    if(!g||pts===null||!suitable(title)||nijeRad(raw)) return null;
    return {naslov:title,skupina:"a"+g,bodovi:pts,autori:clean(cells[pos.autori]),godina:year(cells[pos.godina]||raw),
      izvor:clean(cells[pos.izvor]),doi:doi(cells[pos.doi]||raw)};
  }
  // U proznom tekstu tražimo i oznaku skupine i iznos uz isti naslov.
  function proposal(input) {
    let line=clean(input).normalize("NFKC");
    if(!line||line.length>900||excluded(line)||nijeRad(line)||/\b(?:minimum|najmanje|po radu|uvjet za|potrebno je)\w*/.test(norm(line))) return null;
    const category=[...line.matchAll(/\b[aA][\s_-]?([123])\b/g)];
    if(category.length!==1) return null;
    const g=category[0], left=line.slice(0,g.index), right=line.slice(g.index+g[0].length);
    const marked=[...line.matchAll(/\b(\d{1,3}(?:[.,]\d{1,6})?)\s*bod(?:a|ova|om|ovi)?\b/gi)];
    if(marked.length>1) return null;
    // Sama brojka iza skupine može biti stranica, svezak ili redni broj.
    // Izvan imenovanog stupca mora imati izričitu oznaku bodova ili priznanja.
    const m=marked[0]||right.match(/^[,\s:;|.()·–—-]*(?:(?:Q[1-4]|knjiga|poglavlje|članak)[,\s:;|.()·–—-]*){0,2}(?:priznato|dodijeljeno|bodovi|broj bodova|bodovano|boduje se|priznati bodovi)[,\s:;|.()·–—-]+(\d{1,3}(?:[.,]\d{1,6})?)\.?$/i);
    if(!m || /[-−]\d/.test(marked.length?line.slice(Math.max(0,m.index-1),m.index+1):right)) return null;
    const prefix=marked[0] && m.index<g.index ? left.slice(0,m.index) : left;
    const title=titleOf(prefix.replace(/\s+(?:(?:je |se )?(?:vrednovan|bodovan|razvrstan|ocijenjen|priznat|svrstan)\w*|(?:priznato|nosi|donosi|boduje se|ostvaruje)|(?:u |iz )?(?:skupin[aui]|kategorij[aui]|grup[aui]|razred|vrsta rada)|pripada|ostvario|iznosi|broj bodova)\b[^|]{0,65}$/i,""));
    if(!suitable(title)) return null;
    return {naslov:title,skupina:"a"+g[1],bodovi:number(m[1]),godina:year(prefix),doi:doi(prefix)};
  }
  // U starijim izvješćima skupina često stoji samo u naslovu popisa.
  // Slovo l ili I kao OCR zamjenu za 1 prihvaćamo samo u takvom naslovu.
  function listHeading(line) {
    const label=norm(line).replace(/^(?:[a-z][.)]|[\d.]+[)]?)\s*/,"").replace(/[:.]+$/,"").trim();
    const m=label.match(/^(?:(?:objavljeni )?(?:znanstveni )?radovi\s+(?:(?:u |iz )?(?:skupin[aei]|kategorij[aei])\s+)?|(?:skupin[aei]|kategorij[aei])\s+)a[\s_-]?([123il])$/);
    return m?"a"+m[1].replace(/[il]/,"1"):null;
  }
  const marker=/^(?:([•●▪◦‣➢*]|[-–—](?=\s))|(?:[A-Z]{0,2}\d{1,3})(?:[.)](?!\d)|(?=\s+\p{L})))\s*/u;
  const citationYear=/\(\s*((?:19|20)\d{2})\.?\s*\)/;
  const quoted=/[„“"«»]([^“”"«»]{3,500})[“”"«»]/;
  const sectionEnd=/^(?:ispunjenost|uvjeti?|zakljucak|prijedlog|ocjena|napomena|pristupni[kc]|rezultati izbora|ukupno|zbroj|datum|nastava|prilog|tablica)\b/;
  const pointsEnd=/(?:^|\s)(\d{1,3}(?:[.,]\d{1,6})?)\s*bod(?:a|ova|ovi)?[.)]*$/i;
  function headingAt(lines,i) {
    const line=clean(lines[i]), after=lines[i+1]||"";
    if(/^a[\s_-]?[123il₁₂₃][:.\s]*$/i.test(after)) {
      const label=line+" "+after, g=listHeading(label);
      if(g)return {label,g,end:i+1};
    }
    const g=listHeading(line);
    if(!g)return null;
    // „Skupina a2” može biti i redak između zasebnog naslova i njegovih bodova.
    if(/^(?:skupina|kategorija)\b/i.test(line) &&
       (after.match(pointsEnd)?.index===0||!marker.test(after)&&!citationYear.test(after)))return null;
    return {label:line,g,end:i};
  }
  function listEntry(lines,start,section) {
    const first=lines[start], mark=first.match(marker);
    const style=mark ? (mark[1]?"bullet":"number") : "citation";
    if(!mark && !citationYear.test(first))return null;
    if(section.style && section.style!==style && !citationYear.test(first))return null;
    let end=start, text=clean(first);
    // Prijelom stranice ili retka može prekinuti i naslov i navod o bodovima.
    while(end+1<lines.length && end-start<14 && text.length<1200) {
      const next=lines[end+1];
      const withYear=citationYear.test(text), nextYear=citationYear.test(next);
      const openQuote=/[„“"«»]/.test(text)&&!quoted.test(text);
      if(sectionEnd.test(norm(next))||headingAt(lines,end+1)||pointsEnd.test(text)||
          nextYear&&withYear||/^[a-z]\)\s+/i.test(next))break;
      if(marker.test(next)&&!/^\d+[.)]$/.test(next)&&next.match(pointsEnd)?.index!==0&&
          !(openQuote&&/^[-–—]/.test(next)))break;
      const continuation=withYear || nextYear || openQuote ||
        !text.slice(mark?.[0].length||0).trim() || /[,:(–-]$/.test(text) ||
        /^(?:[„“"«»]|\d+(?:[.,]\d+)?\s*bod|(?:priznato|bodovi)\s*[:–-])/i.test(next);
      if(!continuation)break;
      text+=" "+clean(next);
      end++;
    }
    if(excluded(text)||text.length>1300)return null;
    const raw=clean(text.slice(mark?.[0].length||0));
    if(sectionEnd.test(norm(raw)))return null;
    const pts=raw.match(pointsEnd);
    const ref=pts?raw.slice(0,pts.index).replace(/(?:[,;:|–—-]\s*)?(?:priznato|bodovi)?[:\s]*$/i,""):raw;
    if(!ref || /\b(?:bod(?:a|ovi|ova)?|minimum|najmanje|potrebno|prag)\b/.test(norm(ref)))return null;
    const date=ref.match(citationYear);
    const citation=date && date.index>0 && date.index+date[0].length<ref.length-2;
    const content=citation?ref.slice(date.index+date[0].length).replace(/^[.:,\s–-]+/,""):ref;
    // OCR često pročita početni „ kao jedan ili dva zareza. Nakon godine
    // ostaje završni navodnik koji odvaja naslov od imena časopisa.
    const quote=content.match(quoted) || (citation && content.match(/^([^„“”"«»]{3,500})[“”"»](?=[.,:\s]|$)/));
    const title=quote?clean(quote[1]):titleOf(content);
    if(!suitable(title)||(!quote&&group(ref)))return null;
    const row={naslov:title,skupina:section.g,godina:date?+date[1]:year(ref),
      doi:doi(ref),navod:section.label+" · "+text};
    if(pts)row.bodovi=number(pts[1]);
    if(citation)row.autori=clean(ref.slice(0,date.index)).replace(/^[+«»]\s+/,"");
    if(quote)row.izvor=clean(content.slice(quote.index+quote[0].length).replace(/^[.:,\s–-]+/,""));
    section.style=style;
    return {row,end};
  }
  // U izvješću naslov može biti dio pune reference, prelomljen u nekoliko redaka
  // ili naveden bez bodova. Spominjanje rada samo po sebi ne dokazuje vrednovanje.
  function usporedi(lines,rows,radovi,grouped) {
    if(!radovi.length) return false;
    const words=s=>norm(s).replace(/[^\p{L}\d]+/gu," ").trim();
    const ends=[];
    let text="";
    for(const line of lines) {
      text+=" "+words(line);
      ends.push(text.length);
    }
    text+=" ";
    const fill=(row,r)=>{
      row.naslov=entryTitle(r);
      row.doi=row.doi||doi(r.doi);
      row.godina=row.godina||r.godina;
      row.autori=row.autori||(Array.isArray(r.autori)?r.autori.join("; "):r.autori);
      row.izvor=row.izvor||r.casopis;
    };
    const paired=new Set();
    // U registru se ponekad pojavljuje engleski posvojni nastavak kojeg
    // nema u izvješću. Osloni se samo na dug naslov i istu godinu bez sukoba DOI-ja.
    const possessive=s=>key(clean(s).replace(/['‘’]s\b/gi,""));
    function bibliographicMatch(row) {
      const exact=matches(row,radovi);
      if(exact.length)return exact.length===1?exact[0]:null;
      if(!grouped||!row.godina||!row.naslov||row.naslov.length<35)return null;
      const title=possessive(row.naslov);
      const similar=radovi.filter(r=>+r.godina===+row.godina&&
        !(row.doi&&doi(r.doi))&&possessive(entryTitle(r))===title);
      return similar.length===1?similar[0]:null;
    }
    const labeled=rows.map(row=>{
      const current=bibliographicMatch(row);
      if(current) {
        fill(row,current);
        paired.add(current);
      }
      return {row,current,quote:" "+words(row.navod)+" "};
    });
    for(const r of radovi) {
      const title=entryTitle(r), keyTitle=words(title), id=doi(r.doi);
      const needle=keyTitle.length>=10 && keyTitle.includes(" ") ? " "+keyTitle+" ":"";
      const byId=id?" "+words(id)+" ":"";
      if(paired.has(r) || !title || (!needle && !byId)) continue;
      // Traži samo jasnu, jedinstvenu podudarnost. Zadrži izvorni tekst uz svaki prijedlog.
      const hit=byId && text.includes(byId) ? byId:needle;
      const index=hit?text.indexOf(hit):-1;
      if(index<0)continue;
      const first=ends.findIndex(n=>n>index), last=ends.findIndex(n=>n>=index+hit.length-1);
      if(first<0 || last<first || last-first>5) continue;
      const excerpt=lines.slice(first,last+1);
      const preceding=lines[first-1]||"";
      if(/^(?:[\d.]+\s+)?(?:(?:znanstveni )?radovi\s+(?:u\s+)?)?(?:skupin[aei]|kategorij[aei])\s+a[123][:.\s]*$/i.test(norm(preceding)))
        excerpt.unshift(preceding);
      for(let i=1;i<=2;i++) {
        const next=lines[last+i]||"";
        if(!/^(?:a[\s_-]?[123]\b|skupina\b|kategorija\b|priznato\b|bodovi\b|\d+(?:[.,]\d+)?\s*bod)/.test(norm(next))) break;
        excerpt.push(next);
      }
      const navod=clean(excerpt.join(" "));
      if(navod.length>1200 || excluded(navod)) continue;
      // Ako je tablični ili prozni redak prepoznao samo završetak naslova,
      // proširi ga cijelom referencom umjesto da se rad ponudi dvaput.
      const ref=" "+words(navod)+" ";
      const taken=labeled.find(x=>ref.includes(x.quote) || x.quote.includes(ref));
      if(taken) {
        if(!taken.current && !(grouped&&quoted.test(taken.row.navod)) &&
            podudaranje({...taken.row,naslov:title},radovi)===r) {
          fill(taken.row,r);
          if(ref.includes(taken.quote))taken.row.navod=navod;
          taken.current=r;
        }
        continue;
      }
      // Ako je pronađen razvrstan popis, sam spomen u životopisu, nastavnim
      // uvjetima ili popisu izlaganja nije dodatni prijedlog za prethodni izbor.
      if(grouped)continue;
      const row={naslov:title,doi:doi(navod),navod};
      if(podudaranje(row,radovi)!==r || hit===byId && row.doi!==id)continue;
      if(rows.length>=150)return true;
      const category=[...norm(navod).matchAll(/\ba[\s_-]?([123])\b/g)];
      const credits=[...norm(navod).matchAll(/\b(\d{1,3}(?:[.,]\d{1,6})?)\s*bod(?:a|om|ova|ovi)?\b/g)];
      if(category.length===1) row.skupina="a"+category[0][1];
      if(credits.length===1 && !/[-−]\d|\b(?:prag|najmanje|minimum)/.test(norm(navod)))row.bodovi=number(credits[0][1]);
      fill(row,r);
      rows.push(row);
    }
    return false;
  }
  function procitaj(text,radovi=[]) {
    const rows=[], dates=new Map(), sums=new Map();
    const lines=String(text).slice(0,600000).replace(/[\u00ad¬]\s*/g,"")
      .split(/[\r\n\f]|(?=[•●▪◦‣➢])/).map(x=>x.trim()).filter(Boolean);
    let pos=null, pending=[], limited=false, section=null, subtotal=null, grouped=false;
    for(let i=0;i<lines.length;i++) {
      const original=lines[i];
      if(rows.length>=150){limited=true;break;}
      if(original.length>1700){pending=[];section=null;continue;}
      const line=clean(original);
      const date=detectDate(line);
      if(date) dates.set(date,{datum:date,navod:line});
      const sum=totals(line);
      if(sum) sums.set(JSON.stringify(sum),{vrijednosti:sum,navod:line});
      const cells=original.split(original.includes("\t") ? /\t/ : original.includes("|") ? /\|/ : /;/).map(clean);
      if(/^(?:skupina|kategorija)\s+(?:priznato|priznati bodovi|priznato bodova)$/i.test(line)) {
        subtotal={values:{},lines:[line]};
        pos=null;pending=[];section=null;
        continue;
      }
      if(subtotal) {
        const m=norm(line).match(/^(a[1-3])\s+(\d{1,3}(?:[.,]\d{1,6})?)$/);
        if(m && !Object.hasOwn(subtotal.values,m[1])) {
          subtotal.values[m[1]]=number(m[2]);
          subtotal.lines.push(line);
          if(subtotal.lines.length===4) {
            sums.set(JSON.stringify(subtotal.values),{vrijednosti:subtotal.values,navod:subtotal.lines.join(" · ")});
            subtotal=null;
          }
          continue;
        }
        subtotal=null;
      }
      const heading=headingAt(lines,i);
      if(heading) {
        section=heading;
        i=heading.end;
        pos=null;pending=[];
        continue;
      }
      const next=cells.length>=2?header(cells):null;
      if(next){pos=next;pending=[];section=null;continue;}
      if(date||sum||/^ukupno\b/i.test(line)){pending=[];section=null;continue;}
      if(excluded(line)||nijeRad(line)){pending=[];section=null;continue;}
      let found=pos && cells.length>=2 && explicit(cells,pos), source=line;
      if(section) {
        const entry=listEntry(lines,i,section);
        if(entry) {
          rows.push(entry.row);
          grouped=true;
          i=entry.end;
          pending=[];
          continue;
        }
        section=null;
      }
      if(!found) {
        const joined=[...pending,line];
        const prefix=/^(?:[aA][\s_-]?[123]\b|(?:skupina|kategorija|vrsta rada|bodovi|priznato)\b|[\d.,]+\s*(?:bod.{0,4})?$)/i.test(line);
        const sizes=prefix?[1,2,3,4]:[1];
        for(const count of sizes) {
          if(count>joined.length) break;
          source=joined.slice(-count).join(" ");
          found=proposal(source);
          if(found) break;
        }
      }
      if(found) {
        rows.push({...found,navod:source});
        pending=[];
      } else {
        pending.push(line);
        if(pending.length>3) pending.shift();
      }
    }
    if(!limited) limited=usporedi(lines,rows,radovi,grouped);
    return {radovi:rows,datum:dates.size===1?[...dates.values()][0]:null,
      zbroj:sums.size===1?[...sums.values()][0]:null,ograniceno:limited,razlicitiDatumi:dates.size>1};
  }

  function alreadyScored(p) {
    return p.raniji_radovi.length>0 || groups.some(g=>!isMissing(p.raniji_bodovi[g])) ||
      !isMissing(p.raniji_bodovi.datum_izbora) || p.raniji_bodovi.stanje==="dokumentirano";
  }
  function problem(entry,po) {
    if(!clean(entry.naslov)) return ["naslov","Upišite naslov rada ili uklonite kvačicu."];
    if(!groups.includes(entry.skupina)) return ["skupina","Provjerite skupinu u izvješću. Odaberite a1, a2 ili a3 ili uklonite kvačicu uz rad."];
    if(clean(entry.bodovi)!=="" && number(entry.bodovi)==null)
      return ["bodovi","Upišite priznate bodove kao broj, primjerice 1,25. Ako nisu navedeni, ostavite polje prazno."];
    const date=M.djelatniIzbor(po);
    if(entry.godina && (!/^(?:19|20)\d{2}$/.test(String(entry.godina)) || date && Number(entry.godina)>Number(date.slice(0,4))))
      return ["godina",date?"Provjerite godinu objave. Rad mora biti objavljen najkasnije u godini izbora ("+date.slice(0,4)+").":"Provjerite godinu objave rada."];
    return null;
  }
  function pripremi(p,unos,danas) {
    if(p.postupak.sadasnje==="nema") throw Error("Za prvi izbor ne uvoze se raniji bodovi. Provjerite sadašnje radno mjesto.");
    const po={...p.postupak}, rb={...p.raniji_bodovi};
    if(unos.datum) {
      if(M.djelatniIzbor(po)) throw Error("Datum izbora već je upisan. Provjerite ga na početku.");
      const check=M.provjeriDatum("datum_posljednjeg_izbora",unos.datum,p,null,danas);
      if(!check.ok) throw Error(check.poruka);
      po.datum_posljednjeg_izbora=unos.datum;
    }
    const previous=p.raniji_radovi.slice(), ids=new Set([...previous,...p.radovi].map(r=>r.oznaka));
    const matched=new Set();
    let next=1;
    for(const entry of unos.radovi) {
      const naslov=clean(entry.naslov), bodovi=number(entry.bodovi);
      const issue=problem(entry,po);
      if(issue) throw Error((naslov?"„"+naslov+"“ · ":"")+issue[1]);
      if(matches(entry,previous).length)
        throw Error("Rad „"+naslov+"“ već je među ranijim radovima. Uklonite kvačicu uz ponovljeni unos.");
      const candidates=matches(entry,p.radovi);
      if(candidates.length>1) throw Error("Više radova ima isti naslov ili DOI. Provjerite godinu i DOI rada „"+naslov+"“.");
      for(const existing of candidates) {
        if(!existing.ranije_bodovan && !unos.potvrdiPodudaranje)
          throw Error("Rad „"+naslov+"“ postoji i na popisu sadašnjih radova. Potvrdite da je već bodovan.");
        matched.add(existing);
      }
      while(ids.has("R"+next)) next++;
      previous.push({
        oznaka:"R"+next++,naslov,godina:Number(entry.godina)||null,skupina:entry.skupina,bodovi,ubrojen:true,
        autori:clean(entry.autori),izvor:clean(entry.izvor),doi:doi(entry.doi),
        iz_izvjesca:{naziv:unos.izvor,navod:entry.navod||""}
      });
    }
    const totalsFromRows=M.bodoviRanijihRadova(previous);
    if(unos.prenesi && !unos.radovi.length) throw Error("Najprije označite sve radove iz kojih želite prenijeti bodove.");
    if(unos.prenesi && !totalsFromRows) throw Error("Nedostaju pojedinačni bodovi. Spremite popis bez prijenosa bodova.");
    const sum=unos.prenesi ? totalsFromRows : unos.zbroj;
    if(sum) {
      if(alreadyScored(p)) throw Error("Raniji podaci već postoje. Uvezite popis bez prijenosa i provjerite zbrojeve.");
      if(!M.djelatniIzbor(po)) throw Error("Prije prijenosa bodova potvrdite datum izbora ili spremite samo popis.");
      if(M.izborZaRadove(po)!==M.djelatniIzbor(po))
        throw Error("Za odvojena razdoblja prvo spremite samo popis. Provjerite za koji su datum priznati bodovi.");
      for(const g of groups) {
        const known=previous.filter(r=>r.ubrojen && r.skupina===g && r.bodovi!=null).reduce((a,r)=>a+r.bodovi,0);
        if(number(sum[g])==null || known>number(sum[g])+1e-8 || totalsFromRows && Math.abs(number(sum[g])-totalsFromRows[g])>1e-8)
          throw Error("Provjerite iznos za "+g+". Zbroj svih odabranih radova mora odgovarati priznatim bodovima.");
        rb[g]=number(sum[g]);
      }
      rb.datum_izbora=M.izborZaRadove(po);
      rb.stanje="za_potvrdu";
      rb.iz_izvjesca={naziv:unos.izvor,navod:unos.prenesi?"Zbroj potvrđenih pojedinačnih radova":unos.navod};
    }
    if(!unos.radovi.length && !unos.datum && !sum)
      throw Error("Označite podatke koje želite preuzeti iz dokumenta.");
    return {postupak:po,raniji_bodovi:rb,raniji_radovi:previous,
      radovi:p.radovi.map(r=>matched.has(r)?{...r,ranije_bodovan:true,ubrojen:false}:r)};
  }

  const e=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const formState=new WeakMap();
  const field=(k,label,value,extra="")=>'<label class="polje"><span>'+label+'</span><input data-ri="'+k+'" '+extra+' value="'+e(value)+'"></label>';
  const checkbox=(k,label)=>'<label class="kvacica"><input type="checkbox" data-ri="'+k+'">'+label+'</label>';
  const button=(k,label,cls="")=>'<button type="button" class="gumb '+cls+'" data-ri="'+k+'">'+label+'</button>';
  const source=s=>s?'<blockquote class="tekst">'+e(s)+'</blockquote>':"";
  const get=(el,key)=>el.querySelector('[data-ri="'+key+'"]');

  function prikaz(p,scored=true,rezim) {
    if(p.postupak.sadasnje==="nema") return "";
    const imported=p.raniji_radovi.filter(r=>r.iz_izvjesca);
    const list=imported.length?'<details id="raniji-navodi"><summary>Izvorni navodi iz izvješća ('+imported.length+')</summary>'+
      '<div class="stupac g12">'+imported.map(r=>'<div class="stupac g8"><span>'+e(r.oznaka+" · "+r.naslov+" · "+r.skupina+" · "+(r.bodovi==null?"bodovi nisu navedeni":(r.procjena_bodova?"procjena ":"")+textPoints(M.zaokruzi(r.bodovi))))+
        '</span><span class="tekst">'+e(r.iz_izvjesca.naziv)+'</span>'+source(r.iz_izvjesca.navod)+'</div>').join("")+'</div></details>':"";
    return '<section class="ri-panel stupac g12" id="ranije-izvjesce" aria-labelledby="ri-title" data-scored="'+scored+'">'+
      '<div class="ri-intro"><div class="stupac g8"><h3 id="ri-title">Ranije izvješće ili odluka</h3>'+
      '<p class="tekst">Učitajte dokument ili sken. Zvanje će usporediti naslove s vašim popisom. '+
      'Vi potvrđujete koji su radovi već vrednovani.</p></div>'+
      '<div class="stupac g8"><label class="gumb ucitaj">Učitaj izvješće<input class="vh" type="file" data-ri="file" accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"></label>'+
      '<span class="sitno">PDF, DOCX, TXT ili slika · do 35 MB</span></div></div>'+
      (scored && rezim ? Z.ranijiBodovi.prikaz(p,rezim):"")+list+
      '<p class="tekst16" data-ri="status" role="status"></p><div data-ri="preview"></div></section>';
  }
  function podudarnost(row,p) {
    const duplicate=podudaranje(row,p.raniji_radovi), found=matches(row,p.radovi);
    if(duplicate)return "Već spremljeno među ranijim radovima · "+duplicate.oznaka;
    if(found.length>1)return "Više mogućih podudaranja. Provjerite godinu i DOI.";
    const r=found[0];
    if(!r)return "";
    const same=key(row.naslov)===key(entryTitle(r));
    const from=r.crosbi?.izvor==="Google Scholar"?"Google Scholar":r.crosbi?.izvor?"Bibliografija":r.crosbi?"CroRIS":"Vaš popis";
    return from+" · "+r.oznaka+(same?"":" · "+entryTitle(r))+(r.godina && +r.godina!==+row.godina?" ("+r.godina+")":"")+
      (M.izvanVrednovanja(r)?" · ostaje izvan sadašnjeg vrednovanja":"");
  }
  function editor(row,i,p) {
    return '<div class="ri-row" data-ri-row="'+i+'">'+
      '<div class="ri-fields"><div class="ri-paper">'+
      '<label class="kvacica"><input type="checkbox" data-ri="select" aria-describedby="ri-title-'+i+'">'+
      '<span><span class="vh">Ranije vrednovan rad </span>'+(i+1)+'.</span></label>'+
      '<label class="polje"><span>Naslov rada</span><textarea data-ri="naslov" id="ri-title-'+i+'" rows="2" maxlength="700">'+e(row.naslov)+'</textarea></label></div>'+
      '<label class="polje"><span>Skupina</span><select data-ri="skupina"><option value="">Odaberite</option>'+
      groups.map(g=>'<option'+(row.skupina===g?" selected":"")+'>'+g+'</option>').join("")+'</select></label>'+
      field("godina","Godina",row.godina,'type="text" inputmode="numeric" maxlength="4"')+
      field("bodovi","Priznati bodovi",row.bodovi==null?"":textPoints(row.bodovi),'type="text" inputmode="decimal" maxlength="10" placeholder="—"')+'</div>'+
      '<p class="greska" data-ri="issue" role="alert"></p>'+
      '<div class="ri-meta"><p class="ri-pair" data-ri="pair">'+e(podudarnost(row,p))+'</p>'+
      '<details><summary>'+(row.navod?'Izvadak i podaci':'Autori, izvor i DOI')+'</summary><div class="stupac g8">'+source(row.navod)+
      field("autori","Autori",row.autori,'type="text"')+field("izvor","Izvor",row.izvor,'type="text"')+
      field("doi","DOI",row.doi,'type="text"')+'</div></details>'+
      '<p data-ri="estimate"></p></div></div>';
  }
  function attachment(file) {
    const limit=Z.datoteke.NAJVECA_DATOTEKA;
    if(file.size>limit) return '<p class="tekst">Datoteka je veća od '+Math.round(limit/1048576)+
      ' MB. Možete spremiti podatke i izvatke, a kao dokaz naknadno priložiti manju datoteku.</p>';
    return '<div class="ri-attachment">'+
      '<label class="kvacica"><input type="checkbox" data-ri="attachment" aria-describedby="ri-attachment-info">'+
      'Priloži i datoteku „'+e(file.name)+'“ kao dokaz</label>'+
      '<p class="tekst" id="ri-attachment-info">Kopija ostaje u ovom pregledniku uz prethodni izbor i ulazi u ZIP arhivu predmeta. '+
      'Bez kvačice spremate samo odabrane podatke i izvatke.</p></div>';
  }
  function preview(p,result,app,file,scored) {
    const state={p,result,file,rezim:scored?app.rezim():null};
    const date=M.djelatniIzbor(p.postupak);
    const div=document.createElement("div");
    div.className="stupac g16";
    div.innerHTML=(result.ograniceno?'<p class="greska">Prikaz je ograničen. Provjerite ostatak izvješća i po potrebi učitajte samo stranice s popisom.</p>':"")+
      (date?(result.datum&&result.datum.datum!==date?'<p class="tekst">U dokumentu se spominje izbor od '+M.hrDatum(result.datum.datum)+
        ' Provjerite odnosi li se na istu odluku. Datum u predmetu ostaje '+M.hrDatum(date)+'</p>':""):
        '<div class="stupac g8">'+(result.razlicitiDatumi?'<p class="tekst">Pronađeno je više datuma izbora. Provjerite koji vrijedi za vaše radno mjesto.</p>':"")+
        '<p class="tekst">Provjerite datum odluke o izboru na radno mjesto. Izvješće povjerenstva može imati drugi datum. Ako odluku još nemate, spremite samo popis.</p>'+
        source(result.datum?.navod)+checkbox("useDate","Preuzmi datum izbora na radno mjesto")+
        field("datum","Datum izbora",M.hrDatum(result.datum?.datum),'type="text" inputmode="numeric" maxlength="24" placeholder="d. m. gggg."')+'</div>')+
      '<div class="stupac g8" data-ri="overview" tabindex="-1">'+
      '<div class="ri-head"><h3>1. Označite već vrednovane radove</h3><span class="tekst" data-ri="counts"></span></div>'+
      '<p class="tekst" data-ri="guidance"></p></div>'+
      '<div data-ri="selection"><div class="ri-actions"><div class="ri-head">'+
      button("all","Označi sve razvrstane","mali")+
      '<div class="gumbi"><span data-ri="selected" role="status"></span>'+button("review","Na potvrdu","mali puni")+'</div></div>'+
      '<div class="ri-columns" aria-hidden="true"><span>Naslov rada</span><span>Skupina</span><span>Godina</span><span>Priznati bodovi</span></div></div>'+
      '<div data-ri="list">'+result.radovi.map((r,i)=>editor(r,i,p)).join("")+'</div></div>'+
      '<div class="gumbi">'+button("add","Dodaj propušteni rad","mali")+'</div>'+
      '<div class="ri-head ri-confirm"><h3 data-ri="summary" tabindex="-1"></h3>'+button("back","Promijeni odabir","mali")+'</div>'+
      '<div data-ri="match" hidden>'+checkbox("confirmMatch","Potvrđujem da su označeni radovi s mog popisa već vrednovani. Izostavi ih iz novog zbroja.")+
      '<details><summary data-ri="matchCount"></summary><ul class="tekst" data-ri="matchNames"></ul></details></div>'+
      (!scored?'<p class="tekst">Za ovo polje možete spremiti popis prethodnih vrednovanja. Kriterije provjerite s povjerenstvom.</p>':
        alreadyScored(p)?'<p class="tekst">Spremate samo popis ranijih radova. Raniji zbroj ostaje isti. Nakon spremanja provjerite iznose po skupinama.</p>':
        result.ograniceno?'<p class="tekst">Pročitan je dio dokumenta. Prije prijenosa bodova dopunite popis radova.</p>':
        result.zbroj?'<div class="stupac g8">'+source(result.zbroj.navod)+
          checkbox("totals","Preuzmi priznate bodove za ovaj izbor u karijerni zbroj")+
          '<div class="ri-grid">'+groups.map(g=>field(g,"Priznato "+g,textPoints(result.zbroj.vrijednosti[g]),'type="text" inputmode="decimal"')).join("")+'</div></div>':
        '<p class="tekst" data-ri="noTransfer" hidden>Popis možete spremiti bez prijenosa bodova. Za karijerni zbroj poslije provjerite procjenu ili upišite priznate bodove po skupinama.</p>'+
        checkbox("transfer","Potvrđujem da su označeni svi priznati radovi iz ovog izbora. Prenesi njihov zbroj u ranije bodove."))+
      (app.prilozi && scored?attachment(file):"")+
      '<p class="greska" role="alert" data-ri="error"></p><div class="gumbi">'+button("save","Spremi označeno","puni")+button("dismiss","Odustani")+'</div>';
    formState.set(div,state);
    refresh(div);
    return div;
  }
  function readRow(div,row) {
    const r={navod:formState.get(div).result.radovi[+row.dataset.riRow]?.navod};
    for(const k of ["naslov","skupina","bodovi","godina","autori","izvor","doi"]) r[k]=get(row,k).value;
    return r;
  }
  function selected(div) {
    return Array.from(div.querySelectorAll("[data-ri-row]")).filter(row=>get(row,"select").checked).map(row=>readRow(div,row));
  }
  function counts(rows) {
    const values=groups.map(g=>[g,rows.filter(r=>r.skupina===g).length]);
    values.push(["bez skupine",rows.filter(r=>!groups.includes(r.skupina)).length]);
    return values.filter(([,n])=>n).map(([g,n])=>g+" ("+n+")").join(", ");
  }
  function eligible(div) {
    const {p}=formState.get(div), seen=p.raniji_radovi.slice(), ready=[];
    for(const row of get(div,"list").children) {
      const r=readRow(div,row);
      if(problem(r,p.postupak) || matches(r,seen).length || matches(r,p.radovi).length>1) continue;
      seen.push(r);
      ready.push(get(row,"select"));
    }
    return ready;
  }
  function saveLabel(div) {
    const points=get(div,"transfer")?.checked || get(div,"totals")?.checked;
    get(div,"save").textContent=points?"Spremi i prenesi bodove":
      div.querySelector('[data-ri="select"]:checked')?"Spremi popis":get(div,"useDate")?.checked?"Spremi datum":"Spremi odabrano";
  }
  function refresh(div) {
    const {p,rezim}=formState.get(div),rows=selected(div);
    const list=Array.from(get(div,"list").children,row=>readRow(div,row));
    if(rezim) list.forEach((r,i)=>{
      const el=get(get(div,"list").children[i],"estimate");
      const d=Z.ranijiBodovi.podaci(r,p);
      const suggestion=Z.ranijiBodovi.procijeni(d,rezim);
      el.textContent=r.bodovi || !r.skupina ? "" : suggestion.bodovi==null?
        "Nema dovoljno podataka za procjenu.":
        "Procjena · "+M.broj(suggestion.bodovi)+(suggestion.procjena_bodova.donja?" (donja vrijednost bez kvartila)":"");
    });
    const ready=eligible(div),all=get(div,"all");
    get(div,"overview").hidden=get(div,"selection").hidden=get(div,"back").hidden=!list.length;
    get(div,"counts").textContent="Radovi · "+list.length+" · "+counts(list);
    get(div,"guidance").textContent="Provjerite naslove i skupine prema izvješću."+
      (list.some(r=>!r.bodovi)?" Ako iznos nije naveden, ostavite bodove prazne."+
        (rezim?" Procjenu možete provjeriti nakon spremanja.":""):"");
    all.disabled=!ready.length && !rows.length;
    all.textContent=rows.length && ready.every(el=>el.checked)?"Ukloni oznake":"Označi sve razvrstane ("+ready.length+")";
    get(div,"selected").textContent="Označeno "+rows.length+" od "+list.length;
    get(div,"review").disabled=!rows.length && !get(div,"totals") && !get(div,"useDate")?.checked;
    const matched=rows.map(entry=>podudaranje(entry,p.radovi)).filter(r=>r&&!r.ranije_bodovan);
    const names=get(div,"matchNames");
    const description=matched.map(r=>r.oznaka+" · "+entryTitle(r)+(M.izvanVrednovanja(r)?" (izvan vrednovanja)":""));
    if(names.children.length!==description.length || description.some((s,i)=>s!==names.children[i].textContent)) {
      get(div,"confirmMatch").checked=false;
      names.innerHTML=description.map(s=>"<li>"+e(s)+"</li>").join("");
    }
    get(div,"matchCount").textContent="Prikaži podudaranja s mojim popisom ("+matched.length+")";
    get(div,"match").hidden=!matched.length;
    const transfer=get(div,"transfer");
    if(transfer) {
      const incomplete=rows.some(r=>!groups.includes(r.skupina)||number(r.bodovi)==null);
      transfer.disabled=incomplete||!rows.length;
      if(transfer.disabled) transfer.checked=false;
      transfer.closest("label").hidden=transfer.disabled;
      get(div,"noTransfer").hidden=!incomplete;
    }
    get(div,"summary").textContent=rows.length?"2. Potvrdite odabir · "+rows.length+" — "+counts(rows):
      list.length?"Još niste označili radove.":"Provjerite odabrane podatke";
    saveLabel(div);
    for(const el of div.querySelectorAll('[aria-invalid="true"]')) el.removeAttribute("aria-invalid");
    for(const el of div.querySelectorAll('[data-ri="issue"]:not(:empty)')) el.textContent="";
    get(div,"error").textContent="";
  }

  const unsavedHistory=p=>Z.razdoblja.izmijenjeno(p);
  // Oba obrasca mijenjaju isti popis. Dok traje uvoz, spriječimo paralelni ručni unos.
  function lockHistory(lock) {
    const form=document.querySelector("[data-rz]");
    if(!form || form.inert===lock) return;
    form.inert=lock;
    if(!lock) { document.querySelector("[data-ri-lock]")?.remove();return; }
    const back=document.createElement("button");
    back.type="button";
    back.className="gumb mali";
    back.dataset.riLock="";
    back.textContent="Dovršite ili zatvorite uvoz prije izmjene datuma i popisa";
    back.onclick=()=>{
      const el=document.querySelector('[data-ri="summary"]') || document.querySelector('[data-ri="status"]');
      el.focus({preventScroll:true});
      el.scrollIntoView({block:"center"});
    };
    form.before(back);
  }
  async function load(panel,file,app,manualOCR=false) {
    const status=get(panel,"status"), area=get(panel,"preview"), p=app.predmet();
    const upload=get(panel,"file");
    if(!file || upload.disabled) return;
    if(unsavedHistory(p)) {
      status.textContent="Najprije spremite promjene datuma i popisa ranijih radova na ovom zaslonu. Zatim ponovno odaberite dokument.";
      upload.value="";
      return;
    }
    const previous=formState.get(area.firstElementChild);
    if(previous && (previous.edited || area.querySelectorAll("[data-ri-row]").length!==previous.result.radovi.length)
      && !window.confirm("Novo čitanje zamijenit će vaše nespremljene izmjene u prijedlozima. Nastaviti?")) {
      upload.value="";
      return;
    }
    upload.disabled=area.inert=true;
    lockHistory(true);
    const valid=()=>panel.isConnected && p===app.predmet();
    let partial=false,scanned=false,cancelled=false;
    const failed=[];
    const cancel=document.createElement("button");
    cancel.type="button";cancel.className="gumb mali";cancel.textContent="Prekini čitanje";
    cancel.onclick=()=>{cancelled=true;cancel.disabled=true;status.textContent="Prekidam čitanje…";};
    status.after(cancel);
    const progress=(s,failedPage)=>{
      if(!valid() || cancelled) throw Error();
      status.textContent=s;
      if(/^Pročitano /.test(s)) partial=true;
      if(/^OCR ·/.test(s)) scanned=true;
      if(failedPage) failed.push(failedPage);
    };
    try {
      if(file.size>35*1024*1024) throw Error("Odaberite datoteku do 35 MB ili izdvojite stranice s vrednovanim radovima.");
      if(!/\.(pdf|docx|txt|jpe?g|png)$/i.test(file.name)) throw Error("Odaberite PDF, DOCX, TXT, PNG ili JPEG.");
      progress("Čitam dokument…");
      const pdf=/\.pdf$/i.test(file.name),image=/\.(png|jpe?g)$/i.test(file.name);
      let text=pdf || image ?
        await Z.ocr.read(file,file.name,{maxPages:160,report:true,retryImages:manualOCR,progress}) :
        await Z.citanje.extract(file,file.name,{report:true});
      if(!valid()) return;
      if(cancelled || !text.trim()) throw Error();
      if(manualOCR && previous?.text===text && !failed.length) {
        status.textContent="Tekst je ostao isti. Zadržani su svi prijedlozi i vaše izmjene.";
        return;
      }
      let result=procitaj(text,p.radovi), autoOCR=false;
      // Tekstni sloj skena zna biti nečitljiv. Kad iz njega ne izađe nijedan rad,
      // jednom se sam pokušava OCR stranica sa slikama. Tekst se zamjenjuje samo ako OCR nađe radove.
      if(pdf && !manualOCR && !result.radovi.length) {
        progress("U tekstu nema prepoznatih radova. Pokušavam OCR stranica sa slikama…");
        const drugi=await Z.ocr.read(file,file.name,{maxPages:160,report:true,retryImages:true,progress});
        if(!valid()) return;
        if(cancelled) throw Error();
        const nalaz=drugi.trim() && drugi!==text?procitaj(drugi,p.radovi):null;
        if(nalaz?.radovi.length) { text=drugi; result=nalaz; autoOCR=true; }
      }
      if(partial || failed.length || text.length>=(image?80000:600000) || /\.txt$/i.test(file.name)&&file.size>2400000) result.ograniceno=true;
      const matches=result.radovi.filter(r=>podudaranje(r,p.radovi)).length;
      const div=preview(p,result,app,file,panel.dataset.scored==="true"),state=formState.get(div);
      state.text=text;
      div.addEventListener("input",()=>{state.edited=true;},{once:true});
      div.insertAdjacentHTML("beforeend",'<div class="gumbi ri-tools">'+button("txt","Preuzmi tekst (.txt)","mali")+
        (pdf && !manualOCR && !autoOCR?button("scan","Ponovi OCR na stranicama sa slikama","mali"):"")+'</div>');
      area.replaceChildren(div);
      status.textContent="Pročitano u pregledniku · "+file.name+". "+
        (result.radovi.length ? "Podudaranja s vašim popisom · "+matches+". " :
        "Nema prepoznatih radova. Rad možete dodati ručno. ")+
        (autoOCR?"Tekstni sloj nije bio čitljiv, pa su stranice pročitane OCR-om. ":"")+
        (scanned?"Provjerite tekst prepoznat OCR-om. ":"")+
        (failed.length?"OCR nije uspio na stranicama "+failed.join(", ")+".":"");
    } catch(err) {
      status.textContent=(cancelled?"Čitanje je prekinuto.":
        file.size>35*1024*1024 || !/\.(pdf|docx|txt|jpe?g|png)$/i.test(file.name) ? err.message :
        "Nije moguće pročitati tekst. Pokušajte s jasnijom snimkom, otključanim PDF-om ili datotekom DOCX ili TXT.")+
        (previous?" Zadržani su prethodni prijedlozi.":"");
    } finally {
      cancel.remove(); upload.disabled=area.inert=false; upload.value="";
      if(panel.isConnected && !area.firstElementChild) lockHistory(false);
    }
  }
  async function apply(div,app) {
    const {p,file,result}=formState.get(div);
    if(app.predmet()!==p) throw Error("Predmet je promijenjen. Učitajte dokument ponovno.");
    if(unsavedHistory(p)) throw Error("Sačuvajte ručne izmjene u popisu ranijih radova prije ponovnog uvoza.");
    const date=get(div,"useDate")?.checked;
    const datum=date?Z.datum.procitaj(get(div,"datum").value):null;
    if(date && !datum) throw Error("Upišite datum izbora, na primjer 15. 3. 2022., ili uklonite kvačicu.");
    const po=datum?{...p.postupak,datum_posljednjeg_izbora:datum}:p.postupak;
    for(const row of get(div,"list").children) {
      if(!get(row,"select").checked) continue;
      const issue=problem(readRow(div,row),po);
      if(!issue) continue;
      const el=get(row,issue[0]);
      el.setAttribute("aria-invalid","true");
      get(row,"issue").textContent=issue[1];
      el.focus({preventScroll:true});
      el.scrollIntoView({block:"center"});
      throw Error("Rad "+(+row.dataset.riRow+1)+" · "+issue[1]);
    }
    if(!get(div,"match").hidden && !get(div,"confirmMatch").checked) {
      get(div,"confirmMatch").focus();
      throw Error("Potvrdite podudaranja s vašim popisom ili uklonite oznaku uz radove koji nisu ranije vrednovani.");
    }
    const data={radovi:selected(div),izvor:file.name,
      potvrdiPodudaranje:get(div,"confirmMatch").checked,
      datum,prenesi:get(div,"transfer")?.checked,
      zbroj:get(div,"totals")?.checked ? Object.fromEntries(groups.map(g=>[g,number(get(div,g).value)])):null,
      navod:result.zbroj?.navod};
    const before=M.djelatniIzbor(p.postupak);
    const patch=pripremi(p,data,app.danas);
    const attach=get(div,"attachment")?.checked;
    Object.assign(p,patch);
    if(data.datum) app.osvjeziDatum(before,data.datum);
    const saved=app.spremi();
    // Nakon uvoza otvorenost obrasca neka ovisi o novim iznosima, ne o stanju prije uvoza.
    if(data.radovi.length) document.getElementById("raniji-iznosi")?.removeAttribute("open");
    let statusPriloga="";
    if(attach) {
      // Pohrana priloga ponovno crta zaslon. Poruku i poveznicu dodaj tek na kraju.
      const current=div.closest(".ri-panel");
      get(current,"file").disabled=true;
      div.inert=true;
      get(current,"status").textContent="Spremam prilog…";
      const count=p.raniji_bodovi.dokazi?.length||0;
      try {
        await app.prilozi(file);
        statusPriloga=p.raniji_bodovi.dokazi?.length>count?" Priložena je datoteka „"+file.name+"“.":
          " Novi prilog nije dodan. Provjerite poruku uz priloge prethodnog izbora.";
      }
      catch {
        statusPriloga=" Prilog nije spremljen. Možete ga dodati uz ranije bodove.";
        if(div.isConnected) app.crtaj(true);
      }
      if(app.predmet()!==p) return;
    } else app.crtaj(true);
    const panel=document.querySelector("#ranije-izvjesce");
    if(panel) {
      const status=get(panel,"status");
      status.textContent=(saved?"Spremljeno. ":"Promjene vrijede samo u ovoj kartici. ")+
        (data.datum?"Upisan je datum izbora. ":"")+(data.radovi.length?"Dodano na popis ranijih radova · "+data.radovi.length+". ":"")+
        (data.potvrdiPodudaranje?"Podudarni radovi izostavljeni su iz novog zbroja. ":"")+
        (data.zbroj||data.prenesi?"Bodovi po skupinama preneseni su na provjeru.":"Raniji zbroj nije promijenjen.")+statusPriloga;
      if(app.kumulativno()) {
        const next=Z.razdoblja.korak(p);
        if(next?.id==="raniji-bodovi") status.dataset.riNext=next.id;
        Z.razdoblja.dodajKorak(status,p);
      }
      Z.sljedeci.nakonSpremanja(status);
    }
  }
  function povezi(app) {
    document.addEventListener("change",ev=>{
      if(!ev.target.matches?.('[data-ri="file"]')) return;
      load(ev.target.closest(".ri-panel"),ev.target.files[0],app);
    });
    document.addEventListener("input",ev=>{
      const div=ev.target.closest?.('[data-ri="preview"] > .stupac');
      if(!div || !formState.has(div)) return;
      const key=ev.target.dataset.ri;
      if(key==="confirmMatch") get(div,"error").textContent="";
      if(key==="totals" || key==="transfer") saveLabel(div);
      if(key==="useDate") refresh(div);
      if(["naslov","skupina","bodovi","godina","select","doi"].includes(key)) {
        const row=ev.target.closest("[data-ri-row]");
        if(row && ["naslov","godina","doi"].includes(key))
          get(row,"pair").textContent=podudarnost(readRow(div,row),formState.get(div).p);
        const transfer=get(div,"transfer")||get(div,"totals");
        if(transfer) transfer.checked=false;
        refresh(div);
      }
    });
    document.addEventListener("click",async ev=>{
      const btn=ev.target.closest?.("button[data-ri]");
      if(!btn) return;
      const panel=btn.closest(".ri-panel"), area=get(panel,"preview");
      if(btn.dataset.ri==="score") {
        if(unsavedHistory(app.predmet()) || area.firstElementChild) {
          get(panel,"status").textContent="Najprije spremite ili zatvorite otvoreni unos ranijih radova.";
          return;
        }
        Z.ranijiBodovi.otvori(panel,app);
        return;
      }
      const div=area.querySelector(":scope > .stupac"),state=formState.get(div);
      if(!state) return;
      switch(btn.dataset.ri) {
        case "dismiss": area.replaceChildren();get(panel,"status").textContent="";lockHistory(false);break;
        case "all": {
          const ready=eligible(div),clear=ready.every(el=>el.checked);
          const controls=clear?div.querySelectorAll('[data-ri="select"]:checked'):ready;
          for(const el of controls) el.checked=!clear;
          controls[0]?.dispatchEvent(new Event("input",{bubbles:true}));
          break;
        }
        case "back":
        case "review": {
          const target=get(div,btn.dataset.ri==="back"?"overview":"summary");
          target.focus({preventScroll:true});
          target.scrollIntoView({block:"start"});
          break;
        }
        case "scan": load(panel,state.file,app,true);break;
        case "txt":
          app.preuzmi(new Blob([state.text],{type:"text/plain;charset=utf-8"}),"zvanje_izvjesce.txt")
            .catch(()=>{get(panel,"status").textContent="Preglednik nije mogao preuzeti tekst izvješća.";});
          break;
        case "add": {
          const list=get(div,"list");
          list.insertAdjacentHTML("beforeend",editor({},list.children.length,state.p));
          refresh(div);
          get(list.lastElementChild,"naslov").focus();
          break;
        }
        case "save":
          try { await apply(div,app); }
          catch(err) { get(div,"error").textContent=err.message; }
      }
    });
  }
  const api={procitaj,pripremi,podudaranje,provjeriPrijenos,prikaz,povezi};
  if(node) module.exports=api;
  else Z.ranijeIzvjesce=api;
})(typeof window!=="undefined"?window:globalThis);
