/* Nadzorna ploča. Iz gotove ocjene slaže retke uvjeta, rezervu bodova i brojače.
   Ništa ne sprema i ne mijenja ni predmet ni ocjenu. Isti podaci služe zaslonu i provjerama. */
(function(root){
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const M=node?require("./motor.js"):root.ZVANJE.motor;
  const jeBroj=x=>typeof x==="number" && Number.isFinite(x);
  const z2=x=>Math.round(x*100)/100;
  const DAN=86400000;
  // Broj dana od prvog do drugog datuma. Oba su zapisana kao GGGG-MM-DD.
  const dana=(od,doDana)=>Math.round((Date.parse(doDana)-Date.parse(od))/DAN);
  const izmedju=(x,a,b)=>Math.min(b,Math.max(a,x));
  const STANJA=["dokumentirano","za_potvrdu","otvoreno"];
  const ZASLON={radovi:"radovi",doprinosi:"doprinosi",opci:"opci"};

  // Jedan redak po uvjetu odabranog postupka, i za ispunjene i za otvorene uvjete.
  function retci(put){
    return (put?.uvjeti||[]).map(u=>{
      const brojcano=jeBroj(u.potrebno_broj) && jeBroj(u.ostvareno_broj);
      const najvise=brojcano?Math.max(u.potrebno_broj,u.ostvareno_broj):0;
      const dokumentirano=brojcano && jeBroj(u.dokumentirano_broj)?Math.min(u.dokumentirano_broj,u.ostvareno_broj):null;
      return {kljuc:u.kljuc,naziv:u.naziv,podrucje:u.podrucje,zaslon:ZASLON[u.podrucje]||"opci",stanje:u.stanje,
        potrebno:u.potrebno,ostvareno:u.ostvareno,izvor:u.izvor,napomena:u.napomena||"",brojcano,
        potrebno_broj:brojcano?u.potrebno_broj:null,ostvareno_broj:brojcano?u.ostvareno_broj:null,
        dokumentirano_broj:dokumentirano,
        // Rezerva je razlika ostvarenog i potrebnog. Negativna vrijednost je manjak.
        rezerva:brojcano?z2(u.ostvareno_broj-u.potrebno_broj):null,
        traka:najvise>0?{ostvareno:u.ostvareno_broj/najvise,prag:u.potrebno_broj/najvise,
          dokumentirano:dokumentirano==null?null:dokumentirano/najvise}:null};
    });
  }

  function stanja(redovi){
    const broj={dokumentirano:0,za_potvrdu:0,otvoreno:0};
    for(const r of redovi) if(STANJA.includes(r.stanje)) broj[r.stanje]+=1;
    return {...broj,ukupno:redovi.length};
  }

  // Ponovni obračun bez jednog ubrojenog rada. Primjenjuju se ista ograničenja i prijenosi kao u ocjeni.
  function bezRada(predmet,put,pravila,danas){
    const pravilo=pravila?.putovi?.[put?.oznaka];
    const nakon=put?.uvjet?.("bodovi_nakon"), kumulativno=put?.uvjet?.("bodovi_kumulativno");
    if(!pravilo || !(nakon?.prijenos || kumulativno?.prijenos)) return [];
    const info=put.radovi||{};
    const ubrojen=r=>info[r.oznaka]?.priznat || info[r.oznaka]?.ulazi_kumulativno && !info[r.oznaka].iskljuceno;
    // Odsutan prag ne primjenjuje se. Postojeći prag bez unosa još se ne može ocijeniti.
    const drzi=u=>!u?true:!u.prijenos || u.neocijenjeno?null:!!u.prijenos.ispunjeno;
    const prijeNakon=drzi(nakon), prijeKum=drzi(kumulativno);
    return M.radoviZaVrednovanje(predmet).filter(ubrojen).map(r=>{
      const proba={...predmet,radovi:predmet.radovi.map(x=>x===r?{...x,ubrojen:false}:x)};
      const p=M.ocijeniPut(pravilo,proba,pravila,danas);
      const a=p.uvjet("bodovi_nakon"), k=p.uvjet("bodovi_kumulativno");
      const noviNakon=drzi(a), noviKum=drzi(k);
      return {oznaka:r.oznaka,status_objave:r.status_objave||null,
        nakon:jeBroj(a?.ostvareno_broj)?a.ostvareno_broj:null,kumulativno:jeBroj(k?.ostvareno_broj)?k.ostvareno_broj:null,
        drzi_nakon:noviNakon,drzi_kumulativno:noviKum,
        drzi:noviNakon===false || noviKum===false?false:noviNakon && noviKum,
        presudan:prijeNakon===true && noviNakon===false || prijeKum===true && noviKum===false};
    });
  }

  // Brojači vremena. Datumi dolaze iz istog izračuna rokova kao i izvješće.
  function vrijeme(rokovi,pravila,danas){
    const r=rokovi||{}, t=pravila?.rokovi||{}, d=x=>M.jeDatum(x), out={danas};
    if(!d(danas)) return out;
    if(d(r.izbor)) out.izbor={datum:r.izbor,proslo:dana(r.izbor,danas)};
    if(d(r.istek)) out.istek={datum:r.istek,dana:dana(danas,r.istek)};
    if(d(r.najranije_pokretanje) && d(r.istek)) {
      const prije=danas<r.najranije_pokretanje, istekao=danas>r.istek;
      out.prozor={od:r.najranije_pokretanje,do:r.istek,
        stanje:d(r.pokretanje) && r.pokretanje<=danas?"pokrenuto":prije?"prije":istekao?"istekao":"otvoren",
        dana:prije?dana(danas,r.najranije_pokretanje):istekao?dana(r.istek,danas):dana(r.najranije_pokretanje,danas),
        preostalo:prije||istekao?null:dana(danas,r.istek),
        udio:izmedju(dana(r.najranije_pokretanje,danas)/Math.max(1,dana(r.najranije_pokretanje,r.istek)),0,1)};
    }
    const trajanje=jeBroj(t.rok_za_dokaze_dana)?t.rok_za_dokaze_dana:null;
    if(d(r.pokretanje) && d(r.rok_za_dokaze)) {
      const preostalo=dana(danas,r.rok_za_dokaze), ukupno=Math.max(1,dana(r.pokretanje,r.rok_za_dokaze));
      out.dokazi={pokretanje:r.pokretanje,rok:r.rok_za_dokaze,trajanje:trajanje??ukupno,
        stanje:danas<r.pokretanje?"planirano":preostalo<0?"istekao":preostalo<=3?"zadnji_dani":"tece",
        dana:Math.abs(preostalo),udio:izmedju(dana(r.pokretanje,danas)/ukupno,0,1)};
    } else out.dokazi={stanje:"ne_tece",trajanje,dana:null,udio:0};
    if(d(r.prijelazno_do)) out.prijelazni={do:r.prijelazno_do,dana:dana(danas,r.prijelazno_do)};
    // Trajanja koraka postupka iz pravila. Datumi se ne računaju jer ovise o odlukama tijela.
    out.koraci=[["dokazi","rok_za_dokaze_dana","Dokazi pristupnika","čl. 43. st. 5."],
      ["misljenje","misljenje_povjerenstva_dana","Mišljenje povjerenstva","čl. 43. st. 6."],
      ["vijece","odluka_vijeca_dana","Odluka vijeća","čl. 43. st. 7."],
      ["dostava","dostava_maticnom_odboru_dana","Dostava matičnom odboru","čl. 43. st. 8."],
      ["odbor","odluka_maticnog_odbora_dana","Odluka matičnog odbora","čl. 43. st. 9."]]
      .filter(x=>jeBroj(t[x[1]]) && t[x[1]]>0).map(([kljuc,polje,naziv,izvor])=>({kljuc,naziv,dana:t[polje],izvor}));
    out.koraci_ukupno=out.koraci.reduce((n,k)=>n+k.dana,0);
    return out;
  }

  // Brojači radova. Prihvaćeni rad broji dane od prihvata dok ne bude objavljen.
  function radovi(predmet,put,danas){
    const svi=Array.isArray(predmet?.radovi)?predmet.radovi.filter(Boolean):[], info=put?.radovi||{};
    return {ukupno:svi.length,u_zbroju:svi.filter(r=>info[r.oznaka]?.priznat).length,
      prihvaceni:svi.filter(r=>r.status_objave==="prihvacen").map(r=>({oznaka:r.oznaka,u_zbroju:!!info[r.oznaka]?.priznat,
        datum:M.jeDatum(r.datum_prihvata)?r.datum_prihvata:null,
        dana:M.jeDatum(r.datum_prihvata) && M.jeDatum(danas) && r.datum_prihvata<=danas?dana(r.datum_prihvata,danas):null}))};
  }

  function ploca(predmet,ocjena,pravila,danas){
    const put=ocjena?.odabrani||null, redovi=retci(put);
    const odluke=put?bezRada(predmet,put,pravila,danas):[];
    const sRezervom=redovi.filter(r=>r.stanje!=="otvoreno" && r.rezerva!=null && r.rezerva>=0);
    const D=node?require("./datoteke.js"):root.ZVANJE.datoteke;
    const izvori=D?.izvoriPredmeta?.(predmet||{})||[];
    // Brojimo samo veze na priloge u predmetu. Ovo ne čita datoteke,
    // ne potvrđuje njihov sadržaj i ne mijenja korisnikove oznake stanja.
    const prilozi=new Set(izvori.filter(x=>x.d.prilog && !x.d.potvrda).map(x=>x.d.prilog));
    const aktivan=!!put && redovi.length>0 && !put.bez_natjecaja;
    return {ima_postupak:!!put,retci:redovi,stanja:stanja(redovi),
      radno_ispunjeno:aktivan && redovi.every(r=>r.stanje==="dokumentirano" || r.stanje==="za_potvrdu"),
      ispunjeno:aktivan && redovi.every(r=>r.stanje==="dokumentirano"), povezani_prilozi:prilozi.size,
      najtanja:sRezervom.length?sRezervom.reduce((a,b)=>b.rezerva/(b.potrebno_broj||1)<a.rezerva/(a.potrebno_broj||1)?b:a):null,
      bez_rada:odluke,presudni:odluke.filter(x=>x.presudan).map(x=>x.oznaka),
      vrijeme:vrijeme(ocjena?.rokovi,pravila,danas),radovi:radovi(predmet,put,danas)};
  }

  const api={ploca,retci,stanja,bezRada,vrijeme,radovi,dana};
  if(node) module.exports=api;
  else root.ZVANJE.ploca=api;
})(typeof window==="undefined"?null:window);
