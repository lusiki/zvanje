/* Čitač javnih profila i bibliografije. Pri izgradnji se uključuju ista
   funkcija ZVANJE.profil.izvor iz obrasca i čitač bibliografije iz Nodea. */
import {createCrosbiReader} from "./crosbi.js";

const ORIGIN = "https://lusiki.github.io";
const MAX_HTML = 6 * 1024 * 1024;
const MAX_INPUT = 4096;
const MAX_MS = 12000;
const REDIRECT = [301,302,303,307,308];
const FIELDS = ["ime","titula","ustanova","jedinica","mjesto","sadasnje","croris","mbz"];
const RESOLVER = /^https:\/\/www\.croris\.hr\/osobe\/profil\/resolve\/irb\/crosbi\/\d{1,15}$/;
const CRORIS = /^https:\/\/(?:www\.)?croris\.hr\/osobe\/profil\/\d{1,15}$/;
const MESSAGES = {
  400:"Unesite javnu HTTPS poveznicu na profil jedne osobe.",
  403:"Pristup čitaču dopušten je iz aplikacije Zvanje.",
  404:"Nepoznata adresa.",
  405:"Za dohvat koristite POST.",
  413:"Poveznica ili stranica je prevelika.",
  415:"Očekuje se javna HTML stranica profila i zahtjev u obliku JSON.",
  502:"Javna stranica nije dostupna čitaču.",
  504:"Isteklo je vrijeme za čitanje profila."
};
const CROSBI_MESSAGES = {
  400:"Provjerite oznaku projekta ili oznake osobe i rada.",
  404:"CroRIS nije pronašao zapis.",
  413:"Zahtjev ili zapis je prevelik.",
  415:"Očekuje se zahtjev u obliku JSON.",
  429:"Previše dohvata. Pokušajte ponovno za minutu.",
  502:"CroRIS trenutačno nije dostupan.",
  504:"CroRIS nije odgovorio na vrijeme."
};
class ReaderError extends Error {
  constructor(status) { super(MESSAGES[status]); this.status = status; }
}
function fail(status) { throw new ReaderError(status); }
function address(value, base) {
  if (typeof value !== "string" || !value.trim() || value.length > MAX_INPUT ||
      /[\x00-\x1f\x7f\\]/.test(value) || (!base && !/^https:\/\//i.test(value))) fail(400);
  let u;
  try { u = new URL(value,base); } catch { fail(400); }
  const host=u.hostname, labels=host.split(".");
  if (u.protocol!=="https:" || u.port || u.username || u.password ||
      host.length>253 || labels.length<2 || !/^[a-z]{2,63}$|^xn--[a-z0-9-]+$/i.test(labels.at(-1)) ||
      labels.some(x=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(x)) ||
      /\.(localhost|local|internal|onion|intranet|lan|home|private|corp|arpa|invalid|test|example)$/i.test(host) ||
      /(^|\.)(nip\.io|sslip\.io|localtest\.me|lvh\.me|localhost\.direct)$/i.test(host)) fail(400);
  u.hash="";
  if (u.href.length>MAX_INPUT) fail(400);
  return u.href;
}

function discard(body) { if (body) body.cancel().catch(()=>{}); }
async function read(message,limit,signal) {
  if (Number(message.headers.get("content-length"))>limit) {
    discard(message.body);
    fail(413);
  }
  if (!message.body) fail(400);
  const reader=message.body.getReader(), chunks=[];
  const cancel=()=>reader.cancel().catch(()=>{});
  signal.addEventListener("abort",cancel,{once:true});
  let size=0;
  try {
    while (!signal.aborted) {
      const {done,value}=await reader.read();
      if (done) break;
      size+=value.byteLength;
      if (size>limit) { cancel(); fail(413); }
      chunks.push(value);
    }
    if (signal.aborted) fail(504);
    const out=new Uint8Array(size);
    let at=0;
    for (const part of chunks) { out.set(part,at); at+=part.byteLength; }
    return out;
  } finally { signal.removeEventListener("abort",cancel); }
}

// Preusmjeravanja prolaze istu provjeru kao početna adresa. Koristi se
// isključivo javni fetch radnika, bez privatnih mrežnih veza i zaglavlja pozivatelja.
function get(url,signal) {
  return fetch(url,{method:"GET",redirect:"manual",signal,cache:"no-store",
    headers:{Accept:"text/html, application/xhtml+xml","User-Agent":"Zvanje/1.0 (public profile)"}});
}
async function download(url,signal) {
  for (let hop=0; hop<=3; hop++) {
    const response=await get(url,signal);
    if (REDIRECT.includes(response.status)) {
      discard(response.body);
      if (hop===3 || !response.headers.get("location")) fail(502);
      url=address(response.headers.get("location"),url);
      continue;
    }
    if (response.status!==200 || !response.body) { discard(response.body); fail(502); }
    const type=response.headers.get("content-type") || "";
    if (!/^(?:text\/html|application\/xhtml\+xml)\s*(?:;|$)/i.test(type)) {
      discard(response.body);
      fail(415);
    }
    const charset=type.match(/;\s*charset\s*=\s*["']?([\w.-]{1,32})/i)?.[1] || "utf-8";
    const bytes=await read(response,MAX_HTML,signal);
    if (!bytes.length) fail(502);
    let html;
    try { html=new TextDecoder(charset).decode(bytes); } catch { fail(415); }
    return {url,html};
  }
}

// Iz starog identifikatora ne smije se zaključiti nova oznaka osobe.
// Prihvatljiv je samo izravni odgovor službenog pretvornika s osobnim profilom.
async function resolveLegacy(url,signal) {
  if (!RESOLVER.test(url)) return url;
  try {
    const reply=await get(url,signal);
    discard(reply.body);
    if (REDIRECT.includes(reply.status)) {
      const target=address(reply.headers.get("location"),url);
      if (CRORIS.test(target)) return target;
    }
  } catch { /* Zadrži službenu poveznicu ako pretvorba ne uspije. */ }
  return url;
}

const BLOCK=/^(?:br|p|div|section|main|article|header|address|li|dt|dd|tr|h[1-6]|pre|blockquote)$/;
const SKIP=/^(?:script|style|noscript|svg|iframe|canvas|object|textarea|select|button|template|nav)$/;
const VOID=/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/;
const META=/^(?:profile:(?:first_name|last_name)|og:(?:title|site_name)|name|jobtitle|affiliation|worksfor|citation_author_institution|department)$/;
const named={amp:"&",nbsp:" ",quot:'"',apos:"'",lt:"<",gt:">",ndash:"–",mdash:"—",ccaron:"č",Ccaron:"Č",cacute:"ć",Cacute:"Ć",scaron:"š",Scaron:"Š",zcaron:"ž",Zcaron:"Ž",dstrok:"đ",Dstrok:"Đ"};
function decode(s) {
  return s.replace(/&(#x[a-f0-9]{1,6}|#\d{1,7}|[a-z]{2,12});/ig,(original,key)=>{
    if (key[0]!=="#") return Object.hasOwn(named,key)?named[key]:original;
    const value=Number(key.slice(1).replace(/^x/i,"0x"));
    return value>0 && value<=0x10ffff ? String.fromCodePoint(value) : original;
  });
}
const clean=s=>decode(s).replace(/\s+/g," ").trim().slice(0,1200);

async function extract({url,html}) {
  const links=[],jsonld=[],podnaslovi=[],fields=new Map(),parts=[];
  const meta=key=>fields.get(key.toLowerCase()) || [];
  function add(key,value) {
    key=key?.trim().toLowerCase();
    if (!key || !META.test(key) || !value || meta(key).length>=16) return;
    const text=clean(value);
    if (text) fields.set(key,[...meta(key),text]);
  }
  function collect(value,depth=0) {
    if (!value || typeof value!=="object" || depth>8 || jsonld.length>=300) return;
    if (Array.isArray(value)) {
      for (const item of value.slice(0,300)) collect(item,depth+1);
      return;
    }
    jsonld.push(value);
    collect(value["@graph"],depth+1);
    collect(value.mainEntity,depth+1);
  }
  let title="",h1="",mainH1="",insideMain=0,skip=false,script=null,heading=null,item=null;
  let tags=0,size=0;
  function append(text) {
    if (size>=320000) return;
    const chunk=text.slice(0,320000-size);
    if (chunk) { parts.push(chunk); size+=chunk.length; }
  }
  // Tekst jednog čvora može stići u više dijelova. Entitete i JSON-LD čitamo
  // tek nakon spajanja. Nijedan dio stranice ne umeće se u DOM niti izvršava.
  const rewriter=new HTMLRewriter().on("*",{element(el) {
    if (++tags>80000) fail(413);
    if (skip) return;
    const tag=el.tagName.toLowerCase(), attr=name=>el.getAttribute(name) || "";
    const hidden=el.hasAttribute("hidden") || /^true$/i.test(attr("aria-hidden")) ||
      /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(attr("style"));
    if (!hidden && tag==="script" && attr("type").split(";")[0].trim().toLowerCase()==="application/ld+json") {
      script="";
      el.onEndTag(()=>{
        if (script.length<=1024*1024) {
          try { collect(JSON.parse(script)); } catch { /* Neispravan JSON-LD. */ }
        }
        script=null;
      });
      return;
    }
    if (hidden || SKIP.test(tag)) {
      if (!VOID.test(tag)) { skip=true; el.onEndTag(()=>{skip=false;}); }
      return;
    }
    if (tag==="meta") add(attr("name")||attr("property"),attr("content"));
    if (links.length<500 && (tag==="a" || (tag==="link" && attr("rel")==="canonical")) && attr("href")) {
      try {
        const link=new URL(decode(attr("href")),url);
        if (/^https?:$/.test(link.protocol) && !link.username && !link.password && link.href.length<=4096)
          links.push({href:link.href});
      } catch { /* Zanemari neispravnu poveznicu. */ }
    }
    const props=attr("itemprop").toLowerCase().split(/\s+/).filter(k=>META.test(k)).slice(0,8);
    const value=attr("content") || attr("datetime");
    if (value) for (const k of props) add(k,value);
    const block=BLOCK.test(tag);
    if (block) append("\n");
    if (tag==="td" || tag==="th") append(" ");
    if (VOID.test(tag)) return;
    const isMain=tag==="main" || tag==="article";
    if (isMain) insideMain++;
    const capture=!heading && /^(title|h1|h2)$/.test(tag);
    if (capture) heading={tag,text:""};
    const prop=!item && props.length && !value;
    if (prop) item={text:""};
    if (block || capture || prop) el.onEndTag(()=>{
      if (isMain) insideMain--;
      if (capture) {
        const text=clean(heading.text);
        if (tag==="title") title ||= text;
        if (tag==="h1") { h1 ||= text; if (insideMain) mainH1 ||= text; }
        if (tag==="h2" && podnaslovi.length<40) podnaslovi.push(text);
        heading=null;
      }
      if (prop) { for (const k of props) add(k,item.text); item=null; }
      if (block) append("\n");
    });
  }}).onDocument({text(chunk) {
    if (skip || !chunk.text) return;
    if (script!==null) {
      if (script.length<=1024*1024) script+=chunk.text;
      return;
    }
    if (heading && heading.text.length<2400) heading.text+=chunk.text;
    if (item && item.text.length<2400) item.text+=chunk.text;
    if (heading?.tag!=="title") append(chunk.text.replace(/\s+/g," "));
  }});
  const output=rewriter.transform(new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8"}}));
  await output.body.pipeTo(new WritableStream({write(){}}));
  const text=parts.join("").split("\n").map(clean).filter(Boolean).join("\n").slice(0,90000);
  const proposed=globalThis.ZVANJE.profil.izvor({url,text,title,h1:mainH1||h1,podnaslovi,meta,jsonld,links});
  const profil={};
  for (const key of FIELDS) {
    const value=proposed[key];
    if (typeof value==="string" && value.trim()) profil[key]=value.trim().slice(0,300);
  }
  return profil;
}

// Worker podržava "manual" i u okruženjima bez opcije "error".
// Čitač odbija svaki odgovor 3xx bez slanja dodatnog zahtjeva.
const bibliography=createCrosbiReader(address,{
  request:(url,options)=>fetch(url,{...options,redirect:"manual"})
});

export default {
  async fetch(request) {
    const path=new URL(request.url);
    const crosbi=path.pathname==="/crosbi" && !path.search;
    const headers={"Cache-Control":"no-store",Vary:"Origin","X-Content-Type-Options":"nosniff"};
    const error=status=>Response.json({error:(crosbi && CROSBI_MESSAGES[status]) || MESSAGES[status]},{status,headers});
    if (path.pathname==="/" && request.method==="GET") {
      return new Response("Zvanje · Čitač javnih profila, radova i projekata\nU aplikaciji Zvanje zalijepite poveznicu na javni profil. Dohvat radova ili projekta iz CroRIS-a pokrećete zasebno. Za članak na Hrčku koristi se broj zapisa OAI-PMH. Čitač ne sprema dohvaćene zapise.",{headers});
    }
    if (!crosbi && (path.pathname!=="/profil" || path.search)) return error(404);
    if (request.headers.get("Origin")!==ORIGIN) return error(403);
    headers["Access-Control-Allow-Origin"]=ORIGIN;
    if (request.method==="OPTIONS") {
      const method=request.headers.get("Access-Control-Request-Method");
      if (method && method!=="POST") return error(405);
      return new Response(null,{status:204,headers:{...headers,"Access-Control-Allow-Methods":"POST",
        "Access-Control-Allow-Headers":"Content-Type","Access-Control-Max-Age":"600"}});
    }
    if (request.method!=="POST") return error(405);
    if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase()!=="application/json") return error(415);
    const controller=new AbortController(), signal=controller.signal;
    const abort=()=>controller.abort(), timer=setTimeout(abort,crosbi?18000:MAX_MS);
    request.signal?.addEventListener("abort",abort,{once:true});
    try {
      if (request.signal?.aborted) fail(504);
      const bytes=await read(request,MAX_INPUT,signal);
      let body;
      try { body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)); } catch { fail(400); }
      if (crosbi) return Response.json(await bibliography(body,signal),{headers});
      if (!body || Object.keys(body).length!==1 || !Object.hasOwn(body,"url")) fail(400);
      const page=await download(address(body.url),signal);
      const profil=await extract(page);
      if (RESOLVER.test(profil.croris)) profil.croris=await resolveLegacy(profil.croris,signal);
      return Response.json({url:page.url,profil},{headers});
    } catch (e) {
      const known=e instanceof ReaderError || (crosbi && Object.hasOwn(CROSBI_MESSAGES,e?.status));
      if (crosbi && e?.status===429) headers["Retry-After"]="60";
      return error(signal.aborted ? 504 : known ? e.status : 502);
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener("abort",abort);
    }
  }
};
