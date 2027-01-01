/* Lokalni bibliografski uvoz, OAI-PMH i obavijesti uz DOI. Podaci nisu odluka o radu. */
(function(Z) {
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const U=node?require("./uvoz.js"):Z.uvoz;
  const formati=["CSL-JSON","BibTeX","RIS"];
  const cisto=(v,n=380)=>(typeof v==="string"||typeof v==="number")?
    String(v).replace(/[\u0000-\u001f\s]+/g," ").trim().slice(0,n):"";
  const spoji=(xs,znak=" ")=>xs.filter(Boolean).join(znak);
  const datum=d=>{
    if(!Array.isArray(d)||!Number.isInteger(+d[0])||+d[0]<1900||+d[0]>2100)return null;
    const [g,m,dan]=d.map(Number);
    if(!Number.isInteger(m)||!Number.isInteger(dan)||m<1||m>12||dan<1||dan>31)return null;
    const t=new Date(Date.UTC(g,m-1,dan));
    return t.getUTCMonth()===m-1?t.toISOString().slice(0,10):null;
  };
  const vrste={"article-journal":"clanak","paper-conference":"clanak",book:"knjiga",chapter:"poglavlje"};
  function nacrti({rows,veliko},format){
    if(veliko||rows?.length>1000)throw Error("Izvezite do 1 000 zapisa odjednom.");
    if(!formati.includes(format)||!Array.isArray(rows)||!rows.length)
      throw Error("Nije prepoznat bibliografski izvoz. Provjerite format i sadržaj datoteke.");
    return rows.map((z,i)=>{
      const naslov=cisto(z?.title,1201).replace(/<\/?(?:i|b|sup|sub|em|strong)>/gi,"").trim();
      if(!naslov||naslov.length>1200)throw Error("Provjerite naslov zapisa "+(i+1)+" i duljinu do 1 200 znakova.");
      const t=cisto(z.type,60);
      if(!t||!Array.isArray(z.author??[])||z.author?.length>U.NAJVISE_AUTORA)
        throw Error("Provjerite vrstu i popis autora zapisa "+(i+1)+".");
      const autori=(z.author||[]).map(a=>cisto(a?.literal)||spoji(
        [a?.given,a?.["dropping-particle"],a?.["non-dropping-particle"],a?.family,a?.suffix].map(v=>cisto(v,120))));
      if(autori.some(s=>!s))throw Error("Nepotpuno ime autora uz zapis "+(i+1)+".");
      const dd=z.issued?.["date-parts"]?.[0],g=Array.isArray(dd)?Number(dd[0]):NaN;
      const godina=Number.isInteger(g)&&g>=1900&&g<=2100?g:null;
      const casopis=cisto(z["container-title"]), stranice=cisto(z.page,90), iz= cisto(z.publisher);
      const vol=cisto(z.volume,50), br=cisto(z.issue,50), broj=spoji([vol,br&&"("+br+")",godina]);
      const izdanje=spoji([casopis||iz,broj,stranice&&"str. "+stranice],", ");
      let url=null;
      try{if(typeof z.URL==="string"&&/^https:\/\//i.test(z.URL))url=Z.veze.adresa(z.URL);}catch{}
      return {naslov,autori,broj_autora:autori.length||null,godina,datum_objave:datum(dd),
        casopis,izdanje,url,doi:U.doi(cisto(z.DOI))||U.doi(url)||null,sazetak:cisto(z.abstract,12000),
        vrsta:Object.hasOwn(vrste,t)?vrste[t]:null,zbornik:t==="paper-conference",
        status_objave:null,recenziran:null,ranije_bodovan:null,
        prikaz:{izdavac:iz,broj_godina:broj,stranice,issn:cisto(z.ISSN),isbn:cisto(z.ISBN)},
        crosbi:{izvor:format,ceka:true,autor:false,opis:"Provjerite redoslijed autora, vrstu i status objave."}};
    });
  }
  // Čitač Citation.js učitava se tek pri prvom uvozu bibliografije, da ne opterećuje svako otvaranje aplikacije.
  let citati;
  function ucitajCitate(){
    if(Z.citatiRadnik)return Promise.resolve();
    return citati||(citati=new Promise((ok,fail)=>{
      const s=document.createElement("script");
      s.src=new URL("sustav/citati.min.js?v="+encodeURIComponent(Z.motor?.INACICA?.oznaka||""),document.baseURI).href;
      s.onload=()=>Z.citatiRadnik?ok():fail(Error("Nedostaje lokalni čitač Citation.js. Ponovno otvorite aplikaciju."));
      s.onerror=()=>{citati=null;s.remove();fail(Error("Lokalni čitač Citation.js nije učitan. Provjerite vezu pa pokušajte ponovno."))};
      document.head.append(s);
    }));
  }
  async function datoteka(file){
    if(file.size>2*1024*1024)throw Error("Odaberite datoteku do 2 MB.");
    const format=/\.(bib|bibtex)$/i.test(file.name)?"BibTeX":/\.ris$/i.test(file.name)?"RIS":/\.json$/i.test(file.name)?"CSL-JSON":null;
    if(!format)throw Error("Odaberite CSL-JSON (.json), BibTeX (.bib) ili RIS (.ris).");
    const tekst=(await file.text()).trim().replace(/\r\n?/g,"\n");
    if(!tekst||/[\0\uFFFD]/.test(tekst))throw Error("Provjerite postoji li tekst u datoteci i je li kodiran u UTF-8.");
    if(format==="RIS"&&(!/^TY  - /m.test(tekst)||!/^ER  -\s*$/m.test(tekst)||
      (tekst.match(/^TY  - /gm)||[]).length!==(tekst.match(/^ER  -\s*$/gm)||[]).length))
      throw Error("Provjerite početak i kraj svakog zapisa u datoteci RIS.");
    await ucitajCitate();
    const lokacija=URL.createObjectURL(new Blob([Z.citatiRadnik],{type:"text/javascript"}));
    let radnik,timer;
    try {
      radnik=new Worker(lokacija);
      const data=await new Promise((resolve,reject)=>{
        timer=setTimeout(()=>reject(Error("Obrada traje predugo. Izvezite manje zapisa.")),12000);
        radnik.onmessage=ev=>resolve(ev.data);
        radnik.onerror=()=>reject(Error("Čitanje nije uspjelo. Provjerite izvoz i format datoteke."));
        radnik.postMessage({format,tekst});
      });
      return nacrti(data,format);
    } finally {clearTimeout(timer);radnik?.terminate();URL.revokeObjectURL(lokacija);}
  }

  const hrcakNaziv="Hrčak – Portal hrvatskih znanstvenih i stručnih časopisa";
  const hrcakUrl=id=>"https://hrcak.srce.hr/"+id;
  function hrcakId(url){
    const id=String(url).match(/^https:\/\/hrcak\.srce\.hr\/(?:(?:en|hr)\/)?([1-9]\d{0,9})\/?(?:[?#].*)?$/i)?.[1];
    return +id<=2147483647?+id:null;
  }
  // Identifikator priloga /file/ nije identifikator OAI zapisa.
  function hrcak(xml,broj){
    const greska=()=>Error("Provjerite OAI-PMH zapis Hrčka. Potreban je jedan članak u obliku oai_dc.");
    if(typeof xml!=="string"||xml.length>1024*1024||/<!DOCTYPE|<!ENTITY/i.test(xml)) throw greska();
    const doc=new DOMParser().parseFromString(xml.replace(/<\?xml-stylesheet[\s\S]*?\?>/gi,""),"application/xml");
    const oai="http://www.openarchives.org/OAI/2.0/",dc="http://purl.org/dc/elements/1.1/";
    const zapisi=doc.getElementsByTagNameNS(oai,"record");
    if(doc.querySelector("parsererror")||zapisi.length!==1||doc.getElementsByTagNameNS(oai,"error").length)throw greska();
    const zapis=zapisi[0], glava=zapis.getElementsByTagNameNS(oai,"header")[0];
    const oznaka=glava?.getElementsByTagNameNS(oai,"identifier")[0]?.textContent?.trim();
    const id=Number(oznaka?.match(/^oai:hrcak\.srce\.hr:([1-9]\d*)$/)?.[1]);
    if(!Number.isSafeInteger(id)||id>2147483647||broj!=null&&id!==broj||glava.getAttribute("status")==="deleted")throw greska();
    const meta=zapis.getElementsByTagNameNS(oai,"metadata")[0];
    if(!meta)throw greska();
    const polja=k=>[...meta.getElementsByTagNameNS(dc,k)];
    const sve=k=>polja(k).map(x=>cisto(x.textContent,1000)).filter(Boolean);
    const jezik=sve("language")[0];
    const odaberi=(k,n)=>{
      const a=polja(k), v=a.find(x=>jezik&&x.getAttribute("xml:lang")===jezik)||a[0];
      return cisto(v?.textContent,n);
    };
    const naslov=odaberi("title",1200),ids=sve("identifier");
    if(!naslov||ids.some(x=>hrcakId(x)&&hrcakId(x)!==id))throw greska();
    const autori=sve("creator").map(v=>{
      const dio=v.split(/\s*,\s*/);
      return dio.length===2?dio.reverse().join(" "):v;
    });
    const god=Number(sve("date")[0]?.match(/^(\d{4})(?:-|$)/)?.[1]);
    const godina=god>=1900&&god<=2100?god:null;
    const izvori=sve("source"),casopis=izvori.find(v=>!/^(?:ISSN|Volume |Issue |Pages? )/i.test(v))||"";
    const svezak=izvori.find(v=>/^Volume /i.test(v))?.slice(7),br=izvori.find(v=>/^Issue /i.test(v))?.slice(6);
    const izdanje=spoji([casopis,spoji([svezak,br&&"("+br+")",godina])],", ");
    const doi=[...ids,...sve("relation")].map(U.doi).find(Boolean);
    const poljaRada={naslov,url:hrcakUrl(id),doi,autori:autori.length?autori:null,broj_autora:autori.length,
      casopis,izdanje,godina,sazetak:odaberi("description",12000),hrcak_id:id,
      vrsta:sve("type").includes("info:eu-repo/semantics/article")?"clanak":null};
    return Object.fromEntries(Object.entries(poljaRada).filter(([,v])=>v));
  }

  const vrstePromjena={correction:"Ispravak",erratum:"Ispravak",corrigendum:"Ispravak",retraction:"Povlačenje rada",
    partial_retraction:"Djelomično povlačenje",expression_of_concern:"Izražena zabrinutost",withdrawal:"Povlačenje rada",
    removal:"Uklanjanje rada",addendum:"Dopuna",clarification:"Pojašnjenje",reinstatement:"Ponovna uspostava zapisa"};
  function obavijesti(odgovor,doi){
    const m=odgovor?.message||odgovor,polje=m?.["updated-by"];
    if(!U.doi(doi)||U.doi(m?.DOI).toLowerCase()!==U.doi(doi).toLowerCase()||
       (polje!==undefined&&!Array.isArray(polje)))return null;
    const promjene=[], poznate=new Map();
    for(const zapis of polje||[]){
      const tip=cisto(zapis?.type,60).toLowerCase().replace(/[- ]/g,"_"), vrsta=Object.hasOwn(vrstePromjena,tip)?tip:"drugo";
      const veza=U.doi(cisto(zapis?.DOI));
      const kljuc=vrsta+"|"+veza.toLowerCase(),izvor=zapis?.source==="retraction-watch"?"Retraction Watch":
        zapis?.source==="publisher"?"izdavač":"Crossref";
      const dan=datum(zapis?.updated?.["date-parts"]?.[0]);
      if(veza&&poznate.has(kljuc)){
        const x=poznate.get(kljuc);
        if(!x.izvori.includes(izvor))x.izvori.push(izvor);
        x.dan ||= dan;
        continue;
      }
      const x={vrsta,doi:veza,dan,izvori:[izvor]};
      poznate.set(kljuc,x);
      promjene.push(x);
    }
    return {doi:U.doi(doi),datum:new Date().toISOString().slice(0,10),promjene};
  }
  const e=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  function upozorenje(info,doi){
    if(!info||!U.doi(doi)||U.doi(info.doi).toLowerCase()!==U.doi(doi).toLowerCase()||!Array.isArray(info.promjene))return "";
    const dan=d=>typeof d==="string"&&/^\d{4}-\d\d-\d\d$/.test(d)?Z.motor.hrDatum(d):"";
    const zaglavlje="Crossref · "+e(dan(info.datum))+" · "+e(info.doi);
    if(!info.promjene.length)return '<p class="sitno">'+zaglavlje+' · Nema evidentiranih obavijesti. Podaci mogu biti nepotpuni.</p>';
    return '<section class="ru-integritet stupac g8"><strong>Provjerite obavijesti uz rad</strong><p>'+zaglavlje+'</p>'+
      info.promjene.map(x=>{
        const vrsta=Object.hasOwn(vrstePromjena,x?.vrsta)?vrstePromjena[x.vrsta]:"Druga obavijest";
        const naslov=spoji([vrsta,dan(x?.dan),Array.isArray(x?.izvori)&&x.izvori.filter(v=>["izdavač","Crossref","Retraction Watch"].includes(v)).join(", ")]," · ");
        const d=U.doi(x?.doi);
        return "<p>"+e(naslov)+(d?' · <a target="_blank" rel="noopener noreferrer" href="'+e(U.adresa(d).replace(U.REGISTAR,"https://doi.org/"))+'">Otvori obavijest</a>':"")+"</p>";
      }).join("")+'<p class="tekst">Pročitajte izvor i procijenite utjecaj. Bodovi i stanje rada ostaju isti.</p></section>';
  }
  const api={formati,nacrti,datoteka,hrcakNaziv,hrcakUrl,hrcakId,hrcak,obavijesti,upozorenje};
  if(node)module.exports=api;
  else Z.uvozIzvora=api;
})(typeof window==="undefined"?{veze:require("./veze.js"),motor:require("./motor.js")}:window.ZVANJE);
