/* Lokalni nacrt obrazloženja. Ne unosi odluku, potpis ni izjavu o osobnom doprinosu. */
(function(Z){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const M=Z.motor||(node&&require("./motor.js")),B=Z.bibliografija||(node&&require("./bibliografija.js"));
  const count=(n,a,b,c)=>n+" "+(n%100>=11&&n%100<=14?c:n%10===1?a:n%10>=2&&n%10<=4?b:c);
  const clean=s=>String(s||"").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g," ").replace(/[\u00ad\u200b]/g,"")
    .replace(/ˇ\s*([cCsSzZ])/g,(_,x)=>x+"\u030c").normalize("NFC").replace(/\s+/g," ").trim();
  const key=s=>B.key(clean(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[đĐ]/g,"d"));
  const num=n=>new Intl.NumberFormat("hr-HR",{maximumFractionDigits:2}).format(n);
  const inline=s=>clean(s).replace(/\s+([,.:;])/g,"$1");
  const join=items=>items.filter(Boolean).join(" ");
  function pages(text){
    return text.replace(/(\p{Ll})[ \t]*-\s*\r?\n\s*(\p{Ll})/gu,"$1$2")
      .replace(/(?:a\s*b\s*s\s*t\s*r\s*a\s*c\s*t)\b/gi,"Abstract")
      .replace(/<\/?(?:i|b|sub|sup)>/gi,"");
  }
  function abstract(raw){
    let text=pages(raw);
    const english=text.search(/ABSTRACT\s*\(ENGLISH\)/i);
    if(english>0)text=text.slice(english);
    if(!/\babstract\b|sažetak/i.test(text.slice(0,2000))){
      const start=text.search(/\n(?:This (?:paper|article|study) |U (?:ovom )?radu |Rad (?:se |analizira|prikazuje|istražuje))/);
      if(start>0&&start<1700&&/key\s*words|ključne riječi/i.test(text.slice(start,start+3200)))text="Abstract\n"+text.slice(start);
    }
    const matches=[...text.matchAll(/(?:^|\n|\s{2,})\s*(sažetak|abstract|summary|rezime)\s*(?:\((?:english|croatian)\))?\s*[:.–-]?\s+/gi)];
    for(const m of matches){
      const part=clean(text.slice(m.index+m[0].length,m.index+m[0].length+4200));
      const body=part.split(/\s(?:author key\s*words|key\s*words|ključne riječi|jel (?:codes?|class)|jel\s*:|accession number|document type|affiliations|©|(?:1\.? )?(?:uvod|introduction)\b|abstract \((?:english|croatian)\)|full text|DOI\s*:)/i)[0];
      if(body.length<110||/@|https?:|www\.|(?:\b\w\s+){8,}/i.test(body.slice(0,170)))continue;
      const sentences=inline(body).split(/(?<=[.!?])\s+(?=[\p{Lu}])/u)
        .filter(s=>/[.!?]$/.test(s)&&!/[ß�]|(?:\bi\.e|\be\.g)\.$/i.test(s));
      const good=sentences.map(clean).filter(s=>s.length>=54 && s.length<=485 &&
        !/[\uFFFD@]|https?:|www\.|(?:\b\w\s+){6,}|all rights|sva prava|copyright|record \d+ of/i.test(s) &&
        /^\p{Lu}/u.test(s) && (s.match(/\p{L}/gu)||[]).length > .55*s.length);
      if(good.length)return {text:body.slice(0,3500),sentences:good};
    }
    return null;
  }
  function index(docs){
    const records=[];
    for(const d of docs){
      if(!["8","10","16"].includes(d.slot)||!d.text)continue;
      const blocks=d.slot==="8" ? d.text.split(/(?:^|\n)\s*(?:Record\s+\d+\s+of\s+\d+|(?=Title\s*:)|(?=\d{1,3}\)\s+\p{Lu}))/iu):[d.text];
      for(const block of blocks){
        if(block.length<70)continue;
        const top=block.slice(0,d.slot==="8"?1800:5200);
        const codes=Array.from((d.slot==="8"&&/proquest/i.test(top)?block.slice(0,4800):top).replace(/(\d)\s+\.(?=\d)/g,"$1.").replace(/(\d\.)\s+(?=\d)/g,"$1").replace(/-\s*\r?\n\s*/g,"-").matchAll(/\b10\.\d{4,9}\/[^\s<>"]+/gi),m=>B.doi(m[0]).toLowerCase());
        const a=abstract(block.slice(0,13000));
        if(d.slot==="16"&&!a&&(/^(?:cv[. _-]|životopis)/i.test(d.file.naziv)||/životopis|curriculum vitae|work experience|professional experience/i.test(top)))continue;
        records.push({d,top:key(top),codes,a,front:clean(top),index:d.slot==="8"});
      }
    }
    return records;
  }
  function match(r,records,all){
    const doi=B.doi(r.doi).toLowerCase(),title=key(r.naslov);
    const ambiguous=all.some(x=>x!==r&&key(x.naslov)===title);
    const results=[];
    for(const item of records){
      const byDoi=!!doi&&item.codes.includes(doi);
      const byTitle=title.length>=18 && item.top.includes(title);
      if(!byDoi&&!byTitle)continue;
      if(!byDoi && item.codes.length&&doi)continue;
      if(!byDoi&&ambiguous&&!item.front.includes(String(r.godina))&&!item.d.file.naziv.includes(String(r.godina)))continue;
      if(!byDoi&&item.index&&(!item.front.includes(String(r.godina))||!item.a))continue;
      if(!item.index && !item.a && item.d.slot!=="10" && !byTitle)continue;
      if(item.d.slot==="16"&&!byDoi&&!r.autori.some(name=>key(name).length>5 && item.top.includes(key(name))))continue;
      const method=byDoi?"DOI":ambiguous?"naslov i godina":"naslov";
      results.push({...item,method,priority:(item.a?20:0)+(item.index?0:8)+(byDoi?4:0)+(byTitle?2:0)});
    }
    return results.sort((a,b)=>b.priority-a.priority);
  }
  // Opis je ograničen na pojmove u naslovu i sažetku. Metode imaju različite granice tumačenja.
  const approaches=[
    [/panel (?:data|model|var|analys|regress)|panel[- ](?:pod|ana|mod|reg)|panelnih pod|dinamičk\w* panel/i,"panel analiza","Za ocjenu razlika među jedinicama važno je kako model odvaja njihove trajne značajke od promjena kroz vrijeme."],
    [/fractional integration|frakcijsk\w* integracij/i,"frakcijska integracija","Osjetljivost procjene postojanosti na duljinu vremenskog niza i strukturne lomove važna je za tumačenje dugoročnih učinaka."],
    [/marko[wv](?:ian)?[ -]?(?:regime[ -]?)?switch|regime.switch/i,"model promjene režima","Tumačenje promjena između režima ovisi o stabilnosti procijenjenih prijelaza i obuhvatu različitih razdoblja u uzorku."],
    [/machine learning|strojn\w+ učenj|random forest|neural network/i,"strojno učenje","Prediktivnu vrijednost treba provjeriti na podacima koji nisu korišteni za učenje modela i usporediti s jednostavnijim referentnim modelom."],
    [/input.output (?:table|analy)|međusektorsk\w+ tablic/i,"međusektorska analiza","Pri prijenosu rezultata na druga razdoblja valja uzeti u obzir promjene proizvodne strukture i međusektorskih veza."],
    [/content analysis|analiz\w* sadržaj|kodiran(?:je|ja|i) (?:tekst|objav)/i,"analiza sadržaja","Pouzdanost nalaza ovisi o izboru sadržaja, pravilima kodiranja i dosljednosti njihove primjene."],
    [/survey (?:data|of|sample)|questionnaire|anketn\w+ (?:istraživ|upit|pod)|upitnik/i,"anketno istraživanje","Sastav uzorka, način odabira ispitanika i odaziv određuju na koju se populaciju rezultati mogu prenijeti."],
    [/regression|regresij|logit |probit |least squares/i,"regresijski pristup","Za ocjenu veze među varijablama potrebno je provjeriti izbor kontrolnih varijabli i stabilnost procjena u različitim specifikacijama."],
    [/time series|time-series|vremensk\w+ (?:niz|serij)|cointegrat|kointegracij|garch|vector autoregress/i,"analiza vremenskih nizova","Rezultate treba čitati u odnosu na učestalost opažanja, duljinu niza i moguće prekide u promatranom razdoblju."],
    [/interviews|intervju|focus groups?|fokusn\w+ grup/i,"kvalitativno istraživanje","Treba provjeriti način odabira sudionika i povezanost izvedenih zaključaka s iskazima sudionika."],
    [/systematic review|literature review|pregled literatur/i,"pregled literature","Pokrivenost područja ovisi o izboru izvora, vremenskom obuhvatu i pravilima uključivanja radova."],
    [/empirical|empirijsk/i,"empirijsko istraživanje","Valjanost usporedbe ovisi o izboru podataka, konstrukciji pokazatelja i obuhvatu analiziranog uzorka."]
  ];
  const topics=[
    [/clickbait|native ads|native advertising/i,"ekonomika oglašavanja","odnos dosega oglašavanja i informiranja potrošača"],
    [/euro adoption|currency transition|uvođenj.{0,4} eura/i,"promjena valute","očekivanja potrošača i prikaz učinaka promjene valute"],
    [/tertiarization|tercijarizacij|strukturnih promjen/i,"strukturne promjene u gospodarstvu","pomake u sektorskom sastavu gospodarstva i promjene relativne važnosti djelatnosti"],
    [/agricultur|poljoprivred/i,"ekonomika poljoprivrede","uvjete proizvodnje i tržišni položaj poljoprivrednih gospodarstava"],
    [/financial conditions|financijskih uvjet/i,"financijski pokazatelji","način mjerenja financijskih uvjeta i njihovu ulogu u tumačenju gospodarskih kretanja"],
    [/time disaggregation|temporal disaggregation/i,"ekonomska statistika","konstrukciju usporedivih pokazatelja različite vremenske učestalosti"],
    [/bonds?|portfolio|obveznic|portfelj/i,"tržišta vrijednosnih papira","odnos prinosa, rizika i uvjeta financiranja"],
    [/stock (?:market|exchange)|dioničk|financijsk\w* tržišt|capital market|tržišt\w* kapital/i,"tržišta kapitala","vrednovanje financijske imovine i odluke ulagača"],
    [/economic growth|gdp growth|rast\w* bdp|konvergenc|convergence/i,"gospodarski rast","izvore razlika u gospodarskom razvoju i približavanje razina dohotka"],
    [/bankrupt|stečaj|firm.?s? balance|balance sheet/i,"ekonomika poduzeća","financijsko stanje poslovnih subjekata i ocjenu rizika"],
    [/trade |trgovin|export |izvoz|utrživ/i,"međunarodna ekonomija","strukturu proizvodnje i položaj poduzeća na međunarodnim tržištima"],
    [/monetary|fiscal|monetarn|fiskaln|inflation|inflacij|currency board/i,"makroekonomska politika","međuovisnost gospodarske aktivnosti, kretanja cijena i instrumenata ekonomske politike"],
    [/migration|immigration|migran|migracij|labou?r market|tržišt\w* rada/i,"ekonomika rada","mobilnost stanovništva i uvjete uključivanja na tržište rada"],
    [/touris|turiz|turistič|hotel/i,"ekonomika turizma","promjene potražnje i uvjete poslovanja u turizmu"],
    [/oglašavan|advertis|marketing|consumer |potrošač|customer|pricing/i,"tržišno komuniciranje","informacije kojima se potrošači služe pri donošenju odluka"],
    [/consumption|potrošnj|household|kućanst/i,"ekonomika kućanstava","odluke o raspodjeli sredstava i obrasce potrošnje"],
    [/productivity|produktivnost|diffusion|difuzij/i,"produktivnost i tehnologija","razlike u učinkovitosti i prijenos znanja među gospodarskim subjektima"],
    [/budget|proračun/i,"javne financije","planiranje i raspodjelu javnih sredstava"],
    [/entrepreneur|poduzetni/i,"poduzetništvo","uvjete razvoja i načine djelovanja poduzetničkih organizacija"],
    [/work(?:ing)? from home|rad\w* od kuće/i,"organizacija rada","promjene radnog procesa i uvjeta rada"]
  ];
  function assess(r,records,rows,person){
    const sources=match(r,records,rows);
    const main=sources[0],a=main?.a;
    const source=main?.d.file.naziv||"";
    const text=clean(a?.text);
    // Izostavi rečenice s negacijom umjesto da odbijenu metodu pripišemo radu.
    const methods=(a?.sentences||[]).filter(s=>!/(?:^|\s)(?:not|no|never|without|ne|nije|nisu|nismo|bez)(?:\s|[.,])|n['’]t\s/i.test(s));
    const approach=approaches.find(([test])=>methods.some(sentence=>test.test(sentence)));
    const topic=topics.find(([test])=>test.test(r.naslov));
    const findings=a?.sentences.filter(s=>/\b(?:findings?|found|show[s]?|indicate[sd]?|suggest[s]?|evidence|reveal(?:ed|s)?|results?|estimated|conclude|utvrđ|pokaz|upućuj|rezultat|potvrđ|nalazi|zaključ|procijen)/i.test(s))||[];
    const result=findings.at(-1);
    const objective=a?.sentences.find(s=>s!==result&&/\b(?:aim|investigat|examin|analys|analyz|explor|assess|cilj|istražuj|analizir|ispituj|procjen)/i.test(s))||a?.sentences.find(s=>s!==result);
    const title=r.naslov.replace(/[.]+$/,"");
    const scope=(text||title).match(/\b((?:19|20)\d\d)\.?\s*(?:-|–|—|to|do|and)\s*((?:19|20)\d\d)\b/);
    const span=scope&&+scope[1]<+scope[2]&&+scope[2]<=r.godina?"U izvoru se izdvaja razdoblje od "+scope[1]+". do "+scope[2]+". godine.":"";
    const medium=main?.index?"bibliografskom zapisu":"priloženom radu";
    const about=join([topic?"Rad „"+title+"” može se razmotriti u okviru teme „"+topic[1]+"”.":"Predmet razmatranja je rad „"+title+"”.",
      a?"Obrazloženje se temelji na sažetku u "+medium+".":"Za sadržajnu ocjenu nedostaje pouzdano povezan sažetak ili čitljiv tekst rada.",
      approach?"U sažetku se prepoznaje istraživački pristup – "+approach[1]+".":"",span,
      objective?"Izvadak iz izvora – „"+objective+"”":""]);
    const field=join([result?"U sažetku se navodi – „"+result+"”":"",
      topic?(a?"Za ocjenu doprinosa polju ekonomije posebno vrijedi razmotriti ":"Naslov upućuje na moguću vezu s poljem ekonomije. Nakon uvida u rad treba razmotriti ")+topic[2]+".":"",
      approach?approach[2]:"",
      !a&&!topic?"Vezu s poljem izbora potrebno je obrazložiti nakon uvida u cjeloviti rad.":"",
      a&&!topic&&!approach?"Iz dostupnog sažetka nije moguće pouzdano odrediti doprinos odabranom polju. Potrebna je stručna procjena.":a&&!result&&!approach?"Za procjenu izvornosti nalaza treba usporediti zaključke s prethodnim istraživanjima istog pitanja.":""]);
    const pos=r.autori.findIndex(x=>key(x)===key(person.ime));
    const author=pos<0?"Provjeriti identitet autora u potpisu rada.":r.autori.length===1?
      "U ispisu je za ovaj rad navedena samo jedna osoba, "+r.autori[0]+". Prije utvrđivanja samostalnog autorstva provjeriti konačno izdanje.":
      "Na popisu autora u CroRIS-u "+person.ime+" zauzima "+(pos+1)+". mjesto od ukupno "+r.autori.length+
      ". Za raspodjelu zadataka i pojedinačni doprinos potrebna je izjava autora.";
    const primary=sources.find(s=>s.d.slot==="16");
    const details=main?.front||"";
    const issn=details.match(/\b(?:e-)?ISSN\s*[: ]\s*(\d{4}-\d{3}[\dX])/i)?.[1];
    const jel=details.match(/\bJEL[^:\d]{0,40}:\s*((?:[A-Z]\d\d[\s;,]*){1,8})\b/)?.[1]?.trim().replace(/[,;]$/,"");
    const sid=[...new Set(sources.map(t=>t.d.file.naziv+" ("+t.method+(t.d.ocr?", OCR":"")+")"))];
    const evidence=join([sid.length?"Usporedni izvori – "+sid.join(" / ")+".":"",
      jel?"Klasifikacija JEL – "+jel+".":"",
      primary?.d.ocr?"Izvadak je dobiven optičkim prepoznavanjem. Provjerite ga na preslici.":""]);
    return {opis:about,doprinos_polju:field,doprinos_pristupnika:author,issn,source,evidence,
      primary:primary?.d.file,hasAbstract:!!a,topic:topic?.[1],method:approach?.[1]};
  }
  function aggregate(p,selected){
    const rows=M.radoviZaVrednovanje(p),categories=["a1","a2","a3"];
    const scored=rows.filter(r=>{const x=selected?.radovi?.[r.oznaka];return x?.ulazi&&!x.iskljuceno;});
    const linked=rows.filter(r=>r.procjena?.sazetak).length;
    const missing=rows.filter(r=>r.procjena&&!r.procjena.sazetak);
    const topics=new Map();
    for(const r of rows){
      if(r.procjena?.naslov!==r.naslov)continue;
      const t=r.procjena?.tema;
      if(typeof t!=="string"||!t)continue;
      if(!topics.has(t))topics.set(t,[]);
      topics.get(t).push(r.oznaka);
    }
    const marks=selected?.bodovi?.radno,z=marks?.ukupno;
    const provisional=scored.filter(r=>r.kvartil_procjena&&!r.kvartil).map(r=>r.oznaka);
    const overview=join([
      rows.length?"Evidencija obuhvaća "+count(rows.length,"rad","rada","radova")+". U obračun za promatrano razdoblje ulazi "+count(scored.length,"rad","rada","radova")+".":"",
      linked?"Broj radova povezanih sa sažetkom iz isprave iznosi "+linked+".":"",
      missing.length?"Za sadržajnu provjeru radova "+missing.map(r=>r.oznaka).join(", ")+" potrebno je pribaviti ili povezati tekst.":"",
      topics.size?"Prema pojmovima iz naslova i sažetaka izdvajaju se sljedeće teme – "+[...topics].map(([t,n])=>t+" ("+n.join(", ")+")").join(", ")+".":"",
      scored.length?"Za provjeru se predlaže sljedeća raspodjela – "+categories.map(g=>g+" ("+scored.filter(r=>r.skupina===g).length+")").join(", ")+".":"",
      provisional.length?"Za radove "+provisional.join(", ")+" privremeno je primijenjena najniža vrijednost skupine a1. Isprave još ne potvrđuju mjerodavni kvartil.":"",
      !p.postupak.datum_posljednjeg_izbora&&!p.postupak.bez_prethodnog_izbora?"Datum ranijeg izbora nije upisan pa se trenutačni zbroj odnosi na cijeli skup odabranih radova. Razdvojite prije bodovane radove prije ocjene napredovanja.":""
    ]);
    const hours=p.opci_uvjeti.nastava?.redovi||[],grades=p.opci_uvjeti.anketa?.redovi||[],marksOnly=grades.map(x=>x.ocjena).filter(Number.isFinite);
    const ment=p.mentorstva||[];
    const teaching=Z.nastava?.izracun(p);
    const instruction=join([
      hours.length?"Nastava obuhvaća "+count(new Set(hours.map(h=>h.kolegij).filter(Boolean)).size,"kolegij","kolegija","kolegija")+" kroz "+count(new Set(hours.map(h=>h.godina).filter(Boolean)).size,"akademsku godinu","akademske godine","akademskih godina")+".":"",
      teaching?.work!=null?"Izračun obuhvaća "+(Number.isInteger(teaching.work)?count(teaching.work,"radni sat","radna sata","radnih sati"):num(teaching.work)+" radnih sati")+".":"",
      teaching?.normHours!=null?"Norma-sati se vode zasebno. Njihov zbroj iznosi "+num(teaching.normHours)+".":"",
      teaching?.work!=null&&!teaching.factor?"Za izračun godišnjih normi potrebno je provjeriti koliko radnih sati odgovara jednoj normi.":"",
      marksOnly.length?"U "+marksOnly.length+" ocijenjenih izvedbi zabilježen je raspon ocjena od "+num(Math.min(...marksOnly))+" do "+num(Math.max(...marksOnly))+". Prilikom usporedbe valja uzeti u obzir odaziv i veličinu skupina.":"",
      grades.length>marksOnly.length?"Izvedbe bez ocjene ("+(grades.length-marksOnly.length)+") isključene su iz raspona.":"",
      ment.length?"U evidenciji obranjenih radova razlikuju se mentorstva ("+ment.filter(m=>m.uloga==="mentor").length+") i komentorstva ("+ment.filter(m=>m.uloga==="komentor").length+"). Provjerite datume obrana u odnosu na izbor.":""
    ]);
    const pending=selected?.uvjeti?.filter(x=>x.stanje!=="dokumentirano"||x.neocijenjeno)||[];
    const cumulative=selected?.uvjeti?.find(u=>u.kljuc==="bodovi_kumulativno");
    const conclusion=join([Number.isFinite(z)?"Radni obračun za odabrani postupak iznosi "+(Number.isInteger(z)?count(z,"bod","boda","bodova"):num(z)+" boda")+".":"",
      Number.isFinite(cumulative?.ostvareno_broj)?"Kumulativni zbroj iznosi "+num(cumulative.ostvareno_broj)+" uz propisani prag od "+num(cumulative.potrebno_broj)+".":"",
      selected?"Od ukupno "+selected.uvjeti.length+" uvjeta, dodatnu provjeru traži "+pending.length+".":"",
      !p.postupak.datum_pokretanja?"Vrijeme pokretanja postupka ostaje otvoreno. Potrebno je potvrditi koje su objave i prihvati postojali na taj dan.":"",
      rows.some(r=>r.ubrojen&&r.ranije_bodovan==null)?"Prije donošenja zaključka usporedite odabrane publikacije s ranijim obračunima kako se isti rezultat ne bi dvaput vrednovao.":"",
      "O konačnoj ocjeni odlučuje povjerenstvo nakon provjere isprava."]);
    return {misljenje2:overview,misljenje3:instruction,zakljucak:conclusion};
  }
  Z.prosudba={index,assess,aggregate,abstract};
  if(node)module.exports=Z.prosudba;
})(typeof window==="undefined"?{nastava:require("./nastava.js")}:window.ZVANJE);
