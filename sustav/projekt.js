/* Iz javne poveznice uzimamo samo ID. Projekt nije potvrda osobne uloge. */
(function (Z) {
  "use strict";
  const cisto=(s,n)=>typeof s==="string"?s.replace(/[\s\u0000-\u001f]+/g," ").trim().slice(0,n):"";
  function broj(unos) {
    if(typeof unos!=="string" || unos.length>4096) return null;
    const m=unos.trim().match(/^(?:([1-9]\d{0,9})|(?:https:\/\/)?(?:www\.)?croris\.hr\/projekti\/projekt\/([1-9]\d{0,9})\/?(?:[?#][^\s\\]*)?)$/i);
    const id=Number(m?.[1]||m?.[2]);
    return id<=2147483647?id:null;
  }
  const poveznica=id=>"https://www.croris.hr/projekti/projekt/"+id;
  function datum(s) {
    const m=cisto(s,30).match(/^(\d{1,2})\. *(\d{1,2})\. *(\d{4})\.?$/);
    if(!m) return "";
    const d=+m[1], mj=+m[2], g=+m[3], dan=new Date(Date.UTC(g,mj-1,d));
    if(dan.getUTCFullYear()!==g || dan.getUTCMonth()!==mj-1 || dan.getUTCDate()!==d) return "";
    return d+". "+mj+". "+g+".";
  }
  function izvor(id,zapis) {
    const naziv=cisto(zapis?.naslov,1600);
    if(!Number.isSafeInteger(id) || broj(String(id))!==id || zapis?.id!==id || !naziv)
      throw Error("Odgovor čitača ne odgovara projektu. Provjerite izvornik u CroRIS-u.");
    const acro=cisto(zapis.akronim,160), pocetak=datum(zapis.pocetak), kraj=datum(zapis.kraj);
    const tekst=["Naziv projekta: "+naziv,acro && "Akronim: "+acro,
      pocetak && "Početak provedbe projekta: "+pocetak,kraj && "Kraj provedbe projekta: "+kraj].filter(Boolean).join("\n");
    return {vrsta:"web",url:poveznica(id),naslov:"CroRIS · projekt "+id,tekst};
  }
  const api={broj,poveznica,izvor};
  if(typeof module!=="undefined" && module.exports) module.exports=api;
  else Z.projekt=api;
})(typeof window!=="undefined"?window.ZVANJE:null);
