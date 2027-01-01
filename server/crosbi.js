"use strict";

// Shared by the Node readers and the standalone Worker. No case or account data.
const base="https://www.croris.hr/crosbi-api/";
const limit=6*1024*1024;
const id=n=>Number.isSafeInteger(n) && n>0 && n<=2147483647;
const text=(s,n=400)=>typeof s==="string" || typeof s==="number" ?
  String(s).replace(/<[^<>]{1,250}>/g," ").replace(/&(?:nbsp|#160);/gi," ").replace(/&quot;/gi,'"')
    .replace(/&amp;/gi,"&").replace(/\s+/g," ").trim().slice(0,n):"";
const list=v=>Array.isArray(v)?v:[];
function fail(status){throw Object.assign(Error("CroRIS"),{status});}

function person(data,number) {
  if (+data?.crorisId!==number || !Array.isArray(data.publikacijaList) ||
      !text(data.ime) || !text(data.prezime)) fail(502);
  const items=new Map();
  for (const p of data.publikacijaList) {
    if (!id(+p?.id)) fail(502);
    items.set(+p.id,{id:+p.id,naslov:text(p.naslov,1600),godina:text(p.godina,15)});
  }
  return {id:number,ime:text(data.ime)+" "+text(data.prezime),radovi:[...items.values()]};
}

// CroRIS Projekti uses a different module. No names, roles or embedded records leave this reader.
function project(data,number) {
  if(data?.id!==number || !Array.isArray(data.title)) fail(502);
  if(String(data.deleted).toLowerCase()==="true") fail(404);
  const titles=data.title.filter(t=>typeof t?.naziv==="string" && text(t.naziv));
  const title=titles.find(t=>t.cfLangCode==="hr") || titles.find(t=>t.original===true || t.cfTrans==="o") || titles[0];
  if(!title) fail(502);
  return {id:number,naslov:text(title.naziv,1600),akronim:text(data.acro,160),
    pocetak:text(data.pocetak,30),kraj:text(data.kraj,30)};
}

function publication(data,number,personId,adresa) {
  if (+data?.crosbiId!==number) fail(502);
  const roles=list(data.osobeResources?._embedded?.osobe)
    .filter(x=>+x?.crorisId===personId).map(x=>text(x.funkcija?.naziv,80)).filter(Boolean);
  const original=xs=>list(xs).find(t=>t?.original===true || t?.cfTrans==="o") || list(xs)[0];
  const title=original(data.naslovi);
  const links=new Set();
  for(const entry of list(data.poveznice)) {
    if(typeof entry?.url!=="string" || !/^https:\/\//i.test(entry.url)) continue;
    try { links.add(adresa(entry.url)); } catch { continue; }
    if(links.size===5) break;
  }
  // Project only bibliographic fields. Never forward the person records, links or HAL body.
  const row={id:number,uloge:roles,naslov:text(data.naslov||title?.naziv,1600),
    jezikNaslova:text(title?.cfLangCode,12),sazetak:text(original(data.sazeci)?.naziv,12000),
    autori:text(data.autori,16000),indeksi:list(data.indeksiranost).map(s=>text(s,180)).filter(Boolean),
    poveznice:[...links],discipline:list(data.discipline).map(s=>text(s?.naziv,120)).filter(Boolean).slice(0,12),
    skup:text(list(data.skup)[0]?.naziv),kljucne:text(original(data.kljucneRijeci)?.naziv,1000)};
  for(const key of ["vrsta","tip","godina","casopis","nadredenaPublikacija","volumen","svescic","stranice",
    "pocetnaStranica","zavrsnaStranica","doi","issn","eissn","isbn","status","mjesto","izdavac","datum"]) {
    if (text(data[key])) row[key]=text(data[key]);
  }
  return row;
}

function pause(ms,signal) {
  return new Promise(resolve=>{
    const timer=setTimeout(done,ms);
    function done(){
      clearTimeout(timer);
      signal.removeEventListener("abort",done);
      resolve();
    }
    signal.addEventListener("abort",done,{once:true});
  });
}

function createCrosbiReader(adresa,{request=fetch,interval=700}={}) {
  // CROSBI allows 100 requests per minute per IP. Space starts per process or Worker isolate.
  let next=0;
  return async function read(input,signal) {
    const isProject=id(input?.projekt),isHrcak=id(input?.hrcak);
    if(isProject||isHrcak ? Object.keys(input).length!==1 :
        !id(input?.osoba) || Object.keys(input).some(k=>!["osoba","publikacija"].includes(k))) fail(400);
    const detail=Object.hasOwn(input,"publikacija");
    if(detail && !id(input.publikacija)) fail(400);
    const wait=Math.max(0,next-Date.now());
    if(wait>5000) fail(429);
    next=Date.now()+wait+interval;
    const timeout=AbortSignal.timeout(18000);
    const stop=AbortSignal.any([signal,timeout]);
    try {
      if(wait && !stop.aborted) await pause(wait,stop);
      stop.throwIfAborted();
      const url=isHrcak?"https://hrcak.srce.hr/oai/?verb=GetRecord&metadataPrefix=oai_dc&identifier=oai:hrcak.srce.hr:"+input.hrcak:
        isProject?"https://www.croris.hr/projekti-api/projekt/"+input.projekt:
        base+(detail?"publikacija/"+input.publikacija:"osoba/"+input.osoba);
      const response=await request(url,{method:"GET",signal:stop,credentials:"omit",redirect:"error",cache:"no-store",
        headers:{Accept:isHrcak?"application/xml, text/xml":"application/hal+json, application/json",
          "User-Agent":isHrcak?"Zvanje/2 (user-requested Hrcak metadata)":"Zvanje/2 (user-requested CroRIS lookup)"}});
      if(!response.ok) {
        await response.body?.cancel();
        if(response.status===429) next=Math.max(next,Date.now()+60000);
        fail([429,404].includes(response.status)?response.status:502);
      }
      const mime=isHrcak?/^(?:text|application)\/xml\s*(?:;|$)/i:/^application\/(?:hal\+)?json\s*(?:;|$)/i;
      const max=isHrcak?1024*1024:limit;
      if(!mime.test(response.headers.get("content-type")||"")) {
        await response.body?.cancel(); fail(502);
      }
      if(Number(response.headers.get("content-length"))>max) {
        await response.body?.cancel(); fail(413);
      }
      const decoder=new TextDecoder("utf-8",{fatal:true}), parts=[];
      let size=0;
      for await(const part of response.body) {
        size+=part.length;
        if(size>max) fail(413);
        parts.push(decoder.decode(part,{stream:true}));
      }
      parts.push(decoder.decode());
      // One public metadata record only. The client verifies the XML namespaces and record ID.
      if(isHrcak) {
        const xml=parts.join("");
        if(/<!DOCTYPE|<!ENTITY/i.test(xml))fail(502);
        if(/<error\s+code="idDoesNotExist"/.test(xml))fail(404);
        return {id:input.hrcak,xml};
      }
      const data=JSON.parse(parts.join(""));
      if(isProject) return project(data,input.projekt);
      return detail?publication(data,input.publikacija,input.osoba,adresa):person(data,input.osoba);
    } catch(err) {
      if(timeout.aborted) fail(504);
      fail([404,413,429].includes(err?.status)?err.status:502);
    }
  };
}

// Node adapter
function createCrosbi(options) {
  return createCrosbiReader(require("../sustav/veze").adresa,options);
}
module.exports={createCrosbi,createCrosbiReader};
