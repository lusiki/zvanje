/* Izvorno mjesto je odvojeno od radnog izvatka. Kao u TextQuoteSelectoru
   uz citat se pamti njegov neposredni kontekst. Položaj vrijedi samo na
   jednoj stranici iste datoteke, u tekstu sa sažetim bjelinama. */
(function(Z){
  "use strict";
  const cisto=t=>t.replace(/\s+/g," ").trim();
  const otisak=s=>typeof s==="string" && /^[a-f0-9]{64}$/.test(s);
  const kontekst=48, granica=50;
  const broj=(x,max)=>Number.isInteger(x) && x>0 && x<=max;
  const tekst=(s,max)=>typeof s==="string" && s.length<=max;
  function valjano(m,sha256) {
    return !!m && m.verzija===1 && otisak(m.sha256) && m.sha256===sha256 &&
      typeof m.ocr==="boolean" && (broj(m.stranica,24) || m.stranica===null && !m.ocr) &&
      Number.isInteger(m.pocetak) && m.pocetak>=0 && m.pocetak<80000 &&
      tekst(m.citat,12000) && !!m.citat && cisto(m.citat)===m.citat &&
      tekst(m.prije,kontekst) && m.prije.length<=m.pocetak && tekst(m.poslije,kontekst);
  }
  function pripada(m,d){
    if(!valjano(m,d.sha256))return false;
    if(/\.pdf$/i.test(d.naziv)||d.vrsta==="application/pdf")return m.stranica!==null;
    if(/^image\//.test(d.vrsta))return m.stranica===1 && m.ocr;
    return m.stranica===null;
  }
  // Ne biraj prvi od više jednakih odlomaka, čak ni unutar iste stranice.
  function pronadji(stranice,ulomak,sha256) {
    const citat=cisto(ulomak), nalazi=[];
    if(!otisak(sha256)||!citat||citat.length>12000)return nalazi;
    for(const {stranica,tekst,ocr} of stranice){
      const t=cisto(tekst);
      for(let i=t.indexOf(citat);i!==-1;i=t.indexOf(citat,i+1)){
        const kraj=i+citat.length;
        const m={verzija:1,sha256,stranica,ocr:!!ocr,pocetak:i,citat,
          prije:t.slice(Math.max(0,i-kontekst),i),poslije:t.slice(kraj,kraj+kontekst)};
        if(valjano(m,sha256)) nalazi.push(m);
        if(nalazi.length>granica) return nalazi;
      }
    }
    return nalazi;
  }
  // Ponovno očitavanje može drukčije prelomiti tekst. Na istoj stranici
  // dopuštamo pomak samo uz isti kontekst i jedan jedini takav nalaz.
  function provjeri(tekst,m,sha256) {
    if(!valjano(m,sha256)||m.ocr) return null;
    const t=cisto(tekst), trazeno=m.prije+m.citat+m.poslije;
    const i=m.pocetak-m.prije.length;
    if(i>=0 && t.startsWith(trazeno,i)) return m.pocetak;
    const j=t.indexOf(trazeno);
    return j>=0 && t.indexOf(trazeno,j+1)<0 ? j+m.prije.length : null;
  }
  function oznaka(m){
    return m.stranica?"str. "+m.stranica+(m.ocr?" · OCR":""):"odlomak";
  }
  const api={valjano,pripada,pronadji,provjeri,oznaka,cisto,granica};
  if(typeof module!=="undefined"&&module.exports) module.exports=api;
  else Z.izvornik=api;
})(typeof window==="undefined"?null:window.ZVANJE);
