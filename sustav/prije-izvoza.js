/* Tekst prije i poslije. U povijest se ne zapisuju odlomci. */
(function(Z){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const S=node?require("./stol.js"):Z.stol,F=node?require("./formulacije.js"):Z.formulacije;
  const U=node?require("./uputnice.js"):Z.uputnice;
  const M=node?require("./motor.js"):Z.motor;
  const T=node?require("./tekst-rada.js"):Z.tekstRada,P=node?require("./pohrana.js"):Z.pohrana;
  const Diff=node?require("./diff.min.js"):window.Diff;
  const {e,tekst}=S, snimke=new WeakMap();
  const veze=(...a)=>a.flatMap(t=>t?.match?.(/\[\[rad:[^\]\r\n[]*\]\]/g)||[]).join(" ");
  const drugeVeze=(a,b)=>a&&b&&!b.uklonjen&&a.veze!==b.veze;
  function razlika(a,b){
    if(a===b)return e(b);
    const dijelovi=a.length+b.length<36000?Diff.diffWordsWithSpace(a,b,{timeout:90,maxEditLength:1400}):null;
    if(!dijelovi)return '<del>'+e(a)+'</del> <ins>'+e(b)+'</ins>';
    return dijelovi.map(x=>x.added?"<ins>"+e(x.value)+"</ins>":x.removed?"<del>"+e(x.value)+"</del>":e(x.value)).join("");
  }
  function odlomci(p,rezim,put){
    const izvori=F.izvori(p),stavke=[],odbor=p.odbor||{};
    const O=node?require("./odbor.js"):Z.odbor;
    const scope=(node?require("./obrada.js"):Z.obrada).opseg(p,!!rezim);
    const expanded=scope!=="osnovno",committee=scope==="povjerenstvo";
    const K=committee?(node?require("./knjiga.js"):Z.knjiga):null;
    const mapa=U.kazalo(p);
    const sections={zivotopis:"zivotopis",doktorat:"doktorat",citati:"citati",nastava:"izvedbe",ankete:"ankete",
      misljenje2:"misljenje2",misljenje3:"misljenje3",zakljucak:"zakljucak"};
    const vidljivo=new Set(F.pregledani(p,rezim).map(x=>x.d));
    for(const {d,naziv} of izvori){
      if(K?.privatno(p,d))continue;
      const n=d.nacrt_izvora;
      if(!F.valjan(n))continue;
      stavke.push({kljuc:"i:"+d.id+":"+(d.sha256||d.prilog),tip:naziv,naslov:d.naziv,izvor:d,
        polja:[U.tekst(p,n.formulacija),U.tekst(p,n.tumacenje)],veze:veze(n.formulacija,n.tumacenje),ukljucen:vidljivo.has(d),
        veza:"izvor:"+d.id+":"+(d.sha256||d.prilog),izvadak:n.mjesto?.citat||n.izvadak});
    }
    for(const r of p.radovi||[]){
      if(r.izvan_vrednovanja)continue;
      const kod=U.id(r);
      const spremno=T.zaIzvjesce(r,p,rezim?{oznaka:rezim}:null);
      const veza=r.uid?"rad:uid:"+r.uid:"rad:oznaka:"+r.oznaka+":"+P.otisak(JSON.stringify([r.naslov,r.godina,r.doi]));
      for(const [k,n] of [["obrazlozenje","Kategorizacija"],["doprinos_polju","Doprinos polju"],["doprinos_pristupnika","Osobni doprinos"],
          ["opis","Opis rada"],["opsirno","Dodatna analiza"],["predmetna_kategorija","Relevantnost kategorije"],
          ["dokaz","Dokaz kategorizacije"],["napomene","Napomena uz rad"],["issn","ISSN"],["isbn","ISBN"],
          ["izdavac","Izdavač"],["broj_godina","Broj i godina"],["stranice","Stranice"],["jezik","Jezik"],
          ["vrsta_rada","Vrsta rada"],["referenca","Referenca"],["casopis","Časopis"]]){
        const v=r.prikaz?.[k]||"",nacrt=r.tekst_rada?.[k]?.nacrt;
        if(!v&&nacrt===undefined)continue;
        const info=put?.radovi?.[r.oznaka];
        const outside=info&&(!info.ulazi||info.iskljuceno);
        const available=k==="opsirno"?expanded&&O.ukljuciAnalizu(spremno):
          !outside || (!!r.tekst_rada?.[k]?.potvrda || (expanded && (!!r.procjena||k==="dokaz")));
        stavke.push({kljuc:kod?"r:"+kod+":"+k:null,tip:r.oznaka+" · "+n,naslov:r.naslov,
          polja:[v],nacrt,veza,sidro:mapa.get(kod)?.sidro,ukljucen:!!spremno.prikaz?.[k]&&available,cilj:"#radovi-"+encodeURIComponent(r.oznaka),izvadak:r.sazetak});
      }
      const location="#radovi-"+encodeURIComponent(r.oznaka),sidro=mapa.get(kod)?.sidro;
      unos("rad:"+kod,"Bibliografski podaci",r.naslov,[r.naslov,...(Array.isArray(r.autori)?r.autori:[]),
        r.casopis,r.izdanje,r.godina,r.doi||r.url],true,location,sidro);
      if(r.sazetak)unos("sažetak:"+kod,"Sažetak rada",r.naslov,[r.sazetak],!r.prikaz?.opis,location,sidro);
      if(rezim)unos("kategorija:"+kod,"Kategorija i datumi rada",r.naslov,[r.skupina,r.kvartil,
        M.hrDatum(r.datum_prihvata),M.hrDatum(r.datum_objave)],true,location,sidro);
    }
    // Ova se obrazloženja nalaze uz svoja ostvarenja, izvan uređivača općih mišljenja.
    // Oznaka, a ne položaj u popisu, povezuje ih u dvije kopije predmeta.
    function unos(key,tip,naslov,polja,ukljucen,cilj,sidro){
      const tekstovi=polja.map(t=>Number.isFinite(t)?String(t):t).filter(t=>typeof t==="string"&&t.trim());
      if(tekstovi.length)stavke.push({kljuc:key,tip,naslov,polja:tekstovi,ukljucen,veza:key,cilj,sidro});
    }
    // Pojedini redak tablice čuva položaj i prazna polja. Premještanje istog broja
    // iz norma-sati u radne sate zato se vidi i kada ukupna vrijednost ostaje jednaka.
    const decimal=v=>Number.isFinite(v)?M.broj(v):v;
    function retci(rows,key,tip,fields,cilj,sidro){
      (rows||[]).forEach((r,i)=>{
        if(!r)return;
        const source=r.izvor_sati, id=r.uid||(source?.sha256&&source.redak?source.sha256+"/"+source.redak:i);
        const label=r.kolegij||r.student||r.baza||r.oznaka||r.naslov||String(i+1);
        const values=fields(r,i).map(x=>x==null||x===""?"—":String(x));
        unos(key+":"+id,tip,label,values,true,cilj,rezim?sidro:null);
      });
    }
    const ou=p.opci_uvjeti||{};
    retci(ou.nastava?.redovi,"nastava","Nastavno opterećenje",
      r=>[r.ustanova,r.godina,r.kolegij,r.studij,decimal(r.norma_sati),decimal(r.radni_sati),
        decimal(r.kontaktni_sati),decimal(r.radni_nakon),r.jezik],"#opci-nastava","izvedbe");
    retci(ou.nastava?.zbrojevi,"potvrda","Zbroj s potvrde o nastavi",
      r=>[r.ustanova,r.godina,decimal(r.norma_sati),decimal(r.radni_sati),decimal(r.radni_nakon)],"#opci-nastava","izvedbe");
    retci(ou.anketa?.redovi,"anketa","Studentska anketa",
      r=>[r.ustanova,r.semestar,r.kolegij,r.oblik,r.studij,Number.isFinite(r.ocjena)?(rezim?M.fmt(r.ocjena):decimal(r.ocjena)):null,
        r.odgovora,Number.isFinite(r.odaziv)?decimal(r.odaziv)+" %":null],"#opci-anketa","ankete");
    retci(p.mentorstva,"mentorstvo","Obrana i uloga",
      r=>[M.hrDatum(r.datum),r.ustanova,r.student,r.naslov,r.vrsta,r.uloga,
        r.izvan_a1===true?(rezim?"Izdvojeno po odabiru korisnika":"Izvan A1 po odabiru korisnika"):null],"#doprinosi","prilog_10");
    retci(p.citiranost,"citiranost","Pokazatelji citiranosti",r=>[r.baza,r.citati,r.h_indeks],"#izvjesce-8","citati");
    retci(p.recenzije,"recenzija","Recenzija rada",(r,i)=>[r.oznaka,r.casopis,
      put?.recenzije?.redovi?.[i]?.datum_tekst||M.hrDatum(r.datum),put?.recenzije?.redovi?.[i]?.opis||r.vrsta],"#doprinosi","posebni");
    retci(p.postupak?.prethodni_izbori,"izbor","Prethodni izbor",
      r=>[M.hrDatum(r.datum),r.opis,r.klasa,r.urbroj],"#pocetak-podaci");
    if(rezim)retci(p.raniji_radovi,"raniji","Prethodno vrednovanje",
      r=>[r.oznaka,r.referenca,r.naslov,...(Array.isArray(r.autori)?r.autori:[r.autori]),r.izvor,r.godina,r.skupina,
        Number.isFinite(r.bodovi)?M.fmt(r.bodovi):null],"#radovi","prilog_4");
    for(const [k,n] of Object.entries({ime:"Ime i prezime",titula:"Titula",ustanova:"Ustanova",jedinica:"Sastavnica",
        mjesto:"Mjesto",podrucje:"Znanstveno područje",polje:"Polje"}))
      unos("pr:"+k,"Podaci o pristupniku",n,[p.pristupnik?.[k]],true,"#pocetak-podaci");
    (p.doprinosi||[]).forEach((d,i)=>{
      if(!d||rezim&&d.rezim!==rezim)return;
      const key="d:"+d.rezim+":"+d.oznaka, label=d.oznaka+" · "+d.naziv, sidro=rezim?"doprinos_"+(i+1):null;
      unos(key,"Obrazloženje kriterija",label,[d.obrazlozenje],expanded,"#doprinosi",sidro);
      unos(key+":ostvareno","Ostvarenje",label,[d.ostvareno],true,"#doprinosi",sidro);
      if(rezim)unos(key+":napomena","Napomena uz kriterij",label,[d.napomena],true,"#doprinosi",sidro);
    });
    for(const r of p.raniji_radovi||[])if(r)
      unos("p:"+r.oznaka,"Ranije vrednovanje",r.naslov||r.referenca,[r.obrazlozenje],expanded,"#radovi",rezim?"prilog_4":null);
    for(const [k,r] of Object.entries(p.opci_uvjeti||{}))if(r){
      const exists=!put?.uvjet||put.uvjet(({dodatni_uvjeti:"dodatni",nastupno_predavanje:"nastupno"})[k]||k);
      unos("u:"+k,"Obrazloženje općeg kriterija",r.naziv||k,[r.obrazlozenje],expanded&&!!exists,"#opci");
    }
    for(const d of p.horizontalni||[])if(d)
      unos("h:"+d.oznaka,"Horizontalni kriterij",d.naziv||d.oznaka,[d.obrazlozenje],
        expanded&&(!rezim||!!d.ubrojen&&(!put?.uvjet||!!put.uvjet("horizontalni"))),"#opci");
    for(const [k,n] of Object.entries({zahtjev:"Zahtjev",senat:"Odluka",datumi:"Datumi mišljenja",
        obrana:"Obrana doktorata",pocetakRada:"Početak rada",datumZahtjeva:"Datum zahtjeva",klasaZahtjeva:"KLASA zahtjeva",
        urbrojZahtjeva:"URBROJ zahtjeva",datumSenata:"Datum odluke",sjednica:"Sjednica",saziv:"Saziv",
        klasaSenata:"KLASA odluke",urbrojSenata:"URBROJ odluke",datumMisljenja:"Datum mišljenja",mjesec:"Mjesec i godina",
        datumUsvajanja:"Datum prihvaćanja",clan1:"Predsjedatelj",clan2:"Drugi član",clan3:"Treći član",
        ustanova1:"Ustanova predsjedatelja",ustanova2:"Ustanova drugog člana",ustanova3:"Ustanova trećeg člana"}))
      unos("o:"+k,"Podaci o postupku",n,[odbor[k]],true,"#izvjesce-tekst");
    if(expanded){
      const seen=new Set();
      for(const {d,naziv,rezim:vrsta} of izvori){
        if(!d.opis || d.nepotpuno || K?.privatno(p,d) || (rezim&&vrsta&&vrsta!==rezim))continue;
        const key="opis:"+(d.sha256||d.prilog||d.id);
        if(seen.has(key))continue;
        seen.add(key);
        unos(key,"Opis isprave",naziv+" · "+d.naziv,[d.opis],true,"#izvjesce");
      }
    }
    if(committee){
      for(const row of K.manifest(p,{rezim})){
        const key="isprava:"+row.kljuc;
        unos(key,"Kazalo dokaznih isprava",row.naziv,[row.naziv,row.uloga,...row.oznake],true,"#izvjesce-izvoz","dokazne_isprave");
        unos(key+":navod","Navod iz isprave",row.naziv,[row.mjesto,row.izvadak,row.pregledano?"Izvor pregledao autor.":""],
          true,"#izvjesce-izvoz","dokazne_isprave");
      }
    }
    for(const [k,n] of Object.entries(S.opisi)){
      if(!odbor[k] || rezim&&["radovi","doprinosi"].includes(k))continue;
      stavke.push({kljuc:"o:"+k,tip:"Tekst izvješća",naslov:n,polja:[U.tekst(p,odbor[k])],veze:veze(odbor[k]),veza:"nacrt",polje:k,cilj:"#izvjesce-tekst",sidro:rezim?sections[k]:null});
    }
    for(const [k,n] of Object.entries(S.analize)){
      const t=odbor.analize?.[k];
      if(t)stavke.push({kljuc:"a:"+k,tip:"Opširno izvješće",naslov:n,polja:[U.tekst(p,t)],veze:veze(t),
        ukljucen:expanded,veza:"nacrt",analiza:k,cilj:"#izvjesce-tekst",sidro:rezim?({znanost:"misljenje2",nastava:"izvedbe",doprinosi:"misljenje3",zakljucak:"zakljucak"})[k]:null});
    }
    for(const s of odbor.stavke||[])if(s.obrazlozenje){
      stavke.push({kljuc:"s:"+s.id,tip:"Obrazloženje stavke",naslov:s.naziv,polja:[U.tekst(p,s.obrazlozenje)],veze:veze(s.obrazlozenje),
        ukljucen:expanded,veza:"stavka:"+s.id,cilj:"#izvjesce-"+encodeURIComponent(s.id)});
    }
    return stavke;
  }
  function jedinstveni(a){
    const m=new Map();
    for(const x of a)if(x.kljuc)m.set(x.kljuc,m.has(x.kljuc)?null:x);
    return m;
  }
  function parovi(a,b){
    const prije=jedinstveni(a),sad=jedinstveni(b);
    const lista=b.map(x=>({x,staro:sad.get(x.kljuc)?prije.get(x.kljuc):null}));
    for(const x of a)if(!prije.get(x.kljuc)||!sad.get(x.kljuc))lista.push({x:{tip:x.tip,naslov:x.naslov,polja:[],uklonjen:true},staro:x});
    return lista;
  }
  const tijelo=x=>x?.polja.filter(Boolean).join("\n\n")||"";
  function usporedba(a,b,ocijeni){
    const izvuci=p=>{const put=ocijeni?.(p)?.odabrani;return odlomci(p,put?.rezim,put);};
    const razlike=parovi(izvuci(a),izvuci(b)).filter(({x,staro})=>x.uklonjen||!staro||drugeVeze(staro,x)||tijelo(staro)!==tijelo(x)||staro?.nacrt!==x.nacrt||
      staro?.ukljucen!==x.ukljucen);
    return razlike;
  }
  function promjene(omot,a,b,ocijeni){
    const g=omot.querySelector("#pv-tekst");
    g.onclick=()=>{
      const redovi=usporedba(a,b,ocijeni);
      const popis=g.nextElementSibling;
      const pregled=redovi.map(({x,staro},i)=>'<details><summary data-razlika="'+i+'">'+e(x.tip+" · "+x.naslov)+'</summary><div class="st-razlika"></div></details>').join("");
      popis.innerHTML=redovi.length?'<p class="tekst">Precrtano je u otvorenom predmetu. Podcrtano dolazi iz odabrane kopije.</p>'+pregled:'Nema razlika u uspoređenim odlomcima.';
      popis.querySelectorAll("details").forEach((el,i)=>el.ontoggle=()=>{
        if(!el.open||el.lastElementChild.childNodes.length)return;
        const {x,staro}=redovi[i];
        el.lastElementChild.innerHTML=razlika(tijelo(staro),tijelo(x))+
          (drugeVeze(staro,x)?'<p>Promijenjena je poveznica na rad. Provjerite odabrani rad.</p>':"")+
          (staro?.nacrt!==x.nacrt?'<p>Nacrt · '+razlika(staro?.nacrt||"",x.nacrt||"")+'</p>':"")+
          (x.uklonjen?'<p>U kopiji nema odgovarajućeg odlomka.</p>':staro?.ukljucen!==x.ukljucen?'<p>'+ (x.ukljucen?"Uvršteno u kopiji":"Izostavljeno u kopiji")+'</p>':"");
      });
      g.hidden=true;
    };
  }
  // Naslovi i knjižne oznake već su u Wordu. Iz njih izdvajamo granice poglavlja,
  // rada i kriterija, tako da jednak navod u drugom radu ne može zamijeniti traženi.
  function podjela(retci){
    const svi=[],odjeljci=new Map(),razine=[];
    let redak="";
    for(const {s,razina,sidra} of retci){
      if(razina){
        razine.length=razina;
        razine[razina-1]=sidra[0]||"";
        redak="";
      }
      const cilj=sidra.find(t=>/^(rad|doprinos)_\d+$/.test(t));
      if(cilj)redak=cilj;
      if(!s)continue;
      svi.push(s);
      for(const id of [...razine,redak])if(id){
        if(!odjeljci.has(id))odjeljci.set(id,[]);
        odjeljci.get(id).push(s);
      }
    }
    return {sve:svi.join(" "),odjeljci:new Map([...odjeljci].map(([k,a])=>[k,a.join(" ")]))};
  }
  async function tekstWorda(blob){
    const zip=await JSZip.loadAsync(blob);
    const xml=new DOMParser().parseFromString(await zip.file("word/document.xml").async("string"),"application/xml");
    const svi=(el,t)=>[...el.getElementsByTagNameNS("http://schemas.openxmlformats.org/wordprocessingml/2006/main",t)];
    if(xml.querySelector("parsererror"))throw Error("Ne mogu pročitati nacrt.");
    const attr=(el,n)=>el?.getAttributeNS("http://schemas.openxmlformats.org/wordprocessingml/2006/main",n)||"";
    return podjela(svi(xml,"p").map(p=>({
      s:tekst(svi(p,"t").map(t=>t.textContent).join("")),
      razina:Number(/^Heading(\d+)$/.exec(attr(svi(p,"pStyle")[0],"val"))?.[1]||0),
      sidra:svi(p,"bookmarkStart").map(el=>attr(el,"name"))
    })));
  }
  // Žuto označena mjesta su ono što u nacrtu još čeka dopunu ili provjeru. Isti tekst broji se jednom, s brojem ponavljanja.
  function prebroji(tekstovi){
    const broj=new Map();
    for(const t of tekstovi.map(x=>tekst(x)).filter(Boolean))broj.set(t,(broj.get(t)||0)+1);
    return [...broj].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],"hr"));
  }
  async function mjestaWorda(blob){
    const zip=await JSZip.loadAsync(blob);
    const xml=new DOMParser().parseFromString(await zip.file("word/document.xml").async("string"),"application/xml");
    const W="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    const svi=(el,t)=>[...el.getElementsByTagNameNS(W,t)];
    if(xml.querySelector("parsererror"))throw Error("Ne mogu pročitati nacrt.");
    return prebroji(svi(xml,"r").filter(r=>svi(r,"highlight").length).map(r=>svi(r,"t").map(t=>t.textContent).join("")));
  }
  function izvoz({p,o,app,d,okvir}){
    const rezim=o.odabrani?.rezim;
    let izbor=0,pogled="izmjene",popis=[],word=null,nacrt=null,mjesta=null;
    const dohvati=()=>nacrt||(nacrt=app.word());
    const el=s=>okvir.querySelector("#pi-"+s);
    function postavi(){
      const aktivni=odlomci(p,rezim,o.odabrani);
      const prije=snimke.get(p);
      popis=parovi(prije?.stavke||[],aktivni);
      const otvorene=Z.dorade.broj(p);
      const oprez=U.upozorenja(p,rezim).concat(T.povuceni(p,rezim?{oznaka:rezim}:null).map(x=>
        x.oznaka+" · "+x.naziv+" čeka ponovnu potvrdu uz rad. U Wordu na tom mjestu stoji napomena."));
      const pending=aktivni.filter(x=>x.ukljucen===false||x.nacrt!==undefined).length;
      const nedovrseno=Z.evidencija.otvoreno(p,o).length;
      okvir.innerHTML='<div class="st-red"><span class="tekst16">Odlomci uz izvore · '+F.pregledani(p,rezim).length+' uvršteno</span><a href="#izvjesce-formulacije">Uredi formulacije</a></div>'+
        '<div class="st-red"><a href="#izvjesce-dorade">Otvorene dorade · '+otvorene+'</a><a href="#dopune">Otvorene stavke · '+nedovrseno+'</a><span>Izvan nacrta ili na čekanju · '+pending+'</span></div>'+
        '<details id="pi-mjesta"><summary>Brojim označena mjesta u nacrtu…</summary></details>'+
        (oprez.length?'<div role="alert">'+oprez.map(t=>'<p>'+e(t)+'</p>').join("")+'</div>':"")+
        (popis.length?'<label class="polje">Odaberi odlomak<select id="pi-izbor">'+popis.map(({x},i)=>'<option value="'+i+'">'+e(x.tip+" · "+x.naslov)+(x.uklonjen?" · uklonjeno":"")+'</option>').join("")+'</select></label>'+
        '<div class="st-red"><div class="st-grupa">'+[["izmjene","Izmjene"],["word","U Wordu"],["biljeske","Bilješke"]].map(([k,l])=>'<button type="button" class="gumb mali" data-pi="'+k+'">'+l+'</button>').join("")+'</div>'+
        '<div class="st-red"><button class="gumb mali" type="button" id="pi-prije" aria-label="Prethodni odlomak">←</button><span id="pi-red" class="broj"></span><button class="gumb mali" type="button" id="pi-poslije" aria-label="Sljedeći odlomak">→</button></div></div>'+
        '<div id="pi-stavka" aria-live="polite"></div>':'<p class="tekst">Za usporedbu spremite formulaciju uz ispravu, napišite mišljenje ili uredite tekst rada.</p>')+
        '<div class="st-red"><p class="tekst" id="pi-opis">'+(prije?'Usporedba s tekstom od '+e(prije.datum)+'.':'Polazište vrijedi za otvoreni predmet do ponovnog učitavanja stranice.')+'</p>'+
        '<button type="button" class="gumb mali" id="pi-snima">'+(prije?"Zamijeni polazište":"Zapamti za usporedbu")+'</button></div>'+
        '<p class="tekst">Privatna rasprava i portfelj ostaju u kopijama ZIP i JSON. Prije dijeljenja pregledajte sadržaj arhive.</p>'+
        '<div class="gumbi"><a href="#izvjesce-izvoz">Nastavi na izvoz</a><a href="#izvjesce-tekst">Uredi tekst izvješća</a></div>';
      // Popis se čita iz svježeg Worda, pa pokazuje isto što će biti u izvozu.
      const m=el("mjesta");
      (mjesta||(mjesta=dohvati().then(mjestaWorda))).then(a=>{
        if(!d.open||!m.isConnected)return;
        const n=a.reduce((z,x)=>z+x[1],0);
        m.innerHTML=n?'<summary>Označena mjesta u nacrtu · '+n+'</summary><ul>'+a.map(([t,k])=>'<li>'+e(t)+(k>1?' · '+k+' puta':'')+'</li>').join("")+'</ul>'+
          '<p class="tekst">Ta mjesta čekaju dopunu ili provjeru i u nacrtu su označena žutom bojom. U pregledu „Ispis i PDF” vide se na svom mjestu.</p>':
          '<summary>U nacrtu nema označenih mjesta za dopunu</summary>';
      }).catch(()=>{if(m.isConnected)m.innerHTML='<summary>Označena mjesta nisu prebrojena</summary>'});
      el("snima").onclick=()=>{
        if(prije&&!confirm("Zamijeniti dosadašnje polazište u ovoj kartici?"))return;
        snimke.set(p,{stavke:aktivni.map(({kljuc,tip,naslov,polja,veze,nacrt,ukljucen})=>({kljuc,tip,naslov,polja,veze,nacrt,ukljucen})),
          datum:new Date().toLocaleString("hr-HR")});izbor=0;pogled="izmjene";postavi();
      };
      if(!popis.length)return;
      izbor=Math.min(izbor,popis.length-1);
      el("izbor").onchange=ev=>{izbor=+ev.target.value;prikazi()};
      for(const [s,k] of [["prije",-1],["poslije",1]])el(s).onclick=()=>{izbor=(izbor+popis.length+k)%popis.length;prikazi()};
      for(const b of okvir.querySelectorAll("[data-pi]"))b.onclick=()=>{pogled=b.dataset.pi;prikazi()};
      prikazi();
    }
    function prikazi(){
      const {x,staro}=popis[izbor];
      el("izbor").value=String(izbor);
      el("red").textContent=izbor+1+" / "+popis.length;
      el("prije").disabled=el("poslije").disabled=popis.length===1;
      for(const b of okvir.querySelectorAll("[data-pi]"))b.setAttribute("aria-pressed",String(pogled===b.dataset.pi));
      const n=x.izvor?.nacrt_izvora,vezan=n?.mjesto&&Z.izvornik.pripada(n.mjesto,x.izvor);
      const stari=tijelo(staro),novi=tijelo(x);
      let prikaz="",opis="";
      if(pogled==="biljeske"){
        const biljeske=(p.dorade||[]).filter(a=>a.uz===x.veza);
        prikaz=biljeske.map(z=>'<h3>'+e(z.naziv)+'</h3>'+z.zapisi.map(t=>'<p>'+e(t.tekst)+'</p>').join("")).join("")||"Nema privatne rasprave uz ovu stavku.";
        opis="Samo u privatnom predmetu.";
      }else if(pogled==="word"){
        if(x.uklonjen||x.ukljucen===false||!novi)prikaz="Ovaj odlomak nije uvršten.";
        else{
          if(!word)word=dohvati().then(tekstWorda);
          const broj=izbor;
          prikaz="Provjeravam sadržaj dokumenta…";
          const upisi=t=>{if(d.open&&pogled==="word"&&broj===izbor)el("sadrzaj").textContent=t};
          word.then(t=>{
            const dio=x.sidro?t.odjeljci.get(x.sidro)||"":t.sve;
            upisi(x.polja.filter(s=>s&&s!=="—").map(s=>dio.includes(tekst(s))?s:"Ovaj tekst nije pronađen u cijelosti. Provjerite prikaz za ispis.").join("\n\n"));
          }).catch(err=>upisi(err.message));
        }
        opis=x.sidro?"Tekst se provjerava u odgovarajućem odjeljku dokumenta.":"Tražimo jednak tekst u cijelom Word nacrtu. Ako se ponavlja, provjerite mjesto u dokumentu.";
      }else{
        const nacrt=x.nacrt!==undefined&&!snimke.has(p);
        prikaz=nacrt?razlika(novi,x.nacrt):staro?razlika(stari,novi):e(novi);
        opis=nacrt?"Usporedba spremljenog teksta s radnim nacrtom.":!snimke.has(p)?"Za praćenje izmjena najprije zapamtite polazište.":
          x.uklonjen?"Odlomak je uklonjen.":!staro?"Novi odlomak ili nejednoznačna veza s polazištem.":stari===novi?"Tekst je nepromijenjen.":"Precrtano je uklonjeno, podcrtano je dodano.";
        if(drugeVeze(staro,x))opis+=" Poveznica na rad se promijenila.";
        if(staro&&staro.nacrt!==x.nacrt)prikaz+='<p>Radni nacrt · '+razlika(staro.nacrt||"",x.nacrt||"")+'</p>';
        if(x.ukljucen===false)opis+=" Odlomak nije uvršten. Provjerite potvrdu teksta i opseg izvješća.";
      }
      el("stavka").innerHTML='<div class="pi-par"><article class="stupac g8"><span class="oznaka">'+e(x.tip)+'</span><h3>'+e(x.naslov)+'</h3>'+
        '<div id="pi-sadrzaj" class="st-razlika">'+prikaz+'</div></article>'+
        '<aside class="stupac g8"><span class="oznaka">'+(vezan?e(Z.izvornik.oznaka(n.mjesto)):n?"Radni izvadak":x.izvadak?"Sažetak":"Provjera")+'</span>'+
        (x.izvadak?'<blockquote>'+e(x.izvadak.slice(0,600))+(x.izvadak.length>600?"…":"")+'</blockquote>':'')+
        (vezan?'<button type="button" class="gumb mali" id="pi-izvor">Prikaži u izvorniku</button>':"")+
        (x.izvor?'<button type="button" class="gumb mali" id="pi-uredi">Uredi formulaciju</button>':x.cilj?'<a id="pi-polje" href="'+e(x.cilj)+'">Uredi zapis</a>':'Uklonjeno iz pregleda.')+
        '</aside></div><p class="tekst">'+e(opis)+'</p>';
      if(vezan)el("izvor").onclick=()=>Z.formulacijeUI.prikaziIzvornik(x.izvor.id);
      if(x.izvor)el("uredi").onclick=()=>{
        Z.formulacijeUI.otvoriId(x.izvor.id);
        document.getElementById("fi")?.addEventListener("close",()=>{word=null;nacrt=null;mjesta=null;postavi()},{once:true});
      };
      if(x.polje||x.analiza)el("polje").onclick=ev=>{
        const f=document.querySelector(x.analiza?'[data-analiza="'+x.analiza+'"]':'[data-odbor="'+x.polje+'"]');
        if(!f)return;
        ev.preventDefault();d.close();
        for(let z=f.parentNode;z;z=z.parentNode)if(z.tagName==="DETAILS")z.open=true;
        f.focus();f.scrollIntoView({block:"center"});
      };
    }
    postavi();
  }
  if(node)module.exports={razlika,odlomci,parovi,usporedba,prebroji,podjela};else Object.assign(S,{izvoz,promjene});
})(typeof window==="undefined"?null:window.ZVANJE);
