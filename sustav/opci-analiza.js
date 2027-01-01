/* Prijedlozi za nastavu i opće uvjete. Biramo doslovan izvadak, a
   podatke čitamo iz njega ili iz redaka ankete istog izvora.
   Odluka o ispunjenosti uvjeta ostaje izvan čitača. */
(function (root) {
  "use strict";
  const cisto=s=>String(s??"").replace(/\s+/g," ").trim();
  const malo=s=>s.toLowerCase().replace(/[čć]/g,"c").replace(/đ/g,"d").replace(/š/g,"s").replace(/ž/g,"z");
  const jedini=popis=>new Set(popis).size===1 ? popis[0] : undefined;
  const broj=s=>Number(s.replace(",","."));
  const osoba=ime=>{
    const dio=malo(cisto(ime)).replace(/\b(?:prof|doc|izv|mr|dr|sc|red|mag)\./g,"").match(/[a-zÀ-ž]+/g)||[];
    if (dio.length<2) return null;
    const red=n=>n.join("[\\s,-]+");
    return new RegExp("(?:^|[^a-z])(?:"+red(dio)+"|"+red(dio.slice(1).concat(dio[0]))+")(?![a-z])");
  };
  const mentor=/\b(?:(?:ko|su)?mentor\w*|(?:co-)?(?:supervisor|advisor))\b/;
  const tipovi=[
    [/\b(?:specijalistick\w*\s+rad|specialist thesis)/,"specijalistički rad"],
    [/\b(?:doktor(?:sk\w*\s+(?:rad|disertacij)|at)|doctoral (?:thesis|dissertation)|ph\.?d\.? thesis)/,"doktorski rad"],
    [/\b(?:diplomsk\w*\s+rad|master'?s? thesis)/,"diplomski rad"],
    [/\b(?:zavrsn\w*\s+rad|undergraduate thesis|bachelor'?s? thesis)/,"završni rad"]
  ];
  const norm=/\bnorm(?:a|e|i|u|om|ama)\b/;
  const radno=/\bradn\w*\s+(?:vremen[auo]|vrijeme)\b/;
  const pokretanje=/\b(?:datum (?:odluke o pokretanju|pokretanja)|odluk\w* o pokretanju postupka|pokre(?:nut je|nuo je|nula je|ce se|nut|nula|nuo) postupak|postupak.{0,100}\bpokrenut)\b/;
  const negacija=/\b(?:nije|nisam|nisu|nema|ne ispunjava\w*|ne zadovoljava\w*|negativn\w*|odbijen\w*|ponisten\w*|povucen\w*|ukinut\w*|odustaj\w*)\b/;
  const zahtjev=/\b(?:najmanje|minimalno|minimum|potrebn\w*|mora(?:ju)?|treba(?:ju)?|uvjet je|zahtijeva se|trazi se|predlozen\w*|planiran\w*|prijedlog|predvida se|ocekivan\w*|zakazan\w*|odrzat ce se|pokrenut ce se|bit ce|najranij\w*|moguci datum|predviden\w*)\b/;
  // Drugi izraz razlikuje specifičan podatak ili ulogu od samog naslova.
  const ciljevi={
    nastava:[/\b(?:norm[aeiu]|normama?|nastavn\w* opterecenj\w*|sati nastave|satnic\w*|(?:udio )?radnog vremena|radno vrijeme|radn(?:i|ih|a) sat(?:i|a)?)\b/,/\d/,"Provjerite razdoblje i odvojite norme od broja sati."],
    doktorat:[/\b(?:doktorat\w*|doktoriral\w*|doktorirao|doktor(?:ic[ae])? znanosti|doktors\w* (?:rad|disertacij\w*)|ph\.?d\.?)\b/,/\b(?:obran\w*|doktorira\w*|stek\w*|stjecan\w*|diplom\w*|\d{4})\b/,"Provjerite čiji je doktorat i kada je stečen."],
    upisnik:[/\b(?:upisnik\w* znanstven\w*|maticn\w* broj\w* znanstven\w*|mbz)\b/,/\d{3,12}|\bupisan\w*/,"Provjerite upis i matični broj znanstvenika."],
    nastupno_predavanje:[/\bnastupn\w* predavanj\w*/,/\b(?:ocijen\w*|ocjen\w*|pozitivn\w*|uspjes\w*)/,"Provjerite ocjenu nastupnog predavanja i odluku povjerenstva."],
    anketa:[/\b(?:anket\w*|vrednovanj\w* nastav\w*|evaluacij\w* nastav\w*|student(?:sk\w*)? ocjen\w*|teaching evaluation)\b/,/\b(?:ocjen\w*|ocijen\w*|prosje\w*|pozitivn\w*|[1-5][.,]\d+)\b/,"Provjerite odnosi li se vrednovanje na nastavu nakon izbora."],
    croris:[/\bcroris\b/,/\d{2,15}|azur\w*/,"Pregledajte ažurnost profila i popisa radova na dan pokretanja postupka."],
    dodatni_uvjeti:[/\bdodatn\w* (?:uvjet\w*|kriterij\w*)/,/\b(?:ispunj\w*|zadovolj\w*|potvrduje\w*)/,"Usporedite potvrdu s važećim pravilima svoje ustanove."],
    datum_pokretanja:[pokretanje,/\b(?:19|20)\d{2}\b/,"Provjerite datum odluke nadležnog tijela. Datum zahtjeva i rok za dokaze vode se zasebno."],
    mentorstvo:[/\b(?:datum obrane|naslov (?:zavrsnog |diplomskog |doktorskog )?rada|(?:ko|su)?mentor(?:ica)?|(?:co-)?supervisor|date of defen[cs]e|obran(?:io|ila|jen\w*)\b.{0,35}\brad\w*)\b/,/\b(?:datum obrane|naslov rada|obran\w*|student\w*|diplomsk\w*|zavrsn\w*|doktors\w*|thesis)\b/,"Provjerite datum održane obrane, ime studenta i svoju ulogu."],
    H1:[/\b(?:clan\w*|suradni\w*|member)\b/,/\b(?:projekt\w*|project)\b/,"Provjerite članstvo u timu, vrstu i broj projekata."],
    H2:[/\b(?:voditelj\w*|vodio|vodila|vodenj\w*|leader|principal investigator)\b/,/\b(?:projekt\w*|radn\w* paket\w*|project|work package)\b/,"Provjerite vrstu projekta i ulogu u vođenju."],
    H3:[mentor,tipovi[1][0],"Provjerite ulogu, obranu doktorata ili zajednički rad."],
    H4:[/\b(?:citat\w*|citiran\w*|citations)\b/,/\b(?:(?:bez|iskljucujuci) autocitat\w*|excluding self.citations)\b/,"Provjerite izvor i broj citata bez autocitata."],
    H5:[/\b(?:sveucilisn\w* udzbenik\w*|znanstven\w* knjig\w*)\b/,/\b(?:objav\w*|(?:ko|su)?autor\w*|izdan\w*|isbn)\b/,"Provjerite autorstvo i koristi li se knjiga već za druge kriterije."],
    H6:[/\b(?:glavn\w*|izvrsn\w*) (?:i (?:izvrsn\w*|glavn\w*) )?uredni\w*/,/\b(?:casopis\w*|journal)\b/,"Provjerite mandat, ulogu i indeksiranost časopisa."],
    H7:[mentor,tipovi[2][0],"Provjerite pojedinačne obrane diplomskih radova."]
  };
  const horizontalni=k=>/^H[1-7]$/.test(k);
  const mjeseci="sijecnja veljace ozujka travnja svibnja lipnja srpnja kolovoza rujna listopada studenoga prosinca".split(" ");
  const datumRe=/\b(?:(19\d\d|20\d\d)-(\d\d)-(\d\d)|(\d{1,2})\s*[./]\s*(?:(\d{1,2})\s*[./]|([a-z]{4,10}))\s*((?:19|20)\d\d))\b\.?/g;
  function datumi(s) {
    const out=[];
    for (const m of s.matchAll(datumRe)) {
      const [y,mo,d]=m[1]?[m[1],m[2],m[3]]:[m[7],m[5]||mjeseci.indexOf(m[6])+1,m[4]];
      const iso=[y,mo,d].map(n=>String(n).padStart(2,"0")).join("-");
      if (Number.isFinite(Date.parse(iso)) && new Date(iso).toISOString().slice(0,10)===iso)
        out.push({iso,i:m.index,kraj:m.index+m[0].length});
    }
    return out;
  }

  // Podržavamo sažetak odluke i izričito označen datum, bez nagađanja iz zaglavlja.
  function pocetak(t) {
    const izravni=[], drugi=[];
    for (const {iso,i,kraj} of datumi(t)) {
      const prije=t.slice(Math.max(0,i-175),i).trimEnd();
      const poslije=t.slice(kraj,kraj+145).trimStart();
      if (/\bdatum (?:odluke o pokretanju|pokretanja)(?: postupka)?\s*[:–-]?\s*$/i.test(prije)) izravni.push(iso);
      else if (/\b(?:odluk\w* o pokretanju postupka(?: (?:izbora|reizbora))?|postupak.{0,80}\bpokrenut|pokrenut je postupak)(?: je)?(?: donesen[au]?)?(?: (?:je|od|dana|datum|s danom|na dan)){0,2}\s*[:–-]?$/i.test(prije) ||
        /^(?:godine )?(?:je )?(?:(?:donijel[oa] (?:je )?odluku|donesena (?:je )?odluka) o pokretanju postupka|pokrenut (?:je )?postupak|postupak (?:je )?pokrenut)\b/.test(poslije))
        drugi.push(iso);
    }
    return jedini(izravni.length?izravni:drugi);
  }
  // Sati s potvrde vrijede za tu ispravu. Uzimamo samo izričito označene
  // zbrojeve s mjernom jedinicom. Retke kolegija i međuzbrojeve ne pribrajamo.
  const jedinicaSati="(?:norma[\\s–-]{1,16}sat(?:i|a)?|radn(?:i|ih|a)\\s{1,16}sat(?:i|a)?)\\b";
  const iznosSati="(?:\\d{1,3}\\.\\d{3}(?:,\\d{1,2})?|\\d{1,6}(?:[.,]\\d{1,2})?)(?!\\d|[.,]\\d)";
  const iznosIJedinica="(?:("+iznosSati+")\\s{1,16}("+jedinicaSati+")|("+jedinicaSati+")[\\s:=]{1,16}("+iznosSati+"))";
  const redakSati=new RegExp("\\b((?:sve)?ukupno)[\\s:=|]{1,16}"+iznosIJedinica+
    "(?:\\s{0,16}(?:(?:[/|,;·]|i|te)\\s{0,16})?"+iznosIJedinica+")?","gi");
  function satnica(tekst,lista) {
    const svi=Array.from(tekst.matchAll(redakSati));
    const puni=svi.filter(m=>/^sve/i.test(m[1]));
    const izbor=puni.length?puni:svi;
    if (!izbor.length) return null;
    if (izbor.length>1) return {vise:true};
    const m=izbor[0], polja={};
    for (const i of [2,6]) {
      const v=m[i]||m[i+3], naziv=m[i+1]||m[i+2];
      if (!v) continue;
      const k=/^norma/i.test(naziv)?"norma_sati":"radni_sati";
      if (polja[k]!=null) return {vise:true};
      polja[k]=broj(v.replace(/\.(?=\d{3}(?:,|$))/,""));
    }
    // Očuvaj doslovan izvadak sa zaglavljem, godinama i završnim retkom.
    // Ako ne stane cijelo razdoblje, ne pripisuj sve sate samo zadnjim godinama.
    const kraj=m.index+m[0].length;
    let doKraja=kraj;
    let od=m.index;
    for (let i=lista.length-1;i>=0;i--) {
      const r=lista[i];
      if (r.od<=kraj && r.doKraja>=kraj) doKraja=r.doKraja;
      if (r.od>m.index) continue;
      if (doKraja-r.od>1400 || (r.doKraja<m.index && /\b(?:sve)?ukupno\b/.test(r.t))) break;
      if (r.doKraja>=m.index || /akademsk|nastav|kolegij|norma[ -]sati|\d{4}\.?\s*\//.test(r.t) || r.ime || norm.test(r.t) || radno.test(r.t)) od=r.od;
      if (/izvodi(?:o|la)|odrz(?:ao|ala)|potvrduje/.test(r.t)) break;
    }
    const isjecak=tekst.slice(od,Math.min(doKraja,od+1400)).trim();
    const godine=s=>Array.from(s.matchAll(/\b((?:19|20)\d\d)\.?\s*\/\s*\.?(\d{4}|\d{2})\b/g));
    const razdoblja=godine(isjecak);
    if (razdoblja.length && razdoblja.length===godine(tekst).length &&
        razdoblja.every(([,a,b])=>String(+a+1).slice(-b.length)===b)) {
      const g=[...new Set(razdoblja.map(m=>+m[1]))].sort((a,b)=>a-b);
      const prikaz=y=>y+"./"+(y+1)+".";
      if (g.length===1) polja.razdoblje=prikaz(g[0]);
      else if (g.at(-1)-g[0]+1===g.length || /(?:\.?\s*\/\s*\.?\d{2,4}\.?)\s*(?:do|[–—-])\s*\d{4}\.?\s*\//i.test(isjecak))
        polja.razdoblje=prikaz(g[0])+" – "+prikaz(g.at(-1));
      else polja.razdoblje=g.map(prikaz).join(", ");
    }
    return {isjecak,polja};
  }
  function nastava(tekst,polja,upozori) {
    const kasnije=/\b(?:od|nakon|poslije)\s+(?:(?:posljednjeg|zadnjeg|prethodnog|prvog)a?\s+)?izbora\b/;
    const ukupno=/\b(?:kumulativn\w*|sveukupno|ukupno|tijekom karijere)\b/;
    const skup={normi_kumulativno:[],normi_nakon_izbora:[],udio:[]};
    let prethodnaNorma=false;
    const dijelovi=malo(tekst)
      .replace(/\b(norme|normi|kumulativno|izbora|vremena|vrijeme)\s*:?[ \t]*[\n|]\s*(?=\d)/g,"$1 ")
      .split(/[\n;|]|[.,]\s+|\s+(?:od (?:toga|cega)|a|te|i)\s+(?=\d|(?:nakon|od|kumulativno|udio )\b)/);
    for (const dio of dijelovi) {
      const s=cisto(dio);
      if (!s || negacija.test(s) || zahtjev.test(s)) {prethodnaNorma=false; continue;}
      for (const m of s.matchAll(/(?<![.,\d-])(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:%|posto\b)/g)) {
        const susjed=s.slice(Math.max(0,m.index-45),m.index+m[0].length+30);
        const n=broj(m[1]);
        if (radno.test(susjed) && n>=5 && n<=100) skup.udio.push(n);
      }
      const ima=norm.test(s), nakon=kasnije.test(s), kum=/\bkumulativn\w*/.test(s) || !nakon && ukupno.test(s);
      // Godina ili postotak ne opisuju broj godišnjih normi.
      if ((ima || prethodnaNorma && nakon) && nakon!==kum && !/\bnorm\w*[\s–-]+(?:sat|sati|sata|satnice)\b/.test(s)) {
        const bezDatuma=s.replace(datumRe," ");
        for (const m of bezDatuma.matchAll(/(?<![\d.,/+-])\b(\d{1,2}(?:[.,]\d{1,4})?)\b(?![.,/]\d|\s*(?:%|posto|sati|sata|godin\w*|ects|\bh\b))/g)) {
          const lijevo=bezDatuma.slice(0,m.index),desno=bezDatuma.slice(m.index+m[0].length);
          if (/\b(?:norm\w*|kumulativno|ukupno|izbora)\s*(?:iznosi|ostvareno|ostvarila je|ostvario je|je)?\s*[:=–-]?\s*$/.test(lijevo) ||
              /^\s*(?:(?:standardn|godisnj|nastavn)\w*\s+){0,3}norm(?:u|e|i|a)\b/.test(desno) ||
              prethodnaNorma && !ima && kasnije.test(desno))
            skup[nakon?"normi_nakon_izbora":"normi_kumulativno"].push(broj(m[1]));
        }
      }
      prethodnaNorma=ima;
    }
    for (const [k,v] of Object.entries(skup)) {
      if (jedini(v)!=null) polja[k]=v[0];
      else if (v.length) upozori("Pronađeno je više različitih iznosa za isto polje. Odaberite uži izvadak.");
    }
    if (polja.normi_kumulativno==null && polja.normi_nakon_izbora==null)
      upozori(polja.norma_sati!=null || polja.radni_sati!=null ?
        "Možete spremiti sate s potvrde. Broj godišnjih normi upišite samo ako je zasebno potvrđen." :
        "U izvatku nema izričitog iznosa godišnjih normi za određeno razdoblje.");
    if (polja.normi_kumulativno<polja.normi_nakon_izbora)
      upozori("Kumulativni broj normi manji je od onog nakon izbora. Provjerite oba iznosa.");
  }

  // Izvori iz repozitorija imaju oznaku i vrijednost u istom ili susjednom retku.
  function obrana(tekst,imeRe,polja,upozori) {
    const t=malo(tekst);
    const oznake=/\b((?:ime i prezime )?student(?:ic[ae]|a)?|autor(?:ica)?(?: rada)?|naslov(?: (?:zavrsnog |diplomskog |doktorskog )?rada)?|title|author|ustanova(?: koja je dodijelila (?:akademski|strucni) naziv)?|institucija|institution|fakultet|(?:ko|su)?mentor(?:ica)?|(?:co-)?(?:supervisor|advisor)|datum obrane|date of defen[cs]e|vrsta(?: rada)?|type)\b[ \t]*[:–-]?[ \t]*/g;
    const markeri=Array.from(t.matchAll(oznake)).filter(m=>
      m.index===0 || /[\n;|,\t]\s*$/.test(t.slice(Math.max(0,m.index-8),m.index)) ||
      /[:–-]/.test(m[0]));
    const uloge=[],studenti=[],naslovi=[],ustanove=[],dat=[];
    const vrsta=tipovi.filter(([re])=>re.test(t)).map(([,naziv])=>naziv);
    function dodajUlogu(uloga,osoba) {
      if (imeRe?.test(osoba)) uloge.push(/^(?:ko|su|co-)/.test(uloga)?"komentor":"mentor");
    }
    for (const [i,m] of markeri.entries()) {
      const od=m.index+m[0].length,doKraja=markeri[i+1]?.index??tekst.length;
      const v=tekst.slice(od,doKraja).trim().split(/[\n;|]/)[0].replace(/[,\s]+$/,"");
      if (!v) continue;
      const k=m[1];
      if (/^(?:ime i prezime|student|autor|author)/.test(k)) studenti.push(v.replace(/^([^,]+),\s*([^,]+)$/,"$2 $1"));
      else if (/^(?:naslov|title)/.test(k)) naslovi.push(v);
      else if (/^(?:ustanova|institucija|institution|fakultet)/.test(k)) ustanove.push(v);
      else if (mentor.test(k)) dodajUlogu(k,malo(v));
      else if (/^(?:datum|date)/.test(k)) dat.push(...datumi(malo(v)).map(d=>d.iso));
    }
    const s=cisto(tekst), n=malo(s);
    if (!dat.length && /\bobran(?:io|ila|jen\w*|a)\b/.test(n)) dat.push(...datumi(n).map(d=>d.iso));
    if (!naslovi.length) {
      const naslov=s.match(/[„“"«]([^“”"»]{3,260})[“”"»]/)?.[1];
      if (naslov) naslovi.push(naslov);
    }
    if (!studenti.length) {
      const student=s.match(/(?:^|[ ,])(?:[Ss]tudent(?:ica)? )?([A-ZČĆĐŠŽ][\p{L}'-]+(?: [A-ZČĆĐŠŽ][\p{L}'-]+){1,3}) (?:je )?obran(?:io|ila)\b/u)?.[1];
      if (student) studenti.push(student);
    }
    if (!uloge.length && imeRe) {
      const m=n.match(/\b((?:ko|su)?mentor(?:ica)?)\b/g)||[];
      if (m.length===1 && imeRe.test(n) && !studenti.some(v=>imeRe.test(malo(v)))) {
        const lijevo=n.slice(0,n.indexOf(m[0])), desno=n.slice(n.indexOf(m[0])+m[0].length);
        if (imeRe.test(desno.split(/[;|,]/)[0].slice(0,65)) ||
            imeRe.test(lijevo.replace(/\s+(?:je|bila je|bio je|kao)\s*$/,"").slice(-55)) && !desno.trimStart().startsWith(":"))
          dodajUlogu(m[0],n);
      }
    }
    if ([studenti,naslovi,dat].some(v=>new Set(v).size>1)) {
      upozori("Moguće je da je navedeno više obrana. Označite izvadak za samo jedan rad.");
      return;
    }
    const student=jedini(studenti);
    if (student && student.length<=100 && !/\d|\bobran/i.test(student)) polja.student=student;
    if (jedini(naslovi)) polja.naslov=naslovi[0];
    if (jedini(ustanove)) polja.ustanova=ustanove[0];
    if (jedini(vrsta)) polja.vrsta=vrsta[0];
    if (jedini(dat)) polja.datum=dat[0];
    if (jedini(uloge)) polja.uloga=uloge[0];
    else upozori("Nije pouzdano prepoznato tko je mentor ili komentor. Odaberite svoju ulogu.");
  }
  // Popis obrana može sadržavati više osoba na istom datumu te zasebno
  // zaglavlje s datumom izdavanja. Povezujemo podatke samo unutar iste obrane.
  function obrane({tekst,ime}) {
    const izvor=String(tekst||"").slice(0,600000), imeRe=osoba(ime);
    const redovi=retci(izvor,imeRe), rezultat=[];
    const red=i=>izvor.slice(redovi[i].od,redovi[i].doKraja).trim();
    const dio=(i,j)=>izvor.slice(redovi[i].od,redovi[j].doKraja).trim();
    const pocetak=/^(?:\d+[.)]\s*)?(?:(?:ime i prezime )?student(?:ic[ae]|a)?|autor(?:ica)?(?: rada)?|author)\s*[:–\t|-]/;
    const razdjelnik=/\s*[•·▪●|\t]\s*/;
    const funkcija=/^(?:(?:ko|su)?mentor(?:ica)?(?:\s*\/\s*(?:ko|su)mentor(?:ica)?)?|(?:co-)?(?:supervisor|advisor))$/;
    for (let i=0;i<redovi.length;i++) {
      const prva=red(i);
      if (pocetak.test(malo(prva))) {
        let kraj=i;
        while (kraj+1<redovi.length && kraj-i<16 && redovi[kraj+1].doKraja-redovi[i].od<=1400 &&
          !pocetak.test(malo(red(kraj+1))) && !/^(?:sazetak|abstract)\b/.test(redovi[kraj+1].t)) kraj++;
        const isjecak=dio(i,kraj), t=malo(cisto(isjecak)), podaci={};
        if (!negacija.test(t) && !zahtjev.test(t)) {
          obrana(isjecak,imeRe,podaci,()=>{});
          if (podaci.student && podaci.naslov && (podaci.datum || podaci.vrsta))
            rezultat.push({...podaci,isjecak});
        }
        i=kraj;
        continue;
      }
      let dijelovi=prva.split(razdjelnik);
      // U skenovima se grafička oznaka između stupaca katkada izgubi.
      // Za zamjenu tražimo i datum na kraju retka i zaseban redak s ulogom.
      if(dijelovi.length===1){
        const m=prva.match(/^(.+?)\s+(?:[–—-]\s+)?(\d{1,2}\.\s*\d{1,2}\.\s*\d{4}\.?|\d{4}-\d{2}-\d{2})$/u);
        if(m)dijelovi=[m[1],m[2]];
      }
      if (dijelovi.length!==2 || !datumi(malo(dijelovi[1])).length) continue;
      const imeIStudij=dijelovi[0].replace(/^\s*\d+[.)]\s*/,"").split(/,\s*/);
      const student=cisto(imeIStudij.shift()), ustanova=imeIStudij.join(", ");
      if (!/^[\p{L}.'’\-]+(?: [\p{L}.'’\-]+){1,6}$/u.test(student)) continue;
      // Naslov se može prelomiti prije vrste rada. Redak s ulogom mora
      // pripadati istom bloku. Uvažavamo oba zapisa datuma, ako se slažu.
      for (let j=i+1;j<Math.min(i+7,redovi.length-1);j++) {
        let naslovIVrsta=dio(i+1,j).split(razdjelnik);
        if(naslovIVrsta.length===1){
          const m=naslovIVrsta[0].match(/^([\s\S]+?)\s+(?:[–—-]\s+)?((?:završni|diplomski|zavrsni) rad\.?)$/iu);
          if(m)naslovIVrsta=[m[1],m[2]];
        }
        if (naslovIVrsta.length===1) continue;
        if (naslovIVrsta.length!==2) break;
        const naslov=cisto(naslovIVrsta[0]);
        const vrsta=jedini(tipovi.filter(([re])=>re.test(malo(naslovIVrsta[1]))).map(([,v])=>v));
        let podaci=red(j+1).split(razdjelnik);
        if(podaci.length===1){
          const m=podaci[0].match(/^(.+?)\s+(?:[–—-]\s+)?((?:ko|su)?mentor(?:ica)?(?:\s*\/\s*(?:ko|su)?mentor(?:ica)?)?)\s+(?:[–—-]\s+)?datum obrane\b/iu);
          if(m)podaci=[m[1],m[2]];
        }
        const oznaka=malo(podaci[1]||"").replace(/\.$/,"");
        if (!naslov || !vrsta || !funkcija.test(oznaka) || !/\b(?:datum obrane|date of defen[cs]e)\b/.test(redovi[j+1].t)) break;
        const kraj=/^(?:izvorni zapis|repozitorij|izvor|source)\b/.test(redovi[j+2]?.t||"")?j+2:j+1;
        const isjecak=dio(i,kraj), opis=malo(prva+" "+red(j+1));
        if (negacija.test(opis) || zahtjev.test(opis)) break;
        const datum=jedini(datumi(opis).map(d=>d.iso));
        const navedenaUloga=/^(?:ko|su|co-)/.test(oznaka)?"komentor":"mentor";
        const nastavnik=cisto(podaci[0]), uloga=imeRe?.test(malo(nastavnik))?navedenaUloga:undefined;
        rezultat.push({student,ustanova,naslov,vrsta,datum,uloga,nastavnik,navedenaUloga,isjecak});
        i=kraj;
        break;
      }
    }
    return rezultat;
  }
  // Upotrijebi isti čitač tablica kao u Izvješću. Kod obrasca V4 mjerodavan
  // je odgovor na pitanje 10, ne neki drugi prosjek s iste stranice.
  function tablicnaAnketa(tekst,ime,upozori) {
    const v4=/Anketni\s+list\s+za\s+procjenu\s+nastavnika/iu.test(tekst);
    if (!v4 && !/Potvrdu\s+o\s+institucijskom\s+istraživanju\s+kvalitete\s+nastavnog\s+rada/iu.test(tekst)) return;
    const retci=root.ZVANJE?.tablice?.procitaj(tekst,ime,"12")||[];
    const prijedlozi=[], napomene=new Set();
    const brojObrazaca=(tekst.match(v4?/Anketni\s+list\s+za\s+procjenu\s+nastavnika/giu:/Anketu\s+je\s+ispunilo/giu)||[]).length;
    let isjecak="", duljina=0;
    for (const {row,check,note,navod} of retci) {
      const {ocjena,kolegij,oblik,semestar}=row;
      if (check===false || ocjena==null) {napomene.add(note); continue;}
      // U doslovnom izvatku vraćamo izvorne prijelome redaka koje čitač
      // tablice izjednačava s razmacima. Prikazujemo prvi pouzdani rezultat.
      if (!isjecak && navod) {
        const uzorak=navod.replace(/[.*+?^$(){}|[\]\\]/g,"\\$&").replace(/ /g,"\\s+");
        isjecak=tekst.match(new RegExp(uzorak,"u"))?.[0]||"";
      }
      const ocjenaHr=ocjena.toLocaleString("hr-HR",{minimumFractionDigits:2,maximumFractionDigits:4});
      const odaziv=Number.isFinite(row.odaziv)?"odaziv "+row.odaziv.toLocaleString("hr-HR")+" %":"";
      const redak=[ocjenaHr,kolegij,oblik,semestar,odaziv].filter(Boolean).join(" · ");
      if ((duljina+=redak.length+3)>6000) break;
      prijedlozi.push(redak);
    }
    for (const napomena of napomene) upozori(napomena);
    if (!prijedlozi.length || !isjecak || isjecak.length>1400) {
      if (!napomene.size) upozori("Ocjena za vaše ime nije pouzdano očitana. Usporedite ime i rezultat s izvornikom.");
      return {};
    }
    const ukupno=Math.max(brojObrazaca,retci.length);
    if (ukupno>prijedlozi.length) upozori("U prijedlogu je "+prijedlozi.length+" od "+ukupno+" rezultata. Provjerite preostale obrasce u izvorniku.");
    return {isjecak,vrijednost:prijedlozi.join("\n")};
  }
  function opisAnkete(tekst,ocjena) {
    const kolegiji=[...tekst.matchAll(/(?:^|[\n|;])\s*(?:naziv\s+kolegija|kolegij|predmet)\s*[:–-]\s*([^\n|;]{2,160})(?=\n|[|;]|$)/giu)]
      .map(m=>cisto(m[1])).filter(v=>!/\b(?:ocjena|semestar|prosjek)\b/iu.test(v));
    const godine=[...cisto(tekst).matchAll(/\b(zimski|ljetni)\s+semestar(?: (?:ak\.|akademske) god(?:ine|\.))? (\d{4})\.?\s*\/\s*(\d{4}|\d{2})\b/giu)]
      .filter(([, ,a,b])=>String(+a+1).endsWith(b)).map(([,s,a])=>malo(s)+" "+a+"./"+(+a+1)+".");
    if (new Set(kolegiji).size>1 || new Set(godine).size>1) return;
    return [ocjena,jedini(kolegiji),jedini(godine)].filter(Boolean).join(" · ");
  }
  function podatak(k,tekst,imeRe,polja,upozori) {
    const s=cisto(tekst), t=malo(s);
    const opis=s.length<=600?s:"";
    let v;
    if (k==="nastava") return nastava(tekst,polja,upozori);
    if (k==="mentorstvo") return obrana(tekst,imeRe,polja,upozori);
    if (horizontalni(k)) {
      if (ciljevi[k][1].test(t) && opis && (imeRe?.test(t) || k==="H4" && /\d/.test(t))) polja.ostvareno=opis;
      return;
    }
    if (k==="datum_pokretanja") v=pocetak(t);
    if (k==="doktorat") {
      if (mentor.test(t) && !/\bdoktorira\w*/.test(t)) {
        upozori("U izvatku se spominje mentorstvo. Provjerite radi li se o vašem doktoratu.");
      } else if (/\b(?:doktorira\w*|stek\w*|obran\w*|datum stjecanja|datum doktorata)\b/.test(t)) {
        const dan=jedini(datumi(t).filter(d=>/\b(?:doktorat|obran|doktorira|stek|stjecan).{0,95}$/.test(t.slice(0,d.i)) ||
          /^\s*(?:godine )?(?:je )?(?:obran|doktorira|stek)/.test(t.slice(d.kraj))).map(d=>d.iso));
        if (dan) v=dan.split("-").reverse().map(Number).join(". ")+".";
        else if (imeRe?.test(t)) v=opis;
      }
    }
    if (k==="upisnik") {
      const mbz=Array.from(t.matchAll(/\b(?:mbz|maticn\w* broj\w*(?: znanstven\w*)?|(?:upisan\w* )?u upisnik znanstven\w* (?:pod )?(?:brojem|br\.))\s*[:–-]?\s*(\d{3,12})\b/g),m=>m[1]);
      v=jedini(mbz);
      if (!mbz.length && /\bupisan\w* u upisnik/.test(t)) v=opis;
    }
    if (k==="croris") {
      const url=jedini(Array.from(s.matchAll(/https:\/\/(?:www\.)?croris\.hr\/(?:crosbi\/searchByContext\/2\/|osobe\/(?:profil\/(?:resolve\/irb\/crosbi\/)?)?|profile\/)\d{1,15}\b/gi),m=>m[0]));
      const id=jedini(Array.from(t.matchAll(/\bcroris(?: (?:id|profil|broj))?\s*[:–-]?\s*(\d{1,15})\b/g),m=>m[1]));
      if (url && id && url.split("/").pop()!==id) upozori("Poveznica i oznaka profila se razlikuju.");
      else v=url||id;
    }
    if (k==="anketa" || k==="nastupno_predavanje") {
      const ocjene=Array.from(t.matchAll(/\b(?:ocjena|prosjek|prosjecna vrijednost|srednja vrijednost|average|mean|rezultat ankete|anketa\s*:)(?: (?:nastave|nastavnika|ankete|predavanja|studenata))?\s*(?:je|iznosi|[:=–-])?\s*([1-5](?:[.,]\d{1,3})?)\b(?!\.\s*\d)/g),
        m=>m[1].replace(".",",")).filter(x=>broj(x)<=5);
      v=jedini(ocjene);
      if (v && k==="anketa") v=opisAnkete(tekst,v);
      if (!ocjene.length && /\b(?:pozitivn\w*|uspjesno (?:je )?(?:odrz\w*|ocijen\w*))\b/.test(t)) v=opis;
    }
    if (k==="dodatni_uvjeti" && /\b(?:ispunj\w*|zadovolj\w*)\b/.test(t)) v=opis;
    if (v) polja.vrijednost=v;
  }

  function retci(tekst,imeRe) {
    const rezultat=[];
    for (const m of tekst.matchAll(/[^\r\n]+/g)) {
      // Duge retke dijelimo na granici rečenice ili riječi.
      let od=m.index;
      const kraj=od+m[0].length;
      while (od<kraj) {
        let doKraja=Math.min(kraj,od+1200);
        if (doKraja<kraj) {
          const dio=tekst.slice(od,doKraja);
          const lom=Math.max(dio.lastIndexOf(". "),dio.lastIndexOf("; "));
          const razmak=lom>400?lom:dio.lastIndexOf(" ");
          if (razmak>400) doKraja=od+razmak+1;
        }
        const t=malo(cisto(tekst.slice(od,doKraja)));
        if (t) rezultat.push({od,doKraja,t,ime:!!imeRe?.test(t)});
        od=doKraja;
      }
    }
    return rezultat;
  }
  function najbolji(k,lista) {
    const [uvjet,drugi]=ciljevi[k];
    let izbor=null;
    for (let i=0;i<lista.length;i++) {
      const r=lista[i], m=uvjet.exec(r.t);
      if (!m) continue;
      const oba=drugi.test(r.t);
      let bodovi=(oba?8:3)+(r.ime?4:0)-(negacija.test(r.t)||zahtjev.test(r.t)?5:0);
      if (k==="mentorstvo") {
        if (/datum obrane|naslov rada|student\w*[:\s]/.test(r.t)) bodovi+=6;
        else if (!mentor.test(r.t)) bodovi-=10;
        else bodovi-=2;
      }
      if (k==="doktorat" && mentor.test(r.t)) bodovi-=6;
      if (k==="nastava" && norm.test(r.t) && /\d/.test(r.t)) bodovi+=3;
      if (k==="datum_pokretanja" && pocetak(r.t)) bodovi+=4;
      if (k==="croris" && /https:\/\/(?:www\.)?croris\.hr\//.test(r.t)) bodovi+=2;
      if (horizontalni(k) && !oba) bodovi-=8;
      if (!izbor || bodovi>izbor.bodovi) izbor={i,bodovi,izraz:m[0]};
    }
    return izbor;
  }
  function izvadak(tekst,lista,i,k) {
    let od=i, doKraja=i;
    const blizu=r=>{
      const t=r.t;
      if (k==="mentorstvo") return !/^\d+\.\s*(?:popis|poglavlje)|\b(?:sazetak|abstract)\b/.test(t);
      if (k==="nastava" && (norm.test(t) || radno.test(t) || /\b(?:kumulativn\w*|izbora|nastavn\w* sati)\b/.test(t))) return true;
      if (k==="anketa" && /\b(?:ocjena|prosjek|prosjecna|kolegij|naziv kolegija|predmet|semestar)\b/.test(t)) return true;
      if (k==="doktorat" && /datum (?:obrane|stjecanja)/.test(t)) return true;
      if (k==="datum_pokretanja" && /^(?:datum\s*:|donesen|donijel)/.test(t)) return true;
      if (ciljevi[k][0].test(t)) return true;
      if (r.ime && t.length<100 && !/\d/.test(t)) return true;
      return /^(?:\d{1,2}[.,/-]|(?:19|20)\d{2}-|\d+ ?%|\d+$)/.test(t) && t.length<32;
    };
    const br=k==="mentorstvo"?14:5;
    for (let j=i-1;j>=0 && j>=i-br && blizu(lista[j]);j--) {
      if (lista[i].doKraja-lista[j].od>1400) break;
      od=j;
    }
    for (let j=i+1;j<lista.length && j<=i+br && blizu(lista[j]);j++) {
      if (lista[j].doKraja-lista[od].od>1400) break;
      doKraja=j;
    }
    return tekst.slice(lista[od].od,lista[doKraja].doKraja).trim();
  }
  // ISO 7064 MOD 11,10. Upozorenje ostaje u pregledu, bez prijepisa broja.
  function provjeraOiba(tekst) {
    const poruke=new Set();
    for (const m of String(tekst||"").matchAll(/\bOIB\b\s*[:=–-]?\s*(\d(?:[ \t\u00a0]*\d)*)/gi)) {
      const niz=m[1].replace(/\s/g,"");
      if(niz.length!==11){
        poruke.add("Očitani OIB nema 11 znamenki. Provjerite izvornik i prijepis.");
        continue;
      }
      let ostatak=10;
      for (const znak of niz.slice(0,10)) ostatak=2*((ostatak+Number(znak))%10||10)%11;
      if((11-ostatak)%10!==Number(niz[10]))
        poruke.add("Kontrolna znamenka očitanog OIB-a ne odgovara. Provjerite izvornik i prijepis.");
    }
    return [...poruke];
  }
  function analiziraj({tekst,ime,katalog=[],kljuc,datumIzbora}) {
    const izvor=String(tekst||"").slice(0,600000);
    const imeRe=osoba(ime), lista=retci(izvor,imeRe);
    const ima=k=>Object.hasOwn(ciljevi,k);
    const kandidati=katalog.filter(x=>x && ima(x.kljuc)).map(x=>({...x,trag:najbolji(x.kljuc,lista)}));
    const alternative=kandidati.filter(x=>x.kljuc!==kljuc && x.trag?.bodovi>=3)
      .sort((a,b)=>b.trag.bodovi-a.trag.bodovi).slice(0,5).map(({kljuc,naziv})=>({kljuc,naziv}));
    const k=kljuc || alternative[0]?.kljuc;
    const nalaz=ima(k) && (kandidati.find(x=>x.kljuc===k)?.trag || najbolji(k,lista));
    const polja={}, povezano=[], provjeriti=provjeraOiba(izvor);
    const rezultat={isjecak:"",polja,povezano,provjeriti,alternative};
    if (!nalaz) {
      provjeriti.push("U tekstu nije pronađen jasan podatak. Odaberite izvadak u izvorniku ili upišite podatke ručno.");
      return rezultat;
    }
    const sati=k==="nastava" && satnica(izvor,lista);
    const upozori=poruka=>provjeriti.push(poruka);
    const anketa=k==="anketa" && tablicnaAnketa(izvor,ime,upozori);
    const s=rezultat.isjecak=sati?.isjecak || anketa?.isjecak || izvadak(izvor,lista,nalaz.i,k);
    const t=malo(cisto(s));
    const i=t.indexOf(nalaz.izraz);
    if (i>=0) povezano.push("Pronađeno je „"+cisto(s).slice(i,i+nalaz.izraz.length)+"”.");
    if (anketa?.vrijednost) povezano.push("Kolegij, semestar i ocjena preuzeti su iz ankete za vaše ime.");
    else if (imeRe?.test(t)) povezano.push("U izvatku je i ime pristupnika.");
    else upozori("Ime pristupnika nije prepoznato u izvatku. Provjerite na koga se odnosi.");
    upozori(ciljevi[k][2]);
    if (negacija.test(t) || zahtjev.test(t)) {
      upozori("Izvadak može opisivati uvjet, najavu ili negativnu odluku. Provjerite izvornik prije unosa.");
      return rezultat;
    }
    if (sati?.vise) upozori("Pronađeno je više zbrojeva sati. Odaberite izvadak s jednim zbrojem i pripadajućim razdobljem.");
    if (sati?.polja) {
      Object.assign(polja,sati.polja);
      if (!polja.razdoblje) upozori("Provjerite koje razdoblje obuhvaća zbroj sati na potvrdi.");
      else if (datumIzbora && polja.razdoblje.slice(0,4)<=datumIzbora.slice(0,4))
        upozori("Provjerite koji se dio satnice odnosi na razdoblje nakon posljednjeg izbora.");
    }
    if (anketa) {
      if (anketa.vrijednost) polja.vrijednost=anketa.vrijednost;
    } else podatak(k,s,imeRe,polja,upozori);
    if (!anketa && k!=="nastava" && !Object.keys(polja).length) upozori(k==="anketa"?
      "Ocjena nije jasno navedena u izvatku. Možete je prepisati iz izvornika ili ostaviti polje prazno.":
      "Provjerite izvadak. Podatak nije dovoljno jasan za automatski unos.");
    if (datumIzbora && ["anketa","nastava","mentorstvo","datum_pokretanja"].includes(k)) {
      const dat=datumi(t);
      if (dat.length && dat.every(d=>d.iso<=datumIzbora)) upozori("Prepoznati datumi nisu nakon posljednjeg izbora.");
    }
    return rezultat;
  }
  if (typeof module!=="undefined" && module.exports) module.exports={analiziraj,obrane,provjeraOiba};
  else (root.ZVANJE ||= {}).opciAnaliza={analiziraj,obrane,provjeraOiba};
})(typeof window==="undefined" ? globalThis : window);
