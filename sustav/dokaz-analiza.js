/* Pomoć pri povezivanju izvatka s kriterijem. Bez bodovanja i bez izmjene predmeta.
   Oznake se razlikuju među režimima. Rječnik je vezan uz naziv iz kataloga. */
(function (root) {
  "use strict";
  const cisto = s => String(s ?? "").replace(/\s+/g," ").trim();
  const malo = s => s.toLowerCase().replace(/[čć]/g,"c").replace(/đ/g,"d").replace(/š/g,"s").replace(/ž/g,"z");
  const veze = new Map();
  function trag(nazivi, a, b, provjera) {
    for (const naziv of nazivi.split("|")) veze.set(malo(naziv), {a,b,provjera});
  }
  const mentor = /\b(?:ko|su|co[ -]?)?(?:mentor|supervisor|supervising|supervised|advisor)\w*/;
  const recenzija = /\b(?:recenzent\w*|recenzij\w*|recenzira(?:o|la|li|nje|t)\w*|izvjestitelj\w*|reviewer\w*|reviewed|peer[ -]review)\b/;
  const knjiga = /\b(?:udzbenik|udzbenic|prirucnik|prirucnic|knjig|knjiz|textbook|handbook|book|monograf)\w*/;
  const urednik = /\b(?:uredni|urednic|urediva|uredio|uredila|editor)\w*/;
  const autor = /\b(?:koautor|suautor|autor|napisa|co[ -]?author|author)\w*/;
  const clan = /\b(?:clan(?:ic\w*|ov\w*|stv\w*|a|u|om)?|(?:imenova|predsjedni|izabran|appointed|member|chair)\w*)\b/;
  const vodstvo = /\b(?:voditelj|vodio|vodila|vodenje|predsjedni|potpredsjedni|koordinator|rukovoditelj|predstojni|principal investigator|lead|director|head|chair|coordinator)\w*/;
  const odbor = /\b(?:odbor|povjerenstv|vijec|komisij|committee|council|board)\w*/;
  const skup = /\b(?:skup(?:a|u|om|ov\w*)?|kongres\w*|konferencij\w*|simpozij\w*|symposi\w*|congress|conference\w*|workshop\w*)\b/;
  const nagrada = /\b(?:nagrad|priznanj|priznanic|award|prize|medal)\w*/;
  const projekt = /\b(?:projekt|project|grant)\w*/;
  const institucija = /\b(?:sveucilist|ucilist|institut|fakultet|sastavnic|udrug|udruzenj|faculty|universit|association)\w*/;
  const nastava = /\b(?:nastav|predavanj|predava[cot]|kolegij|poucava|izvod|odrz|teach|taught|course|lectur)\w*/;
  const casopis = /\b(?:casopis|journal|periodical|revij|issn)\w*/;
  const koautor = /\b(?:koautor|suautor|zajednic\w*\s+rad|zajedno\s+s|co[ -]?author|objav\w*\s+(?:je\s+)?(?:rad|clanak))\w*/;
  const cjelozivotno = /\b(?:cjelozivotn\w*\s+(?:obrazovanj|ucenj|usavrsavanj)|life[ -]?long learning)\w*/;

  trag("Mentorstvo završnih i diplomskih radova", mentor, /\b(?:(?:zavrsn|diplomsk|preddiplomsk|prijediplomsk)\w*\s+(?:i\s+diplomsk\w*\s+)?rad\w*|(?:bachelor|master|undergraduate)(?:'s)?\s+thes\w*)/,
    "Provjerite broj i datume obrana te svoju ulogu mentora.");
  trag("Mentorstvo doktorskih radova", mentor, /\b(?:doktorat|disertacij|doktorsk\w*\s+(?:rad|disertacij)|doctoral thesis|ph\.?d\.? thes|dissertation)\w*/,
    "Provjerite obranu, broj mentora i svoj udio u mentorstvu.");
  trag("Rad u koautorstvu sa studentom", koautor, /\b(?:student|studentic|diplomand|undergraduate)\w*/,
    "Provjerite autorstvo, temu studentskog rada i status objave.");
  trag("Rad u koautorstvu s doktorandom", koautor, /\b(?:doktorand|doktorant|doctoral (?:student|candidate)|ph\.?d\.? student)\w*/,
    "Provjerite broj radova, temu i vezu s doktorandom.");
  trag("Usavršavanje u struci ili nastavi", /\b(?:usavrsavanj|usavrsava|mobilnost|stipendij|training|fellowship|research stay)\w*/, /\b(?:mjesec|inozem|borav|strucn|nastavn|month|abroad)\w*/,
    "Provjerite ustanovu, državu i trajanje usavršavanja.");
  trag("Sveučilišni udžbenik ili priručnik", autor, /\b(?:udzbenik|udzbenic|prirucnik|prirucnic|textbook|handbook)\w*/,
    "Provjerite vrstu izdanja i broj autora.");
  trag("Knjiga, udžbenik ili priručnik", autor, knjiga,
    "Provjerite vrstu izdanja, svoje autorstvo i godinu objave.");
  trag("Inoviranje nastavnog sadržaja", /\b(?:novi|novog|novu|novom|novih|novim|nova|nove|inovacij\w*|inovir\w*|uvodenj\w*|izrad\w*|osmisli\w*|pokren\w*|odobri\w*|razvoj\w*|new)\b/, /\b(?:studijsk\w*\s+program|kolegij|e[ -]?materijal|postav|nastavn\w*\s+(?:metod|sadrzaj)|curriculum|course)\w*/,
    "Provjerite svoj doprinos i odobrenje nadležnog tijela.");
  trag("Otvoreni nastavni resursi", /\b(?:otvoren|open|mooc)\w*/, /\b(?:nastavn\w*\s+resurs|e[ -]?kolegij|online kolegij|digitaln\w*\s+sadrzaj|course|educational resource)\w*/,
    "Provjerite dostupnost sadržaja, recenziju i rad sa studentima.");
  trag("Recenziranje studijskog programa", /\b(?:recenz|izvjestitelj|review|panel|evaluator)\w*/, /\b(?:studijsk\w*\s+program|(?:re)?akreditacij|study program|accreditation|curriculum)\w*/,
    "Provjerite naziv programa i svoju ulogu u postupku.");
  trag("Recenziranje udžbenika ili knjige|Recenziranje knjige ili udžbenika", recenzija, knjiga,
    "Provjerite autorstvo recenzije i vrstu recenziranog izdanja.");
  trag("Koordiniranje suradnje s nastavnim bazama", /\b(?:koordin|voditelj|suradnj|coordinat)\w*/, /\b(?:nastavn\w*\s+(?:baz|mrez)|teaching network)\w*/,
    "Provjerite trajanje suradnje i odgovornost za koordinaciju.");
  trag("Nastava u inozemstvu na stranom jeziku", nastava, /\b(?:inozem|gostuj|stran\w*\s+ucilist|visiting|abroad|guest lectur)\w*/,
    "Provjerite državu, jezik nastave i broj kontaktnih sati.");
  trag("Nastava na stranom jeziku u Hrvatskoj", nastava, /\b(?:(?:stran|englesk|njemack|talijansk|francusk|spanjolsk)\w*\s+jezik|na (?:engleskom|njemackom|talijanskom|francuskom|spanjolskom)|in english)\w*/,
    "Provjerite domaću ustanovu, jezik nastave i broj kontaktnih sati.");
  trag("Program cjeloživotnog obrazovanja", cjelozivotno, /\b(?:izvedb|izvod|voditelj|sudjelova|program|izrad|predavac|teach|lectur)\w*/,
    "Provjerite program, odobrenje i svoju ulogu.");
  // Termin održavanja obrane u određeni sat ne opisuje nastavnu normu.
  trag("Održani sati nastave", /\b(?:nastav|predavanj|kolegij|poucava|teach|taught|course|lectur)\w*/, /\b(?:sat(?:a|i|ima)?|norma[ -]?sat\w*|norm[auie]|hours?)\b/,
    "Provjerite broj održanih sati, normu i primjenjivost na svoje mjesto.");

  trag("Izlaganja na znanstvenim skupovima", /\b(?:izlag|izlozi|prezentira|prezentacij|priopcenj|predavanj|presented|presentation|speaker|talk)\w*/, skup,
    "Provjerite broj izlaganja, jezik i međunarodni karakter skupa.");
  trag("Otvorena znanost", /\b(?:otvoren\w*\s+(?:pristup|znanost)|open access|fair)\w*/, /\b(?:radov|rad|clan|repozitorij|repository|publications?|papers?|data)\w*/,
    "Provjerite razdoblje, udio radova i dostupnost u repozitoriju.");
  trag("Pozvana predavanja na međunarodnim skupovima|Pozvano predavanje na međunarodnom skupu", /\b(?:pozvan|plenar|keynote|invited|plenary)\w*/, /\b(?:predav|izlaganj|izlozi|speaker|address|lecture|talk|presentation)\w*/,
    "Provjerite poziv, jezik, skup i broj predavanja.");
  trag("Uređivanje časopisa|Uredništvo časopisa", urednik, casopis,
    "Provjerite časopis, uredničku ulogu i trajanje mandata.");
  trag("Uređivanje zbornika ili zbirne knjige|Uređivanje zbornika", urednik, /\b(?:zbornik|zbornic|monografij|zbirn\w*\s+knjig|posebn\w*\s+broj|proceedings|edited volume|special issue)\w*/,
    "Provjerite vrstu i broj izdanja te uredničku ulogu.");
  trag("Recenziranje projekata", /\b(?:recenz|izvjestitelj|panel|evaluator|review|procjenitelj)\w*/, projekt,
    "Provjerite program financiranja i svoju ulogu u ocjeni.");
  trag("Odbor međunarodnog skupa|Odbor znanstvenog skupa", /\b(?:(?:programsk|organizacijsk|znanstven)\w*\s+odbor|odbor|committee|chair)\w*/, skup,
    "Provjerite sastav odbora, vrstu i broj skupova.");
  trag("Popularizacija znanosti", /\b(?:populariz|promocij|promicanj|festival|outreach|public engagement)\w*/, /\b(?:znanost|znanstven|science|research)\w*/,
    "Provjerite broj aktivnosti, svoj doprinos i potvrdu ustanove.");
  trag("Nagrada za znanstveni, nastavni ili stručni rad|Nagrada ili priznanje za rad", nagrada, /\b(?:znanstven|nastavn|strucn|medunarodn|istaknut|domac|inozemn|international|research|teaching|scientific)\w*/,
    "Provjerite vrstu nagrade, izdavatelja i za koji je rad dodijeljena.");
  trag("Rad s gostujućim inozemnim doktorandima", /\b(?:domacin|gostuj|borav|host|visiting)\w*/, /\b(?:doktorand|poslijedoktorand|postdoktorand|postdoc|doctoral student)\w*/,
    "Provjerite ustanovu iz koje gost dolazi i trajanje boravka.");
  trag("Prijave kompetitivnih projekata", /\b(?:prijav|aplikacij|proposal|application)\w*/, projekt,
    "Provjerite broj prijava, svoju ulogu i ishod vrednovanja.");
  trag("Nastava na poslijediplomskom studiju", nastava, /\b(?:poslijediplomsk|postdiplomsk|doktorsk\w*\s+studij|postgraduate|doctoral cours)\w*/,
    "Provjerite kolegij, studij i izvedenu nastavu.");
  trag("Recenziranje znanstvenih radova|Recenziranje članaka", recenzija, /\b(?:rukopis\w*|rad(?:a|u|om|ov\w*)?|clan(?:ak\w*|k\w*)|casopis\w*|manuscripts?|papers?|articles?|journals?)\b/,
    "Provjerite broj različitih recenziranih radova i datume recenzija.");
  trag("Sudjelovanje u znanstvenim projektima", /\b(?:novak|istrazivac|suradni|voditelj|sudjelova|researcher|investigator|lead)\w*/, projekt,
    "Provjerite financiranje projekta i svoju ulogu.");
  trag("Centri izvrsnosti i kompetitivni projekti", /\b(?:suradni|voditelj|clan|investigator|coordinator|participant|lead)\w*/, /\b(?:cent\w*\s+izvrsnost|hrzz|europsk\w*\s+projekt|medunarodn\w*\s+projekt|horizon|centre of excellence)\w*/,
    "Provjerite vrstu centra ili projekta i svoju ulogu.");
  trag("Stručni radovi", /\b(?:strucn\w*\s+(?:rad|clan)|professional paper)\w*/, /\b(?:objav|autor|casopis|publikacij|author|publish)\w*/,
    "Provjerite broj različitih stručnih radova i godinu objave.");

  trag("Čelna dužnost", /\b(?:rektor|dekan|prodekan|prorektor|ravnatelj|celn|rector|dean|director)\w*/, /\b(?:mandat|imenov|izabran|sveucilist|fakultet|udrug|institut|appointed|faculty|universit)\w*/,
    "Provjerite dužnost i trajanje mandata.");
  trag("Sveučilišna tijela", /\b(?:clan|pomocni|savjetni|predsjedni|voditelj|senator|imenovan|member|chair)\w*/, /\b(?:senat|rektor|sveucilisn\w*\s+(?:tijel|vijec|odbor)|sveucilist|university board)\w*/,
    "Provjerite odluku o imenovanju, vrstu tijela i mandat.");
  trag("Vođenje tijela na sastavnici", /\b(?:predsjedni|predstavni|pomocni|chair)\w*/, /\b(?:dekan|odbor|povjerenstv|senat|vijec|committee|council)\w*/,
    "Provjerite dužnost u tijelu sastavnice i trajanje mandata.");
  trag("Vođenje tijela na institutu", vodstvo, /\b(?:institut|znanstven\w*\s+vijec|scientific council)\w*/,
    "Provjerite koje je tijelo instituta u pitanju i trajanje mandata.");
  trag("Voditelj studija ili koordinator", vodstvo, /\b(?:studij|ects|erasmus|study program)\w*/,
    "Provjerite odluku o imenovanju i trajanje mandata.");
  trag("Članstvo u tijelima sastavnice", clan, odbor,
    "Provjerite tijelo sastavnice, broj imenovanja i trajanje mandata.");
  trag("Članstvo u tijelima instituta", clan, /\b(?:(?:(?:odbor|povjerenstv|vijec|komisij)\w*\s+)?institut|znanstven\w*\s+vijec|scientific council)\w*/,
    "Provjerite tijelo instituta, broj imenovanja i trajanje mandata.");
  trag("Tijela za znanost i visoko obrazovanje", clan, /\b(?:maticn\w*\s+odbor|akreditacijsk\w*\s+savjet|nacionaln\w*\s+vijec|visok\w*\s+obrazovanj|higher education)\w*/,
    "Provjerite nadležnost tijela i svoje imenovanje.");
  trag("Savjetodavna tijela javne vlasti", clan, /\b(?:savjetodavn|radn\w*\s+(?:skupin|grup|tijel)|javne vlasti|ministarstv|advisory|working group)\w*/,
    "Provjerite tko je imenovao tijelo i koja je njegova zadaća.");
  trag("Upravljačko tijelo udruženja", /\b(?:upravn|upravljack|predsjedni|izvrsn\w*\s+odbor|executive board|governing board)\w*/, /\b(?:udrug|udruzenj|drustv|association|society)\w*/,
    "Provjerite razinu udruženja i svoju ulogu u upravi.");
  trag("Nagrada akademske institucije", nagrada, institucija,
    "Provjerite tko je dodijelio nagradu i kome je dodijeljena.");
  trag("Akreditacijska povjerenstva", odbor, /\b(?:(?:re)?akreditacij|vrednovanj\w*\s+(?:visok|institut)|accreditation)\w*/,
    "Provjerite imenovanje u povjerenstvo i predmet vrednovanja.");
  trag("Doprinos gospodarstvu i javnom sektoru", /\b(?:izrad|pokren|inicira|razvi|razvoj|osnovao|osnovala|osnivac|osnivanj|sudjelov|voditelj)\w*/, /\b(?:obrazovn\w*\s+resurs|tecaj|infrastruktur|tvrtk|poduzec|javn\w*\s+sektor)\w*/,
    "Provjerite svoju ulogu i dostupnost rezultata.");
  trag("Voditelj ustrojbene jedinice", vodstvo, /\b(?:odsjek|odjel|centar|centr|zavod|katedr|department)\w*/,
    "Provjerite naziv jedinice i imenovanje za voditelja.");
  trag("Sveučilišni razvojni projekti", /\b(?:suradni|voditelj|sudjelov|participant|leader)\w*/, /\b(?:(?:razvojn|strucn)\w*\s+projekt|prijenos\s+znanj|knowledge transfer)\w*/,
    "Provjerite vrstu projekta i svoju ulogu u prijenosu znanja.");
  trag("Alumni udruge", /\balumni\w*/, /\b(?:clan|voditelj|predsjedni|uprav|vijec|odbor|member|chair|board)\w*/,
    "Provjerite naziv tijela alumni udruge i svoju ulogu.");
  trag("Prijenos znanja i tehnologije", /\b(?:prijenos|transfer)\w*/, /\b(?:znanj|tehnologij|knowledge|technology)\w*/,
    "Provjerite program prijenosa i svoj doprinos provedbi.");

  // Kandidat je neizmijenjeni ulomak izvornika. Kratki susjedni retci pomažu kod
  // tablica, potvrda s odvojenim imenom i ulogom te popisa članova uredništva.
  const retci = /[^\r\n]+?(?:[.!?](?=\s+[A-ZČĆĐŠŽ])|(?=[\r\n]|$))/g;
  function ulomci(tekst,imeRe) {
    const granica = 480;
    const redci = [];
    for (const m of tekst.matchAll(retci)) {
      let i = m.index;
      const kraj = i + m[0].length;
      while (i < kraj) {
        while (i < kraj && /\s/.test(tekst[i])) i++;
        if (i===kraj) break;
        let j = Math.min(kraj, i+granica);
        if (j < kraj) {
          const lom = i+tekst.slice(i,j).lastIndexOf(" ");
          if (lom > i+granica/2) j = lom;
        }
        const redak=malo(tekst.slice(i,j).trimEnd());
        const ime=imeRe?.test(redak);
        redci.push({od:i,doKraja:j,redak,ime,samoIme:ime && !redak.replace(imeRe,"").trim()});
        if (j===kraj) break;
        i = j-92;
      }
    }
    const izvodi=[];
    for (let i=0; i<redci.length; i++) {
      const od=redci[i].od;
      let osoba=null;
      for (let j=i; j<Math.min(i+4,redci.length); j++) {
        const {doKraja,ime}=redci[j];
        if (doKraja-od>granica) break;
        if (ime) osoba=redci[j];
        const s=tekst.slice(od,doKraja).trimEnd();
        if (s.length>=4) izvodi.push({s,m:malo(s),od,ime:!!osoba,kontekst:j>i && osoba && !osoba.samoIme ? osoba.redak : ""});
      }
    }
    return izvodi;
  }

  function osoba(ime) {
    const dijelovi=malo(cisto(ime)).replace(/\b(?:dr|mr|sc|prof|izv|doc|red|mag)\./g,"").match(/[a-zÀ-ž]+/g)||[];
    if (dijelovi.length<2 || dijelovi.join(" ")==="ime i prezime") return null;
    const prvo=dijelovi[0], ostalo=dijelovi.slice(1).join("[\\s-]+");
    return new RegExp("\\b(?:"+prvo+"[\\s-]+"+ostalo+"|"+ostalo+"[,\\s]+"+prvo+")\\b");
  }

  const datum = /\b(?:(?:19|20)\d{2}-\d{2}-\d{2}|\d{1,2}[./-]\s*\d{1,2}[./-]\s*(?:19|20)\d{2}\.?|(?:19|20)\d{2})\b/;
  const kolicina = /\b(?:\d{1,3}|jedan|jednu|dvije|dva|dvaju|tri|triju|cetiri|pet|sest|sedam|osam|devet|deset)\s+(?:znanstven\w*\s+|diplomsk\w*\s+|zavrsn\w*\s+|kontaktni\w*\s+)?(?:rad(?:a|ov\w*)?|clan(?:ak\w*|k\w*)|recenzij\w*|sat(?:a|i)?|mjesec\w*|godin\w*|izlaganj\w*|predavanj\w*|projek\w*|skup\w*|odbor\w*|mandat\w*)\b/;
  const nije = /\b(?:nije|nisam|nisu|ne potvrduje|ne ispunjava|ponist\w*|povucen\w*|opozva\w*|odbijen\w*|otkazan\w*|not (?:a|an|appointed|confirmed)|cancelled)\b/;
  function starije(tekst,datumIzbora) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datumIzbora||"")) return false;
    const godine=tekst.match(/\b(?:19|20)\d{2}\b/g) || [];
    if (!godine.length) return false;
    if (godine.every(g=>g < datumIzbora.slice(0,4))) return true;
    const dani=Array.from(tekst.matchAll(/\b(?:(\d{4}-\d{2}-\d{2})|(\d{1,2})[./-]\s*(\d{1,2})[./-]\s*(\d{4}))\b/g),m=>
      m[1]||[m[4],m[3].padStart(2,"0"),m[2].padStart(2,"0")].join("-"));
    return dani.length===godine.length && dani.every(d=>d<=datumIzbora);
  }

  function rijecnik(k) {
    return veze.get(malo(cisto(k?.naziv)));
  }

  function ocijeni(izvodi,r,cilj) {
    const odabrani=[];
    let najbolji=0;
    for(const z of izvodi) {
      const a=r.a.exec(z.m);
      if (!a && !cilj) continue;
      const b=r.b.exec(z.m);
      if (!a && !b) continue;
      const oba=!!(a && b);
      if (!cilj && (!oba || z.negativno)) continue;
      const razmak=oba ? Math.abs(a.index-b.index) : 0;
      const izraz=oba && /\s/.test(a[0]+b[0]);
      // Naslov iznad tuđeg doprinosa nije dokaz uloge. Prednost ima rečenica
      // s imenom i oba izraza, odnosno zaseban redak s imenom u popisu.
      const odvojeno=!!z.kontekst && ((a && !r.a.test(z.kontekst)) || (b && !r.b.test(z.kontekst)));
      const rang=(oba?20:4)+(izraz?0.5:0)+(odvojeno?-4:z.ime?8:0)+(z.datum?2:0)+(z.broj?1:0)-
        z.s.length/200-razmak/100-(z.negativno?10:0);
      if (cilj) odabrani.push({...z,a,b,oba,rang,odvojeno});
      najbolji=Math.max(najbolji,rang);
    }
    return {odabrani,najbolji};
  }

  function analiziraj({tekst,ime,kriterij,katalog=[],datumIzbora}) {
    const imeRe=osoba(ime);
    const izvodi=ulomci(String(tekst||"").slice(0,600000),imeRe);
    for (const z of izvodi) {
      z.negativno=nije.test(z.m);
      z.datum=datum.exec(z.m);
      z.broj=kolicina.exec(z.m);
    }
    const r=rijecnik(kriterij);
    const cilj=r ? ocijeni(izvodi,r,true).odabrani : [];
    cilj.sort((a,b)=>b.rang-a.rang || a.od-b.od);
    const najbolji=cilj[0];
    const drugi=[];
    for (const k of Object.values(katalog||{}).flat()) {
      if (!k || k.oznaka===kriterij?.oznaka) continue;
      const tragovi=rijecnik(k);
      if (!tragovi) continue;
      const {najbolji:rang}=ocijeni(izvodi,tragovi,false);
      if (rang>0 && (!najbolji?.oba || rang>najbolji.rang)) drugi.push({oznaka:k.oznaka,naziv:k.naziv,rang});
    }
    const alternative=drugi.sort((a,b)=>b.rang-a.rang).slice(0,3).map(({oznaka,naziv})=>({oznaka,naziv}));
    const povezano=[], provjeriti=[], isjecci=[];
    const rezultat={isjecak:"",isjecci,povezano,provjeriti,prijedlog:"",podudaranje:"nema",alternative};
    if (!najbolji) {
      if (kriterij) provjeriti.push("U tekstu nisu prepoznati izrazi za ovaj kriterij. Odaberite odgovarajući izvadak ili drugi izvor.");
      else if (!alternative.length) provjeriti.push("Nije prepoznata jasna poveznica s kriterijem. Odaberite ga ručno.");
      return rezultat;
    }

    const izbor=[];
    for (const z of cilj) {
      if (najbolji.oba && !z.oba) continue;
      if (izbor.some(t=>t.s===z.s || (t.od<z.od+z.s.length && z.od<t.od+t.s.length))) continue;
      izbor.push(z);
      isjecci.push(z.s);
      if (izbor.length>=3) break;
    }
    const z=najbolji;
    rezultat.isjecak=z.s;
    const izrazi=[z.a,z.b].filter(Boolean).map(m=>"„"+cisto(z.s.slice(m.index,m.index+m[0].length))+"”");
    povezano.push("Uz "+kriterij.oznaka+" vežemo "+izrazi.join(" i ")+".");
    if (z.ime && !z.odvojeno) povezano.push("U istom izvatku pronađeno je ime pristupnika.");
    if (z.broj) povezano.push("U izvatku se navodi „"+cisto(z.s.slice(z.broj.index,z.broj.index+z.broj[0].length))+"”.");
    if (z.datum) povezano.push("Provjerite na što se odnosi "+cisto(z.datum[0])+".");
    if (z.negativno) provjeriti.push("Izvadak može sadržavati negaciju ili povlačenje odluke. Provjerite cijeli tekst.");
    if (!z.oba) provjeriti.push("Prepoznat je samo dio izraza. Provjerite opisuje li izvor upravo ovaj doprinos.");
    if (z.odvojeno) provjeriti.push("Ime i opis doprinosa su odvojeni. Provjerite na koga se opis odnosi.");
    if (!z.ime) provjeriti.push(imeRe ? "Puno ime nije prepoznato u izvatku. Provjerite na koga se odnosi." : "Provjerite ime osobe na koju se izvadak odnosi.");
    const ranije=starije(z.s,datumIzbora);
    if (ranije) provjeriti.push("Datumi u izvatku ne upućuju na razdoblje nakon posljednjeg izbora.");
    provjeriti.push(r.provjera);
    if (!z.datum) provjeriti.push("U izvatku nije prepoznata godina. Provjerite razdoblje aktivnosti.");
    const jasno=z.oba && !z.negativno && z.ime && !z.odvojeno && !ranije;
    rezultat.podudaranje=jasno?"jasno":"djelomicno";
    if (jasno) rezultat.prijedlog=cisto(z.s);
    return rezultat;
  }
  if (typeof module!=="undefined" && module.exports) module.exports={analiziraj};
  else (root.ZVANJE ||= {}).dokazAnaliza={analiziraj};
})(typeof window==="undefined" ? globalThis : window);
