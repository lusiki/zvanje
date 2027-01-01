/* Opći obrazac izvješća. Ulazi su trenutačni predmet i ocjena odabranog postupka.
   Ne učitava završeno izvješće, lokalne isprave ni podatke o drugom pristupniku. */
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const M = node ? require("./motor.js") : root.ZVANJE.motor;
  const tekstRada = node ? require("./tekst-rada.js") : root.ZVANJE.tekstRada;
  const N = node ? require("./nastava.js") : root.ZVANJE.nastava;
  const propisi = node ? require("./propisi.js") : root.ZVANJE.propisi;
  const zaposlenje = node ? require("./zaposlenje.js") : root.ZVANJE.zaposlenje;
  const dokazIzvoz = node ? require("./dokaz-izvoz.js") : root.ZVANJE.dokazIzvoz;
  const U = node ? require("./uputnice.js") : root.ZVANJE.uputnice;
  // Učitavaju se pri izvozu, nakon ostalih modula. Radni nacrt i dalje se može izraditi samostalno.
  const knjiga = () => node ? require("./knjiga.js") : root.ZVANJE.knjiga;
  const D = node ? new Function(require("fs").readFileSync(require("path").join(__dirname, "docx.min.js"), "utf8") + "\nreturn docx;")() : root.docx;
  const FONT = "Times New Roman", W = 9016, COLS = [2405, 6611], GROUPS = ["a1", "a2", "a3"];
  const BORDER = { style:D.BorderStyle.SINGLE, size:4, color:"D9D9D9" };
  const STATES = { dokumentirano:"dokumentirano", za_potvrdu:"za potvrdu", otvoreno:"otvoreno", nije_primjenjivo:"nije primjenjivo" };
  const state = s => STATES[s] || "za provjeru";
  const list = a => Array.isArray(a) ? a : [];
  const clean = x => String(x == null || typeof x === "object" ? "" : x)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uD800-\uDFFF\uFFFE\uFFFF]/gu, "").trim();
  const join = (arr, sep = "\n") => arr.map(clean).filter(Boolean).join(sep);
  const number = x => Number.isFinite(x) ? M.fmt(x) : "—";
  // Prepoznavanje u prethodnom izvješću ima prednost nad nezavršenim uvozom iz CroRIS-a.
  const izvorUvoza = r => r.crosbi?.izvor==="Google Scholar" ? "Google Scholara" : r.crosbi?.izvor ? "bibliografske datoteke" : "CroRIS-a";
  const izvoriUvoza = radovi => [...new Set(radovi.map(izvorUvoza))].join(" i ");
  const pendingImport = r => r.crosbi?.ceka && !r.ranije_bodovan;
  const previousLabel = "Ranije vrednovan";
  function outsideStatus(r,v) {
    if (r.ranije_bodovan) return previousLabel;
    if (pendingImport(r)) return "Za provjeru";
    return v.ulazi_kumulativno && !v.ulazi ? "Samo kumulativno" : "Izostavljen";
  }
  function outsideReason(r,v) {
    if (r.ranije_bodovan) return "Rad je označen kao ranije vrednovan i ne boduje se ponovno.";
    if (pendingImport(r)) return "Nacrt iz "+izvorUvoza(r)+" čeka provjeru i ne ulazi u zbroj.";
    return v.razlog_izvan || v.razlog_neprihvatljivosti || r.razlog_iskljucenja || "Izvan radnog zbroja.";
  }
  function priorPoints(r) {
    if (r.ubrojen === false) return "izostavljen";
    if (r.bodovi == null) return r.ubrojen ? "nisu navedeni" : "—";
    const estimate = r.procjena_bodova;
    if (!estimate) return number(r.bodovi);
    const label = estimate.prilagodjeno ? "prilagođena procjena" : estimate.donja ? "donja procjena" : "procjena";
    return join([number(r.bodovi),label,estimate.donja ? "kvartil za provjeru" : estimate.kvartil], " · ");
  }
  const file = d => clean(d).split(/[\\/]/).pop();
  const authorsOf = r => Array.isArray(r.autori) ? r.autori.map(clean).filter(Boolean).join(", ") : clean(r.autori);
  function web(value) {
    const text = clean(value);
    if (!/^https?:\/\/[^\s<>"\\]+$/i.test(text)) return "";
    try {
      const url = new URL(text);
      return !url.username && !url.password ? url.href : "";
    } catch (_) { return ""; }
  }
  function paperLink(r) {
    const doi = clean(r.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
    return (/^10\.\d{4,9}\/\S+$/i.test(doi) && web("https://doi.org/" + doi)) || web(r.url);
  }
  // Arhiva može sadržavati više različitih datoteka istog imena.
  function proofName(d) {
    const name=proofLabel(d);
    return name && M.jeDatum(d.presjek) ? name+" (stanje "+M.hrDatum(d.presjek)+")" : name;
  }
  function proofLabel(d) {
    const name = clean(d.naziv);
    if (/^(?:file:|[a-z]:[\\/]|[\\/]|\.\.?[\\/])/i.test(name)) return file(name);
    if (/^\w+:\/\//i.test(name)) return web(name);
    if (/[\\/].+\.[a-z0-9]{1,6}$/i.test(name)) return file(name);
    return name || file(d.datoteka) || web(d.url);
  }
  function provjeraDatuma(s,p) {
    const datumi = filesOf(s).map(d=>d.presjek).filter(d=>M.jeDatum(d));
    if (s.id==="13" && datumi.length && !datumi.includes(p.postupak?.datum_pokretanja)) {
      return "Provjeriti ispis na dan pokretanja postupka. Priloženi datumi ne potvrđuju taj dan.";
    }
    if (new Set(datumi).size>1) return "Isprave s različitih datuma. Provjeriti koji je podatak mjerodavan.";
    return "";
  }
  const proofKey = d => clean(d.sha256 || d.prilog || d.datoteka || d.url || d.id) || proofName(d);
  function filesOf(item) {
    const all = [...list(item.datoteke),...list(item.dokazi)].filter(d=>d && !d.nepotpuno);
    return Array.from(new Map(all.map(d=>[proofKey(d),d])).values());
  }
  const yn = v => v == null ? "—" : (v ? "DA" : "NE");
  const missing = t => "[" + t + "]";
  // Datum iz obrasca ne zamjenjuje zapis odluke niti datum izbora u zvanje.
  const posts = {docent:"docent",izvanredni:"izvanredni profesor",redoviti:"redoviti profesor",
    trajni:"redoviti profesor u trajnom izboru"};
  const postName = key => Object.hasOwn(posts,key) ? posts[key] : "";
  function lastElection(po, earlier) {
    const date = M.djelatniIzbor(po);
    if (!date || earlier.some(a=>a.datum===date)) return "";
    return join(["Posljednji izbor na radno mjesto prema unosu",postName(po.sadasnje),M.hrDatum(date)]," · ");
  }
  const txt = (x, opt = {}) => new D.TextRun({font:FONT, color:"000000", size:24, language:{value:"hr-HR"}, text:clean(x), ...opt});
  const paragraph = (children, opt = {}) => new D.Paragraph({
    children, spacing:{before:0, after:100, line:360}, widowControl:true, ...opt
  });
  const line = (s, opt, style) => paragraph([txt(s, style)], opt);
  const oznaceniRedak = (mapa,r,s,opt,style)=>paragraph([U.cilj(D,mapa,r,txt(s,style))],opt);
  function pisaniTekst(mapa,body,write){
    return (s,fallback,izvor)=>{
      // Uputnice se tumače samo u autorskom tekstu, nikada u zamjenskom izvatku isprave.
      if(!U.ima(s))return body(s||izvor,fallback);
      for(const t of clean(s).split(/\r?\n/).filter(Boolean))
        write(paragraph(U.word(D,mapa,t,{font:FONT,size:24,language:{value:"hr-HR"}}),{alignment:D.AlignmentType.JUSTIFIED}));
    };
  }
  const evidenceNotes = d => dokazIzvoz?.odlomci(d,D,FONT) || [];
  const note = (s, pending = false) => line(s, {spacing:{before:100, after:100, line:260}},
    {size:21, italics:true, ...(pending ? {highlight:"yellow"} : {})});
  const internalNote = note;
  const reportNote = (s,pending) => line(s,{spacing:{before:80,after:100,line:275}},
    {size:22,italics:true,color:pending?"603C1C":"313131"});
  const link = (id, text) => new D.InternalHyperlink({anchor:id, children:[txt(text, {size:22, underline:{}, color:"203F61"})]});
  const label = (id, text, size=24) => new D.Bookmark({id, children:[txt(text,{bold:true,size})]});
  function table(widths, rows, header = false, numeric = [], narrative = false) {
    if (!rows.length) throw Error("Prazna tablica izvješća.");
    return new D.Table({
      width:{size:W, type:D.WidthType.DXA}, columnWidths:widths, layout:D.TableLayoutType.FIXED,
      margins:{left:85,right:85,top:65,bottom:65},
      borders:{top:BORDER,bottom:BORDER,left:BORDER,right:BORDER,insideHorizontal:BORDER,insideVertical:BORDER},
      rows:rows.map((row, i) => {
        const head = header && i === 0;
        const split = row.some(c => clean(c).length > 450 || clean(c).split("\n").length > 8);
        return new D.TableRow({tableHeader:head, cantSplit:!split, children:row.map((c,j) => {
          const value = clean(c) || "—", key = !header && j === 0;
          const style = {size:narrative ? (key ? 22 : 24) : header ? 20 : 21, bold:head || key};
          const children = c instanceof D.Paragraph ? [c] : value.split(/\r?\n/).map(s =>
            line(s, {keepNext:head, alignment:numeric.includes(j) ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT,
              spacing:{before:0, after:narrative ? 55 : 0, line:narrative ? 285 : 245}}, s.startsWith("[") ? {...style,highlight:"yellow"} : style));
          return new D.TableCell({children, width:{size:widths[j],type:D.WidthType.DXA},
            ...(head ? {shading:{fill:"EEEEEE"}} : {})});
        })});
      })
    });
  }

  const subhead = text => line(text,{keepNext:true,spacing:{before:175,after:65,line:285}},{bold:true,size:23});

  // Evidencija primitka je radni prilog. Ne izvodi se zaključak o valjanosti dokaza ili o bodovima.
  function register(out,meta) {
    if(Array.isArray(meta?.otvoreno)){
      out.push(subhead("Otvorene stavke · "+meta.otvoreno.length));
      if(meta.otvoreno.length)out.push(table([2800,1850,4366],[["Stavka i izdavatelj","Stanje isprave","Što još provjeriti"],
        ...meta.otvoreno.map(d=>[join([d.mjesto,d.naziv,d.izdaje]),d.stanje,d.razlog])],true));
    }
    const records = list(meta && meta.evidencija).filter(r=>r && clean(r.naziv));
    if (!records.length) return;
    out.push(line("Evidencija potrebnih i zaprimljenih isprava",
      {keepNext:true,spacing:{before:240,after:100,line:300}},{bold:true}),
      note("Radna evidencija uz predmet. Primitak datoteke evidentira se odvojeno od provjere sadržaja i odluke povjerenstva."),
      table([2400,2200,1650,2766],[["Isprava i vrsta","Izdavatelj i temelj","Stanje","Datoteke i napomena"],
        ...records.map(r=>[join([r.naziv,r.vrsta]),join([r.izdaje,r.temelj]),r.stanje,
          join([clean(r.datoteke).split(/\r?\n/).map(n=>proofName({naziv:n})).join("\n"),r.napomena])])],true));
  }
  function paperType(r) {
    return r.zbornik ? "Radovi u zbornicima" : r.vrsta === "knjiga" ? "Knjige" :
      r.vrsta === "poglavlje" ? "Poglavlja u knjigama" : r.vrsta === "clanak" ? "Članci u časopisima" : "Ostale publikacije";
  }
  function changedDraft(r){
    const t=r.procjena;
    return !!t&&(t.naslov!==r.naslov||t.godina!==r.godina||t.doi!==(r.doi||"")||
      t.autori!==list(r.autori).join("; "));
  }
  function ukljuciAnalizu(r) {
    const category = r.skupina+"|"+(r.skupina==="a1" ? r.kvartil || "Q4" : "");
    return !changedDraft(r) && (!r.prikaz?.vrijedi_za || r.prikaz.vrijedi_za===category) && M.uskladjenostPrikaza(r).uskladjeno;
  }
  function paperNarrative(r,body,out,committee) {
    const x = r.prikaz || {};
    if (!clean(x.opsirno)) return;
    if (!ukljuciAnalizu(r)) {
      out.push(committee ? reportNote("Dodatna analiza izostavljena je jer se podaci rada razlikuju od podataka na kojima se temeljila.",true) :
        note(missing("Uskladiti dodatnu analizu s izmijenjenim podacima rada."),true));
      return;
    }
    body(x.opsirno);
  }
  function groupBy(rows,getKey) {
    const map = new Map();
    for (const row of rows) {
      const key = getKey(row);
      if (!map.has(key)) map.set(key,[]);
      map.get(key).push(row);
    }
    return map;
  }
  function proofAnnex(d) {
    const regular = {B1:12,B3:12,B6:11,B7:12,B8:14,B11:11};
    const transitional = {B1:12,B2:12,B3:11,B4:11,B7:11,B8:12,B11:14};
    return d.skupina==="A" ? 10 : d.skupina==="C" ? 14 :
      (d.rezim==="redovni" ? regular : transitional)[d.oznaka] || 13;
  }
  function paperAnnex(r,d) {
    return /croris|prihvat|autorska inačica/i.test(clean(d.naziv)) ? 17 : r.zbornik ? 5 : 6;
  }
  // Kazalo se svaki put izvodi iz sadašnjih, dopuštenih isprava. Brojevi vrijede samo za istu
  // ispravu u završenom svesku. Praznine ne popunjavamo rednim brojem priloga ili datoteke.
  function proofIndex(subject,rezim,meta) {
    const K=knjiga(), records=K.manifest(subject,{rezim});
    const volume=list(meta.knjiga?.manifest || meta.knjiga);
    const rows=records.map((record,i)=>{
      const verified=volume.find(v=>record.sha256 ? v.sha256===record.sha256 : record.prilog && v.prilog===record.prilog);
      const same=verified && (record.sha256 ? verified.sha256===record.sha256 :
        record.prilog && verified.prilog===record.prilog && verified.naziv===record.naziv);
      const range=same && verified.pocetak>0 && Number.isInteger(verified.kraj) ? K.raspon(verified) : "";
      return {...record,range,code:clean(record.id) || "I"+(i+1),anchors:list(record.prilozi).filter(n=>Number.isInteger(n)&&n>=5&&n<=17)};
    });
    const find=(r,tag)=>{
      const linked=new Set(filesOf(r).map(d=>K.nadji(rows,d)).filter(Boolean));
      return rows.filter(row=>linked.has(row) || (tag && list(row.oznake).includes(tag)) || (r.datoteka && row.datoteka===r.datoteka));
    };
    return {rows,find};
  }
  function proofTable(rows) {
    return table([1050,2500,3730,1736],[["Oznaka","Veza s predmetom","Isprava i vrsta","Svezak, str."],
      ...rows.map(r=>[r.code,(list(r.oznake).length?r.oznake:list(r.veze)).join(", "),join([proofName(r),r.uloga,r.range?"":r.stanje]),r.range || "—"])],true,[3]);
  }
  // Ručni navod i mjesto prolaze provjeru pri izradi kazala. Odobrene formulacije
  // ostaju dostupne i kada autor još nije pregledao ispravu u cijelosti.
  function reviewedProofs(rows) {
    const excerpts=rows.filter(r=>r.pregledano===true || clean(r.mjesto) || clean(r.izvadak));
    if (!excerpts.length) return [];
    return [subhead("Mjesta i navodi iz dokaznih isprava"),
      reportNote("Mjesto u izvorniku odnosi se na izvornu ispravu. Stranice u knjizi dokaza odnose se na priloženi svezak. Pregled izvora koji je označio autor nije ocjena povjerenstva."),
      table([1350,1840,4346,1480],[["Isprava","Mjesto u izvorniku","Navod i pregled izvora","Stranice u knjizi dokaza"],
        ...excerpts.map(r=>[r.code,r.mjesto,join([clean(r.izvadak)?"„"+clean(r.izvadak)+"”":"",
          r.pregledano===true?"Izvor pregledao autor.":"Pregled cijelog izvora nije označen."]),r.range])],true,[3])];
  }
  const participation = row => Number.isFinite(row.odaziv) && row.odaziv>=0 && row.odaziv<=100 ? M.broj(row.odaziv)+" %" : "";
  // Polja bibliografskog opisa zastarijevaju pojedinačno, prema ovisnostima u motoru.
  function reference(value, name) {
    const text = clean(value), parts = clean(name).split(/\s+/);
    if (parts.length < 2) return text;
    const surname = parts.slice(1).join(" "), initial = parts[0][0] + ".";
    const author = [name,initial+" "+surname,surname+", "+initial].find(a=>text.includes(a));
    if (!author) return text;
    const start = text.indexOf(author);
    const run = (s, emphasize) => new D.TextRun({font:FONT,size:22,text:s,bold:emphasize,underline:emphasize ? {} : undefined});
    return paragraph([run(text.slice(0,start)),run(author,true),run(text.slice(start+author.length))],
      {spacing:{before:0,after:0,line:245}});
  }
  function paperRows(r, info, who, name, regime, committee, field) {
    const x = r.prikaz || {}, u = M.uskladjenostPrikaza(r);
    const changed = key => changedDraft(r) || M.promijenjeneZa(u.razlike,key).length > 0;
    const reclassified = x.vrijedi_za && x.vrijedi_za !== r.skupina + "|" + (r.skupina === "a1" ? (r.kvartil || "Q4") : "");
    const basis = ["obrazlozenje","dokaz","predmetna_kategorija"];
    function detail(key, fallback) {
      if (r.tekst_rada?.[key]?.potvrda && clean(x[key])) return clean(x[key]);
      if (changed(key) || (basis.includes(key) && (reclassified || changed("obrazlozenje"))))
        return fallback || (committee ? "Podaci su promijenjeni. Potrebna je nova provjera." : missing("Uskladiti s promijenjenim podacima rada."));
      return clean(x[key]) || fallback || (committee ? "Nije navedeno." : missing("Dopuniti prema izvoru."));
    }
    const cat = M.oznakaKategorije(r), check = M.provjereRada(r);
    const addr = paperLink(r);
    let address = file(r.datoteka) || (committee ? "Poveznica nije evidentirana." : missing("Dodati poveznicu ili presliku."));
    if (addr) address = paragraph([
      new D.ExternalHyperlink({link:addr,children:[txt(addr,{size:21,color:"203F61",underline:{}})]})
    ],{spacing:{after:0,line:245}});
    const accepted = r.status_objave === "prihvacen" || info.status_na_presjek === "prihvacen";
    const status = accepted ? join(["Prihvaćeno za objavu", M.hrDatum(r.datum_prihvata),
      r.status_objave === "objavljen" ? "Objavljeno nakon datuma presjeka " + M.hrDatum(r.datum_objave) : ""], " ") :
      (r.status_objave === "u_postupku" ? "U postupku objave" : "");
    const result = info.ulazi && !info.iskljuceno ? number(info.priznato) :
      (info.ulazi_kumulativno && !info.ulazi ? "Samo kumulativno " + number(info.priznato_kumulativno) : "0,00");
    const base = regime.bodovi[M.kategorija(r)], authors = +r.broj_autora;
    const share = authors >= 1 ? M.udioAutora(authors,regime.udio_autora) : null;
    const calculation = share !== null && Number.isFinite(base) ?
      "Vrijednost kategorije " + number(base) + ", broj autora " + authors + ", udio " + M.broj(share * 100) + " %." :
      committee ? "Za izračun nedostaje podatak o broju autora ili vrijednosti kategorije." :
        missing("Provjeriti broj autora i vrijednost kategorije.");
    const attachments = filesOf(r).map(proofName).filter(Boolean);
    const abstract = !changed("opis") && clean(r.sazetak) ? "Sažetak rada. " + clean(r.sazetak) : "";
    return [
      ["Referenca rada", reference(u.referenca || r.naslov,name)],
      ["Poveznica na rad", address],
      ["Naziv časopisa ili publikacije", detail("casopis",r.casopis)],
      ["ISSN ili ISBN (e-ISSN)", detail("issn",x.isbn && !changed("issn") ? x.isbn : "")],
      ["Izdavač", detail("izdavac")],
      ["Broj i godina izdanja", join([detail("broj_godina", M.izdanjeRada(r)),status])],
      ["Stranice (od–do)",detail("stranice",accepted ? "Po objavi rada" : "")],
      ["Jezik",detail("jezik",r.hrvatski ? "Hrvatski" : "")],
      ["Kategorizacija rada",join([join([cat,detail("vrsta_rada"),state(r.stanje)],", "),propisi.opisBaze(regime,r)])],
      ["Broj bodova",join([result,calculation,(info.odbijeno || []).length ? "Prije ograničenja " + number(info.bodovi) : "",
        r.bodovni_limit != null ? "Ograničenje zahtijevanih bodova " + number(r.bodovni_limit) : "", r.bodovni_limit_razlog,
        info.razlog_izvan,info.iskljuceno ? "Rad je izostavljen zbog ograničenja." : "",!info.ulazi ? r.razlog_iskljucenja : ""])],
      ["Obrazloženje kategorizacije rada", detail("obrazlozenje")],
      ["Dokaz o kategorizaciji rada", join([detail("dokaz"),attachments.length ? "Uz rad priloženo za provjeru" : "",...attachments])],
      ["Obrazloženje relevantnosti predmetne kategorije časopisa (Subject Category)",detail("predmetna_kategorija",r.zbornik ? "Zbornik radova" : "")],
      ["Opis rada", detail("opis",abstract)],
      [field && field!=="5.01" ? "Znanstveni doprinos rada polju" : "Znanstveni doprinos rada polju ekonomije", detail("doprinos_polju")],
      ["Doprinos " + who + " izradi rada",detail("doprinos_pristupnika")],
      ["Ispunjavanje zasebno navedenih kriterija",join([
        "Samostalni rad – " + yn(M.jeSamostalni(r)), "Hrvatski standardni jezik – " + yn(r.hrvatski),
        "WoSCC ili Scopus – " + yn(propisi.casopisWS(r)), "Članstvo u uredništvu – " + yn(r.urednik),
        ...check.map(c => committee ? c.tekst : missing(c.tekst)), info.razdoblje_pouzdano === false ? "Provjeriti razdoblje rada." : "",
        ...list(r.pitanja).filter(q=>q && clean(q.tekst)).map(q=>committee ? q.tekst : missing(q.tekst)),
        !committee && list(r.dopune).length ? "Povezane dopune " + list(r.dopune).map(clean).join(", ") : ""
      ])]
    ];
  }

  function identity(pr, c, committee=false) {
    const entered = clean(pr.ime), valid = entered && entered !== "Ime i prezime";
    const name = valid ? join([pr.titula,entered]," ") : committee ? "Ime i prezime nisu evidentirani" : missing("Ime i prezime");
    const who = ["ž","z","f","female","ženski"].includes(clean(pr.spol).toLowerCase()) ? "pristupnice" : "pristupnika";
    const form = (prefix,key) => clean(c[key]) ? prefix + " " + clean(c[key]) : "";
    const request = c.zahtjev || join([c.datumZahtjeva,form("KLASA","klasaZahtjeva"),form("URBROJ","urbrojZahtjeva")]);
    const senate = c.senat || join([c.datumSenata, form("Sjednica","sjednica"),form("Saziv","saziv"),
      form("KLASA","klasaSenata"),form("URBROJ","urbrojSenata")]);
    const dates = c.datumi || join([form("Mišljenje","datumMisljenja"),form("Prihvaćanje mišljenja","datumUsvajanja")]);
    const members = [1,2,3].map(i => join([c["clan"+i] || (committee?"Podaci o članu nisu evidentirani":missing("Ime, zvanje i radno mjesto")), c["ustanova"+i]],", "));
    const roles = ["Predsjednik ili predsjednica","Drugi član ili članica","Treći član ili članica"];
    return {name,who,request,senate,dates,members,roles};
  }
  function dokument(subject, evaluation, rules, meta = {}) {
    const p = evaluation.odabrani, committee=meta?.povjerenstvo===true;
    if (!p || p.oznaka !== subject.postupak.odabrani_put) throw Error("Odaberite otvoreni postupak na zaslonu Izvješće.");
    if (committee) {
      subject=knjiga().zaDijeljenje(subject);
      const obrada=node ? require("./obrada.js") : root.ZVANJE.obrada;
      if (obrada) subject=obrada.pripremi(subject,evaluation,rules,meta);
    }
    const po = subject.postupak, pr = subject.pristupnik;
    const proofs=committee ? proofIndex(subject,p.rezim,meta) : null;
    const absent=(instruction,description)=>committee ? description : missing(instruction);
    const note=committee ? reportNote : internalNote;
    const regime = rules.rezimi[p.rezim], position = rules.razine[p.vrsta === "reizbor" ? po.sadasnje : po.ciljno];
    const c = subject.odbor || {}, items = list(c.stavke).filter(Boolean);
    const expanded = meta?.opsirno === true, analysis = expanded ? c.analize || {} : {};
    const supplements = list(subject.dopune).filter(d=>d&&(!subject.vlastiti||!meta?.otvoreno||d.broj||filesOf(d).length));
    const prosudba=committee && node ? require("./prosudba.js") : root.ZVANJE?.prosudba;
    const draft=(committee || c.nacrt_ocjena)&&po.polje_sifra==="5.01"&&prosudba ?
      prosudba.aggregate(subject,p):{};
    const facts=items.flatMap(s=>filesOf(s)).filter(d=>d.nacrt_vrsta&&clean(d.opis));
    const factsOf=(...types)=>facts.filter(d=>types.includes(d.nacrt_vrsta));
    const numbered = items.slice();
    for (const d of supplements) {
      if (d.broj && !items.some(s=>String(s.id)===String(d.broj)))
        numbered.push({id:String(d.broj),naziv:d.naziv,stanje:d.stanje});
    }
    const ou = subject.opci_uvjeti || {}, teaching = ou.nastava || {}, survey = ou.anketa || {};
    const previous = M.aktivniIzbori(po), earlier = list(subject.raniji_radovi);
    const estimatedTotal = subject.raniji_bodovi?.izracun_iz_popisa === true;
    const after = p.uvjet("bodovi_nakon"), cumulative = p.uvjet("bodovi_kumulativno"), special = p.uvjet("doprinosi");
    const z = p.bodovi.radno, range = p.razdoblje_radova || p.razdoblje;
    const info = r => p.radovi[r.oznaka] || {};
    const counted = r => info(r).ulazi && !info(r).iskljuceno;
    const papers = M.radoviZaVrednovanje(subject).map(r=>tekstRada.zaIzvjesce(r,subject,regime)), scored = papers.filter(counted);
    const imports = papers.filter(pendingImport);
    const recognized = new Map(list(z.po_radu).map(r=>[r.oznaka,r.priznato_tocno ?? r.priznato]));
    const subtotal = rows=>number(rows.reduce((sum,r)=>sum+recognized.get(r.oznaka),0));
    const conditions = group => p.uvjeti.filter(u => u.podrucje === group);
    const {name,who,request,senate,dates,members,roles} = identity(pr,c,committee);
    const out = [], toc = [];
    let seq = 0;
    const write = (...parts) => out.push(...parts);
    const uputnice=U.kazalo(subject), proza=pisaniTekst(uputnice,body,write);
    function heading(level, title, page = false, id, shortTitle) {
      if (level<=2) sameSection.clear();
      const anchor = id || "odjeljak_" + (out.length + 1);
      if (level <= 2 || (committee && level===3 && /^\d+\.\d+\.\d+\./.test(title))) toc.push({anchor, title:shortTitle || title,level});
      write(paragraph([label(anchor,title,committee ? [0,28,26,24,23][level] : 24)],{heading:D.HeadingLevel["HEADING_" + level],
        keepNext:true, keepLines:true,pageBreakBefore:page,spacing:{before:page?0:220,after:120,line:committee?330:295}}));
    }
    function caption(text,rad) {
      const naslov="Tablica " + (++seq) + ". " + text, opt={keepNext:true,spacing:{before:160,after:70,line:260}}, stil={size:22,italics:true};
      write(rad?oznaceniRedak(uputnice,rad,naslov,opt,stil):line(naslov,opt,stil));
    }
    function body(s, fallback, rad) {
      if (!clean(s)) { if (fallback) write(note(committee?fallback:missing(fallback),true)); return; }
      for (const t of clean(s).split(/\r?\n/).filter(Boolean)){
        const opt={alignment:D.AlignmentType.JUSTIFIED};
        write(rad?oznaceniRedak(uputnice,rad,t,opt):line(t,opt));
        rad=null;
      }
    }
    // Poveznica vodi na stvarni prilog izvješća. Iza oznake isprave stoji isključivo
    // potvrđena stranica zasebnog sveska, a broj stranice ovog Worda prikazuje se u kazalu.
    const sameSection=new Set();
    const slotAnnex={1:15,2:15,3:15,4:15,5:16,6:15,7:15,8:7,9:17,10:17,11:8,12:9,13:17,14:15,15:13,16:15};
    function sourceLinks(r,tag,annex,omitRepeated=false) {
      if (!proofs) return;
      const rows=proofs.find(r,tag).filter(row=>(!annex||row.anchors.includes(annex))&&
        (!omitRepeated||!sameSection.has(row.code)));
      if (!rows.length) return;
      const gap=()=>new D.TextRun({text:"  ",size:21});
      const runs=[txt("Dokazi",{size:21,bold:true}),gap()];
      rows.forEach((row,i)=>{
        sameSection.add(row.code);
        if (i) runs.push(gap(),txt("·",{size:21}),gap());
        const refs=annex?[annex]:row.anchors;
        const next=rows[i+1];
        const sameNext=next && (annex || refs.join(",")===next.anchors.join(","));
        runs.push(txt(row.code+(row.range?(i&&rows[i-1].range?", str. ":", svezak str. ")+row.range:""),{size:21}));
        if(!sameNext)refs.forEach(n=>runs.push(gap(),link("prilog_"+n,"Prilog "+n+".")));
      });
      write(paragraph(runs,{spacing:{before:65,after:110,line:260}}));
    }
    function ref(...nums) {
      write(paragraph(nums.map(n => link("prilog_" + n, "Prilog " + n + ".  ")).flatMap((a,i) =>
        i ? [new D.TextRun({text:"     ",size:20}),a] : [a]),{spacing:{before:80,after:80,line:260}}));
    }
    function inline(...ids) {
      numbered.filter(s => ids.includes(String(s.id))).sort((a,b)=>a.id-b.id).forEach(s => {
        const files = filesOf(s).map(proofName).filter(Boolean);
        if (expanded && clean(s.obrazlozenje)) {
          write(subhead(clean(s.naziv) || "Obrazloženje isprave"));
          proza(s.obrazlozenje);
        }
        if (s.stanje === "nije_primjenjivo" && !files.length) return;
        if (committee) {
          // Pojedine stavke služe i za skupni unos. Primjerice, 16 može sadržavati
          // životopis, radove i projektne isprave. Puni popis ostaje u kazalu.
          if (files.length) sourceLinks(s,null,slotAnnex[s.id],true);
          const warning=provjeraDatuma(s,subject);
          if (warning) write(note(warning,true));
          return;
        }
        write(note("Dopuna " + clean(s.id) + ". " + clean(s.naziv) + " (" + state(s.stanje) + ")",
          s.stanje === "otvoreno" || s.stanje === "za_potvrdu"));
        if (expanded && String(s.id)==="16" && files.length>4) {
          write(paragraph([txt("Priložene datoteke ("+files.length+") · ",{size:21,italics:true}),
            link("prilog_15","Cjelovit popis u prilogu 15.")],{spacing:{before:100,after:100,line:260}}));
        } else if (files.length) write(note(files.join(" / ")));
      });
    }
    function criteria(arr,title) {
      if (!arr.length) return;
      caption(title);
      write(table([2390,1520,2120,1420,1566], [
        ["Kriterij","Potrebno","Ostvareno","Stanje","Izvor"],
        ...arr.map(u => [u.naziv,u.potrebno,join([u.ostvareno,!committee && u.dopuna ? "["+u.dopuna+"]" : ""]," "),
          u.neocijenjeno ? "nije ocijenjeno" : state(u.stanje),u.izvor])
      ],true));
    }
    // Radni i dokumentirani rezultati dolaze iz istog izračuna. Ovdje se samo pojašnjava njihova veza.
    function evaluateCriteria(rows,records = {}) {
      if (!expanded) return;
      for (const u of rows) {
        const key = ({dodatni:"dodatni_uvjeti",nastupno:"nastupno_predavanje"})[u.kljuc] || u.kljuc;
        const record = records[key] || {}, evidence = filesOf(record).map(proofName).filter(Boolean);
        write(subhead(u.naziv));
        if (u.neocijenjeno) write(note("Kriterij je potrebno zasebno ocijeniti.",true));
        const parts = [u.izvor,u.potrebno ? "Traži se " + u.potrebno : "",
          u.ostvareno ? "Zabilježeno u predmetu " + u.ostvareno : "Podatak o ostvarenju nije unesen",
          Number.isFinite(u.dokumentirano_broj) ? "Dokumentirano " + M.broj(u.dokumentirano_broj) : "",
          "Stanje kriterija – " + state(u.stanje)];
        body(parts.filter(Boolean).map(s=>clean(s).replace(/\.?$/,".")).join(" "));
        if (u.prijenos) {
          const x = u.prijenos;
          const allocation = GROUPS.map(g=>[g,number(x.potrebno[g]),number(x.raspodjela[g]),
            number(x.manjak[g]),join(x.prijenosi.filter(t=>g===t.iz || g===t.u)
              .map(t=>t.iz+" → "+t.u+" ("+number(t.bodovi)+")"))]);
          write(table([1220,1520,1910,1530,2836],[["Skupina","Prag","Raspodjela","Manjak","Prijenos"],...allocation,
            ["Ukupno",number(x.potrebno_ukupno),number(x.ostvareno_ukupno),number(x.manjak_ukupno),""]],true,[1,2,3]));
          body(x.ispunjeno ? "Radna raspodjela doseže ukupni prag i propisane iznose po skupinama." :
            "Radna raspodjela još ne doseže sve tražene iznose. Manjak po skupinama prikazan je odvojeno od ukupnog manjka.");
        }
        body(u.napomena);
        if (clean(record.napomena) !== clean(u.napomena)) body(record.napomena);
        body(record.obrazlozenje);
        if (committee) { sourceLinks(record,null,null,true); continue; }
        if (evidence.length) write(note("Povezane isprave – "+evidence.join(", ")));
        const pending = supplements.filter(d=>d.oznaka && d.oznaka === u.dopuna);
        for (const d of pending) write(note(join([d.oznaka,d.naziv,state(d.stanje)]," · "),d.stanje==="otvoreno"));
      }
    }
    function paperAssessment(r) {
      const v = info(r);
      const accepted = v.status_na_presjek === "prihvacen";
      const dates = [["Predaja",r.datum_predaje],["Prihvat",r.datum_prihvata],["Objava",r.datum_objave]]
        .filter(([,date])=>M.jeDatum(date)).map(([label,date])=>label + " " + M.hrDatum(date));
      const period = M.razdobljeRada(r,po,p.oznaka,p.presjek);
      if (!dates.length && period.temelj==="godina") dates.push("Godina objave " + clean(r.godina) + ".");
      const reason = {godina:"godina",datum:"datum",donja_granica:"najraniji mogući datum objave",
        bez_izbora:"cjelokupno razdoblje",zapis:"upisano razdoblje"}[period.temelj];
      const reduction = Number.isFinite(v.bodovi) && Number.isFinite(v.priznato) && v.bodovi>v.priznato ?
        "Umanjenje zbog ograničenja iznosi " + number(v.bodovi-v.priznato) + "." : "";
      const raw = r.broj_autora > 0 ? regime.bodovi[v.kategorija]*M.udioAutora(r.broj_autora,regime.udio_autora) : null;
      const basis = [["Status na datum presjeka",accepted ? "Prihvaćeno za objavu" :
          v.status_na_presjek==="objavljen" ? "Objavljeno" : clean(v.status_na_presjek)],
        ["Vremenska osnova",join([...dates,reason ? "Osnova razvrstavanja – "+reason : "",v.razdoblje_napomena])],
        ["Autorstvo",join(["Glavni autor – "+yn(r.glavni_autor),"Potvrđeno autorstvo – "+yn(r.autorstvo_dokumentirano),
          "Recenzirani rad – "+(r.recenziran==null?"za provjeru":yn(r.recenziran))])],
        ["Izračun",join([Number.isFinite(raw) ? "Nakon udjela autora " + number(raw) : "",
          r.bodovni_limit!=null ? "Nakon pojedinačnog ograničenja " + number(v.bodovi) : "",reduction,
          "Priznato u razdoblju " + number(v.priznato)])]];
      if (!range.do) basis[0][0] = "Evidentirani status";
      write(subhead("Provjera razdoblja i bodovanja rada " + r.oznaka),table(COLS,basis));
      paperNarrative(r,body,out,committee);
      if (!committee) {
        const links = new Set(filesOf(r).map(d=>paperAnnex(r,d)));
        if (r.datoteka) links.add(17);
        if (links.size) ref(...links);
      }
    }
    const center = (s, before, size, bold = false) => write(line(s,
      {alignment:D.AlignmentType.CENTER,spacing:{before,after:140,line:365}},{size,bold}));
    const last = lastElection(po,previous);
    const priorSummary = join([...previous.map(a=>join([M.hrDatum(a.datum), a.klasa ? "KLASA " + clean(a.klasa) : "",
      a.urbroj ? "URBROJ " + clean(a.urbroj) : "",a.klasa || a.urbroj ? "" : a.opis]," ")),last]);
    const procedure = p.vrsta === "reizbor" ? "REIZBOR NA" : "IZBOR NA";
    center(clean(pr.ustanova).toUpperCase() || absent("Ustanova","Ustanova nije evidentirana"), 700, 28);
    center("IZVJEŠĆE", 2350, 28);
    center("STRUČNOG POVJERENSTVA ZA " + procedure + " " + clean(po.vrsta_mjesta).toUpperCase()
      + " RADNO MJESTO " + clean(position.naziv_genitiv).toUpperCase(), 0, 28);
    center(name, 1250, 26, true);
    center(committee ? "Nacrt za razmatranje stručnog povjerenstva" : "Radna inačica za provjeru prije potpisivanja", 820, 24);
    center(join([pr.mjesto,c.mjesec || c.datumMisljenja || absent("Datum mišljenja","datum mišljenja nije utvrđen")],", "), 1800,24);
    write(line("Naslovna stranica predmeta",{pageBreakBefore:true,keepNext:true,alignment:D.AlignmentType.CENTER},{bold:true}));
    write(table(COLS,[
      ["Ime i prezime",name],["Ustanova",join([pr.ustanova,pr.jedinica],", ")],
      ["Znanstveno područje i polje",join([pr.podrucje,pr.polje],", ")],
      ["Postupak",join([p.naziv,p.izvor])],["Radno mjesto",position.naziv],
      ["Kriteriji",join([regime.naziv,regime.izvor])],["Zahtjev",request || absent("Dopuniti prema zahtjevu.","Zahtjev nije evidentiran.")],
      ["Odluka Senata",senate || absent("Dopuniti prema odluci.","Odluka nije evidentirana.")],
      ["Datum pokretanja za obračun",M.hrDatum(po.datum_pokretanja) || absent("Unijeti u podatke o postupku.","Datum pokretanja nije evidentiran.")],
      ["Stručno povjerenstvo",members.map((m,i)=>(i+1)+". "+m).join("\n")],
      ["Mišljenje i prihvaćanje",dates || absent("Upisati datume.","Datumi nisu utvrđeni.")],
      ["Prethodni izbori",priorSummary || (po.sadasnje==="nema" ? "Nema evidentiranih prethodnih izbora." :
        absent("Provjeriti datum posljednjeg izbora na radno mjesto.","Datum posljednjeg izbora nije potvrđen."))],
      ["Početak rada",c.pocetakRada || absent("Potvrditi prema ispravi o zaposlenju.","Početak rada nije potvrđen.")],
      ...zaposlenje.opis(subject),
      ...(committee ? (M.jeDatum(subject.stanje_na_dan)?[["Stanje podataka",M.hrDatum(subject.stanje_na_dan)]]:[]) :
        [["Podaci o predmetu",join([M.hrDatum(subject.stanje_na_dan),subject.revizija != null ? "Revizija "+subject.revizija : "",
          meta && meta.izmjena ? "Broj izmjena u aplikaciji "+meta.izmjena : "",M.gradnja(rules).tekst])]])
    ]));
    const status = M.stoNedostaje(p);
    write(note("Pregled uvjeta prema podacima u predmetu. Dokumentirano " + status.dokumentirano +
      " od " + status.ukupno + ", za potvrdu " + status.za_potvrdu.length +
      ", otvoreno " + status.otvoreno.length + ". Konačnu ocjenu daje povjerenstvo."));
    if (imports.length) write(note("Nacrti iz "+izvoriUvoza(imports)+" čekaju provjeru (" + imports.length +
      "). Navedeni su u prilogu 3 i ne ulaze u zbroj bodova.",true));
    const contentsIndex = out.length;
    heading(1,"DOKUMENTACIJA VEZANA UZ POKRETANJE POSTUPKA",true,"dokumenti");
    heading(2,p.vrsta === "natjecaj" ? "Javni natječaj i prijava" : "Zahtjev");
    body(request,committee?"U predmetu nisu evidentirani datum i službene oznake zahtjeva.":"Priložiti evidentirani zahtjev s datumom i oznakama.");
    inline("1");
    heading(2,"Odluka o pokretanju postupka i imenovanju stručnog povjerenstva");
    body(senate,committee?"U predmetu nema podataka o datumu i službenim oznakama odluke.":"Priložiti odluku s datumom, oznakama i sastavom povjerenstva.");
    inline("2");
    if (!committee) list(evaluation.rokovi.upozorenja).forEach(s=>write(note(s,true)));
    heading(1,"MIŠLJENJE STRUČNOG POVJERENSTVA",true,"misljenje");
    body(join([pr.ustanova,pr.jedinica,name]));
    body(join([p.naziv,p.izvor,regime.naziv],"\n"));
    write(table(COLS,members.map((m,i)=>[roles[i],m])));
    body(dates,committee?"Datumi donošenja i prihvaćanja mišljenja nisu evidentirani.":"Upisati datum mišljenja i datum njegova prihvaćanja.");
    inline("3");
    if (!p.provjereno) write(note("Za ovaj postupak treba provjeriti primjenjivost pravila i sve izračune.",true));
    if (p.tumacenje) body(p.tumacenje);
    heading(1,(committee ? "1. " : "I. ")+"ŽIVOTOPIS " + who.toUpperCase(),true,"zivotopis");
    proza(c.zivotopis,committee?"Životopis nije evidentiran.":"Unijeti životopis prema priloženim podacima.",join(factsOf("doktorat","izbor","mjesto").map(d=>d.opis)));
    if(!c.zivotopis && facts.length)write(note("Životopis se temelji na radnom izvatku iz isprava. Podaci o zaposlenju, obrazovanju i stručnom djelovanju traže potvrdu.",true));
    inline("4","16");
    heading(1,"2. ANALIZA I OCJENA ZNANSTVENE DJELATNOSTI",true,"znanost");
    heading(2,"2.1. Prethodni izbori u zvanja");
    if (!previous.length && factsOf("izbor","mjesto").length)
      body("U ispravama su pronađene odluke. Datume treba potvrditi za obračun razdoblja na Početku i u Radovima.");
    else if (!previous.length && !last)
      body(po.sadasnje==="nema" ? "Nema evidentiranih prethodnih izbora." : "", committee?"Datum posljednjeg izbora nije potvrđen.":"Provjeriti datum posljednjeg izbora na radno mjesto.");
    if (committee && previous.length) {
      caption("Prethodni izbori prema evidentiranim odlukama");
      write(table([1740,4076,3200],[["Datum","Izbor i ustanova","Oznake odluke"],...previous.map(a=>[M.hrDatum(a.datum),a.opis,
        join([a.klasa?"KLASA "+clean(a.klasa):"",a.urbroj?"URBROJ "+clean(a.urbroj):""])])],true));
      for (const a of previous) sourceLinks(a);
    } else previous.forEach(a=>body(join([M.hrDatum(a.datum),a.opis]," ")));
    if (last) body(last);
    ref(15);
    heading(2,"2.2. Doktorski rad",false,"doktorat");
    proza(c.doktorat,committee?"Podaci o doktorskom radu nisu evidentirani.":"Unijeti podatke o doktorskom radu.",ou.doktorat?.vrijednost || factsOf("doktorat")[0]?.opis);
    body(c.obrana);
    if (ou.doktorat && !p.uvjet("doktorat")) sourceLinks(ou.doktorat);
    inline("5");
    ref(16);
    heading(2,"2.3. Prethodna vrednovanja i razdoblje obračuna");
    if (!range.od && po.sadasnje!=="nema")
      write(note("Nedostaje datum prethodnog izbora. Radni zbroj obuhvaća odabrane radove iz cijele evidencije i ne utvrđuje uvjet napredovanja.",true));
    body(join([range.od ? "Početak razdoblja za znanstvene radove " + M.hrDatum(range.od) : "Za radove se razmatra cijelo razdoblje.",
      p.razdoblje.od ? "Početak razdoblja za ostale kriterije " + M.hrDatum(p.razdoblje.od) : "",
      M.hrDatum(range.do) ? "Datum presjeka " + M.hrDatum(range.do) : "Datum pokretanja postupka još nije upisan u obračun."]," "));
    if (cumulative && cumulative.raniji_primjenjuju_se !== false) {
      const prev = cumulative.raniji_uneseno || {};
      body((estimatedTotal ? "Radna procjena ranijih bodova prema popisu radova" : "Raniji bodovi") +
        " (" + state((subject.raniji_bodovi || {}).stanje) + ") " +
        GROUPS.map(g=>g+" "+number(prev[g])).join(", ") + ".");
      if (earlier.length && GROUPS.some(g=>prev[g]==null))
        write(note("Popis iz priloga 4 sam po sebi ne prenosi bodove. Za karijerni zbroj treba provjeriti i unijeti iznose za sve tri skupine.",true));
      body((subject.raniji_bodovi || {}).napomena);
    } else body("Raniji bodovi ne pribrajaju se u ovom obračunu.");
    if (expanded && cumulative && cumulative.sastav) {
      const data = cumulative.sastav;
      caption("Sastav kumulativnog zbroja prema izvoru bodova");
      write(table([3400,1580,4036],[["Izvor","Bodovi","Osnova"],
        [estimatedTotal ? "Radna procjena ranijih bodova" : "Prethodna vrednovanja",number(data.raniji),state(subject.raniji_bodovi?.stanje)],
        ["Stariji radovi u evidenciji",number(data.stariji_radovi),
          papers.filter(r=>info(r).ulazi_kumulativno && !info(r).ulazi).map(r=>r.oznaka).join(", ")],
        ["Radovi u razdoblju",number(data.nakon_izbora),scored.map(r=>r.oznaka).join(", ")],
        ["Kumulativno",number(cumulative.ostvareno_broj),state(cumulative.stanje)]],true,[1]));
      if (cumulative.raniji_primjenjuju_se!==false && subject.raniji_bodovi?.stanje!=="dokumentirano")
        write(note("Dio zbroja iz prethodnih vrednovanja treba provjeriti prema usvojenim ispravama.",true));
    }
    inline("6","7");
    if (subject.raniji_bodovi) sourceLinks(subject.raniji_bodovi);
    ref(4);
    heading(2,"2.4. Analiza objavljenih znanstvenih radova relevantnih za izbor",true,"radovi");
    body("Bodovanje radova temelji se na odredbama " + join([regime.bodovi_izvor,regime.udio_autora_izvor]," i "));
    if(papers.some(r=>r.procjena)){
      write(note("Radna procjena na temelju priloženih izvora. Prijedlozi bodovanja i opisi radova zahtijevaju stručnu provjeru. Navodi iz sažetaka preneseni su na jeziku izvora i mogu sadržavati pogreške prijepisa.",true));
      const stale=papers.filter(r=>r.procjena&&(changedDraft(r)||r.procjena.put!==po.odabrani_put));
      if(stale.length)write(note("Podaci ili put izmijenjeni su nakon obrade. Ponovno provjeriti razvrstavanje i obrazloženja za "+stale.map(r=>r.oznaka).join(", ")+".",true));
    }
    for(const d of factsOf("prihvat"))body(d.opis);
    inline("9","10");
    ref(3,5,6,17);
    GROUPS.forEach((g,i) => {
      const group = scored.filter(r=>r.skupina===g);
      heading(3,"2.4."+(i+1)+". Znanstveni radovi "+["prve","druge","treće"][i]+" skupine ("+g+")");
      write(line("Broj radova u obračunu za ovo razdoblje iznosi " + group.length + ". Zbroj bodova iznosi " + number(z[g]) + ".",{keepNext:!!group.length}));
      const sections = expanded ? groupBy(group,paperType) : new Map([["",group]]);
      let section = 0;
      for (const [type,rows] of sections) {
        if (type) {
          heading(4,"2.4."+(i+1)+"."+(++section)+". "+type);
          write(line("Oznake radova u ovoj podskupini – " + rows.map(r=>r.oznaka).join(", ") +
            ". Priznato bodova " + subtotal(rows) + ".",{keepNext:true}));
        }
        for (const r of rows) {
        caption(join([r.oznaka, r.naslov || r.kratki_naslov],"   "),r);
        write(table(COLS,paperRows(r,info(r),who,pr.ime,regime,committee,po.polje_sifra),false,[],expanded));
        const x = r.prikaz || {};
        if (x.napomene && M.uskladjenostPrikaza(r).uskladjeno &&
          (!x.vrijedi_za || x.vrijedi_za === r.skupina + "|" + (r.skupina==="a1" ? r.kvartil || "Q4" : "")))
          write(note(x.napomene));
        if (expanded) paperAssessment(r);
        sourceLinks(r,r.oznaka);
        }
      }
    });
    heading(3,"2.4.4. Ostali uvjeti i radovi izvan zbroja");
    const excluded = papers.filter(r=>!counted(r));
    if (!papers.length) write(note(absent("Unijeti znanstvene radove i pripadajuće dokaze.","U predmetu nema evidentiranih znanstvenih radova za ovo razdoblje."),true));
    else if (!excluded.length) body("Svi upisani radovi iz ovog razdoblja ušli su u obračun.");
    excluded.forEach(r => {
      const u = info(r);
      body(join([r.oznaka, clean(r.naslov).replace(/\.?$/, "."),r.skupina ? "("+M.oznakaKategorije(r)+")" : "", u.ulazi_kumulativno && !u.ulazi ? "Samo kumulativno " + number(u.priznato_kumulativno) :
        outsideReason(r,u),
        ...list(r.pitanja).filter(Boolean).map(q=>q.tekst)]," "),null,r);
      if (!(expanded && r.procjena && r.prikaz?.opis && !changedDraft(r))) {
        for(const k of tekstRada.kljucevi){
          if(r.tekst_rada?.[k]?.potvrda && clean(r.prikaz?.[k])) {
            caption(tekstRada.polja[k]);
            body(r.prikaz[k]);
          }
        }
      }
      if (expanded && r.procjena && r.prikaz?.opis && !changedDraft(r)){
        const x=r.prikaz,period=M.razdobljeRada(r,po,p.oznaka,p.presjek);
        caption("Pregled izvora i radna ocjena · "+r.oznaka);
        write(table(COLS,[
          ["Bibliografski zapis",M.uskladjenostPrikaza(r).referenca||r.naslov],
          ["Publikacija i vrsta rada",join([r.casopis,x.vrsta_rada,x.issn?"ISSN "+x.issn:"",paperLink(r)])],
          ["Osnova provjere",x.dokaz],
          ["Razdoblje i status",join([r.status_objave==="prihvacen"?"Prihvaćeno za objavu":r.status_objave==="objavljen"?"Objavljeno prema ispisu":"Provjeriti objavu",
            r.godina,period.napomena,r.datum_prihvata?"Datum prihvata "+M.hrDatum(r.datum_prihvata):""])],
          ["Obrazloženje bodovanja",join([x.obrazlozenje,outsideReason(r,u),u.ulazi_kumulativno?"Kumulativno "+number(u.priznato_kumulativno):""])],
          ["Opis rada",x.opis],
          ["Ocjena doprinosa polju",x.doprinos_polju],
          ["Pojedinačni doprinos",x.doprinos_pristupnika],
          ["Povezane isprave",join(filesOf(r).map(proofName))||"Provjeriti prema priloženoj bibliografiji."]
        ],false,[],true));
        paperNarrative(r,body,out,committee);
      }else if (expanded) {
        const refText = M.uskladjenostPrikaza(r);
        const reason = outsideReason(r,u);
        write(table(COLS,[["Bibliografski zapis",refText.referenca || r.naslov],
          ...(!changedDraft(r)&&r.prikaz?.dokaz ? [["Autori",list(r.autori).join(", ")],["Vrsta i izvor",join([r.prikaz.vrsta_rada,r.prikaz.dokaz,paperLink(r)])]] : []),
          ["Uvrštenje",join([u.ulazi_kumulativno && !u.ulazi ? "Samo u kumulativnom obračunu" : "Izvan zbroja",
            reason,u.izvor_neprihvatljivosti,u.razdoblje_napomena])],
          ["Povezane isprave",join(filesOf(r).map(proofName))]]));
        paperNarrative(r,body,out,committee);
      }
      sourceLinks(r,r.oznaka);
    });
    heading(2,"2.5. Ukupna ocjena znanstvene djelatnosti",true,"bodovanje");
    body("Broj radova u obračunu za promatrano razdoblje iznosi " + scored.length + ". Radni zbroj iznosi " +
      number(z.ukupno) + (cumulative ? ", a kumulativni zbroj " + (cumulative.ostvareno_broj == null ?
        "čeka potvrdu prethodnih vrednovanja" : "iznosi " + number(cumulative.ostvareno_broj)) : "") + ".");
    // Raspodjela već priznatih bodova oko kasnijeg datuma, bez ponavljanja obračuna ili prijenosa.
    const later = p.razdoblje.od;
    if (scored.length && M.jeDatum(range.od) && M.jeDatum(later) && range.od < later) {
      const byPeriod = {prije:[],nakon:[],nejasno:[]};
      const boundary = {...po,datum_znanstvenog_izbora:null,datum_pokretanja:null};
      const points = new Map(z.po_radu.map(r=>[r.oznaka,r.priznato_tocno ?? r.priznato]));
      for (const r of scored) {
        const record = info(r).status_na_presjek === "prihvacen" ? {...r,datum_objave:null} : r;
        const period = M.razdobljeRada(record,boundary,undefined,p.presjek);
        byPeriod[period.pouzdano ? period.razdoblje : "nejasno"].push(r);
      }
      const part = (title,rows)=>[title,rows.length,rows.map(r=>r.oznaka).join(", "),
        number(rows.reduce((sum,r)=>sum+points.get(r.oznaka),0))];
      const split = [["Razdoblje","Radovi","Oznake","Bodovi"],
        part("Nakon izbora u zvanje " + M.hrDatum(range.od) + " do izbora na radno mjesto " + M.hrDatum(later),byPeriod.prije),
        part("Nakon izbora na radno mjesto " + M.hrDatum(later),byPeriod.nakon)];
      if (byPeriod.nejasno.length) split.push(part("Provjeriti datum objave ili prihvata",byPeriod.nejasno));
      caption("Raspodjela radnog zbroja prema datumima izbora");
      write(table([3816,1080,2820,1300],[...split,["Ukupno",scored.length,"",number(z.ukupno)]],true,[1,3]));
      write(note("Svaki rad prikazan je jednom s bodovima iz istog obračuna. Podjela ne mijenja bodove ni stanje provjere pojedinog rada."));
    }
    const allocation = (title,vals,total) => [title,...GROUPS.map(g=>number(vals[g])),number(total)];
    if (committee && papers.length) {
      caption("Zastupljenost radova po skupinama i način uvrštenja");
      const onlyEarlier=r=>!counted(r)&&info(r).ulazi_kumulativno;
      const tabulate=(name,rows)=>[name,rows.length,rows.filter(counted).length,rows.filter(onlyEarlier).length,
        rows.filter(r=>!counted(r)&&!onlyEarlier(r)).length,subtotal(rows.filter(counted))];
      const other=papers.filter(r=>!GROUPS.includes(r.skupina));
      write(table([1516,1410,1590,1650,1450,1400],[["Skupina","Zapisi","U razdoblju","Samo kumulativno","Izvan zbroja","Bodovi u razdoblju"],
        ...GROUPS.map(g=>tabulate(g,papers.filter(r=>r.skupina===g))),
        ...(other.length?[tabulate("Ostalo",other)]:[]),tabulate("Ukupno",papers)],true,[1,2,3,4,5]));
      write(note("Broj zapisa obuhvaća i radove izvan obračuna. Bodovi u zadnjem stupcu uključuju udjele autora i primjenjiva ograničenja prije prijenosa među skupinama."));
    }
    const scoring = [["Obračun","a1","a2","a3","Ukupno"],
      allocation("Uz potvrđeno razvrstavanje i razdoblje",p.bodovi.dokumentirano,p.bodovi.dokumentirano.ukupno),
      allocation("Radni zbroj u razdoblju",z,z.ukupno)];
    for (const u of [after,cumulative]) {
      if (!u || !u.prijenos) continue;
      const title = u === after ? "Razdoblje" : "Kumulativno";
      scoring.push(allocation(title + " nakon prijenosa",u.prijenos.raspodjela,u.ostvareno_broj));
      scoring.push(allocation(title + " – prag",u.prijenos.potrebno,u.potrebno_broj));
    }
    caption("Raspodjela bodova i pragovi prema odabranim kriterijima");
    write(table([3816,1300,1300,1300,1300],scoring,true,[1,2,3,4]));
    for (const u of [after,cumulative]) {
      if (!u || !u.prijenos || !u.prijenos.prijenosi.length) continue;
      write(note((u === after ? "Prijenos u razdoblju " : "Kumulativni prijenos ") +
        u.prijenos.prijenosi.map(t=>number(t.bodovi)+" iz "+t.iz+" u "+t.u).join(", ")+". "+clean(regime.prijenos_viska_izvor)));
    }
    for (const g of list(z.ogranicenja)) body(join([g.casopis, list(g.radovi).join(", "),
      "Umanjenje " + number(g.odbijeno),g.izvor],". "));
    if (z.odabir) body(join([z.odabir.razlog,z.odabir.napomena]," "));
    if(expanded&&papers.some(r=>r.procjena?.procijenjeno)){
      caption("Od isprave do prijedloga bodovanja");
      write(table([900,2640,2800,1600,1076],[["Rad","Izvor razvrstavanja","Način provjere","Skupina","Bodovi u razdoblju"],
        ...papers.filter(r=>r.procjena?.procijenjeno).map(r=>{
          const v=info(r);
          return [r.oznaka,r.procjena.potvrda||"Provjeriti dokument",
            r.procjena.put!==po.odabrani_put||changedDraft(r)?"Ponoviti provjeru":clean(r.prikaz?.obrazlozenje).split(" · NN ")[0].slice(0,200),
            M.oznakaKategorije(r),counted(r)?number(v.priznato):"—"];
        })],true,[4]));
      write(note("Iznosi su iz istog radnog obračuna kao u točki 2.4. Prikaz po izvorima ne povećava zbroj. Donja procjena označava najnižu težinu skupine dok se ne provjeri mjerodavni kvartil."));
    }
    criteria(conditions("radovi"),"Znanstveni kriteriji");
    evaluateCriteria(conditions("radovi"));
    if (expanded && list(p.tumacenja).length) {
      write(subhead("Tumačenja primijenjena pri provjeri"));
      for (const row of p.tumacenja) body(join([row.naziv,row.izvor,row.tekst]," · "));
    }
    ref(1,2);
    heading(3,"2.5.1. Citiranost i ostali pokazatelji",false,"citati");
    const citations = list(subject.citiranost);
    if (citations.length) {
      caption("Citiranost prema bazama");
      write(table([3816,3500,1700],[["Izvor","Citati","h-indeks"],
        ...citations.map(row=>[row.baza,row.citati,row.h_indeks])],true,[2]));
      for (const row of citations) sourceLinks(row,null,7,true);
    }
    proza(c.citati,citations.length ? "" : committee?"Nisu evidentirani bibliometrijski pokazatelji i datum potvrde.":"Dodati bibliometrijske pokazatelje i datum potvrde.");
    inline("8");
    ref(7);
    function summary(arr) {
      for (const s of ["dokumentirano","za_potvrdu","otvoreno"]) {
        const labels = arr.filter(u=>u.stanje===s && !u.neocijenjeno).map(u=>u.naziv);
        if (!labels.length) continue;
        body(({dokumentirano:"Dokumenti potkrepljuju sljedeće kriterije",za_potvrdu:"Potvrdu još traže sljedeći kriteriji",
          otvoreno:"Otvoreni su sljedeći kriteriji"})[s]+" – "+labels.join(", ")+".");
      }
    }
    heading(2,"2.6. Mišljenje i zaključak",false,"misljenje2");
    summary(conditions("radovi"));
    proza(analysis.znanost);
    proza(c.misljenje2,"Povjerenstvo unosi obrazloženu ocjenu znanstvene djelatnosti.",draft.misljenje2);
    heading(1,"3. ANALIZA I OCJENA NASTAVNOG I ZNANSTVENO-STRUČNOG DOPRINOSA TE DOPRINOSA DRUŠTVENOJ MISIJI",true,
      "nastava","3. Analiza i ocjena doprinosa");
    heading(2,"3.1. Opći kriteriji");
    heading(3,"3.1.1. Izvođenje nastave na visokim učilištima",false,"izvedbe");
    const hours = list(teaching.redovi);
    const totals = list(teaching.zbrojevi);
    const calculation = N.izracun(subject);
    if (!expanded || !p.uvjet("nastava")) body(teaching.napomena);
    if (hours.length) {
      const sum = key => !calculation.doubles.length && hours.every(h=>Number.isFinite(h[key])) ? M.broj(hours.reduce((t,h)=>t+h[key],0)) : "—";
      caption("Nastavno opterećenje prema ispravi");
      write(table([2060,4256,1350,1350],[["Ustanova i godina","Kolegij i studij","Norma-sati","Radni sati"],
        ...hours.map(h=>[join([h.ustanova,h.godina]),join([h.kolegij,h.studij]),...["norma_sati","radni_sati"].map(k=>Number.isFinite(h[k])?M.broj(h[k]):h[k])]),
        [totals.length?"Ukupno po kolegijima":"Ukupno","",sum("norma_sati"),sum("radni_sati")]],true,[2,3]));
      if (expanded) {
        // Jedan sporni kolegij zadržava ukupni prijenos, a ne i zbrojeve drugih godina.
        // U istu skupinu idu i zapisi oblika 2024./25. i 2024./2025.
        const periodKey=h=>M.normNaziv(h.ustanova)+"|"+clean(h.godina).replace(/^(\d{4})\.?\s*\/\s*(?:\d{2})?(\d{2})\.?$/,"$1/$2");
        const academic = groupBy(hours,periodKey);
        const blocked=new Set(calculation.doubles.map(periodKey));
        const sources=new Set(calculation.doubles.map(h=>h.izvor_sati?.sha256).filter(Boolean));
        for (const h of hours) if (sources.has(h.izvor_sati?.sha256) && calculation.doubles.some(d=>totals.includes(d)&&d.izvor_sati?.sha256===h.izvor_sati?.sha256)) blocked.add(periodKey(h));
        // Stari predmeti mogu sadržavati djelitelj za prikaz po godinama.
        // Prijenos u uvjet i dalje traži zasebnu provjeru.
        const basis=Number.isFinite(teaching.radni_sati_po_normi)&&teaching.radni_sati_po_normi>0?teaching.radni_sati_po_normi:null;
        if (academic.size < hours.length || basis || committee) {
          caption("Nastava po ustanovi i akademskoj godini");
          const years = Array.from(academic,([period,records])=>{
            const total = key=>!blocked.has(period) && records.every(r=>Number.isFinite(r[key])) ? records.reduce((t,r)=>t+r[key],0) : null;
            const work = total("radni_sati");
            return [join([records[0].ustanova,records[0].godina,blocked.has(period)?"Moguće preklapanje":""]),records.length,number(total("norma_sati")),number(work),
              work!==null && basis ? number(work/basis) : "—"];
          });
          write(table([3040,1110,1666,1550,1650],[["Ustanova i godina","Zapisi","Norma-sati","Radni sati","Godišnje norme"],...years],true,[1,2,3,4]));
          if (blocked.size) write(note("Zbroj je izostavljen za skupine s mogućim preklapanjem. Ostali međuzbrojevi ne potvrđuju ukupnu nastavnu normu.",true));
          if (basis && !calculation.factor) write(note("Godišnji prikaz koristi ranije upisanih "+M.broj(basis)+" sati po normi. Provjerite osnovu prije prijenosa."));
          if (years.some(row=>row[4]==="—")) write(note("Norma se prikazuje samo uz potpune podatke o radnim satima i iznosu jedne norme."));
        }
      }
    }
    if ((hours.length || totals.length) && (teaching.normi_kumulativno!=null || teaching.normi_nakon_izbora!=null))
      body("Upisane godišnje norme · kumulativno " + number(teaching.normi_kumulativno) +
        " · nakon izbora " + number(teaching.normi_nakon_izbora) + ".");
    for (const line of N.izvjesce(subject,p.rezim==="redovni")) write(note(line));
    proza(c.nastava, !p.uvjet("nastava") || hours.length || totals.length || teaching.napomena ? "" : committee?"Podaci o izvedenoj nastavi nisu evidentirani.":"Dodati podatke o izvedenoj nastavi.");
    if (clean(analysis.nastava)) {
      write(subhead("Dodatni podaci o nastavi"));
      proza(analysis.nastava);
      write(note("Za broj normi u obračunu mjerodavan je zasebni unos uz kriterij nastave. Opis aktivnosti ne pribraja sate."));
    }
    inline("11");
    ref(8);
    heading(3,"3.1.2. Rezultati studentskog vrednovanja nastave",false,"ankete");
    const grades = list(survey.redovi);
    if (!expanded || !p.uvjet("anketa")) body(survey.napomena || survey.vrijednost);
    if (grades.length) {
      caption("Rezultati po semestru, kolegiju i obliku nastave");
      write(table([1790,2460,1570,960,1110,1126],[["Ustanova i semestar","Kolegij","Oblik i studij","Ocjena","Odgovori","Odaziv"],
        ...grades.map(h=>[join([h.ustanova,h.semestar]),h.kolegij,join([h.oblik,h.studij]),number(h.ocjena),h.odgovora,participation(h)])],true,[3,4,5]));
      if (expanded) {
        const replies=grades.filter(g=>participation(g)).map(g=>g.odaziv);
        if (replies.length) body("Odaziv je iskazan za "+replies.length+" od "+grades.length+" izvedbi. "+
          (replies.length===1?"Zabilježen je odaziv od "+M.broj(replies[0])+" %.":"Raspon odaziva iznosi od "+M.broj(Math.min(...replies))+" % do "+M.broj(Math.max(...replies))+" %.")+
          " Odaziv se odnosi na pojedinu izvedbu. Ocjene se prikazuju bez objedinjavanja u zajednički prosjek.");
        const semesters = groupBy(grades,h=>join([h.ustanova,h.semestar]));
        const rows = Array.from(semesters,([name,items])=>{
          const marks = items.map(i=>i.ocjena).filter(Number.isFinite);
          return [name,marks.length,marks.length ? number(Math.min(...marks)) : "—",marks.length ? number(Math.max(...marks)) : "—",
            items.every(i=>Number.isFinite(i.odgovora)) ? items.reduce((t,i)=>t+i.odgovora,0) : "—"];
        });
        if (rows.length<grades.length) {
          caption("Raspon evidentiranih ocjena po semestrima");
          write(table([3150,1400,1500,1500,1466],[["Ustanova i semestar","Ocjene","Najniža","Najviša","Odgovori"],...rows],true,[1,2,3,4]));
          write(note("Odgovori su zbrojeni samo za skupine s potpunim podacima. Ista osoba može sudjelovati u više anketa."));
        }
      }
    }
    if(expanded && (committee || draft.misljenje3) && grades.length){
      const byCourse=groupBy(grades,g=>join([g.ustanova,g.kolegij]," · "));
      if(byCourse.size<grades.length){
        caption("Usporedba ocjena istoga kolegija po izvedbama");
        write(table([3300,2366,1450,1900],[["Kolegij","Semestri","Ocijenjeno","Raspon ocjena"],
          ...Array.from(byCourse,([k,rs])=>{
            const values=rs.map(r=>r.ocjena).filter(Number.isFinite);
            return [k,[...new Set(rs.map(r=>r.semestar))].join(", "),values.length+" / "+rs.length,
              values.length?number(Math.min(...values))+" – "+number(Math.max(...values)):"—"];
          })],true,[2,3]));
        write(note("Raspon obuhvaća samo izvedbe s iskazanom ocjenom. Izvedba bez odgovora ne računa se kao nula."));
      }
    }
    proza(c.ankete, !p.uvjet("anketa") || grades.length || survey.napomena || survey.vrijednost ? "" : committee?"Rezultati vrednovanja nastave nisu evidentirani.":"Dodati rezultate vrednovanja nastave.");
    inline("12");
    ref(9);
    heading(3,"3.1.3. Ocjena ispunjavanja općih kriterija");
    criteria(conditions("opci"),"Opći kriteriji i upućivanja na dokaze");
    evaluateCriteria(conditions("opci"),ou);
    if (dokazIzvoz) write(...dokazIzvoz.opci(ou,p,D,FONT));
    if (!expanded) for (const k of ["upisnik","croris","nastupno_predavanje","dodatni_uvjeti"]) {
      if (ou[k]) body(join([ou[k].vrijednost,ou[k].napomena]," "));
    }
    inline("13","14");
    if (p.uvjet("horizontalni")) {
      const rows = list(subject.horizontalni).filter(h=>h.ubrojen);
      if (rows.length) {
        caption("Horizontalni kriteriji");
        write(table([1250,3500,2800,1466],[["Oznaka","Kriterij","Ostvarenje","Stanje"],
          ...rows.map(h=>[h.oznaka,h.naziv,h.ostvareno,state(h.stanje)])],true));
        if (expanded) for (const h of rows.filter(h=>clean(h.obrazlozenje))) {
          write(subhead(join([h.oznaka,h.naziv]," · ")));
          body(h.obrazlozenje);
        }
        for (const h of rows) sourceLinks(h,h.oznaka);
      }
      if (dokazIzvoz) write(...dokazIzvoz.horizontalni(subject.horizontalni,p,D,FONT));
    }
    heading(2,"3.2. Posebni kriteriji",false,"posebni");
    criteria(conditions("doprinosi"),"Ukupan broj kriterija po skupinama");
    if (special) {
      body((special.napomena ? "Oznake i napomene uz obračun – " + special.napomena + "." : "Nijedan posebni kriterij nije ubrojen.") +
        " Broj dokumentiranih kriterija iznosi " + special.dokumentirano_broj + ".");
      if (special.scenarij && special.scenarij.oznake.length) write(note("Otvoreni kriteriji " +
        special.scenarij.oznake.join(", ") + " nisu uračunani. Uz njihove potvrde radni bi zbroj iznosio " +
        special.scenarij.broj + ". " + (special.scenarij.ispunjeno ?
          "Tada bi broj i raspored posebnih kriterija dosegnuli prag." :
          "Broj ili raspored posebnih kriterija i dalje bi bio ispod praga."),true));
      if (special.ponovljeno_broj) body("Višestruko navedeni kriteriji iste oznake priznaju se jednom.");
    }
    const contributions = list(subject.doprinosi).map((d,i)=>({d,i,score:p.doprinosi[i] || d})).filter(row=>row.d.rezim===p.rezim);
    const considered = ({d,score})=>!!special && d.ubrojen && score.ubrojen!==false && score.stanje!=="otvoreno" && !score.neispunjeno;
    const names = {A:"Nastavni doprinos",B:"Znanstveno-stručni doprinos",C:"Doprinos društvenoj misiji i prepoznatljivosti"};
    const catalogue=regime.doprinosi?.popis || {};
    const unique = rows=>new Set(rows.map(({d})=>d.oznaka)).size;
    const documented=({d,score})=>!!special && d.ubrojen && !score.neispunjeno && score.stanje==="dokumentirano";
    if (expanded && special) {
      const minimum=p.vrsta==="reizbor"?regime.doprinosi.reizbor:regime.doprinosi.izbor[p.razina];
      const summary=(key,rows,limit)=>[key,limit??"—",unique(rows.filter(considered)),unique(rows.filter(documented)),
        [...new Set(rows.filter(considered).map(x=>x.d.oznaka))].join(", ")];
      caption("Broj različitih kriterija po skupinama");
      write(table([1220,1140,1550,1810,3296],[["Skupina","Prag","U zbroju","Dokumentirano","Uvrštene oznake"],
        ...Object.keys(names).map(k=>summary(k,contributions.filter(x=>x.d.skupina===k),minimum?.[k])),
        summary("Ukupno",contributions,minimum?.ukupno)],true,[1,2,3]));
      body("Za svaku se oznaku prikazuje jedna ocjena, a pojedina ostvarenja i dokazi obrazlažu se zasebno. "+
        "Oznaka „nije ocijenjeno” znači da za kriterij nema unosa. Iz toga se ne zaključuje da kriterij nije ostvaren.");
      if (regime.doprinosi.popis_napomena) write(note(regime.doprinosi.popis_napomena));
    }
    // Ocjene prikazujemo po oznakama iz odabranog propisa. Dodatne zapise iz prethodnih
    // inačica čuvamo i kada ih nema u sadašnjem katalogu. Ukupan broj i dalje određuje motor.
    function matrixRow(k,rows) {
      const applicable=M.primjenjivostDoprinosa?.(k.oznaka,p,po);
      const inapplicable=applicable?.primjenjivo===false;
      const included=rows.some(considered);
      const status=inapplicable?"nije primjenjivo":!special||!rows.length?"nije ocijenjeno":
        rows.some(documented)?"dokumentirano":included?"za potvrdu":
        rows.some(x=>x.score.neispunjeno)?"nije ispunjeno":rows.some(x=>x.d.ubrojen)?"otvoreno":"nije prijavljeno";
      const rationale=inapplicable?applicable.razlog:
        rows.length?join([...new Set(rows.map(x=>clean(x.d.ostvareno)).filter(Boolean))]):"";
      const docs=proofs ? [...new Set(rows.flatMap(({d})=>proofs.find(d,d.oznaka).map(x=>x.code)))] :
        [...new Set(rows.filter(({d})=>filesOf(d).length).map(({d})=>"Prilog "+proofAnnex(d)+"."))];
      return [k.oznaka,join([k.naziv,k.izvor]),join([status,rationale]),rows.length && !inapplicable ? yn(included) : "—",docs.join(", ")];
    }
    for (const [i,key] of Object.keys(names).entries()) {
      const group = contributions.filter(x=>x.d.skupina===key);
      const definitions=new Map(list(catalogue[key]).map(k=>[k.oznaka,k]));
      for (const {d} of group) if (!definitions.has(d.oznaka)) definitions.set(d.oznaka,d);
      if (!group.length && key==="C" && p.rezim==="prijelazni" && (!expanded || !definitions.size)) continue;
      heading(3,"3.2."+(i+1)+". "+names[key]+" ("+key+")");
      if (!group.length) body("U ovoj skupini nema upisanih doprinosa.");
      if (expanded && definitions.size) {
        const selected = group.filter(considered);
        const confirmed = group.filter(documented);
        const others = group.filter(row=>!considered(row));
        body("Zasebnih oznaka u obračunu ima " + unique(selected) + ", od kojih je dokumentirano " + unique(confirmed) +
          ". Broj zapisa izvan obračuna iznosi " + others.length + ".");
        caption("Pregled kriterija skupine " + key + " i obrazloženje uvrštenja");
        write(table([1010,2820,2900,1020,1266],[["Oznaka","Kriterij i izvor","Ocjena i ostvarenje","U zbroju","Dokazi"],
          ...Array.from(definitions.values(),k=>matrixRow(k,group.filter(row=>row.d.oznaka===k.oznaka)))],true));
        group.sort((a,b)=>Number(considered(b))-Number(considered(a)));
      }
      let segment = null;
      for (const {d,score,i:idx} of group) {
        const include = considered({d,score});
        if (expanded && segment !== include) {
          segment = include;
          heading(4,include ? "Kriteriji uključeni u radni zbroj" : "Dodatni i otvoreni kriteriji izvan zbroja");
        }
        write(paragraph([label("doprinos_"+(idx+1),join([d.oznaka,d.naziv],"  "))],
          {keepNext:true,spacing:{before:120,after:40,line:290}}));
        if (expanded) {
          const definition=definitions.get(d.oznaka);
          const applicability=M.primjenjivostDoprinosa?.(d.oznaka,p,po);
          const why = !special ? "Kriterij nije ocijenjen za ovaj postupak." :
            applicability?.primjenjivo===false ? applicability.razlog :
            !d.ubrojen ? "Zapis nije odabran za uključivanje u zbroj." :
            score.neispunjeno ? score.razlog : score.stanje==="otvoreno" ? "Kriterij je otvoren do provjere ostvarenja." :
            !include ? "Drugi zapis iste oznake već je uključen u obračun." :
            score.stanje==="za_potvrdu" ? "Kriterij je u radnom zbroju i još traži potvrdu." :
            "Kriterij je označen dokumentiranim i uključen je u obračun.";
          const record = score.prebrojano;
          const detail = [["Izvor i uvjet",join([d.izvor||definition?.izvor,d.trazi_se||definition?.trazi])],["Navedeno ostvarenje",d.ostvareno],
            ["Razdoblje",record ? join([M.hrDatum(record.od)?"Nakon "+M.hrDatum(record.od):"",
              M.hrDatum(record.do)?"Do "+M.hrDatum(record.do):""]," ")||"Prema datumima u popisu" :
              d.nakon_izbora==null ? "—" : d.nakon_izbora ? "Nakon izbora" : "Nije označeno kao ostvarenje nakon izbora"]];
          if (record) detail.push(["Provjera popisa",join(["Uključeno u provjeru kriterija " + record.broj + " od " + record.ukupno,
            record.najmanje!=null ? "Traži se najmanje "+record.najmanje : "",
            record.druga_vrsta ? "Izvan A1 zbog vrste rada · "+record.druga_vrsta : "",
            record.izvan_a1 ? "Izdvojeno po odabiru korisnika · "+record.izvan_a1 : "",
            record.ponovljeno ? "Ponovljeni zapisi · "+record.ponovljeno : "",
            record.nejasno ? "Nepotpuni podaci o radu ili ulozi · "+record.nejasno : "",
            record.nakon_presjeka ? "Nakon presjeka · "+record.nakon_presjeka : "",
            record.bez_datuma ? "Zapisa bez datuma " + record.bez_datuma : "",record.izvor])]);
          detail.push(["Ocjena u obračunu",join([why,d.razdoblje_provjera ? absent("Provjeriti razdoblje tvrdnje.","Razdoblje ostvarenja još nije potvrđeno.") : "",d.napomena])]);
          const attached = filesOf(d).map(proofName).filter(Boolean);
          if (attached.length) detail.push(["Dokazne isprave",join(attached)]);
          write(table(COLS,detail,false,[],true));
          body(d.obrazlozenje);
          write(...evidenceNotes(d));
          if (committee) sourceLinks(d,d.oznaka);
          else if (attached.length) ref(proofAnnex(d));
          continue;
        }
        write(note(join([d.izvor,d.trazi_se]," ")));
        body(d.ostvareno);
        const reason = join([include && special ? "U obračunu" : "Izvan obračuna",state(score.stanje)],", ");
        write(note(join([reason + ".",score.razlog,d.razdoblje_provjera ? "Provjeriti razdoblje tvrdnje." : "", d.napomena]," ")));
        const proofs = filesOf(d).map(proofName).filter(Boolean);
        if (proofs.length) write(note("Povezane isprave – " + proofs.join(", ")));
        write(...evidenceNotes(d));
        sourceLinks(d,d.oznaka);
      }
      if (key === "B") {
        const rec=p.recenzije;
        if(rec && (rec.ukupno||rec.aktivno)) {
          caption("Popis recenziranih radova");
          body(rec.sazetak+".");
          write(note(rec.aktivno?"Broj radova provjerava se prema datumima i potvrdama. Za prijavu kriterija potreban je zaseban odabir.":"Popis je informativan. Vrijedi ručno uneseno stanje kriterija."));
          // Ocjena pamti izvorne nazive, uključujući naknadno izostavljene priloge.
          // U primjerku za povjerenstvo smiju biti samo veze u javnom kazalu.
          const reviewFiles=(r,i)=>{
            if (!committee) return r.izvori.join("\n");
            const hashes=list(subject.recenzije?.[i]?.izvori);
            const names=proofs.rows.filter(row=>row.sha256 && hashes.includes(row.sha256))
              .map(row=>join([row.code,proofName(row),row.range?"str. "+row.range:""]," · "));
            if (names.length<Math.max(new Set(hashes).size,r.izvori.length)) names.push("Izvor nije priložen ovom primjerku.");
            return names.join("\n");
          };
          if(rec.ukupno)write(table([1110,2220,1560,2180,1946],[["Rad","Časopis ili zbornik","Dovršeno","Provjera","Izvor"],
            ...rec.redovi.map((r,i)=>[r.oznaka,r.casopis||"—",r.datum_tekst||M.hrDatum(r.datum)||"—",r.opis,reviewFiles(r,i)||"—"])],true));
        }
        inline("15");
      }
      ref(...({A:[10],B:[11,12,13],C:[14]})[key]);
    }
    const extra=factsOf("recenzija","stručni rad","kolegiji","popularizacija","projekti");
    if(extra.length){
      caption("Dodatne aktivnosti prema ispravama za provjeru");
      write(table([1770,4530,2716],[["Aktivnost","Sadržaj isprave","Izvor"],
        ...extra.map(d=>[d.nacrt_vrsta,d.opis,proofName(d)])],true));
      write(note("Činjenice preuzete iz isprava ne stvaraju zaseban bodovani kriterij. Provjerite razdoblje, svoju ulogu i preklapanje s ranijim vrednovanjima."));
    }
    const analyses=factsOf("stručni rad").filter(d=>list(d.odjeljci).length);
    if(expanded&&analyses.length){
      heading(3,"Prikaz stručnih analiza prema priloženim izdanjima");
      body("Usporedba izdanja razlikuje godinu objave, razdoblje mjerenja i usporednu osnovicu. Broj stranice odnosi se na odjeljak u izvornoj publikaciji. Navodi iz sadržaja služe provjeri nalaza i opsega rada.");
      for(const d of analyses){
        const rows=list(d.odjeljci).filter(x=>x&&clean(x.naziv)&&clean(x.tekst));
        if(!rows.length)continue;
        caption(clean(d.opis).split(". godine.")[0]+". godine.");
        write(table([2290,5776,950],[["Pitanje","Pokazatelj iz sadržaja publikacije","Str."],
          ...rows.map(x=>[x.naziv,"„"+x.tekst+"”",x.stranica])],true,[2]));
        write(note("Izvor – "+proofName(d)));
      }
      const subjects=analyses.flatMap(d=>list(d.odjeljci)).map(x=>clean(x?.tekst)).join(" ");
      body(join([/zaposlen/i.test(subjects)&&/proizvodnj/i.test(subjects)?"Povezivanje kretanja zaposlenosti i proizvodnje daje osnovu za praćenje promjena u strukturi sektora.":"",/prihod/i.test(subjects)?"Usporedba prihoda poduzeća dopunjuje podatke o sektoru, uz ograničenje da vodeća poduzeća ne predstavljaju cijelu industriju.":"",
        "Za ocjenu izvornog doprinosa usporediti izvore podataka i metode obrade među izdanjima. Godišnje ažuriranje pokazatelja ne dokazuje samo po sebi novi znanstveni rezultat."]," "));
    }
    if (dokazIzvoz) write(...dokazIzvoz.formulacije(subject,p,D,FONT,uputnice));
    heading(2,"3.3. Mišljenje i zaključak",false,"misljenje3");
    summary([...conditions("opci"),...conditions("doprinosi")]);
    proza(analysis.doprinosi);
    proza(c.misljenje3,"Povjerenstvo unosi ocjenu općih i posebnih kriterija.",draft.misljenje3);
    heading(1,"4. ZAKLJUČAK, MIŠLJENJE I PRIJEDLOG STRUČNOG POVJERENSTVA",true,"zakljucak","4. Zaključak, mišljenje i prijedlog");
    heading(2,"4.1. Znanstveni kriteriji");
    body(join([name, p.naziv],". "));
    for (const u of conditions("radovi")) body(join([u.naziv, u.ostvareno,"potrebno " + u.potrebno,state(u.stanje)],", ")+".");
    heading(2,"4.2. Opći i posebni kriteriji");
    if (special) body("Radni zbroj posebnih kriterija iznosi " + special.ostvareno + ". Dokumentirano je " + special.dokumentirano_broj +
      ". Potrebno je " + special.potrebno + ". Stanje minimalnog uvjeta je „" + state(special.stanje) + "“.");
    const pending = p.uvjeti.filter(u=>u.stanje!=="dokumentirano" || u.neocijenjeno).map(u=>u.naziv);
    if (pending.length) write(note("Prije zaključka provjeriti – " + pending.join(", ") + ".", true));
    list(p.neocijenjeno).forEach(s=>write(note("Povjerenstvo zasebno ocjenjuje – "+s,true)));
    if (clean(analysis.zakljucak)) {
      write(subhead("Nacrt obrazloženja zaključka za provjeru"));
      proza(analysis.zakljucak);
    }
    if (committee) sensitivity();
    write(line("PRIJEDLOG STRUČNOG POVJERENSTVA",{alignment:D.AlignmentType.CENTER, keepNext:true},{bold:true}));
    proza(c.zakljucak,"Povjerenstvo unosi svoj prijedlog nakon pregleda isprava i provjere svih kriterija.",draft.zakljucak);
    write(line(join([pr.mjesto,c.datumMisljenja || absent("Datum mišljenja","datum mišljenja nije utvrđen")],", "),{keepNext:true,keepLines:true}));
    for (let i=0;i<members.length;i++) {
      write(line(roles[i],{keepNext:true,spacing:{before:130,after:620,line:255}},{size:22}),
        line("________________________________",{keepNext:true,spacing:{before:0,after:0,line:250}}),
        line(members[i],{keepNext:i<members.length-1,keepLines:true,spacing:{before:0,after:60,line:250}},{size:22}));
    }
    heading(1,"PRILOZI",true,"prilozi");
    function annex(n, title, back) {
      heading(2,"PRILOG "+n+". "+title,false,"prilog_"+n,"Prilog "+n+". "+title);
      write(paragraph([link(back,"Povratak na obrazloženje")],{keepNext:true,spacing:{after:100,line:255}}));
    }
    annex(1,"Ispunjavanje znanstvenih kriterija","bodovanje");
    criteria(conditions("radovi"),"Uvjeti i rezultati");
    if (!expanded) for (const u of conditions("radovi")) if (u.napomena) write(note(join([u.naziv,u.napomena]," – ")));
    if (expanded && scored.length) {
      caption("Obilježja radova u zbroju prije primjene zasebnih uvjeta");
      write(table([1300,1450,1560,1580,1610,1516],[["Rad","Jedan autor","Glavni autor","Hrvatski jezik","WoSCC ili Scopus","Uredništvo"],
        ...scored.map(r=>[r.oznaka,yn(M.jeSamostalni(r)),yn(r.glavni_autor),yn(r.hrvatski),yn(propisi.casopisWS(r)),yn(r.urednik)])],true));
      write(note("Oznake se odnose na pojedinačne radove. Za ocjenu kriterija primjenjuju se i ograničenja odabranog postupka."));
    }
    annex(2,"Bodovanje znanstvenih radova prema kategorijama","bodovanje");
    const groups = new Map();
    for (const r of scored) {
      const key = M.kategorija(r);
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(r);
    }
    const catRows = Array.from(groups.keys()).sort().map(key=>{
      const selected = groups.get(key);
      const points = list(z.po_radu).filter(r=>r.kategorija===key && !r.iskljuceno).reduce((t,r)=>t+(r.priznato_tocno ?? r.priznato),0);
      return [M.oznakaKategorije(selected[0]),number(regime.bodovi[key]),selected.length,
        selected.map(r=>r.oznaka).join(", "),number(points)];
    });
    write(table([1790,1570,1220,2836,1600],[["Kategorija","Vrijednost","Radovi","Oznake","Bodovi"],
      ...catRows,["Ukupno","",scored.length,"",number(z.ukupno)]],true,[1,2,4]));
    if (expanded && scored.length) {
      caption("Bodovi po radu prije i nakon ograničenja");
      write(table([1110,1690,1620,1700,1420,1476],[["Oznaka","Kategorija","Osnovica","Udio autora","Zahtjev","Priznato"],
        ...scored.map(r=>[r.oznaka,M.oznakaKategorije(r),number(regime.bodovi[M.kategorija(r)]),
          r.broj_autora>0 ? M.broj(M.udioAutora(r.broj_autora,regime.udio_autora)*100)+" %" : "—",
          number(info(r).bodovi),number(info(r).priznato)])],true,[2,3,4,5]));
      write(note("Zahtjev prikazuje bodove nakon udjela autora i eventualnog pojedinačnog ograničenja. Zbroj se izračunava prije zaokruživanja prikazanih iznosa."));
    }
    annex(3,"Pregled radova i njihova uvrštenja u obračun","radovi");
    if (papers.length) write(table([1040,4456,1530,1990],[["Oznaka","Rad i godina","Kategorija","Bodovi ili stanje"],
      ...papers.map(r=>[r.oznaka, join([r.naslov,r.godina],", "), r.skupina ? M.oznakaKategorije(r) : "—",
        counted(r) ? number(info(r).priznato) : outsideStatus(r,info(r))])],true,[3]));
    else body("Nema unesenih radova za ovo razdoblje.");
    if (expanded && papers.length) {
      caption("Status objave i razdoblje rada");
      write(table([1020,1500,1500,2080,2916],[["Rad","Prihvat","Objava","Uvrštenje","Osnova i provjera"],
        ...papers.map(r=>{
          const v = info(r);
          const status = counted(r) ? "U razdoblju" : outsideStatus(r,v);
          return [r.oznaka,M.hrDatum(r.datum_prihvata),M.hrDatum(r.datum_objave) || r.godina,status,
            join([counted(r) ? "" : outsideReason(r,v),v.razdoblje_napomena,
              v.razdoblje_pouzdano===false ? "Provjeriti datum" : "",state(r.stanje)])];
        })],true));
    }
    annex(4,"Radovi iz prethodnih vrednovanja","znanost");
    if (earlier.length) {
      const estimates = earlier.some(r=>r.ubrojen && r.procjena_bodova && r.bodovi != null);
      if (estimates) write(note("Za radove s oznakom procjene provjerite priznate bodove u usvojenom izvješću prethodnog izbora.",true));
      write(table([1040,4836,1550,1590],[["Oznaka","Referenca","Skupina","Bodovi"],
        ...earlier.map(r=>[r.oznaka,r.referenca || join([authorsOf(r).replace(/\.$/,""),r.naslov,r.izvor,r.godina],". "),
          r.skupina, priorPoints(r)])],true,[3]));
      const subtotal = M.bodoviRanijihRadova && M.bodoviRanijihRadova(earlier);
      if (expanded) {
        if (subtotal && cumulative?.raniji_primjenjuju_se!==false && cumulative) {
          caption("Usporedba ranijih zapisa i bodova unesenih u kumulativni obračun");
          const entered = cumulative.raniji_uneseno || {};
          write(table([1720,2400,2570,2326],[["Skupina","Zapisi radova","Upisani bodovi","Razlika"],
            ...GROUPS.map(g=>[g,number(subtotal[g]),number(entered[g]),Number.isFinite(entered[g]) ? number(subtotal[g]-entered[g]) : "—"])],true,[1,2,3]));
        }
        for (const r of earlier) {
          const fields = [["Rad",join([r.naslov,r.godina],", ") || r.referenca],
            ["Autori",authorsOf(r)],
            ["Publikacija",join([r.vrsta_rada,r.izvor])],["Ranije vrednovanje",join([r.skupina,
              r.ubrojen===true ? (r.bodovi == null ? "Bodovi nisu navedeni" : r.procjena_bodova ? priorPoints(r) : "U ranijem zbroju " + number(r.bodovi)) : r.ubrojen===false ?
              "Izvan ranijeg zbroja" : "Uvrštenje nije označeno",r.napomena])],
            ["Isprave",join([file(r.datoteka),...filesOf(r).map(proofName)])]].filter(row=>clean(row[1]));
          if (fields.length<3 && !clean(r.obrazlozenje)) continue;
          write(subhead(join([r.oznaka,"Ranije vrednovanje rada"]," · ")),table(COLS,fields));
          body(r.obrazlozenje);
          sourceLinks(r,r.oznaka);
        }
      }
      if (subtotal && cumulative && cumulative.raniji_primjenjuju_se!==false) {
        const entered = cumulative.raniji_uneseno || {};
        write(note((estimates ? "Radni zbroj s procjenama iznosi " : "Pojedinačni zapisi ranijih radova zajedno nose ") + number(subtotal.ukupno) + "."));
        if (GROUPS.some(g=>subtotal[g]!==entered[g]))
          write(note("Zbroj ranijih radova razlikuje se od upisanih vrijednosti skupina. Kumulativni obračun koristi upisane vrijednosti. Prije prihvaćanja uskladiti zapise.",true));
      }
    } else body("Pojedinačni zapisi ranijih radova nisu uneseni.");
    // Ovdje su popisi izvora, a ne preslike isprava. Ista se isprava unutar priloga navodi jednom.
    const sources = new Map(), add = (n, tag, d) => {
      if (!d) return;
      const title = proofName(d);
      if (!title) return;
      if (!sources.has(n)) sources.set(n,new Map());
      const ids = sources.get(n), key = proofKey(d);
      if (!ids.has(key)) ids.set(key,{tags:new Set(),title,descriptions:new Set()});
      if (tag) ids.get(key).tags.add(tag);
      if (clean(d.opis)) ids.get(key).descriptions.add(clean(d.opis));
    };
    if (proofs) {
      for (const row of proofs.rows) for (const n of row.anchors) {
        if (!sources.has(n)) sources.set(n,new Map());
        sources.get(n).set(row.code,{row,tags:new Set(list(row.oznake)),title:proofName(row),
          descriptions:new Set([clean(row.opis)].filter(Boolean))});
      }
    } else {
      for (const r of [...papers,...earlier]) {
        filesOf(r).forEach(d=>{
          add(paperAnnex(r,d),r.oznaka,d);
          if (citations.length && /citiranost/i.test(clean(d.datoteka) + " " + clean(d.naziv))) add(7,"",d);
        });
        if (r.datoteka) add(17,r.oznaka,{datoteka:r.datoteka});
      }
      const destinations = {doktorat:16,upisnik:15,croris:17,nastava:8,anketa:9,nastupno_predavanje:10,dodatni_uvjeti:15};
      for (const [k,record] of Object.entries(ou))
        filesOf(record || {}).forEach(d=>add(destinations[k] || 15,clean((record || {}).naziv),d));
      for (const h of list(subject.horizontalni)) filesOf(h).forEach(d=>add(15,h.oznaka,d));
      for (const m of list(subject.mentorstva)) filesOf(m).forEach(d=>add(10,join([m.uloga,M.hrDatum(m.datum)]," "),d));
      for (const row of citations) filesOf(row).forEach(d=>add(7,row.baza,d));
      for (const {d} of contributions) {
        const ix = proofAnnex(d);
        filesOf(d).forEach(proof=>add(ix,d.oznaka,proof));
      }
      previous.forEach(x=>{
        if (x.datoteka) add(15,M.hrDatum(x.datum),{datoteka:x.datoteka});
        filesOf(x).forEach(d=>add(15,M.hrDatum(x.datum),d));
      });
      filesOf(subject.raniji_bodovi || {}).forEach(d=>add(15,"Prethodno vrednovanje",d));
      // Brojevi polja u radnom listu su stalni. Isprave o postupku i životopisu pripadaju prilogu 15.
      const target = {5:16,8:7,9:17,10:17,11:8,12:9,13:17,15:13};
      for (const item of [...items,...supplements]) {
        const id = item.broj || item.id || item.oznaka;
        const n = Number.isInteger(target[id]) ? target[id] : 15;
        for (const d of filesOf(item)) add(n,"Dopuna "+clean(id)+" (" + state(item.stanje) + ")",d);
      }
    }
    const attachments = [
      ["Dokazi o kategorizaciji zbornika radova","radovi"],
      ["Status časopisa i zastupljenost radova u bazama","radovi"],
      ["Citiranost i bibliometrijski pokazatelji","bodovanje"],
      ["Nastavno opterećenje","nastava"],
      ["Studentsko vrednovanje nastave","nastava"],
      ["Dokazi o nastavnom doprinosu","posebni"],
      ["Sudjelovanje u projektima i recenziranje projekata","posebni"],
      ["Znanstveni skupovi i članstvo u odborima","posebni"],
      ["Urednički, recenzentski i ostali znanstveno-stručni rad","posebni"],
      ["Popularizacija znanosti i doprinos društvenoj misiji","posebni"],
      ["Životopis, prethodni izbori, zaposlenje i postupak","dokumenti"],
      ["Doktorat znanosti","znanost"],
      ["Bibliografija, CroRIS i preslike radova","radovi"]
    ];
    if (proofs?.rows.length) {
      heading(2,"Kazalo dokaznih isprava",true,"dokazne_isprave");
      write(note("Oznake isprava povezuju obrazloženja i priloge 5–17. Stupac „Svezak, str.” upućuje na stranice zasebnog sveska dokaza. Crta znači da stranice nisu potvrđene. Uvrštenje isprave ne znači da je kriterij ispunjen."));
      caption("Isprave i povezana ostvarenja");
      write(proofTable(proofs.rows),...reviewedProofs(proofs.rows));
    } else write(note("Prilozi 5–17 navode isprave i njihove oznake. Izvornici se čuvaju odvojeno u spisu."));
    if (expanded && sources.size) {
      caption("Kazalo dokaznih isprava prema prilogu");
      const rows = attachments.map(([title],i)=>{
        const n = i+5, key = "prilog_" + n;
        const page = paragraph([new D.SimpleField("PAGEREF "+key+" \\h")],{spacing:{after:0,line:245}});
        return [n,paragraph([link(key,title)],{spacing:{after:0,line:245}}),sources.get(n)?.size || 0,page];
      });
      write(table([900,5290,1400,1426],[["Br.","Prilog","Zapisi","Stranica"],...rows],true,[2]));
      write(note("Stranica vodi na odgovarajući prilog ovog izvješća. Ista se isprava može odnositi na više kriterija."));
    }
    attachments.forEach(([title,back],i)=>{
      const n = i+5, docs = Array.from((sources.get(n) || new Map()).values());
      annex(n,title,back);
      if (docs.length) write(proofs ? proofTable(docs.map(d=>d.row)) :
        table([2250,6766],[["Oznaka","Isprava"],...docs.map(d=>[Array.from(d.tags).join(", "),d.title])],true));
      else write(note(n===7 && citations.length ? "Pokazatelji su prikazani u točki 2.5.1. Provjeriti potvrdu uz podatke." :
        "U ovoj skupini nije navedena zasebna isprava."));
      if (expanded) for (const d of docs) {
        if (!d.descriptions.size) continue;
        write(subhead(join([Array.from(d.tags).join(", "),d.title]," · ")));
        for (const paragraph of d.descriptions) body(paragraph);
      }
      if (n===10 && list(subject.mentorstva).length) {
        const checks=p.obrane_a1;
        if (checks) {
          body("Za provjeru kriterija A1 uvršteno je "+checks.broj+" od "+checks.ukupno+" evidentiranih obrana. "+
            "Broj obrana razlikuje se od broja posebnih kriterija. A1 se zasebno prijavljuje i priznaje najviše jedanput.");
        }
        caption("Upisana mentorstva i komentorstva");
        write(table([1770,3730,1450,2066],[["Obrana","Student, naslov i vrsta rada","Uloga","Provjera za A1"],
          ...subject.mentorstva.map((m,i)=>{
            const result=checks?.redovi[i];
            return [join([M.hrDatum(m.datum),m.ustanova]),join([m.student,m.naslov,m.vrsta]),m.uloga,
              m.izvan_a1===true?"Izdvojeno po odabiru korisnika":result?.ubrojen?"Uvršteno":result?.razlog];
          })],true));
        if (dokazIzvoz) write(...dokazIzvoz.mentorstva(subject.mentorstva,D,FONT));
      }
    });
    if (!committee) {
      heading(1,"RADNI LIST ZA DOPUNE",true,"radni_list");
      body("Prije potpisivanja izvješća ukloniti ovaj list. Stanje isprave vodi se zasebno od ocjene kriterija. Promjena stanja isprave sama po sebi ne mijenja bodove.");
      if (imports.length) write(note("U odjeljku Radovi odaberite „Provjeri rad” za nacrte iz "+izvoriUvoza(imports)+" (" +
        imports.map(r=>r.oznaka).join(", ") + "). Potvrdite podatke i označite „Ubroji” samo za radove koje prijavljujete.",true));
      const open = p.uvjeti.filter(u=>u.neocijenjeno || ["otvoreno","za_potvrdu"].includes(u.stanje));
      if (open.length) {
        caption("Uvjeti koji još traže provjeru");
        write(table([2590,1550,4876],[["Uvjet","Stanje","Podatak za provjeru"],
          ...open.map(u=>[u.naziv,u.neocijenjeno ? "nije ocijenjeno" : state(u.stanje),
            join([u.dopuna,u.napomena,u.potrebno ? "Potrebno " + u.potrebno : "",u.ostvareno ? "U predmetu " + u.ostvareno : ""])])],true));
      }
      const additions = items.filter(s=>filesOf(s).length || clean(s.tekst) ||
        !supplements.some(d=>d.broj && String(d.broj)===String(s.id)));
      if (additions.length) {
        caption("Dopune izvješća i dodane datoteke");
        write(table([850,3400,1640,3126],[["Br.","Dopuna i bilješka","Stanje","Datoteke"],
          ...additions.map(s=>[s.id,join([s.naziv,s.tekst,provjeraDatuma(s,subject)]),state(s.stanje),filesOf(s).map(proofName).join("\n")])],true));
      }
      if (supplements.length) {
        caption("Stanje zahtjeva u evidenciji predmeta");
        write(table([1150,3350,2880,1636],[["Oznaka","Isprava i izdavatelj","Namjena","Stanje"],
          ...supplements.map(d=>[join([d.broj ? d.broj+"." : "", d.oznaka]),join([d.naziv,d.izdaje,...filesOf(d).map(proofName)]),d.rjesava,state(d.stanje)])],true));
      }
      if (!items.length && !supplements.length) body("Dopune još nisu unesene.");
      register(out,meta);
      sensitivity();
    }
    // Ponovni obračun uključuje zamjene, ograničenja i izbor među radovima iz istog sveska.
    function sensitivity() {
      if (after && after.prijenos && cumulative && cumulative.prijenos && scored.length) {
        const scenario = (title, path) => {
          const a = path.uvjet("bodovi_nakon"), k = path.uvjet("bodovi_kumulativno");
          const ok = a.prijenos && k.prijenos ? yn(a.prijenos.ispunjeno && k.prijenos.ispunjeno) : "—";
          const transfer = a.prijenos ? GROUPS.map(g=>number(a.prijenos.raspodjela[g])).join(" / ") : "—";
          return [title,number(a.ostvareno_broj),transfer,number(k.ostvareno_broj),ok];
        };
        const variants = scored.map(omit=>{
          const test = {...subject,radovi:papers.map(r=>r===omit ? {...r,ubrojen:false} : r)};
          return scenario("Bez rada "+omit.oznaka,M.ocijeniPut(rules.putovi[p.oznaka],test,rules,p.presjek||meta.danas));
        });
        const base=scenario("Prijedlog",p);
        const material=committee ? variants.filter(row=>row[4]!==base[4]) : variants;
        if (!material.length) return;
        heading(committee?2:3,(committee?"4.3. ":"")+"Provjera osjetljivosti bodova",material.length > 6);
        body((committee?"Prikazani su samo radovi čije izostavljanje mijenja zaključak o dostizanju obaju bodovnih pragova. ":"")+
          "Svaki redak prikazuje zaseban obračun. Za svaki izostavljeni rad ponovno se primjenjuju ograničenja i prijenosi. Zadnji stupac odnosi se samo na dva bodovna praga.");
        write(table([1790,1320,2800,1850,1256],[["Obračun","Razdoblje","Nakon prijenosa (a1 / a2 / a3)","Kumulativno","Oba praga"],
          base,...material],true,[1,2,3]));
      }
    }
    // Word sam izračunava brojeve stranica kad otvori dokument. Poveznice rade i prije osvježavanja polja.
    const contents = [line("SADRŽAJ",{pageBreakBefore:true,keepNext:true,alignment:D.AlignmentType.CENTER},{bold:true})];
    for (const entry of toc) {
      contents.push(paragraph([link(entry.anchor,entry.title),new D.TextRun({text:"\t"}),
        new D.SimpleField("PAGEREF "+entry.anchor+" \\h")],{indent:{left:(entry.level-1)*260},
        spacing:{before:entry.level===1?80:0,after:40,line:265},tabStops:[{type:D.TabStopType.RIGHT,leader:D.LeaderType.DOT,position:W}]}));
    }
    out.splice(contentsIndex,0,...contents);
    return render(out,(committee?"Nacrt za povjerenstvo. ":"Radna inačica. ")+clean(p.naziv));
  }

  function render(out,description) {
    return new D.Document({
      creator:"Zvanje "+M.INACICA.oznaka,lastModifiedBy:"Zvanje",title:"Izvješće stručnog povjerenstva",
      description,features:{updateFields:true},
      styles:{default:{document:{run:{font:FONT,size:24,color:"000000",language:{value:"hr-HR"}},
        paragraph:{spacing:{after:100,line:360}}}}},
      sections:[{
        properties:{titlePage:true,page:{size:{width:11906,height:16838},
          margin:{top:1417,bottom:1417,left:1417,right:1417,header:708,footer:708}}},
        footers:{default:new D.Footer({children:[paragraph([new D.TextRun({font:FONT,size:22,children:[D.PageNumber.CURRENT]})],
          {alignment:D.AlignmentType.CENTER,spacing:{after:0,line:245}})]})},children:out
      }]
    });
  }

  // Ručni obrazac ne bira skup pravila ni postupak. Čita samo unesene opise i popis isprava.
  function rucniDokument(subject, meta = {}) {
    const committee=meta?.povjerenstvo===true;
    if (committee) subject=knjiga().zaDijeljenje(subject);
    const note=committee ? reportNote : internalNote;
    const pr = subject.pristupnik || {}, c = subject.odbor || {}, po = subject.postupak || {};
    const expanded = meta?.opsirno===true, analysis = expanded ? c.analize || {} : {};
    const {name,who,request,senate,dates,members,roles} = identity(pr,c,committee);
    const papers = M.radoviZaVrednovanje(subject).filter(Boolean).map(r=>tekstRada.zaIzvjesce(r,subject)), contributions = list(subject.doprinosi).filter(Boolean);
    const general = subject.opci_uvjeti || {};
    const earlier = M.aktivniIzbori(po), last = lastElection(po,earlier);
    const target = postName(po.ciljno);
    const procedure = clean(c.postupak) || clean(po.naziv) ||
      (target ? join(["Ciljno radno mjesto prema unosu – " + target,missing("Upisati vrstu postupka.")]) :
        missing("Upisati postupak i radno mjesto."));
    const out = [], centered = {alignment:D.AlignmentType.CENTER};
    const uputnice=U.kazalo(subject), proza=pisaniTekst(uputnice,body,x=>out.push(x));
    function title(level,text,page = false) {
      out.push(line(text,{heading:D.HeadingLevel["HEADING_" + level],keepNext:true,pageBreakBefore:page,
        spacing:{before:page ? 0 : 210,after:120,line:310}},{bold:true}));
    }
    function body(s, fallback) {
      const text = clean(s);
      if (!text && fallback) out.push(note(missing(fallback),true));
      for (const t of text.split(/\r?\n/).filter(Boolean)) out.push(line(t,{alignment:D.AlignmentType.JUSTIFIED}));
    }
    function explanations(rows,render=body) {
      if (!expanded) return;
      for (const row of rows.filter(r=>r && clean(r.obrazlozenje))) {
        out.push(subhead(join([row.oznaka,row.naziv || row.naslov]," · ") || "Obrazloženje isprave"));
        render(row.obrazlozenje);
      }
    }
    const items = [...list(c.stavke),...list(subject.dopune).filter(d=>d&&(!subject.vlastiti||!meta?.otvoreno||d.broj||filesOf(d).length))].filter(Boolean);
    const discuss = (...ids)=>explanations(items.filter(s=>ids.includes(Number(s.id || s.broj))),proza);
    out.push(line("IZVJEŠĆE STRUČNOG POVJERENSTVA",centered,{bold:true,size:28}),
      line("Ručni nacrt za provjeru",centered,{bold:true}),
      note("Za ovaj predmet nisu odabrana pravila za automatski obračun. Bodovanje, primjenjive kriterije i ocjenu unosi povjerenstvo.",true),
      table(COLS,[
        ["Ime i prezime",name],
        ["Ustanova",join([pr.ustanova,pr.jedinica],", ") || missing("Ustanova i sastavnica")],
        ["Područje i polje",join([pr.podrucje,pr.polje],", ") || missing("Upisati područje i polje.")],
        ["Postupak",join([procedure,M.hrDatum(po.datum_pokretanja)])],
        ["Zahtjev",request || missing("Dopuniti prema zahtjevu.")],
        ["Odluka o pokretanju postupka",senate || missing("Dopuniti prema odluci.")],
        ["Mišljenje i prihvaćanje",dates || missing("Upisati datume.")],
        ["Stručno povjerenstvo",members.map((m,i)=>(i+1)+". "+m).join("\n")],
        ["Stanje predmeta",join([M.hrDatum(subject.stanje_na_dan),subject.revizija != null ? "Revizija "+subject.revizija : "",
          meta && meta.izmjena ? "Broj izmjena u aplikaciji "+meta.izmjena : ""])]
      ]));
    discuss(1,2,3);
    title(1,"1. ŽIVOTOPIS " + who.toUpperCase());
    proza(c.zivotopis,"Upisati životopis iz priloženih isprava.");
    body(c.pocetakRada);
    if(zaposlenje.opis(subject).length)out.push(table(COLS,zaposlenje.opis(subject)));
    discuss(4,16);
    title(1,"2. ANALIZA I OCJENA ZNANSTVENE DJELATNOSTI",true);
    title(2,"2.1. Prethodni izbori i doktorski rad");
    if (po.sadasnje==="nema") body("U predmetu je označen prvi izbor na radno mjesto.");
    for (const a of earlier) body(join([M.hrDatum(a.datum),a.opis,a.klasa,a.urbroj]," "));
    if (last) body(last);
    if (!last && !earlier.length && postName(po.sadasnje))
      body(join(["Sadašnje radno mjesto prema unosu – "+postName(po.sadasnje),missing("Provjeriti datum posljednjeg izbora.")]));
    proza(c.doktorat,null,general.doktorat?.vrijednost);
    body(c.obrana);
    discuss(5,6,7);
    explanations(list(subject.raniji_radovi));
    title(2,"2.2. Radovi i doprinosi");
    proza(c.radovi,papers.length ? "" : "Upisati radove, opis doprinosa i poveznice na dokaze.");
    for (const r of papers) {
      const x = r.prikaz || {};
      out.push(table(COLS,[
        ["Rad",oznaceniRedak(uputnice,r,join([r.oznaka,r.naslov || r.kratki_naslov || x.referenca]," "),
          {spacing:{before:0,after:expanded?55:0,line:expanded?285:245}},{size:expanded?24:21})],
        ...(r.ranije_bodovan || pendingImport(r) ? [["Stanje",r.ranije_bodovan ? previousLabel : "Nacrt iz "+izvorUvoza(r)+" za provjeru"]] : []),
        ["Autori i izvor",join([list(r.autori).join(", "),r.izdanje || join([r.casopis,r.godina],", "),paperLink(r)])],
        ...(x.dokaz ? [["Vrsta i izvor",join([x.vrsta_rada,x.dokaz])]] : []),
        ["Opis rada",x.opis || r.sazetak],
        ...(x.obrazlozenje?[["Obrazloženje kategorizacije",x.obrazlozenje]]:[]),
        ["Doprinos polju",x.doprinos_polju],
        ["Doprinos "+who,x.doprinos_pristupnika]
      ],false,[],expanded));
      if (expanded) paperNarrative(r,body,out,committee);
    }
    const citations = list(subject.citiranost).filter(Boolean);
    if (citations.length) out.push(subhead("Citiranost prema bazama"), table([3816,3500,1700],[
      ["Izvor","Citati","h-indeks"],...citations.map(r=>[r.baza,r.citati,r.h_indeks])
    ],true,[2]));
    proza(c.citati);
    discuss(8,9,10,13);
    proza(analysis.znanost);
    proza(c.misljenje2,"Upisati mišljenje o znanstvenoj djelatnosti.");
    title(1,"3. ANALIZA I OCJENA OSTALIH DOPRINOSA",true);
    const hours = list(general.nastava?.redovi).filter(Boolean);
    const grades = list(general.anketa?.redovi).filter(Boolean);
    const theses = list(subject.mentorstva).filter(Boolean);
    const decimal = value => Number.isFinite(value) ? M.broj(value) : clean(value);
    if (hours.length) out.push(subhead("Nastavno opterećenje prema ispravama"), table([2050,4266,1350,1350],[
      ["Ustanova i godina","Kolegij","Norma-sati","Radni sati"],
      ...hours.map(h=>[join([h.ustanova,h.godina]),join([h.kolegij,h.studij]),decimal(h.norma_sati),decimal(h.radni_sati)])
    ],true,[2,3]));
    for (const line of N.izvjesce(subject,false)) body(line);
    proza(c.nastava,null,general.nastava?.napomena);
    if (grades.length) out.push(subhead("Studentsko vrednovanje nastave"), table([1790,2460,1570,960,1110,1126],[
      ["Ustanova i semestar","Kolegij","Oblik i studij","Ocjena","Broj odgovora","Odaziv"],
      ...grades.map(h=>[join([h.ustanova,h.semestar]),h.kolegij,join([h.oblik,h.studij]),decimal(h.ocjena),h.odgovora,participation(h)])
    ],true,[3,4,5]));
    proza(c.ankete,null,general.anketa?.vrijednost);
    proza(analysis.nastava);
    if (theses.length) out.push(subhead("Obrane pod mentorstvom i komentorstvom"), table([2780,4740,1496],[
      ["Datum i ustanova","Student, naslov i vrsta rada","Uloga"],
      ...theses.map(m=>[join([M.hrDatum(m.datum),m.ustanova]),join([m.student,m.naslov,m.vrsta]),
        join([m.uloga,m.izvan_a1===true?"Izvan A1 po odabiru korisnika":""])])
    ],true));
    if(list(subject.recenzije).length) out.push(subhead("Recenzije znanstvenih radova za provjeru"),table([1280,3250,1696,2790],[
      ["Rad","Časopis ili zbornik","Dovršeno","Stanje prema unosu"],
      ...subject.recenzije.map(r=>[r.oznaka,r.casopis||"—",r.datum_tekst||M.hrDatum(r.datum)||"—",r.vrsta==="poziv"?"Poziv":r.vrsta==="potvrda"?"Provjeriti potvrdu":"Čeka potvrdu"])
    ],true));
    discuss(11,12,14,15);
    explanations([...Object.values(general),...list(subject.horizontalni)]);
    if (dokazIzvoz) out.push(...dokazIzvoz.opci(general,null,D,FONT),
      ...dokazIzvoz.horizontalni(subject.horizontalni,null,D,FONT),...dokazIzvoz.mentorstva(theses,D,FONT));
    proza(c.doprinosi,contributions.length ? "" : "Opisati doprinose i navesti priložene dokaze.");
    if (contributions.length) out.push(table([1250,3270,4496],[["Oznaka","Doprinos","Opis"],
      ...contributions.map(d=>[d.oznaka,d.naziv,d.ostvareno])],true));
    explanations(contributions);
    for (const d of contributions) out.push(...evidenceNotes(d));
    if (dokazIzvoz) out.push(...dokazIzvoz.formulacije(subject,null,D,FONT,uputnice));
    proza(analysis.doprinosi);
    proza(c.misljenje3,"Upisati mišljenje o ostalim doprinosima.");
    title(1,"4. ZAKLJUČAK, MIŠLJENJE I PRIJEDLOG STRUČNOG POVJERENSTVA");
    if (clean(analysis.zakljucak)) {
      out.push(subhead("Nacrt obrazloženja zaključka za provjeru"));
      proza(analysis.zakljucak);
    }
    proza(c.zakljucak,"Navesti primijenjene kriterije, obrazloženje i prijedlog povjerenstva.");
    out.push(line(join([pr.mjesto,c.datumMisljenja || c.mjesec || missing("Datum mišljenja")],", "),{keepNext:true,keepLines:true}));
    members.forEach((m,i)=>out.push(line(roles[i],{keepNext:true,spacing:{before:130,after:620}}),
      line("________________________________",{keepNext:true}),line(m,{keepNext:i<members.length-1,keepLines:true})));
    if (committee) {
      const index=proofIndex(subject,null,meta);
      if (index.rows.length) {
        title(1,"KAZALO DOKAZNIH ISPRAVA",true);
        out.push(proofTable(index.rows),...reviewedProofs(index.rows));
        writeDescriptions(index.rows);
      }
      return render(out,"Ručni nacrt za povjerenstvo.");
    }
    function writeDescriptions(rows) {
      if (!expanded) return;
      for (const row of rows.filter(r=>clean(r.opis))) {
        out.push(subhead(join([row.code,proofName(row)]," · ")));
        body(row.opis);
      }
    }
    title(1,"PRILOZI I RADNI LIST ZA DOPUNE",true);
    out.push(note("Nazivi služe za povezivanje s izvornicima u spisu. Stanje isprave unosi korisnik. Radni list provjeriti i ukloniti prije potpisa."));
    if (items.length) out.push(table([820,3050,1600,3546],[["Br.","Dopuna","Stanje","Podaci i isprave"],
      ...items.map(s=>[s.broj || s.oznaka || s.id,s.naziv,state(s.stanje),
        join([s.tekst || s.rjesava,provjeraDatuma(s,subject),...filesOf(s).map(proofName)])])],true));
    const records = [...papers,...list(subject.raniji_radovi),...contributions,...Object.values(general),
      ...list(subject.mentorstva),...list(subject.horizontalni),...list(subject.citiranost),subject.raniji_bodovi,c];
    const rows = records.filter(Boolean).flatMap(r=>filesOf(r).map(d=>[r.oznaka || r.naziv || r.uloga || r.baza,proofName(d)]));
    if (rows.length) out.push(table([2405,6611],[["Oznaka","Povezana isprava"],...rows],true));
    if (expanded) {
      const printed = new Set();
      for (const record of [...records,...items].filter(Boolean)) for (const d of filesOf(record)) {
        const key = proofKey(d)+"|"+clean(d.opis);
        if (!clean(d.opis) || printed.has(key)) continue;
        printed.add(key);
        out.push(subhead(join([record.oznaka || record.naziv,proofName(d)]," · ")));
        body(d.opis);
      }
    }
    if (!items.length && !rows.length) body("Dopune i isprave još nisu unesene.");
    register(out,meta);
    return render(out,"Ručni nacrt za provjeru.");
  }
  const api = {
    dokument,
    provjeraDatuma,ukljuciAnalizu,
    async rucno(...args) {return D.Packer.toBlob(rucniDokument(...args));},
    async rucnoMedjuspremnik(...args) {return D.Packer.toBuffer(rucniDokument(...args));},
    async izradi(...args) {return D.Packer.toBlob(dokument(...args));},
    async izradiMedjuspremnik(...args) {return D.Packer.toBuffer(dokument(...args));}
  };
  if (node) module.exports = api;
  else root.ZVANJE.odbor = api;
})(typeof window !== "undefined" ? window : globalThis);
