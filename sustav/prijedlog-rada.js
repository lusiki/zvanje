/* Lokalni prijedlog za dva odlomka obrasca. Ne dodjeljuje skupinu, bodove ni autorstvo. */
(function(Z) {
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const propisi=node ? require("./propisi.js") : Z.propisi;
  const tekst=s=>typeof s==="string" ? s.replace(/\s+/g," ").trim() : "";
  const navod=s=>"„"+s.replace(/\.$/,"")+"“";
  const spoji=niz=>niz.filter(Boolean).join(" ");
  const privatno=/@|https?:\/\/|www\.|\b(?:OIB|URBROJ|KLASA|MBZ)\b|\d{9,}|[<>�]/i;
  const kratak=(s,n)=>tekst(s).length<=n && !privatno.test(s) ? tekst(s) : "";

  // Za razliku od analize cijelog PDF-a, ovdje je dostupan i kratak uređeni opis.
  // Prepoznati izraz služi kao tema za provjeru, ne kao dokaz primjene metode.
  const metode=[
    [/machine learning|strojn\w* učenj|neural network|neuronsk\w* mrež/i,"strojno učenje","Za procjenu prediktivne vrijednosti važna je usporedba s jednostavnijim modelom na podacima izvan uzorka za učenje."],
    [/panel[- ](?:data|model|analys)|panel[- ](?:poda|analiz|model)/i,"panel analiza","Za tumačenje nalaza važno je razlikovati razlike među jedinicama od promjena unutar iste jedinice kroz vrijeme."],
    [/time[- ]series|vremensk\w* (?:niz|serij)|kointegracij|cointegrat|garch/i,"vremenski nizovi","Vrijednost usporedbe kroz vrijeme ovisi o učestalosti mjerenja i mogućim prekidima u nizu.",true],
    [/regresij|regression|logit\b|probit\b/i,"regresijska analiza","Pri tumačenju procijenjenih veza važni su izbor kontrolnih varijabli i stabilnost procjena u različitim modelima."],
    [/content analysis|analiz\w* sadržaj/i,"analiza sadržaja","Pouzdanost usporedbe ovisi o izboru građe i dosljednosti kodiranja."],
    [/anket|upitnik|questionnaire|\bsurvey\b/i,"anketno istraživanje","Sastav uzorka i odaziv određuju na koju se populaciju nalazi mogu prenijeti."],
    [/intervju|interviews?|fokusn\w* grup|focus groups?/i,"kvalitativno istraživanje","Za procjenu nalaza važno je povezati iskaze sudionika s načinom njihova odabira."],
    [/systematic review|literature review|pregled\w* literatur/i,"pregled literature","Obuhvat zaključaka ovisi o pretraženim izvorima i kriterijima uključivanja radova."],
    [/analiz\w* (?:\w+ ){0,2}podat|data analys|statističk\w* (?:metod|analiz)|empirijsk|empirical/i,"analiza podataka","Usporedivost rezultata ovisi o načinu mjerenja, obuhvatu podataka i obradi nepotpunih opažanja."]
  ];
  const teme=[
    [/najamnin|rental market|housing rents/i,"odnos dohotka i dostupnosti stanovanja"],
    [/uvođenj.{0,4} eura|euro adoption|currency transition/i,"prilagodbu cijena i očekivanja pri promjeni valute"],
    [/clickbait|native ads|native advertising/i,"učinke oglašavanja na informiranje i odluke potrošača"],
    [/statističk\w* (?:analiz|softver)|programsk\w* jezik|statistical (?:analysis|computing)|računaln\w* metod/i,"izbor alata za procjenu ekonomskih modela i ponovljivost rezultata"],
    [/prikupljanj\w* podataka|web scraping|data collection/i,"pokrivenost tržišta izvorima podataka i usporedivost ekonomskih pokazatelja"],
    [/verzioniranj|kontrol\w* verzij|\bgit(hub)?\b|reproducibil|ponovljivost/i,"mogućnost ponavljanja izračuna na istim podacima i provjere promjena u ekonomskim modelima"],
    [/strukturn\w* promjen|sektorsk\w* struktur|structural change|tertiarization/i,"promjene u sektorskom sastavu gospodarstva i relativnom položaju djelatnosti"],
    [/međunarodn\w* trgovin|uvoz|izvoz|foreign trade|export/i,"uvjete pristupa tržištima i promjene u strukturi vanjske trgovine"],
    [/konvergenc|gospodarsk\w* rast|economic growth|gdp growth/i,"izvore razlika u gospodarskom razvoju i dinamiku rasta dohotka"],
    [/stečaj|bankrupt|insolven/i,"procjenu financijskih poteškoća i rizik prestanka poslovanja"],
    [/marketing|oglašavan|advertis|consumer|potrošač/i,"informacije na temelju kojih potrošači donose odluke"],
    [/inflacij|inflation|monetarn|monetary/i,"odnos kretanja cijena i monetarnih uvjeta"],
    [/tržišt\w* rada|labou?r market|unemployment|nezaposlen/i,"razlike u mogućnostima zapošljavanja"],
    [/kućanst|household|potrošnj|consumption/i,"obrasce potrošnje i raspodjelu sredstava"],
    [/turiz|turistič|tourism/i,"promjene potražnje u turizmu"],
    [/tržišt\w* kapital|stock market|portfelj|portfolio/i,"odnos prinosa i rizika ulaganja"],
    [/produktivnost|productivity/i,"razlike u učinkovitosti korištenja resursa"],
    [/poduzetni|entrepreneur/i,"uvjete poslovanja i razvoja poduzeća"]
  ];

  function doprinos(r,polje,ekonomija,izvori,provjere,prijedlog) {
    const naslov=kratak(r.naslov,400), sazetak=tekst(r.sazetak), opis=tekst(r.prikaz?.opis);
    const sadrzaj=(sazetak||opis).slice(0,16000).replace(/^(?:sažetak(?: rada)?|abstract)[.: ]+/i,"");
    const izvor=sazetak?"sažetku":"opisu";
    if(naslov) izvori.push("Naslov rada");
    if(sadrzaj) izvori.push(sazetak?"Sažetak rada":"Opis rada u obrascu");
    // Cijela rečenica čuva ograničenja i negativne nalaze. Ne dovršavamo nedovršen tekst.
    const recenice=sadrzaj.split(/(?<=[.!?])\s+(?=\p{Lu})/u).filter(s=>s.length>=25 && kratak(s,310) &&
      /^\p{Lu}.+\.$/u.test(s) && !/…|\.\.\.|copyright|sva prava|prethodn\w+ istraživanj|prior studies|previous studies/i.test(s));
    const nalaz=recenice.find(s=>/^(?:(?:glavni |naši |the |our )?(?:rezultati|nalazi|results|findings) (?:pokaz|upuć|suger|potvr|ne |show|indicat|suggest|reveal|do not)|utvrdili smo|utvrđeno je|pokazalo se|we (?:find|found|observed|show|did not find)\b)/i.test(s)) ||
      recenice.find(s=>/^(?:analiza|istraživanje|procjena|uzorak|model|podaci|usporedba|the (?:analysis|sample|data|model|study)|our (?:analysis|model|data))\s/iu.test(s) &&
        /\s(?:ne |nisu |nije |do not |does not )?(?:pokazuj[eu]|pokazal[aoie] (?:je|su)|utvrđuje|upućuj[eu]|potvrđuj[eu]|shows?|reveals?|indicates?|finds?|yields?)\b/iu.test(s) &&
        !/\b(?:mogl\w*|može|could|would|may|might|should|expected|prethodn\w*)\b/iu.test(s));
    const doprinos=recenice.find(s=>/^(?:(?:glavni |znanstveni |metodološki )?doprinos (?:ovoga? )?(?:rada|istraživanja|članka)|(?:ovaj )?rad (?:pridonosi|doprinosi|donosi)|u (?:ovom )?radu (?:predlažemo|razvijamo|uvodimo)|(?:our|the) (?:main )?contribution|this (?:study|paper|article) (?:contributes|introduces|proposes|develops)|we (?:contribute|introduce|propose|develop))\b/i.test(s));
    const cilj=recenice.find(s=>s!==nalaz && s!==doprinos && /^(?:cilj |(?:u )?(?:ovom )?radu? (?:se |istraž|analiz|ispit)|istražujemo |(?:this (?:study|paper|article) |we )(?:explore|analyse|analyze|examine|investigate|aim))/i.test(s));
    const bezNegacije=s=>!/(?:^|[^\p{L}])(?:ne|nije|nisu|nismo|bez|not|no|never|without)(?!\p{L})|n['’]t\b/iu.test(s);
    const izTeksta=metode.find(([re])=>recenice.some(s=>bezNegacije(s)&&re.test(s)));
    const metoda=izTeksta || (bezNegacije(naslov) && metode.find(([re])=>re.test(naslov)));
    const tema=ekonomija && bezNegacije(naslov) && teme.find(([re])=>re.test(naslov));
    const okvir=ekonomija?"Za ekonomiju":polje?"Za polje „"+polje+"“":"Za polje izbora";
    const p=[];
    if(doprinos||nalaz||cilj) p.push("U "+izvor+" rada"+(naslov?" "+navod(naslov):"")+" "+
      (doprinos?"doprinos je opisan riječima ":nalaz?"navodi se nalaz ":"opisuje se cilj istraživanja ")+navod(doprinos||nalaz||cilj)+".");
    if(doprinos && nalaz)p.push("Uz to se navodi nalaz "+navod(nalaz)+".");
    if(tema) p.push((nalaz||doprinos?"Znanstveni doprinos rada ekonomiji može se razmotriti kroz ":"Naslov upućuje na mogući doprinos ekonomiji kroz ")+tema[1]+".");
    if(metoda) {
      // Četvrti član označava naziv u množini, da se glagol složi s njim.
      p.push((izTeksta?"U "+izvor:"U naslovu")+(metoda[3]?" se spominju ":" se spominje ")+metoda[1]+".");
      provjere.push(metoda[2]);
      if(izTeksta)prijedlog.provjeraMetode=metoda[2];
    }
    if(!nalaz && !doprinos) {
      p.push("Iz dostupnih podataka"+(naslov&&!cilj?" o radu "+navod(naslov):"")+" nije moguće pouzdano izdvojiti glavni nalaz ni ocijeniti izvornost doprinosa"+(polje&&!tema?" polju „"+polje+"“":"")+".");
      provjere.push(sadrzaj?"Dopunite tekst glavnim nalazom, novom metodom ili zaključkom pregleda literature.":
        "Dodajte sažetak ili opis rada. Uz prilog možete odabrati „Pročitaj rad” i prenijeti provjereni izvadak u sažetak.");
    } else {
      if(!tema) p.push(okvir+" vrijednost "+(doprinos?"tog doprinosa":"tog nalaza")+" može se ocijeniti usporedbom s ranijim istraživanjima istog pitanja.");
      provjere.push("Provjerite navod u radu i obrazložite što donosi u odnosu na ranije nalaze u polju izbora.");
    }
    return spoji(p);
  }

  function casopis(r,rezim,g,izvori,provjere) {
    const p=[], baza=r.baza || (r.wos_scopus===true?"ws":"");
    const naziv=propisi.baze(rezim,baza).find(([k])=>k===baza)?.[1];
    const greska=propisi.provjeriBazu(rezim,{...r,baza});
    const kategorija=kratak(r.prikaz?.predmetna_kategorija,120).replace(/^Tematska veza za provjeru.*$/i,"");
    const q=/^Q[1-4]$/.test(r.kvartil)?r.kvartil:"";
    if(naziv && baza!=="np") {
      izvori.push("Indeksiranost u zapisu · "+naziv);
      if(baza==="ne") p.push("U zapisu je označeno da časopis nije u WoSCC-u ni u Scopusu.");
      else p.push("Prema upisanim podacima časopis je zastupljen u bazi „"+naziv+"“.");
    } else p.push("U zapisu nema dovoljno podataka o indeksiranosti časopisa.");
    if(greska) {
      p.push("Odabrana baza i skupina traže dodatnu provjeru.");
      provjere.push(greska);
    } else if(naziv && !["ne","np"].includes(baza)) {
      if(r.recenziran!==false && r.status_objave!=="u_postupku" && !r.crosbi?.ceka)
        p.push("Ako se potvrde obuhvat izdanja i znanstvena recenzija, predlaže se skupina "+(propisi.jeWS(baza)?"a1":"a2")+".");
    } else if(g==="a1") p.push("Za a1 potrebna je potvrda zastupljenosti časopisa u WoSCC-u ili Scopusu.");
    else if(g==="a2") p.push("Za a2 potrebno je utvrditi zastupljenost časopisa u jednoj od baza predviđenih za tu skupinu.");
    else if(g==="a3") p.push("Skupina a3 dolazi u obzir za znanstveni časopis izvan skupina a1 i a2.");
    if(g==="a1" || propisi.jeWS(baza)) {
      p.push(q ? "U zapisu je naveden kvartil "+q+(kategorija?" za kategoriju "+navod(kategorija):"")+"." : "Mjerodavni kvartil ostaje otvoren.");
      provjere.push("Usporedite JCR i SJR po predmetnim kategorijama i godinama predaje i objave. Ako podaci još nisu objavljeni, provjerite posljednje izvješće.");
    }
    provjere.push("Usporedite naziv časopisa i pokrivenost baze s potvrdom knjižnice.");
    return spoji(p);
  }

  function izdanje(r,g,prijelazni,provjere) {
    if(r.zbornik) {
      provjere.push("Provjerite program skupa, međunarodni sastav odbora, svezak i ostale radove u istom zborniku.");
      return spoji([g==="a1"?"Za a1 potrebno je provjeriti međunarodni značaj skupa i zastupljenost konkretnog zbornika u WoSCC-u ili Scopusu.":
        g==="a2"?"Za a2 važno je utvrditi da je riječ o međunarodnom znanstvenom skupu i provjeriti pripada li zbornik skupini a1.":
        g==="a3"?"Za predloženu skupinu a3 treba potvrditi da skup ne ispunjava uvjete za višu skupinu.":
        "Za međunarodni znanstveni skup razmatra se skupina a2, a za svezak takvog skupa zastupljen u WoSCC-u ili Scopusu skupina a1. Za ostale skupove treba provjeriti uvjete skupine a3.",
        prijelazni?"U prijelaznim kriterijima zasebno je uređen i slučaj zbornika u izdanju ili suizdanju HAZU-a.":"Iz istog zbornika vrednuje se najviše jedan rad istog autora."]);
    }
    const izdavac=kratak(r.prikaz?.izdavac,140);
    provjere.push("Provjerite objavu i autorstvo prema impresumu i sadržaju knjige te potvrdite indeksiranost ili ugled izdavača.");
    return spoji([izdavac?"U zapisu se kao izdavač navodi "+navod(izdavac)+".":"",
      g==="a1"?"Za a1 relevantna je indeksiranost knjige u WoSCC-u ili Scopusu.":
      g==="a2"?"Za a2 važno je obrazložiti znanstveni doprinos knjige i ugled izdavača.":
      g==="a3"?"Za znanstvenu knjigu izvan skupina a1 i a2 razmatra se skupina a3.":
      "Indeksiranost znanstvene knjige u WoSCC-u ili Scopusu upućuje na a1. Za a2 treba obrazložiti znanstveni doprinos knjige i ugled izdavača.",
      r.vrsta==="poglavlje"?"U istoj knjizi vrednuje se jedno poglavlje.":""]);
  }

  function status(r,i,provjere) {
    if(r.izvan_vrednovanja || i.izvan_vrednovanja) return "Rad je izdvojen iz vrednovanja.";
    if(r.ranije_bodovan===true) return "Prema evidenciji rad je već bodovan i ne vrednuje se ponovno.";
    if(r.crosbi?.ceka) {
      provjere.push("Provjerite uvezeni zapis prije prihvaćanja podataka.");
      return "Uvezeni zapis čeka provjeru i trenutačno je izvan zbroja.";
    }
    if(r.status_objave==="prihvacen") provjere.push("Provjerite potvrdu uredništva i datum prihvata.");
    if(i.iskljuceno) return i.iskljuceno==="isti_svezak"?"U radnom je obračunu odabran drugi rad iz istog sveska.":"Rad je isključen primjenom ograničenja obračuna.";
    if(i.ulazi_kumulativno && !i.ulazi) return "Rad je uključen samo u kumulativni obračun.";
    if(i.prihvatljiv===false || i.ulazi===false || r.ubrojen===false) {
      const razlog=kratak(i.razlog_neprihvatljivosti||i.razlog_izvan,250);
      return razlog || "Rad trenutačno nije uključen u zbroj.";
    }
    return "";
  }

  function predlozi(r={},ctx={}) {
    const izvori=[], provjere=[], p=[];
    const polje=tekst(ctx.polje), rezim=ctx.rezim;
    const ekonomija=ctx.sifra ? ctx.sifra==="5.01" : /^ekonomija$/i.test(polje);
    const pravila=ekonomija && ["redovni","prijelazni"].includes(rezim?.oznaka);
    const prijelazni=rezim?.oznaka==="prijelazni";
    const vrsta=r.zbornik?"Rad u zborniku":({clanak:"Članak",poglavlje:"Poglavlje u knjizi",knjiga:"Knjiga",radni_rad:"Radna inačica"})[r.vrsta] || "Rad";
    const g=["a1","a2","a3"].includes(r.skupina)?r.skupina:"";
    const publikacija=kratak(r.casopis,150);
    if(r.vrsta || publikacija || r.godina) izvori.push("Bibliografski zapis"+(r.godina?" · "+r.godina+".":""));
    if(tekst(r.prikaz?.dokaz)) izvori.push("Navod izvora u obrascu rada");
    const identitet=vrsta+(publikacija?(r.vrsta==="clanak"&&!r.zbornik?" u časopisu ":" ")+navod(publikacija):"")+(r.godina?" ("+r.godina+".)":"");
    p.push(identitet+(g?" u evidenciji pripada skupini "+g+".":" još nema odabranu skupinu."));
    const oznaka=kratak(r.prikaz?.vrsta_rada,100);
    if(oznaka && oznaka.toLowerCase()!==vrsta.toLowerCase()){
      izvori.push("Oznaka vrste rada u obrascu");
      p.push("U obrascu je navedena oznaka "+navod(oznaka)+".");
    }
    if(!g) provjere.push("Odredite skupinu nakon provjere podataka o publikaciji.");
    else if(r.stanje!=="dokumentirano") provjere.push("Usporedite predloženu skupinu s izvornom potvrdom o publikaciji.");
    if(r.recenziran!==true) provjere.push("Provjerite dokaz o znanstvenoj recenziji rada.");
    const stanje=status(r,pravila?ctx.info||{}:{},provjere);
    if(stanje) provjere.push(stanje);
    if(pravila && (r.zbornik || ["clanak","poglavlje","knjiga"].includes(r.vrsta))) {
      const st=r.zbornik?(prijelazni?7:8):r.vrsta!=="clanak"?(prijelazni?8:10):0;
      const propis=(prijelazni?"Prilog I., čl. 17.":"čl. 30.")+(st?" st. "+st+".":" st. 4. – 6.");
      izvori.push("NN 42/26 · "+propis);
      p.push("Osnova za razvrstavanje je "+propis+" Nacionalnih kriterija (NN 42/26).");
      p.push(r.vrsta==="clanak" && !r.zbornik ? casopis(r,rezim,g,izvori,provjere):izdanje(r,g,prijelazni,provjere));
    } else {
      p.push("Primjenjivost kategorije zahtijeva pojedinačnu stručnu ocjenu.");
      provjere.push("Usporedite vrstu publikacije s pravilima odabranog polja i postupka.");
    }
    if(r.status_objave==="prihvacen") p.push("Evidentiran je prihvat za objavu.");
    if(r.status_objave==="u_postupku") p.push("Rad još nije prihvaćen za objavu.");
    if(r.recenziran===false) p.push("U zapisu je navedeno da rad nije recenziran.");
    if(r.crosbi?.ceka) p.push("Podaci iz uvoza još nisu potvrđeni.");
    const prijedlog={obrazlozenje:spoji(p),izvori,provjere};
    prijedlog.doprinos_polju=doprinos(r,polje,ekonomija,izvori,provjere,prijedlog);
    return prijedlog;
  }
  if(node) module.exports={predlozi};
  else Z.prijedlogRada={predlozi};
})(typeof window==="undefined"?null:window.ZVANJE);
