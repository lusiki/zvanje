/* Jedan nacrt po odlomku. Potvrđena inačica ostaje u postojećem prikazu rada. */
(function(Z){
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const P=node?require("./pohrana.js"):Z.pohrana;
  const polja={obrazlozenje:"Kategorizacija rada",doprinos_polju:"Znanstveni doprinos rada polju"};
  const kljucevi=Object.keys(polja);
  const cisto=t=>typeof t==="string"?t.trim():"";
  function kontekst(p,rezim,info){
    const sifra=p.postupak?.polje_sifra||"";
    return {polje:cisto(p.pristupnik?.polje)||(sifra==="5.01"?"ekonomija":""),sifra,rezim:rezim||null,info:info||{}};
  }
  // Uspoređujemo izvore, a ne broj bodova. Odabir drugih radova ne mijenja ovaj tekst.
  function osnova(r,c,k){
    const x=r.prikaz||{};
    const zajednicko=[c.sifra,c.polje,r.naslov,r.doi,r.autori,r.godina,r.casopis,r.izdanje,r.vrsta,r.zbornik,
      r.svezak_kljuc,x.isbn,x.stranice,r.dokazi?.map(d=>[d?.sha256,d?.prilog,d?.url,d?.naziv])];
    const podaci=k==="obrazlozenje"?
      [c.rezim?.oznaka,r.skupina,r.kvartil,r.kvartil_procjena,r.baza,r.wos_scopus,r.recenziran,r.status_objave,
        r.datum_objave,r.datum_prihvata,r.stanje,r.crosbi?.ceka,r.ranije_bodovan,r.broj_autora,x.issn,
        x.vrsta_rada,x.dokaz,x.predmetna_kategorija,x.izdavac,x.broj_godina]:
      [r.sazetak,x.opis];
    return P.otisak(JSON.stringify([zajednicko,podaci]));
  }
  function stanje(r,c,k){
    const meta=r.tekst_rada?.[k]||{}, prije=cisto(r.prikaz?.[k]);
    const nacrt=typeof meta.nacrt==="string", potvrda=meta.potvrda;
    const za=osnova(r,c,k);
    const staro=!!potvrda && potvrda!==za;
    return {prije,nacrt,tekst:nacrt?meta.nacrt:prije,staro,potvrdeno:!!prije && !staro && !!potvrda,
      zastarjelo:nacrt?meta.za!==za:staro,za};
  }
  function promijeni(r,c,k,radnja,v){
    if(!kljucevi.includes(k) || typeof v!=="string" || v.length>16000)return false;
    const s=stanje(r,c,k), meta={...r.tekst_rada?.[k]};
    if(radnja==="nacrt"){
      meta.nacrt=v;
      meta.za=s.za;
    }else if(radnja==="potvrdi"){
      if(!cisto(v) || !cisto(r.naslov) || r.izvan_vrednovanja)return false;
      r.prikaz={...r.prikaz,[k]:cisto(v)};
      meta.potvrda=s.za;
      delete meta.nacrt;
      delete meta.za;
    }else if(radnja==="povuci"){
      if(!s.prije)return false;
      r.prikaz={...r.prikaz,[k]:""};
      meta.nacrt=v;
      meta.za=meta.za||meta.potvrda||s.za;
      delete meta.potvrda;
    }else return false;
    r.tekst_rada={...r.tekst_rada,[k]:meta};
    return true;
  }
  // Pri promjeni izvora Word dobiva prazno polje. Rad i uneseni tekst ostaju u arhivi.
  function zaIzvjesce(r,p,rezim){
    if(!r.tekst_rada)return r;
    const c=kontekst(p,rezim);
    let zapis=r;
    for(const k of kljucevi)if(r.tekst_rada[k]?.potvrda && stanje(r,c,k).staro){
      zapis={...zapis,prikaz:{...zapis.prikaz,[k]:""}};
    }
    return zapis;
  }
  // Potvrđeni odlomci koje Word trenutačno zamjenjuje napomenom, jer su se podaci rada promijenili nakon potvrde.
  function povuceni(p,rezim){
    const c=kontekst(p,rezim), a=[];
    for(const r of p?.radovi||[]){
      if(!r?.tekst_rada || r.izvan_vrednovanja)continue;
      for(const k of kljucevi)if(r.tekst_rada[k]?.potvrda && stanje(r,c,k).staro)a.push({oznaka:r.oznaka,kljuc:k,naziv:polja[k]});
    }
    return a;
  }
  const api={polja,kljucevi,kontekst,stanje,promijeni,zaIzvjesce,povuceni};
  if(node)module.exports=api;
  else Z.tekstRada=api;
})(typeof window==="undefined"?null:window.ZVANJE);
