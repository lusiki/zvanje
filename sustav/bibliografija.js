/* Prijedlozi iz ispisa CroRIS-a. Redoslijed i godina potječu iz ispisa, ne iz vrednovanja. */
(function(Z){
  "use strict";
  const clean=s=>String(s??"").normalize("NFC").replace(/\s+/g," ").trim();
  const key=s=>clean(s).toLowerCase().replace(/[^\p{L}\d]/gu,"");
  const doi=s=>clean(s).replace(/-\s+(?=\d)/g,"-").match(/\b10\.\d{4,9}\/[^\s<>"]+/i)?.[0].replace(/[.,;:]+$/,"")||"";
  const group=/^(Prilog u (knjizi|časopisu)|Prilog sa skupa.*|Druge vrste radova|Ocjenski radovi|Knjiga)$/i;
  const category=/^(Izvorni znanstveni rad|Pregledni rad.*|Prethodno (priopćenje|saopćenje)|Stručni rad|Ostalo|Stručna ekspertiza|Sažetak.*|Ostali članci.*|Prikaz,.*|Neobjavljeni prilog.*|Doktorski rad|Poglavlje.*|Znanstvena monografija)$/i;
  function parse(text,person){
    const lines=text.replace(/\r/g,"\n").split("\n").map(clean).filter(Boolean);
    const name=lines[0]?.match(/^Ispis radova za osobu\s*:\s*(.+)$/i)?.[1];
    if(!name)return null;
    const mbz=lines[1]?.match(/^Matični broj znanstvenika\s*:\s*(\d+)$/i)?.[1]||"";
    if(!key(person.ime)||key(name)!==key(person.ime) || (person.mbz && clean(person.mbz)!==mbz))
      return {error:"Ime ili matični broj u ispisu razlikuje se od podataka na zaslonu Početak."};
    let section="",kind="",current=null,total=null;
    const items=[],papers=[];
    for(const line of lines.slice(1)){
      if(/^Dokument generiran\s*:/i.test(line))continue;
      const end=line.match(/^Ukupan broj publikacija\s*:\s*(\d+)/i);
      if(end){total=+end[1];break;}
      if(group.test(line)){section=line;kind="";current=null;continue;}
      if(category.test(line)){kind=line;current=null;continue;}
      const start=line.match(/^\d{1,4}\.\s+(\p{L}.+)$/u);
      if(start&&!/^doi\s*:/i.test(start[1])&&section){
        current={section,kind,authors:start[1],lines:[],number:items.length+1};
        items.push(current);
      }else if(current){
        if(!current.lines.length && /[;,]$/.test(current.authors))current.authors+=" "+line;
        else current.lines.push(line);
      }
    }
    for(const item of items){
      const {section,kind,number}=item;
      if(/ocjenski|neobjavljen/i.test(section)||/^sažetak/i.test(kind))continue;
      const raw=clean(item.lines.join(" ")),split=raw.indexOf("//");
      if(split<=0)continue;
      const naslov=clean(raw.slice(0,split)),ref=clean(raw.slice(split+2));
      const izdanje=ref.split(/\bdoi\s*:/i)[0].trim();
      const year=izdanje.match(/\(((?:19|20)\d{2})\)/)?.[1]||
        [...izdanje.matchAll(/,\s*((?:19|20)\d{2})\b/g)].at(-1)?.[1];
      if(!year||!naslov||!izdanje)continue;
      let autori=item.authors.replace(/(\p{L})-\s+(?=\p{L})/gu,"$1-").split(/\s*;\s*/).filter(Boolean).map(s=>clean(s.split(/\s*,\s*/).reverse().join(" ")));
      if(autori.length===2&&!item.authors.includes(",")&&key(autori.slice().reverse().join(" "))===key(name))autori=[name];
      const journal=/časopisu/i.test(section),zbornik=/u zborniku/i.test(section);
      const vrsta=/knjizi/i.test(section)?"poglavlje":/^knjiga$/i.test(section)?"knjiga":
        /working paper|radni materijali/i.test(izdanje)?"radni_rad":"clanak";
      const casopis=clean(journal?izdanje.split(/,\s*(?:\d|\()/)[0]:izdanje.split(/ \/ |\.\s+\p{Lu}[^:]{1,30}:/u)[0]);
      const pages=izdanje.match(/(?:;|str\.)\s*(\d+\s*[-–]\s*\d+)/)?.[1]?.replace(/\s/g,"")||"";
      const scientific=/^(Izvorni znanstveni|Pregledni rad|Prethodno )/i.test(kind);
      const known=autori.some(s=>key(s)===key(name));
      const label=[section,kind].filter(Boolean).join(" · ");
      papers.push({number,known,scientific,label,row:{naslov,autori,broj_autora:autori.length,
        godina:+year,doi:doi(ref)||null,casopis,izdanje,vrsta,zbornik,
        status_objave:journal&&!pages&&/\(\d{4}\),?$/.test(izdanje)?"u_postupku":"objavljen",
        prikaz:{vrsta_rada:label,stranice:pages}}});
    }
    return {name,mbz,total,seen:items.length,papers};
  }

  // Ne biramo kvartil. Različiti izvori, kategorije i godine mogu dati različite rezultate.
  function library(text){
    const list=[];
    for(const part of text.split(/(?:^|\n)\s*Title:\s*/i).slice(1)){
      const title=clean(part.split(/Author\(s\)\s*:/i)[0].replace(/<\/?i>/gi,""));
      if(!/Author\(s\)\s*:/i.test(part)||!/Source\s*:/i.test(part))continue;
      const block=part.split(/\n\s*(?:Radovi zastupljeni|Za istinitost|Ostali radovi)/i)[0];
      const authors=clean(block.match(/Author\(s\)\s*:\s*([\s\S]*?)Source\s*:/i)?.[1]).split(/Edited by:/i)[0].trim();
      list.push({title,authors,doi:doi(block),year:block.match(/Published Date\s*:\s*(\d{4})/i)?.[1],
        quartiles:[...new Set(block.match(/\bQ[1-4]\b/g)||[])],
        accepted:/prihvaćen za objav/i.test(block)});
    }
    return list;
  }
  function link(paper,refs,source){
    const r=paper.row;
    let note="CroRIS · zapis "+paper.number+" · "+source;
    if(!paper.known)note+=". Provjerite popis autora.";
    for(const ref of refs){
      const byDoi=!!r.doi && r.doi.toLowerCase()===ref.doi.toLowerCase();
      if(!byDoi && key(r.naslov)!==key(ref.title))continue;
      const different=ref.year&&+ref.year!==r.godina;
      note+="\n"+ref.file+" ("+(byDoi?"DOI":"naslov")+")";
      if(ref.quartiles.length)note+=" · provjeriti "+ref.quartiles.join(", ");
      if(different)note+=" · druga godina "+ref.year;
      if(ref.doi&&r.doi&&!byDoi)note+=" · drugi DOI";
      if(ref.authors){
        note+=" · autori prema potvrdi "+ref.authors;
        const names=[...ref.authors.matchAll(/\(([^(),]+),\s*([^()]+)\)/g)].map(m=>m[2]+" "+m[1]);
        const norm=s=>key(s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[đĐ]/g,"d"));
        if(names.length && names.length!==r.autori.length){
          note+=" · RAZLIČIT BROJ AUTORA. Provjerite autorstvo prije uvoza.";
          paper.hold=true;
        }else if(names.length && names.some((n,i)=>norm(n)!==norm(r.autori[i])))note+=" · provjerite zapis i redoslijed imena";
        if(names.length===r.autori.length)r.autori=r.autori.map((n,i)=>{
          const parts=n.split(" ");
          return parts.length===2 && norm(parts.slice().reverse().join(" "))===norm(names[i]) ? parts.reverse().join(" ") : n;
        });
      }
      if(ref.accepted&&!different&&(!r.doi||!ref.doi||byDoi)){
        r.status_objave="prihvacen";
        note+=" · prihvaćen, provjeriti datum i redoslijed autora u rukopisu";
      }
    }
    r.prikaz.dokaz=note;
    return note;
  }
  function record(r,oznaka,uid){
    return {uid,oznaka,kratki_naslov:r.naslov.slice(0,90),casopis_kljuc:"",skupina:null,kvartil:null,
      samostalni:false,glavni_autor:false,hrvatski:false,wos_scopus:false,urednik:false,ubrojen:false,
      stanje:"otvoreno",dopune:[],pitanja:[],datoteka:null,url:null,razdoblje:"nakon",
      autorstvo_dokumentirano:false,recenziran:false,datum_objave:null,datum_prihvata:null,ranije_bodovan:null,
      razlog_iskljucenja:"Provjeriti autorstvo, status objave, razdoblje, ranije bodovanje i kategoriju.",dokazi:[],
      dodan_u_aplikaciji:true,...r};
  }
  Z.bibliografija={parse,library,link,record,key,doi};
  if(typeof module!=="undefined"&&module.exports)module.exports=Z.bibliografija;
})(typeof window==="undefined"?{}:window.ZVANJE);
