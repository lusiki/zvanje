/* Popis isprava i predaja iz zapisa aktivnog predmeta. Ne izvodi predaju iz učitavanja. */
(function(root){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const M=node?require("./motor.js"):root.ZVANJE.motor;
  const nastava=node?require("./nastava.js"):root.ZVANJE.nastava;
  const zaposlenje=node?require("./zaposlenje.js"):root.ZVANJE.zaposlenje;
  const katalog=node?require("./zahtjevi.js"):root.ZVANJE.zahtjevi;
  const stanja={provjeriti:"Provjeriti primjenjivost",otvoreno:"Za pribaviti",zatrazeno:"Zatraženo",zaprimljeno:"Zaprimljeno",provjera:"Za provjeru",spremno:"Spremno",ne:"Nije primjenjivo"};
  const stare={D01:"6",D02:"8",D03:"11",D04:"14"};
  // Ručni nacrt zadržava oznake stavki, isprave i predaje. Mijenja se samo uputa.
  const manualGuidance={
    "6":{sto:"Usporedite ranija izvješća i označite prethodno vrednovane radove.",kada:"Ako već postoji ranije vrednovanje."},
    radovi:{sto:"Pripremite popis radova, dostupne tekstove i opis doprinosa polju.",kada:"Provjerite koje se vrste radova i razdoblja uzimaju u obzir."},
    "8":{sto:"Zabilježite izvor, datum pretraživanja i bibliometrijske podatke koje potvrđuje knjižnica.",kada:"Ako se za vaše polje traže podaci o indeksiranosti ili citiranosti."},
    "9":{kada:"Za zajedničke radove provjerite kako se dokazuje pojedinačni doprinos."},
    suautori:{kada:"Ako se za zajednički rad traži izjava koautora."},
    "10":{kada:"Provjerite može li se prihvaćeni rukopis uključiti prije objave."},
    ekonomija:{naziv:"Posebnosti vrednovanja radova u odabranom polju",sto:"Provjerite koja se izdanja, autorske uloge i dokazi priznaju u vašem polju.",kada:"Pri odabiru kriterija za radno mjesto i vrstu postupka."},
    doprinosi:{kada:"Provjerite tražene skupine doprinosa i razdoblje vrednovanja."},
    "11":{kada:"Provjerite traženo nastavno opterećenje i mjerodavno razdoblje."},
    "15":{kada:"Ako prijavljujete recenzije, provjerite traženi broj radova i razdoblje."},
    urednistvo:{kada:"Ako prijavljujete urednički rad, provjerite trajanje i vrstu uloge."},
    horizontalni:{sto:"Povežite odabrane kriterije s dokazima.",kada:"Provjerite primjenjuju li se na vaše radno mjesto i postupak."}
  };
  function guidance(item,o){
    if(!item||!o||o.pravila_unesena||o.odabrani||!Object.hasOwn(manualGuidance,item.id))return item;
    return {...item,...manualGuidance[item.id],temelj:"Nacionalni kriteriji, NN 42/26 · provjeriti odredbe za odabrano polje i postupak"};
  }
  const opci={"5":"doktorat","7":"upisnik","11":"nastava","12":"anketa","13":"croris","14":"dodatni_uvjeti",nastupno:"nastupno_predavanje"};
  const list=a=>Array.isArray(a)?a:[];
  const clean=x=>typeof x==="string"?x.trim():"";
  const ime=d=>(clean(d.naziv)||clean(d.datoteka)||clean(d.url)||"Isprava").split(/[\\/]/).pop();
  const datum=x=>M.jeDatum(x)?M.hrDatum(x):"";
  const uniq=a=>[...new Set(a.filter(Boolean))];
  function legacy(p,id){
    return list(p.dopune).find(d=>d.broj?String(d.broj)===id:stare[d.oznaka]===id);
  }
  function izvor(p,id) {
    const row=list(p.odbor?.stavke).find(s=>s.id===id);
    const others=[];
    if(opci[id])others.push(p.opci_uvjeti?.[opci[id]]);
    switch(id){
      case "6": others.push(p.raniji_bodovi);break;
      case "odluka_prije":others.push(...list(p.postupak?.prethodni_izbori));break;
      case "horizontalni":others.push(...list(p.horizontalni));break;
      case "urednistvo":others.push(...list(p.doprinosi).filter(d=>/uredni/i.test(d.naziv)));break;
      case "projekti":others.push(...list(p.doprinosi).filter(d=>/projekt/i.test(d.naziv)));break;
      case "8": others.push(...list(p.citiranost));break;
      case "10": others.push(...M.radoviZaVrednovanje(p).filter(r=>r.status_objave==="prihvacen"));break;
      // B6 je u redovnom postupku recenzija projekta. Sam naziv ne određuje vrstu recenzije.
      case "15": others.push(...list(p.doprinosi).filter(M.jeRecenzijaRada));break;
      case "radovi": others.push(...M.radoviZaVrednovanje(p));break;
      case "doprinosi": others.push(...list(p.doprinosi),...list(p.horizontalni));break;
      case "mentorstva": others.push(...list(p.mentorstva));break;
    }
    const seen=new Set(), files=[];
    for(const obj of [row,p.evidencija?.[id],legacy(p,id),...others].filter(Boolean)){
      for(const d of [...list(obj.dokazi),...list(obj.datoteke),...(obj.datoteka?[obj]:[])]){
        if(!d)continue;
        const key=d.sha256||d.prilog||d.datoteka||d.url||d.id||ime(d);
        if(!seen.has(key)){seen.add(key);files.push(d);}
      }
    }
    return {row,files};
  }
  function primjena(p,put,id){
    if(!put)return null;
    const prvi=p.postupak.sadasnje==="nema";
    switch(id){
      case "1": return put.vrsta==="izbor";
      case "prijelazni": return put.rezim==="prijelazni";
      case "objave": case "natjecaj": return put.vrsta==="natjecaj";
      case "predaja": case "12": return put.vrsta!=="natjecaj";
      case "odluka_prije":return !prvi;
      case "ekonomija":return put.rezim==="prijelazni"&&p.postupak.polje_sifra==="5.01";
      case "horizontalni":return put.rezim==="prijelazni"||put.vrsta==="reizbor"?false:null;
      case "11":return put.vrsta==="reizbor"||p.postupak.ciljno!=="docent";
      case "6": return prvi?false:null;
      case "10": return M.radoviZaVrednovanje(p).some(r=>r.status_objave==="prihvacen")?true:null;
      case "13": return put.vrsta==="natjecaj"?null:true;
      case "9":return M.radoviZaVrednovanje(p).some(r=>r.broj_autora>1)?true:null;
      case "nastupno": return put.vrsta==="natjecaj"&&prvi;
      default:return null;
    }
  }
  // Promjena privitaka ponovno otvara samo provjeru isprave. Potvrde i zapis o predaji ostaju.
  const oznake=files=>uniq(files.map(f=>f.sha256||f.prilog||f.id||ime(f))).sort();
  function inacice(files){
    const nazivi=new Map();
    for(const f of files){
      if(!f.prilog||!f.sha256||f.potvrda)continue;
      const naziv=ime(f).normalize("NFC").toLocaleLowerCase("hr");
      if(!nazivi.has(naziv))nazivi.set(naziv,[]);
      nazivi.get(naziv).push(f);
    }
    return [...nazivi.values()].filter(g=>g.length>1);
  }
  function oznaci(p,id,stanje){
    const data=zapis(p,id);
    if(stanje==="auto")delete data.stanje;else data.stanje=stanje;
    if(["spremno","zatrazeno","zaprimljeno","otvoreno"].includes(stanje))
      data.pregledani=oznake(izvor(p,id).files);
    else delete data.pregledani;
  }
  function pregled(p,o){
    return katalog.map(item=>{
      const d=guidance(item,o);
      const id=d.id,data=p.evidencija?.[id]||{}, {row,files}=izvor(p,id);
      const put=o?.odabrani,prim=primjena(p,put,id);
      const previous=legacy(p,id);
      const manual=!!o&&!o.pravila_unesena&&!put;
      const available=files.length>0;
      const status=row?.stanje==="dokumentirano"||previous?.stanje==="dokumentirano"?"zaprimljeno":
        row?.stanje==="za_potvrdu"||previous?.stanje==="za_potvrdu"||available?"provjera":
        row?.stanje==="nije_primjenjivo"||prim===false?"ne":"otvoreno";
      const promjena=Array.isArray(data.pregledani)&&JSON.stringify(data.pregledani)!==JSON.stringify(oznake(files));
      const verzije=inacice(files),sukob=verzije.length>0&&(promjena||data.stanje!=="spremno"&&data.stanje!=="ne");
      const code=promjena||sukob?"provjera":data.stanje||(status==="otvoreno"&&(manual||d.vrsta==="Preporuka"||d.vrsta==="Prema kriteriju"||d.vrsta==="Ovisno o postupku"&&prim!==true)?"provjeriti":status), logs=list(data.predaje);
      const recorded=logs.flatMap(x=>list(x.oznake));
      const more=files.some(x=>x.prilog&&!recorded.includes(x.prilog));
      const state=logs.length?"Predano"+(more?" · provjeriti ostale isprave":""):stanja[code];
      const txt=logs.map(x=>[datum(x.datum),x.kome,x.sadrzaj,x.potvrda].filter(Boolean).join(" · ")).join("\n");
      const applicability=manual?"Provjeriti s ustanovom":prim===false?"Drugi postupak":
        prim===true&&d.vrsta==="Ovisno o postupku"?"Za odabrani postupak":d.vrsta;
      const usporedi=sukob?"Isti naziv, različit sadržaj. Provjerite datoteke "+verzije.map(g=>ime(g[0])+" ("+g.length+")").join(", ")+".":"";
      const note=[d.kada,usporedi,promjena?"Prilozi su izmijenjeni nakon zadnje provjere.":null,data.datumUpita?"Upit "+datum(data.datumUpita):"",data.biljeska,txt].filter(Boolean).join("\n");
      const istoimeni=new Set(verzije.flat());
      return {...d,data,files,code,logs,more,prim,manual,promjena,usporedi,verzije,stanje:state,vrsta:applicability,
        datoteke:uniq(files.map(f=>ime(f)+(istoimeni.has(f)?" · "+f.sha256.slice(0,12):"")+(f.presjek?" · "+datum(f.presjek):""))).join("\n"),napomena:note};
    });
  }
  // Jedan redak po stavci. Pribavljanje, predaja i ocjena uvjeta ostaju zasebne odluke.
  const veze={doktorat:"5",upisnik:"7",nastupno:"nastupno",nastava:"11",anketa:"12",croris:"13",dodatni:"14",
    doprinosi:"doprinosi",horizontalni:"horizontalni",bodovi_kumulativno:"6"};
  function otvoreno(p,o,all=pregled(p,o)){
    const put=o?.odabrani,rec=put?.recenzije;
    const uvjeti=new Map(),razlozi=new Map();
    for(const u of list(put?.uvjeti)){
      if(u.stanje==="dokumentirano"&&!u.neocijenjeno)continue;
      const id=veze[u.kljuc]||stare[u.dopuna]||(u.podrucje==="radovi"?"radovi":u.podrucje);
      if(!uvjeti.has(id))uvjeti.set(id,[]);
      uvjeti.get(id).push(u);
    }
    const dopuni=(id,tekst,href,radnja)=>{
      if(tekst.length)razlozi.set(id,{tekst,href,radnja});
    };
    dopuni("4",zaposlenje.pregled(p).upozorenja,"#pocetak-zaposlenje","Provjeri raspored");
    dopuni("11",nastava.otvoreno(p),put||!o?.pravila_unesena?"#opci-nastava":"#izvjesce-11","Usporedi nastavu");
    if(rec&&(rec.ukupno||rec.aktivno)&&(rec.za_provjeru||rec.aktivno&&rec.broj<rec.najmanje))
      dopuni("15",[rec.sazetak,rec.za_provjeru?"Zapisi za provjeru · "+rec.za_provjeru:""].filter(Boolean),"#doprinosi-recenzije","Provjeri recenzije");
    const popis=[];
    for(const d of all){
      const {id,code,prim}=d;
      const uv=uvjeti.get(id)||[],posebno=razlozi.get(id);
      const prati=prim!==false&&code!=="ne"&&(d.logs.length?d.more||!!d.usporedi||d.promjena:
        ["otvoreno","zatrazeno","provjera"].includes(code));
      if(!prati&&!uv.length&&!posebno)continue;
      const dio=uv[0]?.podrucje;
      const napomene=[...(posebno?.tekst||[]),...uv.map(u=>u.naziv+" · "+
        [u.neocijenjeno?"nije ocijenjeno":u.stanje==="otvoreno"?"otvoreno":"za potvrdu",
        u.potrebno&&u.potrebno!=="da"&&"potrebno "+u.potrebno,
        u.ostvareno_broj!=null&&u.ostvareno&&"ostvareno "+u.ostvareno].filter(Boolean).join(", "))];
      if(prati)napomene.push(d.usporedi||(d.promjena?"Prilozi su izmijenjeni. Ponovno provjerite sadržaj.":d.logs.length?
        "Provjerite koje ste dodatne isprave predali.":code==="zatrazeno"?"Provjerite odgovor na upit"+(d.data.datumUpita?" od "+datum(d.data.datumUpita):"."):
        code==="provjera"?"Provjerite što priložene isprave potvrđuju.":d.sto));
      const ranije=legacy(p,id)?.oznaka;
      const red=d.usporedi||d.promjena||posebno?0:d.kategorija==="Ustanova"?3:code==="provjera"?1:2;
      popis.push({id,naziv:d.naziv,izdaje:d.izdaje,kategorija:d.kategorija,stanje:d.stanje,prati,red,
        uvjet:posebno?null:uv[0]?.kljuc,
        mjesto:[d.veza?"Stavka "+d.veza:d.kategorija,ranije].filter(Boolean).join(" · "),
        razlog:napomene.join("\n"),href:posebno?.href||(dio?"#"+dio:""),radnja:posebno?.radnja||(dio?"Provjeri uvjet":"")});
    }
    return popis.sort((a,b)=>a.red-b.red);
  }
  function popis(p,o){
    return pregled(p,o).map(d=>({
      naziv:d.naziv,vrsta:d.vrsta,izdaje:d.izdaje,temelj:d.temelj,stanje:d.stanje,
      datoteke:d.datoteke,napomena:[d.sto,d.napomena].filter(Boolean).join("\n")
    }));
  }
  function zapis(p,id){
    if(!katalog.some(d=>d.id===id))return null;
    p.evidencija=p.evidencija||{};
    return p.evidencija[id]||(p.evidencija[id]={});
  }
  function validate(p){
    const value=p?.evidencija;
    if(value==null)return [];
    const err=["Provjerite popis isprava, datume i zapise o predaji."];
    if(typeof value!=="object"||Array.isArray(value))return err;
    for(const [id,x] of Object.entries(value)){
      if(!katalog.some(d=>d.id===id)||!x||typeof x!=="object"||Array.isArray(x))return err;
      if(x.stanje&&!Object.hasOwn(stanja,x.stanje))return err;
      if(x.pregledani!=null&&(!Array.isArray(x.pregledani)||x.pregledani.some(k=>typeof k!=="string")))return err;
      if(x.datumUpita&&!M.jeDatum(x.datumUpita))return err;
      if(["biljeska","dopis","izvornik"].some(k=>x[k]!=null&&typeof x[k]!=="string"))return err;
      if(x.predaje!=null&&(!Array.isArray(x.predaje)||x.predaje.some(t=>!t||!M.jeDatum(t.datum)||!clean(t.sadrzaj)||!clean(t.kome)
        ||!Array.isArray(t.oznake)||t.oznake.some(k=>typeof k!=="string"))))return err;
      if(x.dokazi!=null&&(!Array.isArray(x.dokazi)||x.dokazi.some(f=>!f||!clean(f.naziv)||!/^[a-f0-9]{64}$/.test(f.sha256)
        ||!/^[\w-]{1,100}$/.test(f.prilog)||!f.id)))return err;
    }
    return [];
  }
  function dopis(p,o,pravila,id,selected){
    const item=guidance(katalog.find(d=>d.id===id),o);
    if(!item)throw Error("Odaberite ispravu.");
    const put=o?.odabrani, po=p.postupak, pr=p.pristupnik, papers=M.radoviZaVrednovanje(p);
    const name=pr.ime&&pr.ime!=="Ime i prezime"?[pr.titula,pr.ime].filter(Boolean).join(" "):"[ime i prezime]";
    const field=pr.polje||"[polje]", who=pr.ustanova||"[ustanova]";
    const next=pravila?.razine?.[put?.vrsta==="reizbor"?po.sadasnje:po.ciljno]?.naziv_genitiv;
    const procedure=put?(put.vrsta==="reizbor"?"reizbora na radno mjesto ":put.vrsta==="natjecaj"?"prijave na natječaj za radno mjesto ":"izbora na više radno mjesto ")+(next||"[radno mjesto]"):"postupka "+(p.odbor?.postupak||"[navesti postupak]");
    const intro="za potrebe "+procedure+" u polju "+field+" molim ";
    const end=datum(po.datum_pokretanja),start=datum(po.datum_posljednjeg_izbora);
    const between=start?" Molim izdvojite i podatke nakon datuma prethodnog izbora ("+start+")"+(end?" do pokretanja postupka ("+end+").":"."):"";
    const addresses={"1":"Tajništvu ustanove",prijelazni:"Nadležnom vijeću ili senatu",natjecaj:"Tajništvu ustanove",predaja:"Pisarnici ustanove",mirovanje:"Kadrovskoj službi","16":"Tajništvu ustanove","13":"Uredniku CroRIS-a","9":"Uredništvu publikacije",radovi:"Znanstvenoj knjižnici",ekonomija:"Znanstvenoj knjižnici","6":"Pismohrani ili tajništvu","11":"Službi za nastavu","12":"Uredu za kvalitetu","8":"Znanstvenoj knjižnici","5":"Uredu za doktorske studije"};
    let to=addresses[id]||item.izdaje, subject=item.naziv,body=[],inst=id==="7"||id==="suautori"?"":id==="5"?"[ustanova na kojoj je stečen doktorat]":who;
    const listed=papers.filter(r=>clean(r.naslov)&&!/^Novi rad \d+$/i.test(r.naslov));
    const citations=listed.map((r,i)=>(i+1)+". "+[r.naslov,r.casopis,r.godina,r.doi?"DOI "+r.doi:""].filter(Boolean).join(", "));
    const accepted=listed.filter(r=>r.status_objave==="prihvacen");
    const chosen=accepted.find(r=>r.oznaka===selected)||accepted[0];
    const force=primjena(p,put,id);
    if(id==="1"&&put?.vrsta==="izbor"){
      to=pr.jedinica||"Nadležnom vijeću ili senatu";
      subject="Zahtjev za izbor na više znanstveno-nastavno radno mjesto";
      body.push("na temelju članka 43. stavka 1. Zakona o visokom obrazovanju i znanstvenoj djelatnosti (NN 119/22 i 110/26) podnosim zahtjev za izbor na znanstveno-nastavno radno mjesto "+(next||"[radno mjesto]")+" u polju "+field+".");
      if(put.rezim==="prijelazni")body.push("Na temelju članka 98. stavka 1. Nacionalnih kriterija (NN 42/26) tražim primjenu prijelaznih odredbi Priloga I. i Priloga II.");
      body.push("Molim potvrdu primitka zahtjeva i obavijest o datumu pokretanja postupka. Dokaze o ispunjavanju kriterija dostavit ću u elektroničkom obliku u roku od 15 dana od pokretanja postupka.");
    } else if(id==="prijelazni"&&put?.rezim==="prijelazni"){
      body.push("u okviru "+procedure+" u polju "+field+" tražim primjenu prijelaznih odredbi Priloga I. i Priloga II. Nacionalnih kriterija (NN 42/26) prema članku 98. stavku 1. Molim potvrdu zaprimanja zahtjeva.");
    } else if(id==="1"||id==="prijelazni"||force===false||id==="natjecaj"){
      body.push(intro+"uputu o tome odnosi li se na moj predmet sljedeća stavka i u kojem se obliku dostavlja.", "Molim pojašnjenje upute „"+item.sto+"“");
    } else if(id==="8"){
      subject="Potvrda o indeksiranosti i citiranosti radova";
      body.push(intro+"potvrdu o zastupljenosti časopisa u relevantnim bazama, predmetnim kategorijama i kvartilima uz navođenje izvora i godine. Molim odvojite godinu predaje i godinu objave ako se razlikuju.",
        "Molim i broj radova, broj citata te h-indeks za svaku dostupnu bazu, uz datum pretraživanja. Ako se pojedinačni zapisi razlikuju od ukupnog broja, molim pojašnjenje.",
        citations.length?"Radovi za provjeru\n"+citations.join("\n"):"[Dodati popis radova s DOI oznakama.]");
    } else if(id==="6"){
      inst="[ustanova pri kojoj je proveden raniji izbor]";
      const dates=uniq([...list(po.prethodni_izbori).filter(x=>!x.neaktivan).map(x=>[datum(x.datum),x.opis].filter(Boolean).join(" ")),start]);
      body.push(intro+"presliku odluke i konačnog usvojenog izvješća stručnog povjerenstva za prethodni izbor, sa svim prihvaćenim dopunama, razvrstavanjem radova i priznatim bodovima.",
        dates.length?"Molim provjeru sljedećih podataka o izboru\n"+dates.join("\n"):"[Upisati datum i vrstu prethodnog izbora.]");
    } else if(id==="10"){
      inst=chosen?.casopis||"[časopis]";
      to="Uredništvu časopisa";
      body.push("molim potvrdu o prihvatu rada „"+(chosen?.naslov||"[naslov rada]")+"“"+(chosen?.doi?" (DOI "+chosen.doi+")":"")+" i konačnu prihvaćenu inačicu rukopisa radi provjere redoslijeda autora i datuma prihvaćanja.",
        "Molim navedite datum predaje i prihvaćanja, vrstu rada te podatak o provedenoj recenziji.");
    } else if(id==="11"){
      subject="Potvrda o osobno izvedenoj nastavi";
      body.push(intro+"potvrdu o osobno izvedenoj nastavi, po akademskim godinama, kolegijima i oblicima nastave, sa satnicom i preračunom u godišnje nastavne norme."+between,
        "Molim odvojeno navedite kontaktne sate na stranom jeziku, ako ih je bilo, te osnovu preračuna sati u norme.");
    } else if(id==="12"){
      body.push(intro+"potvrdu o rezultatima studentskog vrednovanja moje nastave, s prosječnim ocjenama i brojem valjanih odgovora po kolegiju, semestru i obliku nastave."+between,"Molim navedite i način utvrđivanja pozitivne ocjene prema pravilima ustanove.");
    } else if(id==="15"){
      to="Uredništvu časopisa";inst="[naziv časopisa]";
      body.push("molim potvrdu o završenoj recenziji za vaš časopis za potrebe "+procedure+" u polju "+field+".",
        "Molim navedite datum dovršetka [datum] ili broj recenzija u razdoblju [razdoblje]. Izostavite povjerljive podatke o rukopisu i autorima.");
    } else if(id==="13"){
      body.push(intro+"uputu o preuzimanju zapisa mojih radova iz CroRIS-a"+(end?" sa stanjem na dan pokretanja postupka "+end:". Datum pokretanja još trebam potvrditi.")+" Molim provjeru potpunosti popisa i povezanosti zapisa s mojim profilom.");
    } else if(id==="4"){
      body.push(intro+"potvrdu o početku zaposlenja, trajanju izbora, udjelu radnog vremena i razdobljima mirovanja rokova, ako ih je bilo.","Molim dostavite i važeći akt o dodatnim kriterijima ustanove ili obavijest ako takav akt ne postoji.");
    } else if(id==="5"){
      body.push(intro+"potvrdu o stečenom doktoratu, naslovu doktorskog rada i datumu obrane. Za izvješće molim i popis članova povjerenstva za obranu s tadašnjim zvanjima.");
    } else if(id==="14"){
      body.push(intro+"važeći akt o dodatnim kriterijima ustanove i upute o potrebnim dokazima. Ako za ovo mjesto dodatni kriteriji nisu propisani, molim pisanu potvrdu.");
    } else if(id==="2"){
      body.push(intro+"presliku odluke o pokretanju postupka i imenovanju stručnog povjerenstva s datumom, službenim oznakama i sastavom povjerenstva.");
    } else if(id==="7"){
      body.push(intro+"uputu o pribavljanju aktualnog dokaza o upisu u Upisnik znanstvenika i umjetnika."+(pr.mbz?" Moj matični broj znanstvenika je "+pr.mbz+".":""));
    } else {
      body.push(intro+"informaciju o načinu pribavljanja odgovarajuće isprave. Ako je isprava u vašoj evidenciji, molim dostavu preslike u elektroničkom obliku.", "Molim pojašnjenje upute „"+item.sto+"“");
    }
    return [[to,inst].filter(Boolean).join("\n"),"Predmet: "+subject,"Poštovani,",...body,"S poštovanjem,\n"+name].join("\n\n");
  }
  const api={katalog,stanja,stare,izvor,pregled,otvoreno,popis,zapis,oznaci,validate,dopis};
  if(node)module.exports=api;else root.ZVANJE.evidencija=api;
})(typeof window!=="undefined"?window:globalThis);
