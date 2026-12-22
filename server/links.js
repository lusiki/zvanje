"use strict";

const {Resolver} = require("node:dns/promises");
const {BlockList,isIP} = require("node:net");
const https = require("node:https");
const {adresa,MAX_BYTES} = require("../sustav/veze");

// Use only global unicast addresses. Also exclude IANA special-purpose networks,
// transition mechanisms and cloud infrastructure addresses. No IP literals.
const deny = new BlockList(), global6 = new BlockList();
global6.addSubnet("2000::",3,"ipv6");
for (const subnet of [
  "0.0.0.0/8","10.0.0.0/8","100.64.0.0/10","127.0.0.0/8","169.254.0.0/16","172.16.0.0/12",
  "192.0.0.0/24","192.0.2.0/24","192.31.196.0/24","192.52.193.0/24","192.88.99.0/24",
  "192.168.0.0/16","192.175.48.0/24","198.18.0.0/15","198.51.100.0/24","203.0.113.0/24",
  "224.0.0.0/4","240.0.0.0/4","168.63.129.16/32",
  "2001::/23","2001:db8::/32","2002::/16","2620:4f:8000::/48","3fff::/20"
]) {
  const [addr,bits]=subnet.split("/");
  deny.addSubnet(addr,Number(bits),isIP(addr)===4?"ipv4":"ipv6");
}
function permitted(ip) {
  if (typeof ip!=="string" || ip.includes("%")) return false;
  return isIP(ip)===4 ? !deny.check(ip,"ipv4") :
    isIP(ip)===6 && global6.check(ip,"ipv6") && !deny.check(ip,"ipv6");
}
function fail(status) { throw Object.assign(new Error("Cannot read public link"), {status}); }

async function addresses(hostname,signal) {
  const dns=new Resolver({timeout:3000, tries:1});
  const stop=()=>dns.cancel();
  signal.addEventListener("abort",stop,{once:true});
  // A relative name must not be completed with an internal DNS search suffix.
  const absolute=hostname+".";
  const missing=err=>{
    if (err.code==="ENODATA" || err.code==="ENOTFOUND") return [];
    throw err;
  };
  try {
    const results=await Promise.all([dns.resolve4(absolute).catch(missing),dns.resolve6(absolute).catch(missing)]);
    return results.flat();
  } finally { signal.removeEventListener("abort",stop); }
}

function get(options) {
  return new Promise((resolve,reject)=>{
    https.get(options,resolve).on("error",reject);
  });
}

async function download(input,signal,resolve,request) {
  let link=input;
  for (let hop=0; hop<=3; hop++) {
    signal.throwIfAborted();
    let url;
    try { url=new URL(adresa(link)); } catch { fail(400); }
    const ips=await resolve(url.hostname,signal);
    signal.throwIfAborted();
    if (!ips.length) fail(502);
    if (!ips.every(permitted)) fail(400);
    // Connect to the checked numeric address, with the original name for TLS and
    // HTTP. Never reuse connections, re-resolve, or forward any caller headers.
    const response=await request({
      hostname:ips[0], servername:url.hostname, port:443, path:url.pathname+url.search,
      agent:false, rejectUnauthorized:true, signal,
      headers:{Host:url.hostname, Accept:"text/html, application/xhtml+xml, application/pdf, text/plain",
        "Accept-Encoding":"identity", "User-Agent":"Zvanje/1.0 (user-requested public document)"}
    });
    try {
      const headers=response.headers;
      if ([301,302,303,307,308].includes(response.statusCode)) {
        if (!headers.location || hop>=3) fail(502);
        try { link=new URL(headers.location,url).href; } catch { fail(400); }
        continue;
      }
      if (response.statusCode!==200) fail(502);
      const content=(headers["content-type"] || "").toLowerCase();
      const type=content.split(";")[0].trim();
      if (!["text/html","application/xhtml+xml","application/pdf","text/plain"].includes(type)) fail(415);
      if (headers["content-encoding"] && headers["content-encoding"]!=="identity") fail(415);
      if (Number(headers["content-length"])>MAX_BYTES) fail(413);
      let size=0;
      const chunks=[];
      for await (const chunk of response) {
        size+=chunk.length;
        if (size>MAX_BYTES) fail(413);
        chunks.push(chunk);
      }
      if (!size) fail(502);
      const charset=content.match(/;\s*charset\s*=\s*["']?([\w.-]{1,32})/i)?.[1];
      return {url:url.href, type:type+(charset?"; charset="+charset:""), data:Buffer.concat(chunks,size)};
    } finally { response.destroy(); }
  }
}

function createLinkReader({resolve=addresses,request=get}={}) {
  return async (url,signal)=>{
    const deadline=AbortSignal.timeout(12000);
    try { return await download(url,AbortSignal.any([signal,deadline]),resolve,request); }
    catch (err) {
      if (deadline.aborted) fail(504);
      if ([400,413,415].includes(err?.status)) throw err;
      fail(502);
    }
  };
}

module.exports={createLinkReader};
