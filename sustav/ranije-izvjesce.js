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
  const excluded=s=>/\b(?:izostavljen|iskljucen|ne (?:boduje|racuna|priznaje)|ni(?:je|su) (?:priznat|bodovan|vrednovan|ubrojen|se))/.test(norm(s));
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
      bodovi:labels.findIndex(v=>/^(?:priznat|dodijeljen|ostvaren|uvazen|bodovi nakon)/.test(v)),
      autori:labels.findIndex(v=>/^autor/.test(v)),
      godina:labels.findIndex(v=>/^godin/.test(v)),
      izvor:labels.findIndex(v=>/^(?:casopis|izvor|publikacija)$/.test(v)),
      doi:labels.findIndex(v=>/^doi\b/.test(v))
    };
    if(pos.bodovi===-1) pos.bodovi=labels.findIndex(v=>/^(?:broj )?bod(?:ova|ovi|ovanje)/.test(v));
    return pos.naslov>=0 && pos.skupina>=0 && pos.bodovi>=0 ? pos:null;
  }
  function titleOf(s) {
    const title=clean(s).replace(/^(?:(?:[A-Z]{0,2}\d{1,3})[.)]?\s*[·:|–-]?\s+)?(?:(?:naziv|naslov)(?: rada)?\s*[:–-]\s*|rad\s+pod naslovom\s+)?/i,"")
      .replace(/(?:[·,.;:|–—-]\s*)+$/,"");
    const quote=title.match(/[„“"«]([^“”"»]{3,430})[“”"»]/);
    return clean(quote?quote[1]:title
      .replace(/(?:,\s*|\s*\()(?:19|20)\d{2}\)?\.?\s*$/,"")
      .replace(/(?:[·,.;:|–—-]\s*)+$/,""));
  }
  function suitable(title) {
    return title.length>=3 && title.length<=500 && /\p{L}/u.test(title) &&
      !/^(?:ukupno|zbroj|broj radova|bodovi|radovi|raspodjela|skupina|kategorija|prag|uvjet|autor|tablica|prilog|datum|potrebno|izvor|oznaka|prijenos|priznato|znanstveni radovi|referenca|bodovanje|karijerni zbroj|najmanje)(?:\s|[.:,]|$)/.test(norm(title));
  }
  function explicit(cells,pos) {
    const raw=cells[pos.naslov], title=titleOf(raw);
    const g=group(cells[pos.skupina]);
    const pts=number(clean(cells[pos.bodovi]).replace(/\s*bod(?:a|ova|ovi)?\.?$/i,""));
    if(!g||pts==null||!suitable(title)) return null;
    return {naslov:title,skupina:"a"+g,bodovi:pts,autori:clean(cells[pos.autori]),godina:year(cells[pos.godina]||raw),
      izvor:clean(cells[pos.izvor]),doi:doi(cells[pos.doi]||raw)};
  }
  // U proznom tekstu tražimo i oznaku skupine i iznos uz isti naslov.
  function proposal(input) {
    let line=clean(input).normalize("NFKC");
    if(!line||line.length>900||excluded(line)||/\b(?:minimum|najmanje|po radu|uvjet za|potrebno je)\w*/.test(norm(line))) return null;
    const category=[...line.matchAll(/\b[aA][\s_-]?([123])\b/g)];
    if(category.length!==1) return null;
    const g=category[0], left=line.slice(0,g.index), right=line.slice(g.index+g[0].length);
    const marked=[...line.matchAll(/\b(\d{1,3}(?:[.,]\d{1,6})?)\s*bod(?:a|ova|om|ovi)?\b/gi)];
    if(marked.length>1) return null;
    const m=marked[0]||right.match(/^[,\s:;|.()–—-]*(?:(?:Q[1-4]|knjiga|poglavlje|članak|priznato|bodovi|broj bodova|bodovano|vrijedi|boduje se|priznati bodovi)[,\s:;|.()–—-]*){0,3}(\d{1,3}(?:[.,]\d{1,6})?)\.?$/i);
    if(!m || /[-−]\d/.test(marked.length?line.slice(Math.max(0,m.index-1),m.index+1):right)) return null;
    const prefix=marked[0] && m.index<g.index ? left.slice(0,m.index) : left;
    const title=titleOf(prefix.replace(/\s+(?:(?:je |se )?(?:vrednovan|bodovan|razvrstan|ocijenjen|priznat|svrstan)\w*|(?:priznato|nosi|donosi|boduje se|ostvaruje)|(?:u |iz )?(?:skupin[aui]|kategorij[aui]|grup[aui]|razred|vrsta rada)|pripada|ostvario|iznosi|broj bodova)\b[^|]{0,65}$/i,""));
    if(!suitable(title)) return null;
    return {naslov:title,skupina:"a"+g[1],bodovi:number(m[1]),godina:year(prefix),doi:doi(prefix)};
  }
  // U izvješću naslov može biti dio pune reference, prelomljen u nekoliko redaka
  // ili naveden bez bodova. Spominjanje rada samo po sebi ne dokazuje vrednovanje.
  function usporedi(lines,rows,radovi) {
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
    const labeled=rows.map(row=>{
      const current=podudaranje(row,radovi);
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
        if(!taken.current && podudaranje({...taken.row,naslov:title},radovi)===r) {
          fill(taken.row,r);
          if(ref.includes(taken.quote))taken.row.navod=navod;
          taken.current=r;
        }
        continue;
      }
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
    const lines=String(text).slice(0,600000).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    let pos=null, pending=[], limited=false, section=null, subtotal=null;
    for(const original of lines) {
      if(rows.length>=150){limited=true;break;}
      if(original.length>1700){pending=[];continue;}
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
      // Skupina smije biti u naslovu neposredno iznad numeriranog popisa.
      const heading=norm(line).match(/^(?:[\d.]+\s+)?(?:znanstveni )?radovi\s+(?:u\s+)?(?:skupin[aei]|kategorij[aei])\s+(a[123])[:.]?$/);
      if(heading) {
        section={label:line,g:heading[1]};
        pos=null;pending=[];
        continue;
      }
      const next=cells.length>=3?header(cells):null;
      if(next){pos=next;pending=[];section=null;continue;}
      if(date||sum||/^ukupno\b/i.test(line)){pending=[];section=null;continue;}
      if(excluded(line)){pending=[];continue;}
      let found=pos && cells.length>=3 && explicit(cells,pos), source=line;
      if(section && !group(line) && /^(?:[A-Z]{0,2}\d{1,3}[.)]?[\s:–-])/.test(line) &&
          /\d\s*bod(?:a|ova|ovi)?\.?$/i.test(line)) {
        found=proposal(line+" "+section.g);
        source=section.label+" · "+line;
      } else section=null;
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
    if(!limited) limited=usporedi(lines,rows,radovi);
    return {radovi:rows,datum:dates.size===1?[...dates.values()][0]:null,
      zbroj:sums.size===1?[...sums.values()][0]:null,ograniceno:limited,razlicitiDatumi:dates.size>1};
  }

  function alreadyScored(p) {
    return p.raniji_radovi.length>0 || groups.some(g=>!isMissing(p.raniji_bodovi[g])) ||
      !isMissing(p.raniji_bodovi.datum_izbora) || p.raniji_bodovi.stanje==="dokumentirano";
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
      if(!naslov||!groups.includes(entry.skupina)||bodovi==null)
        throw Error("Za svaki označeni rad provjerite naslov, skupinu i priznate bodove.");
      if(entry.godina && (!/^(?:19|20)\d{2}$/.test(String(entry.godina)) || M.djelatniIzbor(po) && Number(entry.godina)>Number(M.djelatniIzbor(po).slice(0,4))))
        throw Error("Provjerite godinu objave rada „"+naslov+"“. Godina mora biti najkasnije u godini izbora.");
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
    let sum=unos.prenesi ? totalsFromRows : unos.zbroj;
    if(unos.prenesi && !unos.radovi.length) throw Error("Najprije označite sve radove iz kojih želite prenijeti bodove.");
    if(sum) {
      if(alreadyScored(p)) throw Error("Raniji podaci već postoje. Uvezite popis bez prijenosa i provjerite zbrojeve.");
      if(!M.djelatniIzbor(po)) throw Error("Prije prijenosa bodova potvrdite datum izbora ili spremite samo popis.");
      if(M.izborZaRadove(po)!==M.djelatniIzbor(po))
        throw Error("Za odvojena razdoblja prvo spremite samo popis. Provjerite za koji su datum priznati bodovi.");
      for(const g of groups) {
        if(number(sum[g])==null || totalsFromRows && Math.abs(sum[g]-totalsFromRows[g])>1e-8)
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
  const field=(k,label,value,extra="")=>'<label class="polje">'+label+'<input data-ri="'+k+'" '+extra+' value="'+e(value)+'"></label>';
  const checkbox=(k,label)=>'<label class="kvacica"><input type="checkbox" data-ri="'+k+'">'+label+'</label>';
  const button=(k,label,cls="")=>'<button type="button" class="gumb '+cls+'" data-ri="'+k+'">'+label+'</button>';
  const source=s=>s?'<blockquote class="tekst">'+e(s)+'</blockquote>':"";
  const get=(el,key)=>el.querySelector('[data-ri="'+key+'"]');

  function prikaz(p,scored=true) {
    if(p.postupak.sadasnje==="nema") return "";
    const imported=p.raniji_radovi.filter(r=>r.iz_izvjesca);
    const list=imported.length?'<details><summary>Radovi preuzeti iz izvješća ('+imported.length+')</summary>'+
      '<div class="stupac g12">'+imported.map(r=>'<div class="stupac g8"><span>'+e(r.oznaka+" · "+r.naslov+" · "+r.skupina+" · "+textPoints(r.bodovi))+
        '</span><span class="tekst">'+e(r.iz_izvjesca.naziv)+'</span>'+source(r.iz_izvjesca.navod)+'</div>').join("")+'</div></details>':"";
    return '<section class="ri-panel stupac g12" id="ranije-izvjesce" aria-labelledby="ri-title" data-scored="'+scored+'">'+
      '<div class="ri-intro"><div class="stupac g8"><h2 id="ri-title">Radovi iz prethodnog izbora</h2>'+
      '<p class="tekst">Učitajte izvješće povjerenstva ili odluku. Zvanje će predložiti skupine i bodove te usporediti radove s vašim popisom'+
      (p.radovi.some(r=>r.crosbi)?' iz CroRIS-a':'')+'. Potvrdite koji su radovi već bodovani kako se ne bi ponovno računali.</p></div>'+
      '<div class="stupac g8"><label class="gumb ucitaj">Učitaj izvješće<input class="vh" type="file" data-ri="file" accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"></label>'+
      '<span class="sitno">PDF, DOCX, TXT ili slika · do 35 MB</span></div></div>'+list+
      '<p class="tekst16" data-ri="status" role="status"></p><div data-ri="preview"></div></section>';
  }
  function podudarnost(row,p) {
    const duplicate=podudaranje(row,p.raniji_radovi), found=matches(row,p.radovi);
    if(duplicate)return "Već spremljeno među ranijim radovima · "+duplicate.oznaka;
    if(found.length>1)return "Više mogućih podudaranja. Provjerite godinu i DOI.";
    const r=found[0];
    if(!r)return "";
    return (r.crosbi?"CroRIS":"Vaš popis")+" · "+r.oznaka+" · "+entryTitle(r)+(r.godina?" ("+r.godina+")":"");
  }
  function editor(row,i,p) {
    return '<div class="ri-row stupac g8" data-ri-row="'+i+'">'+
      checkbox("select", "Uvrsti u ranije radove · "+(i+1))+
      '<p class="ri-pair" data-ri="pair">'+e(podudarnost(row,p))+'</p>'+
      source(row.navod)+
      (row.navod&&(!row.skupina||row.bodovi==null)?'<p class="tekst">Podaci su nepotpuni. Provjerite je li povjerenstvo priznalo rad i dopunite samo potvrđene vrijednosti.</p>':"")+
      '<label class="polje">Naslov rada<textarea data-ri="naslov" rows="2" maxlength="700">'+e(row.naslov)+'</textarea></label>'+
      '<div class="ri-grid"><label class="polje">Ranija skupina<select data-ri="skupina"><option value="">Odaberite</option>'+
      groups.map(g=>'<option'+(row.skupina===g?" selected":"")+'>'+g+'</option>').join("")+'</select></label>'+
      field("bodovi","Priznati bodovi",row.bodovi==null?"":textPoints(row.bodovi),'type="text" inputmode="decimal" maxlength="10"')+
      field("godina","Godina",row.godina,'type="text" inputmode="numeric" maxlength="4"')+'</div>'+
      '<details><summary>Autori, izvor i DOI</summary><div class="stupac g8">'+
      field("autori","Autori",row.autori,'type="text"')+field("izvor","Izvor",row.izvor,'type="text"')+
      field("doi","DOI",row.doi,'type="text"')+'</div></details></div>';
  }
  function preview(p,result,app,file,scored) {
    const state={p,result,file};
    const date=M.djelatniIzbor(p.postupak);
    const div=document.createElement("div");
    div.className="stupac g16";
    div.innerHTML=(result.ograniceno?'<p class="greska">Prikaz je ograničen. Provjerite ostatak izvješća i po potrebi učitajte samo stranice s popisom.</p>':"")+
      (date?'<p class="tekst">Datum posljednjeg izbora u predmetu je '+M.hrDatum(date)+
        (result.datum&&result.datum.datum!==date?" U dokumentu se navodi i drugi datum. Provjerite odnosi li se na isti izbor.":"")+'</p>':
        '<div class="stupac g8">'+(result.razlicitiDatumi?'<p class="tekst">Pronađeno je više datuma izbora. Provjerite koji vrijedi za vaše radno mjesto.</p>':"")+
        source(result.datum?.navod)+checkbox("useDate","Preuzmi datum izbora na radno mjesto")+
        field("datum","Datum izbora",result.datum?.datum?.split("-").reverse().join("/"),'type="text" maxlength="14" placeholder="DD/MM/GGGG"')+'</div>')+
      '<div class="stupac g8" data-ri="list">'+result.radovi.map((r,i)=>editor(r,i,p)).join("")+'</div>'+
      '<div class="gumbi">'+button("add","Dodaj propušteni rad","mali")+'</div>'+
      '<div data-ri="match" hidden>'+checkbox("confirmMatch","Potvrđujem da su ovi radovi već bodovani. Izostavi ih iz novog zbroja.")+'<p class="tekst" data-ri="matchNames"></p></div>'+
      '<p class="tekst16" data-ri="summary" role="status"></p>'+
      (!scored?'<p class="tekst">Za ovo polje možete spremiti popis prethodnih vrednovanja. Kriterije provjerite s povjerenstvom.</p>':
        alreadyScored(p)?'<p class="tekst">Već imate ranije zapise. Provjerite zbrojeve nakon uvoza novih radova. Upisani bodovi ostaju isti.</p>':
        result.ograniceno?'<p class="tekst">Pročitan je dio dokumenta. Prije prijenosa bodova dopunite popis radova.</p>':
        result.zbroj?'<div class="stupac g8">'+source(result.zbroj.navod)+
          checkbox("totals","Preuzmi priznate bodove za ovaj izbor u karijerni zbroj")+
          '<div class="ri-grid">'+groups.map(g=>field(g,"Priznato "+g,textPoints(result.zbroj.vrijednosti[g]),'type="text" inputmode="decimal"')).join("")+'</div></div>':
        checkbox("transfer","Potvrđujem da su na popisu svi priznati radovi iz ovog izbora. Prenesi njihov zbroj u ranije bodove."))+
      (app.prilozi && scored && file.size<=Z.datoteke.NAJVECA_DATOTEKA?checkbox("attachment","Sačuvaj dokument uz ranije bodove"):"")+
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
  function refresh(div) {
    const {p}=formState.get(div),rows=selected(div);
    const matched=rows.map(entry=>podudaranje(entry,p.radovi)).filter(r=>r&&!r.ranije_bodovan);
    const description=matched.map(r=>r.oznaka+" · "+entryTitle(r)).join(", ");
    if(get(div,"matchNames").textContent!==description) get(div,"confirmMatch").checked=false;
    get(div,"matchNames").textContent=description;
    get(div,"match").hidden=!matched.length;
    const valid=rows.every(r=>groups.includes(r.skupina)&&number(r.bodovi)!=null);
    const summary=groups.map(g=>g+" · "+M.broj(rows.filter(r=>r.skupina===g).reduce((a,r)=>a+number(r.bodovi),0))).join(", ");
    get(div,"summary").textContent="Broj označenih radova "+rows.length+(rows.length && valid?" ("+summary+")":"")+".";
    get(div,"error").textContent="";
  }

  function unsavedHistory(p) {
    const form=document.querySelector("[data-rz]");
    if(!form) return false;
    const rows=form.querySelectorAll("[data-rz-redak]");
    if(rows.length!==p.raniji_radovi.length || form.querySelector('[data-rz-redak="-1"]')) return true;
    return Array.from(form.querySelectorAll("[data-rz-polje]")).some(el=>{
      if(el.type==="checkbox") return el.checked!==el.defaultChecked;
      if(el.tagName==="SELECT") return el.value!==(Array.from(el.options).find(o=>o.defaultSelected)||el.options[0]).value;
      return el.value!==el.defaultValue;
    });
  }
  async function load(panel,file,app,manualOCR=false) {
    const status=get(panel,"status"), area=get(panel,"preview"), p=app.predmet();
    const upload=get(panel,"file");
    area.replaceChildren();
    if(!file) { status.textContent="";return; }
    if(unsavedHistory(p)) {
      status.textContent="Najprije spremite promjene datuma i popisa ranijih radova na ovom zaslonu. Zatim ponovno odaberite dokument.";
      upload.value="";
      return;
    }
    upload.disabled=true;
    const valid=()=>panel.isConnected && p===app.predmet();
    let partial=false,scanned=false;
    const progress=s=>{
      if(!valid()) throw Error();
      status.textContent=s;
      if(/^Pročitano /.test(s)) partial=true;
    };
    try {
      if(file.size>35*1024*1024) throw Error("Odaberite datoteku do 35 MB ili izdvojite stranice s vrednovanim radovima.");
      if(!/\.(pdf|docx|txt|jpe?g|png)$/i.test(file.name)) throw Error("Odaberite PDF, DOCX, TXT, PNG ili JPEG.");
      progress("Čitam dokument…");
      const pdf=/\.pdf$/i.test(file.name);
      let text="";
      if(!manualOCR) {
        text=pdf ? await Z.citanje.readPdf(file,{maxPages:160,report:true,progress}) :
          await Z.citanje.extract(file,file.name,{report:true});
      }
      if(manualOCR || pdf && !text.trim() || /\.(png|jpe?g)$/i.test(file.name)) {
        progress("Prepoznajem tekst na slici…");
        text=await Z.ocr.read(file,file.name,{maxPages:24,progress});
        scanned=true;
      }
      if(!valid()) return;
      const result=procitaj(text,p.radovi);
      if(partial || text.length>=(scanned?80000:600000) || /\.txt$/i.test(file.name)&&file.size>600000) result.ograniceno=true;
      const matches=result.radovi.filter(r=>podudaranje(r,p.radovi)).length;
      const msg=result.radovi.length ? "Prijedlozi za provjeru · "+result.radovi.length+". Podudaranja s vašim popisom · "+matches+
        ". Označite samo radove za koje su priznati bodovi. " :
        "Nema prepoznatih radova. Možete ručno dodati rad ili upisati podatke iz odluke. ";
      status.textContent=msg+(scanned?"Provjerite prepoznati tekst prema izvorniku. ":"")+
        "Dokument je pročitan u ovom pregledniku.";
      if(pdf && !scanned && !result.radovi.length)
        area.innerHTML='<div class="gumbi">'+button("scan","Provjeri i skenirane stranice","mali")+'</div>';
      area.append(preview(p,result,app,file,panel.dataset.scored==="true"));
    } catch(err) {
      status.textContent=file.size>35*1024*1024 || !/\.(pdf|docx|txt|jpe?g|png)$/i.test(file.name) ?
        err.message:"Dokument nije čitljiv. Pokušajte s otključanim PDF-om ili spremite popis kao DOCX ili TXT.";
    } finally { upload.disabled=false; upload.value=""; }
  }
  function apply(div,app) {
    const {p,file,result}=formState.get(div);
    if(app.predmet()!==p) throw Error("Predmet je promijenjen. Učitajte dokument ponovno.");
    if(unsavedHistory(p)) throw Error("Sačuvajte ručne izmjene u popisu ranijih radova prije ponovnog uvoza.");
    const date=get(div,"useDate")?.checked;
    const datum=date?Z.datum.procitaj(get(div,"datum").value):null;
    if(date && !datum) throw Error("Upišite datum izbora u obliku DD/MM/GGGG ili uklonite kvačicu.");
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
    app.crtaj(true);
    const panel=document.querySelector("#ranije-izvjesce");
    if(panel) {
      const status=get(panel,"status");
      status.textContent=(saved?"Spremljeno. ":"Promjene vrijede samo u ovoj kartici. ")+
        (data.datum?"Upisan je datum izbora. ":"")+(data.radovi.length?"Broj dodanih ranijih radova "+data.radovi.length+". ":"")+
        (data.zbroj||data.prenesi?"Priznati bodovi preneseni su na provjeru.":"Raniji zbroj nije promijenjen.");
      status.scrollIntoView({block:"center"});
    }
    if(attach) app.prilozi(file);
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
      if(["naslov","skupina","bodovi","godina","select","doi"].includes(key)) {
        const row=ev.target.closest("[data-ri-row]");
        if(row && ["naslov","godina","doi"].includes(key))
          get(row,"pair").textContent=podudarnost(readRow(div,row),formState.get(div).p);
        const transfer=get(div,"transfer")||get(div,"totals");
        if(transfer) transfer.checked=false;
        refresh(div);
      }
    });
    document.addEventListener("click",ev=>{
      const btn=ev.target.closest?.("button[data-ri]");
      if(!btn) return;
      const panel=btn.closest(".ri-panel"), area=get(panel,"preview");
      const div=area.querySelector(":scope > .stupac"),state=formState.get(div);
      if(!state) return;
      switch(btn.dataset.ri) {
        case "dismiss": area.replaceChildren();get(panel,"status").textContent="";break;
        case "scan": load(panel,state.file,app,true);break;
        case "add": {
          const list=get(div,"list");
          list.insertAdjacentHTML("beforeend",editor({},list.children.length,state.p));
          get(list.lastElementChild,"naslov").focus();
          break;
        }
        case "save":
          try { apply(div,app); }
          catch(err) { get(div,"error").textContent=err.message; }
      }
    });
  }
  const api={procitaj,pripremi,podudaranje,prikaz,povezi};
  if(node) module.exports=api;
  else Z.ranijeIzvjesce=api;
})(typeof window!=="undefined"?window:globalThis);
