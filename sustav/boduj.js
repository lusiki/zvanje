/* Radni prijedlog na temelju CroRIS-a i pojedinačnog bibliografskog zapisa.
   NN 42/26, čl. 30. i 31. te Prilog I., čl. 17. i 18.
   https://narodne-novine.nn.hr/clanci/sluzbeni/2026_04_42_506.html
   Bodove, udjele autora, razdoblja i ograničenja računa motor. */
(function(Z){
  "use strict";
  const M=Z.motor,B=Z.bibliografija;
  const clean=s=>String(s??"").replace(/\s+/g," ").trim();
  const key=s=>B.key(clean(s).normalize("NFD").replace(/\p{M}/gu,"").replace(/[đĐ]/g,"d"));
  const doi=s=>B.doi(s).toLowerCase();
  const stop=(reason,source="")=>({patch:null,reason,source});
  const type=s=>/Book Chapter/i.test(s)?"poglavlje":/Proceedings Paper|Conference Paper/i.test(s)?"zbornik":
    /^(?:Article|Review|Journal Article)$/i.test(clean(s))?"clanak":"";
  const kind=r=>r.zbornik?"zbornik":r.vrsta;

  // Kvartili vrijede samo unutar istog zapisa, iz odjeljka JCR/JIF ili SJR.
  // JCI i godine citiranosti nisu zamjena za godinu kvartila.
  function quartiles(block){
    const values=[];
    let metric="";
    for(const line of block.split("\n")){
      if(/\bJCI\b/i.test(line))metric="";
      if(/\b(JCR|JIF)\b/i.test(line))metric="JCR";
      if(/^Scopus\s*:/i.test(line))metric=/\bSJR\b/i.test(block)?"SJR":"";
      if(/\bSJR\b/i.test(line))metric="SJR";
      for(const m of line.matchAll(/\b(?:(19\d{2}|20\d{2})\s+)?Q([1-4])\b/gi))
        values.push({metric,year:+m[1],q:"Q"+m[2]});
    }
    return values;
  }

  function wos(text){
    const refs=[];
    for(const part of text.split(/^Title:\s*/im).slice(1)){
      const block=part.split(/^(?:Radovi zastupljeni|Za istinitost|Ostali radovi|Record \d+ of )/im)[0];
      const id=block.match(/Accession Number:\s*(WOS:\d+)/i)?.[1];
      // U starijim ispisima WoS-a iza oznake Published stoji i kratica mjeseca.
      // Čitamo samo datum objave iz polja Source, ne raniju mrežnu objavu ili godinu časopisa.
      const meta=block.match(/^([\s\S]*?)Author\(s\):\s*([\s\S]*?)\s*Source:\s*([\s\S]*?)\bPublished(?:\s+Date)?\s*:\s*/i);
      if(!id||!meta||/\b(?:early(?:\s+access)?|first|online|originally|electronically|last|initially|previously)[\s:–-]*$/i.test(meta[3]))continue;
      const ostatak=block.slice(meta[0].length);
      if(/\bPublished(?:\s+Date)?\s*:/i.test(ostatak))continue;
      const datum=ostatak.match(/^(?:(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s+)?((?:19|20)\d{2})\b(?!\s*(?:[-–—/,;]|(?:19|20)\d{2}\b))/i);
      if(!datum)continue;
      const names=meta[2].split(/Edited by:/i)[0].split(";").map(a=>{
        const m=a.match(/\(([^(),]+),\s*([^()]+)\)/);
        return m?m[2]+" "+m[1]:"";
      });
      const tail=block.split(/^Document Type:\s*/im)[1]||"";
      refs.push({base:"WoSCC",id,titles:[meta[1].replace(/<\/?i>/gi,"").replace(/\n\d{1,3}\s*$/,"")],names,year:+datum[1],
        doi:doi(meta[3]),kind:type(tail.split("\n")[0]),qs:quartiles(tail),
        volume:meta[3].match(/\bVolume:\s*(\d+)\b/i)?.[1],issue:meta[3].match(/\bIssue:\s*(\d+)\b/i)?.[1],
        pages:key(meta[3].match(/\bPages:\s*(\d+\s*[-–]\s*\d+)/i)?.[1]),
        journal:meta[3].split(/(?:Volume|Issue|Pages|Book Series|DOI):/i)[0]});
    }
    return refs;
  }

  // Scopus ispisuje prezime i inicijale, katkad s oznakom afilijacije.
  function scopusNames(line){
    const a=clean(line).replace(/^\d+\)\s*/,"").replace(/(\.)\s+[a-z](?=\s*,|$)/g,"$1");
    return a.split(/\.\s*,\s*/).map(s=>{
      const m=s.match(/^(.+?)[,\s]+\s*(\p{Lu}(?:\.?-?\p{Lu})*\.?)$/u);
      return m?{surname:m[1],initials:m[2]}:null;
    });
  }
  function scopus(text){
    const refs=[];
    const blocks=text.split(/^Source:\s*Scopus\s*$/im);
    for(const block of blocks.slice(0,-1)){
      const id=block.match(/(?:scopus\.com\/pages\/publications\/|2-s2\.0-)(\d+)/i)?.[1];
      const year=block.match(/^\(((?:19|20)\d{2})\)\s*(.+)$/m);
      if(!id||!year||!/^Publication Stage:\s*Final$/im.test(block))continue;
      const lines=block.slice(0,year.index).trim().split("\n");
      const i=lines.findLastIndex(l=>/^\d+\)\s+/.test(l)||/[\s,]\p{Lu}\.$/u.test(l));
      if(i<0)continue;
      const titles=clean(lines.slice(i+1).join(" ")).split(/[\[\]]/).filter(Boolean);
      refs.push({base:"Scopus",id,titles,initials:scopusNames(lines[i]),year:+year[1],
        doi:doi(block.match(/^DOI:\s*(.+)$/im)?.[1]),kind:type(block.match(/^Document Type:\s*(.+)$/im)?.[1]),
        journal:year[2].split(/,\s*\d/)[0],qs:[]});
    }
    return refs;
  }

  function econlit(text){
    const refs=[];
    const section=text.split(/^Radovi zastupljeni u bazi podataka EconLit$/im)[1]?.split(/^(?:Ostali radovi|Radovi zastupljeni)/im)[0]||"";
    for(const m of section.matchAll(/^([^"\n“]+)\.\s*["“]([^"”]+)["”]\s*([^"“]+?)\s*,\s*vol\.\s*\d+[^"“]*?\b((?:19|20)\d{2}),\s*pp\.\s*[\d–-]+\.\s*EBSCOhost/gim)){
      const names=m[1].split(/,\s*and\s+/i);
      names[0]=names[0].split(/,\s*/).reverse().join(" ");
      refs.push({base:"EconLit",titles:[m[2],m[2].split(/\.\s*\(/)[0]],names,year:+m[4],
        kind:"clanak",journal:m[3],qs:[]});
    }
    return refs;
  }

  function proquest(text){
    const id=text.match(/^ProQuest document ID:\s*(\d+)/im)?.[1];
    const database=text.match(/^Database:\s*(.+)$/im)?.[1];
    const head=text.match(/^([\s\S]+?)\n([^\n]+)\nProQuest document link$/im);
    const code=doi(text.match(/^DOI:\s*(.+)$/im)?.[1]?.replace(/\s+/g,""));
    if(!id||!head||!code||!/\bProQuest\b/i.test(database)||!/^Source type:\s*Scholarly Journal$/im.test(text))return [];
    const name=head[2].split(/\s*\.\s+/).at(-1).replace(/\.$/,"").split(/,\s*/).reverse().join(" ");
    return [{base:"ProQuest",id,titles:[head[1]],names:[name],year:+text.match(/^Publication year:\s*(\d{4})$/im)?.[1],
      kind:type(text.match(/^Document type:\s*(.+)$/im)?.[1]),doi:code,qs:[],
      social:/\bSocial Science Premium Collection\b/i.test(database),croatian:/^Language of publication:\s*Croatian$/im.test(text)}];
  }

  // Za istu ispravu čitamo zapise samo jednom tijekom pregleda mape.
  const cache=new WeakMap();
  function entries(doc){
    if(String(doc.slot)!=="8"||!doc.text)return [];
    if(cache.get(doc)?.text===doc.text)return cache.get(doc).refs;
    const text=doc.text.split(/\r?\n/).map(clean).filter(Boolean).join("\n");
    const refs=[...wos(text),...scopus(text),...econlit(text),...proquest(text)]
      .map(x=>({...x,source:doc.file?.naziv||x.base}));
    cache.set(doc,{text:doc.text,refs});
    return refs;
  }

  function authors(r,ref){
    if(ref.initials){
      return ref.initials.length===r.autori.length && ref.initials.every((a,i)=>{
        if(!a)return false;
        const name=M.normNaziv(r.autori[i]),surname=M.normNaziv(a.surname);
        if(!name.endsWith(" "+surname))return false;
        return name.slice(0,-surname.length).trim().split(" ").map(w=>w[0]).join("")===key(a.initials);
      });
    }
    return ref.names.length===r.autori.length && ref.names.every((a,i)=>{
      if(key(a) && key(a)===key(r.autori[i]))return true;
      // Neki PDF-ovi pri čitanju izostavljaju hrvatska slova. Dopušteno samo
      // uz isti DOI, cijeli naslov, godinu i izričit zapis jednog autora.
      return ref.base==="ProQuest" && ref.doi===doi(r.doi) && key(ref.titles[0])===key(r.naslov) &&
        key(a)===key(r.autori[i].replace(/[čćđšž]/gi,""));
    });
  }

  // Ako naslov postoji samo u prijevodu, isti svezak i broj potvrđuju
  // indeksiranje časopisa. Ne prepisujemo DOI ni naslov iz drugog izvora.
  function sameIssue(r,x){
    if(x.base!=="WoSCC"||x.doi||x.kind!=="clanak"||kind(r)!=="clanak"||x.year!==r.godina)return false;
    const issue=r.izdanje?.match(/,\s*(\d+)\s*\(\d{4}\),\s*(\d+)\s*;/);
    return issue && x.volume===issue[1] && x.issue===issue[2] &&
      key(x.journal)===key(r.casopis) && authors(r,x) &&
      (!x.pages || x.pages===key(r.prikaz.stranice));
  }
  function proposal(r,docs,p){
    if(M.izvanVrednovanja(r))return stop("Rad je izdvojen iz vrednovanja.");
    const po=p?.postupak, rules=Z.pravila;
    if(!po||po.polje_sifra!=="5.01"||rules?.oznaka!=="drustvene_ekonomija")
      return stop("Prijedlog bodovanja dostupan je samo za polje ekonomije (5.01).");
    const now=new Date();
    const day=po.datum_pokretanja||[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
    const tracks=M.pronadjiPutove(M.odgovoriIzPredmeta(p),rules,day);
    if(!M.jeDatum(day)||day<rules.vrijedi_od||!tracks.pravila_unesena||!tracks.putovi.includes(po.odabrani_put))
      return stop("Provjerite datum, polje i odabir puta prema NN 42/26.");
    const transitional=rules.putovi[po.odabrani_put].rezim==="prijelazni";
    if(!["clanak","poglavlje"].includes(r.vrsta)||!/(?:^|·\s*)(?:Izvorni znanstveni rad|Pregledni rad|Prethodno (?:priopćenje|saopćenje))/i.test(r.prikaz?.vrsta_rada))
      return stop("Provjerite vrstu znanstvenog rada u izvorniku.");
    if(r.status_objave!=="objavljen"||M.spominjePrihvat(r.izdanje))
      return stop("Provjerite potvrdu uredništva, datum prihvata i konačni popis autora.");
    if(r.recenziran===false||r.ranije_bodovan===true)return stop("Provjerite recenziju i ranije bodovanje.");
    if(!key(r.naslov)||!key(r.casopis)||!Number.isInteger(r.godina)||r.godina>+day.slice(0,4))
      return stop("Provjerite naslov, publikaciju i godinu objave.");
    if(!p.pristupnik?.ime||!r.autori?.some(a=>key(a)===key(p.pristupnik.ime))||r.autori.length!==r.broj_autora)
      return stop("Provjerite identitet pristupnika i autore rada.");
    const code=doi(r.doi),title=key(r.naslov);
    const evidence=docs.flatMap(entries);
    const refs=evidence.filter(x=>(code&&code===x.doi)||x.titles.some(t=>key(t)===title));
    const byIssue=!refs.length;
    if(byIssue){
      const matches=evidence.filter(x=>sameIssue(r,x));
      if(new Set(matches.map(x=>x.id)).size===1)refs.push(...matches);
    }
    if(!refs.length)return stop("U prilogu 8 nema pouzdanog para po DOI-ju ili naslovu. Provjerite indeksiranje i skupinu.");
    for(const x of refs){
      if(x.doi&&code&&x.doi!==code)return stop(x.base+" i CroRIS navode različit DOI.",x.source);
      if(x.year!==r.godina)return stop(x.base+" · godina "+(x.year||"nepoznata")+", CroRIS · "+r.godina+". Provjerite izdanje.",x.source);
      if(!authors(r,x))return stop(x.base+" · provjerite broj, imena i redoslijed autora prema izvorniku.",x.source);
      if(x.kind!==kind(r))return stop(x.base+" · provjerite vrstu publikacije.",x.source);
      if(!(code&&x.doi===code)&&!byIssue){
        const j=key(r.casopis.split(/[:=(]/)[0]),other=key(x.journal);
        if(!j||!other||!(j===other||other.startsWith(j)&&/[-:]/.test(x.journal)))
          return stop(x.base+" · provjerite naziv publikacije.",x.source);
      }
      if(!byIssue&&!x.titles.some(t=>key(t)===title)&&
        !(x.pages&&x.pages===key(r.prikaz.stranice)&&key(x.journal)===key(r.casopis.split(/[:=(]/)[0])))
        return stop(x.base+" · isti DOI, različiti naslovi. Provjerite izvornik.",x.source);
    }
    if(new Set(refs.map(x=>x.doi).filter(Boolean)).size>1)return stop("Više DOI-jeva za isti naslov. Provjerite zapise.");
    const indexed=refs.filter(x=>x.base==="WoSCC"||x.base==="Scopus");
    for(const base of ["WoSCC","Scopus"]){
      if(new Set(indexed.filter(x=>x.base===base).map(x=>x.id)).size>1)
        return stop(base+" · više identifikatora za isti rad. Provjerite izdanja.",refs[0].source);
    }
    const journal=kind(r)==="clanak";
    const qs=journal?indexed.flatMap(x=>x.qs.filter(v=>v.metric&&v.year===r.godina)
      .map(v=>({...v,ref:x}))).sort((a,b)=>a.q.localeCompare(b.q)):[];
    const first=qs[0]?.ref||indexed[0];
    const ref=first||refs.find(x=>x.base==="EconLit"||x.social||!transitional);
    if(!ref)return stop("Za prijelazni put provjerite pripada li zapis zbirci ProQuest Social Science Premium Collection.",refs[0].source);
    const period=M.razdobljeRada(r,po,po.odabrani_put);
    const link=ref.base+" · "+(ref.id?ref.id+" · ":"")+(byIssue?"časopis i broj":code&&ref.doi===code?"DOI":"naslov")+" · "+ref.year;
    if(period.razdoblje==="nejasno"||period.razdoblje==="poslije_presjeka")return stop(link+". "+period.napomena,ref.source);
    if(r.zbornik&&!/\binternational\b|\bmeđunarodn/i.test(r.casopis+" "+ref.journal))
      return stop(link+". Provjerite je li skup međunarodni.",ref.source);
    const kvartil=qs[0]?.q||null;
    const lower=!!first&&kind(r)!=="poglavlje"&&!kvartil;
    const norm=M.normNaziv(r.casopis);
    const existing=M.radoviZaVrednovanje(p).find(o=>M.normNaziv(o.casopis)===norm&&o.casopis_kljuc);
    const patch={skupina:first?"a1":"a2",kvartil,kvartil_procjena:lower,wos_scopus:!!first&&journal,
      samostalni:r.broj_autora===1,casopis_kljuc:existing?.casopis_kljuc||norm,recenziran:r.recenziran??null,
      stanje:"za_potvrdu",ubrojen:true,razlog_iskljucenja:""};
    if(ref.croatian)patch.hrvatski=true;
    const reason=[link+" · "+(transitional?"NN 42/26, Prilog I., čl. 17.":"NN 42/26, čl. 30.")];
    if(byIssue)reason.push("Podudaraju se časopis, svezak, broj i autori. Potvrđeno je samo indeksiranje časopisa. Provjerite naslov rada.");
    if(kvartil)reason.push(qs[0].metric+" "+r.godina+" "+kvartil+". Provjerite i godinu predaje.");
    if(lower)reason.push(journal?"Najniža vrijednost a1. Provjerite JCR/SJR za godinu predaje ili objave.":"Indeksirani zbornik. Provjerite međunarodni skup i svezak. Primijenjen je minimum a1.");
    if(ref.base==="ProQuest")reason.push("Provjerite zapis autora u izvorniku ProQuesta.");
    if(!po.datum_pokretanja)reason.push("Datum pokretanja nije upisan. Put je provjeren na dan uvida "+M.hrDatum(day));
    if(period.napomena)reason.push(period.napomena);
    if(po.sadasnje!=="nema"&&!M.izborZaRadove(po))reason.push("Upišite datum ranijeg izbora.");
    reason.push("Potvrdite neovisnu recenziju, doprinos polju i ranije bodovanje.");
    return {patch,reason:reason.join(" "),source:ref.source};
  }
  Z.boduj={procijeni:proposal};
})(window.ZVANJE);
