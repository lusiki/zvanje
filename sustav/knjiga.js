/* Knjiga dokaza. Ista se datoteka uvrštava samo jednom. Popis za dijeljenje
   ne dira predmet ni privatnu arhivu. Raspon nastaje tek nakon provjere izvora. */
(function(root){
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const Z=root.ZVANJE||{},D=node?require("./datoteke.js"):Z.datoteke;
  const F=node?require("./formulacije.js"):Z.formulacije;
  const list=a=>Array.isArray(a)?a:[];
  const clean=t=>typeof t==="string"?t.replace(/[\x00-\x1f\x7f\s]+/gu," ").trim().normalize("NFC"):"";
  const base=t=>clean(t).split(/[\\/]/).pop();
  const unique=a=>[...new Set(a.filter(Boolean))];
  const title={
    5:"Kategorizacija zbornika",6:"Časopisi i zastupljenost radova u bazama",
    7:"Citiranost i bibliometrijski pokazatelji",8:"Nastavno opterećenje",
    9:"Studentsko vrednovanje nastave",10:"Nastavni doprinos i mentorstva",
    11:"Projekti i recenziranje projekata",12:"Znanstveni skupovi i odbori",
    13:"Urednički, recenzentski i drugi stručni rad",14:"Društvena misija i popularizacija znanosti",
    15:"Životopis, prethodni izbori i postupak",16:"Doktorat znanosti",17:"Bibliografija, CroRIS i preslike radova"
  };
  const roles={zbornik:5,baza:6,citati:7,nastava:8,anketa:9,mentorstvo:10,projekt:11,skup:12,
    urednistvo:13,recenzija:13,misija:14,postupak:15,doktorat:16,croris:17,prihvat:17,rad:17};
  const ledger={5:16,8:7,9:17,10:17,11:8,12:9,13:17,15:13,16:17,
    radovi:17,suautori:17,mentorstva:10,urednistvo:13,projekti:11,nastupno:10,D01:15,D02:7,D03:8,D04:15};
  const general={doktorat:16,upisnik:15,croris:17,nastava:8,anketa:9,nastupno_predavanje:10,dodatni_uvjeti:15};
  const slotFor={5:"8",6:"8",7:"8",8:"11",9:"12",10:"mentorstvo",11:"14",12:"14",13:"15",14:"14",15:"4",16:"5",17:"16"};
  const number=x=>Number.isInteger(x)&&Object.hasOwn(title,x)?x:null;
  function link(t){
    try{
      const u=new URL(t);
      if(u.protocol==="https:"&&!u.username&&!u.password&&u.href.length<=2048)return u.href;
    } catch { /* Poveznica nije valjana. */ }
    return "";
  }
  function kriterij(x){
    const posebni=x.rezim==="prijelazni"?{B1:12,B2:12,B3:11,B4:11,B7:11,B8:12,B11:14}:
      {B1:12,B3:12,B6:11,B7:12,B8:14,B11:11};
    return /^A/.test(x.oznaka)?10:/^C/.test(x.oznaka)?14:posebni[x.oznaka]||13;
  }
  const key=d=>clean(d.sha256)||clean(d.prilog)||clean(d.datoteka)||clean(d.url)||clean(d.id)||clean(d.naziv);
  const preference=(p,d)=>Object.hasOwn(p.knjiga||{},key(d))?p.knjiga[key(d)]||{}:{};
  const granice={mjesto:160,izvadak:1000};
  function validate(p){
    const obj=p?.knjiga;
    if(obj==null)return [];
    if(typeof obj!=="object"||Array.isArray(obj))return ["Provjerite oblik kazala dokaznih isprava."];
    for(const [id,d] of Object.entries(obj)){
      if(!id||!d||typeof d!=="object"||Array.isArray(d)||
        (d.prilog_broj!==undefined&&!number(d.prilog_broj))||
        ["pregledano","privatno"].some(k=>d[k]!==undefined&&typeof d[k]!=="boolean"))
        return ["Provjerite oznaku priloga, pregled izvora i postavku dijeljenja."];
      for(const [k,max] of Object.entries(granice)){
        const t=d[k];
        if(t===undefined)continue;
        if(typeof t!=="string"||t.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(t))
          return [(k==="mjesto"?"Mjesto u izvorniku":"Izvadak")+" može imati do "+max+" znakova."];
      }
      const m=clean(d.mjesto).match(/^(?:(?:str\.?|stranice?|stranica)\s*)?(-?\d+)\.?(?:\s*(?:[-–—]|do)\s*(-?\d+)\.?)?$/iu);
      if(m&&(+m[1]<1||!Number.isSafeInteger(+m[1])||m[2]&&(+m[2]<+m[1]||!Number.isSafeInteger(+m[2]))))
        return ["Navedite pozitivan broj stranice ili rastući raspon u izvorniku."];
    }
    return [];
  }
  const privatno=(p,d)=>preference(p,d).privatno===true||d.privatno===true;
  function route(p,{obj,d,vrsta,k}){
    const pref=preference(p,d), manual=number(pref.prilog_broj)||number(d.prilog_broj);
    let primary=manual || number(roles[d.uloga]), slot="";
    const tag=clean(d.oznaka_rada);
    const kind=clean(d.uloga),name=base(d.naziv||d.datoteka).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
    let code="",guess=d.predlozen_prilog===true&&!number(pref.prilog_broj);
    switch(vrsta){
      case "doprinos": primary||=kriterij(obj);code=k;break;
      case "rad": case "raniji_rad":
        code=k;
        if(!primary){
          // Samo za starije priloge bez označene uloge. Konačan izbor pripada korisniku.
          primary=/citiranost|citiranju/.test(name)?7:/scopus|quartil|kvartil|indeksiran|zastupljenost|bibliometrij|sjr\b/.test(name)?6:
            obj.zbornik&&/kategoriz|impresum|odbor|naslovnic/.test(name)?5:17;
          guess=true;
        }
        break;
      case "odbor": case "dopuna": case "evidencija":
        if(!primary && String(k)==="16"){
          primary=/\bcv\b|zivotopis|biografij|curriculum|zaposlenj|ugovor/.test(name)?15:17;
          guess=true;
        }
        primary||=number(ledger[k])||15;
        if(/^\d+$/.test(k))slot=String(k);
        if(k==="mentorstva")code="A1";
        break;
      case "mentorstvo":primary||=10;code="A1";break;
      case "horizontalni":primary||=15;code=k;break;
      case "citiranost":primary||=7;code=k;break;
      case "opci":primary||=number(general[k])||15;slot=({croris:"13",upisnik:"7"})[k]||"";break;
      case "recenzija":primary||=13;code=k;break;
      default:primary||=15;
    }
    if(kind==="croris")slot="13";
    else if(kind||manual)slot=slotFor[primary];
    return {primary,slot:slot||slotFor[primary],code:clean(code),tag,guess,role:kind||Object.keys(roles).find(x=>roles[x]===primary)};
  }
  // Naslov dokaza u obrascu rada može se kasnije promijeniti. Uloga se pamti
  // pri prvom povezivanju, a korisnik je može promijeniti u kazalu.
  function novaVeza(p,vrsta,k,obj,d){
    if(!["rad","raniji_rad"].includes(vrsta)&&!(["odbor","evidencija"].includes(vrsta)&&String(k)==="16"))return d;
    const {primary,guess}=route(p,{vrsta,k,obj,d});
    return {...d,prilog_broj:primary,predlozen_prilog:guess,ime_izvornika:base(d.naziv)};
  }
  // Ne izlaži potvrdu čiji je jedini izvor korisnik izostavio iz kopije.
  function hidden(p,all){
    const off=new Set(all.filter(({d})=>privatno(p,d)).map(({d})=>key(d)));
    for(const {d} of all)if(d.potvrda&&off.has(d.potvrda.sha256))off.add(key(d));
    return off;
  }
  function zaDijeljenje(src){
    const p=structuredClone(src),all=D.izvoriPredmeta(p),off=hidden(p,all);
    const names=new Set();
    const fold=t=>clean(t).toLocaleLowerCase("hr");
    for(const {d} of all)if(off.has(key(d))){
      for(const value of [base(d.naziv),base(d.ime_izvornika),base(d.datoteka),clean(d.url)])
        if(value)names.add(fold(value));
    }
    const containsPrivate=t=>{
      const value=fold(t);
      return !!value&&[...names].some(name=>value.includes(name));
    };
    delete p.dorade;delete p.portfelj;
    for(const [id,r] of Object.entries(p.knjiga||{})){
      if(off.has(id))delete p.knjiga[id];
      else if(!r.pregledano){delete r.mjesto;delete r.izvadak;}
    }
    p.radovi=list(p.radovi).filter(r=>r.izvan_vrednovanja!==true);
    for(const x of Object.values(p.evidencija||{})){
      delete x.biljeska;delete x.predaje;delete x.dopis;delete x.izvornik;
    }
    for(const obj of new Set(all.map(x=>x.obj))){
      for(const field of ["dokazi","datoteke"])if(Array.isArray(obj[field])){
        obj[field]=obj[field].filter(d=>{
          if(!d||!off.has(key(d)))return true;
          if(obj.opis_iz_potvrde===d.id && d.potvrda && clean(obj.ostvareno)===clean(d.potvrda.obrazlozenje)){
            delete obj.ostvareno;delete obj.opis_iz_potvrde;
          }
          return false;
        });
      }
      if(obj.datoteka&&off.has(clean(obj.datoteka)))delete obj.datoteka;
    }
    for(const kind of ["nastava","anketa"]){
      const o=p.opci_uvjeti?.[kind];
      for(const row of [...list(o?.redovi),...list(o?.zbrojevi)])if(off.has(row.izvor_sati?.sha256))delete row.izvor_sati.naziv;
    }
    for(const r of [...p.radovi,...list(p.raniji_radovi)]){
      const x=r.prikaz;
      if(x&&containsPrivate(x.dokaz)){
        // Uvoz dodaje ime potvrde u zasebnom retku. Ako je dio rečenice,
        // izostavi polje umjesto izmjene smisla teksta u kopiji za predaju.
        const kept=x.dokaz.split(/\r?\n/).filter(line=>!names.has(fold(line))).join("\n").trim();
        x.dokaz=containsPrivate(kept)?"":kept;
      }
      if(r.procjena){
        for(const k of ["potvrda","izvor"])if(containsPrivate(r.procjena[k]))r.procjena[k]="";
      }
      if(r.iz_izvjesca&&containsPrivate(r.iz_izvjesca.naziv))delete r.iz_izvjesca.naziv;
      if(containsPrivate(r.datoteka))delete r.datoteka;
    }
    return p;
  }
  function manifest(p,{rezim,prikaziPrivatno=false}={}){
    const all=D.izvoriPredmeta(p), off=hidden(p,all),map=new Map();
    const approved=new Set(F.izvori(p).filter(x=>F.ukljucen(x,rezim)).map(x=>x.d));
    const publicKeys=new Set(all.filter(({obj})=>!obj.izvan_vrednovanja).map(({d})=>key(d)));
    for(const row of all){
      const {obj,d,vrsta}=row, id=key(d);
      if(!id||!publicKeys.has(id)||obj.izvan_vrednovanja===true || (off.has(id)&&!prikaziPrivatno))continue;
      if(rezim&&vrsta==="doprinos"&&obj.rezim&&obj.rezim!==rezim)continue;
      const r=route(p,row),url=link(d.url||d.potvrda?.url),pref=preference(p,d);
      const pregledano=pref.pregledano===true&&!validate({knjiga:{[id]:pref}}).length;
      const naziv=base(d.naziv||d.datoteka)||clean(d.naslov)||url||"Isprava bez naslova";
      const item=map.get(id)||{kljuc:id,id:d.id||"",naziv,prilog:d.prilog||"",sha256:d.sha256||"",datoteka:clean(d.datoteka),
        url,uloga:r.role,vrsta:d.vrsta||"",velicina:d.velicina||0,oznake:[],prilozi:[],veze:[],izvori:[],opisi:[],navodi:[],
        pregledano,mjesto:pregledano?clean(pref.mjesto):"",rucniIzvadak:pregledano?clean(pref.izvadak):"",
        pocetak:null,kraj:null,privatno:off.has(id),zakljucano:d.privatno===true,prijedlog:false,
        stanje:d.nepotpuno?"Nepotpun zapis":d.prilog?"Priloženo za provjeru":url?"Poveznica":"Bez datoteke"};
      if(d.prilog&&!item.prilog)item.prilog=d.prilog;
      if(!item.url)item.url=url;
      if(d.privatno===true)item.zakljucano=true;
      item.prijedlog||=r.guess;
      item.izvori=unique([...item.izvori,d.prilog]);
      item.prilozi=unique([...item.prilozi,r.primary]);
      item.oznake=unique([...item.oznake,r.code,r.tag,...list(d.oznake).map(clean)]);
      item.veze=unique([...item.veze,clean(row.uz)]);
      item.opisi=unique([...item.opisi,clean(d.opis)]);
      const quote=!d.nepotpuno&&d.potvrda?.potvrdjeno?d.potvrda.isjecak:approved.has(d)?d.nacrt_izvora.izvadak:"";
      item.navodi=unique([...item.navodi,clean(quote)]);
      item.opis=item.opisi.join(" · ");
      item.izvadak=unique([item.rucniIzvadak,...item.navodi]).join(" · ");
      map.set(id,item);
    }
    // Poveži recenzije s potvrdama i kod više radova na jednoj potvrdi.
    for(const r of list(p.recenzije))for(const hash of list(r.izvori)){
      const e=map.get(hash);
      if(e)e.oznake=unique([...e.oznake,clean(r.oznaka)]);
    }
    const records=[...map.values()];
    return records.sort((a,b)=>a.prilozi[0]-b.prilozi[0]||
      a.oznake.join(" ").localeCompare(b.oznake.join(" "),"hr",{numeric:true})||
      a.naziv.localeCompare(b.naziv,"hr",{numeric:true})).map((r,i)=>({...r,
        id:"I"+String(i+1).padStart(3,"0"),tip:r.uloga,uloga:title[r.prilozi[0]]}));
  }
  const nadji=(m,d)=>d?list(m).find(e=>e.kljuc===(d.kljuc||key(d))||(d.prilog&&list(e.izvori).includes(d.prilog)))||null:null;
  const raspon=e=>e&&Number.isInteger(e.pocetak)&&e.kraj>=e.pocetak?
    String(e.pocetak)+(e.pocetak===e.kraj?"":"–"+e.kraj):"";

  // Sva su odredišta unutarnja osim izričito prikazanih javnih poveznica.
  async function izradi(p,{dohvati=D.dohvati,rezim,progress=()=>{},signal}={}){
    const L=node?require("./pdf-lib.min.js"):root.PDFLib;
    const fonts=node?require("./fontkit.min.js"):root.fontkit;
    const ttf=node?require("./knjiga-font.js"):Z.knjigaFont;
    if(!L||!fonts||!ttf)throw Error("Nedostaju knjižnice za PDF. Ponovno otvorite aplikaciju.");
    const entries=manifest(p,{rezim});
    if(!entries.length)throw Error("Za knjigu dokaza prvo priložite barem jednu javnu ispravu ili poveznicu.");
    const say=async msg=>{
      if(signal?.aborted)throw Error("Izrada knjige prekinuta je na zahtjev.");
      progress(msg);
      if(!node)await new Promise(r=>setTimeout(r,0));
    };
    await say("Pripremam kazalo za "+entries.length+" isprava…");
    const {PDFDocument,PDFName,PDFHexString,rgb,degrees}=L;
    const pdf=await PDFDocument.create(),ctx=pdf.context;
    pdf.registerFontkit(fonts);
    const font=await pdf.embedFont(ttf,{subset:false}),who=clean(p.pristupnik?.ime);
    pdf.setTitle(["Knjiga dokaza",who].filter(Boolean).join(" · "));
    pdf.setLanguage("hr-HR");
    const W=595.28,H=841.89,margin=45,width=W-2*margin;
    const black=rgb(.08,.11,.15),accent=rgb(.07,.23,.37),grey=rgb(.28,.34,.39),rule=rgb(.72,.76,.79);
    const glyphs=new Set(font.getCharacterSet()),widths=new Map();
    const text=t=>Array.from(clean(t)).map(c=>glyphs.has(c.codePointAt(0))?c:"?").join("");
    function measure(t,n){
      let sum=0;
      for(const c of t){
        if(!widths.has(c))widths.set(c,font.widthOfTextAtSize(c,1));
        sum+=widths.get(c);
      }
      return sum*n;
    }
    function shorten(t,n,max){
      let s=text(t);
      if(measure(s,n)<=max)return s;
      let a=0,b=s.length;
      while(a+1<b){const m=Math.floor((a+b)/2);if(measure(s.slice(0,m)+"…",n)<=max)a=m;else b=m;}
      return s.slice(0,a)+"…";
    }
    function wrap(raw,n,max){
      const out=[];
      let s="";
      for(const word of text(raw).split(" ")){
        if(s&&measure(s+" "+word,n)>max){out.push(s);s="";}
        if(measure(word,n)>max){
          for(const c of word){if(measure(s+c,n)>max){out.push(s);s="";}s+=c;}
        }else s+=(s?" ":"")+word;
      }
      out.push(s);
      return out;
    }
    function draw(page,t,x,y,size,color=black,extra={}){
      const s=text(t);
      if(s)page.drawText(s,{font,size,color,x,y,...extra});
    }
    const bar=(page,y)=>page.drawLine({start:{x:margin,y},end:{x:W-margin,y},thickness:.6,color:rule});
    const right=(page,t,y,size)=>draw(page,t,W-margin-measure(t,size),y,size,accent);
    const center=(page,t,y,size,color)=>draw(page,t,(W-measure(t,size))/2,y,size,color);
    function go(page,rect,to){
      if(!to)return;
      const link={Type:"Annot",Subtype:"Link",Rect:rect,Border:[0,0,0],F:4};
      if(typeof to==="string")link.A={Type:"Action",S:"URI",URI:PDFHexString.fromText(to)};
      else link.Dest=[to.ref,"Fit"];
      page.node.addAnnot(ctx.register(ctx.obj(link)));
    }
    const warnings=[],startPages=new Map(),fail=(e,msg)=>{e.stanje=msg;warnings.push(e.naziv+" · "+msg);};
    let size=0;
    async function read(e){
      for(const fid of e.izvori){
        const src=await dohvati(fid);
        if(!src)continue;
        const b=src.podaci??src;
        const data=b instanceof Uint8Array?new Uint8Array(b).slice():new Uint8Array(b);
        if(!data.length)continue;
        if(data.length>D.NAJVECA_DATOTEKA)throw Error("Datoteka je veća od ograničenja za prilog.");
        const sum=Array.from(new Uint8Array(await root.crypto.subtle.digest("SHA-256",data)),n=>n.toString(16).padStart(2,"0")).join("");
        if(e.sha256&&e.sha256!==sum)throw Error("Otisak ne odgovara spremljenoj datoteci.");
        if(size+data.length>D.NAJVECA_ARHIVA)throw Error("Knjiga prelazi 400 MB. Izdvojite dio dokaza.");
        size+=data.length;
        return data;
      }
      return null;
    }
    async function addSource(e,data){
      const pdfInput=/\.pdf$/i.test(e.naziv)||e.vrsta==="application/pdf";
      if(pdfInput){
        let src;
        try{src=await PDFDocument.load(data,{updateMetadata:false});}
        catch{throw Error("PDF je oštećen ili zaštićen. Priložite čitljivu presliku.");}
        if(src.getPageCount()<1||src.getPageCount()+pdf.getPageCount()>4000)throw Error("Provjerite broj stranica PDF-a. Knjiga može imati do 4.000 stranica izvornika.");
        for(const page of src.getPages()){
          const b=page.getCropBox();
          if(![b.x,b.y,b.width,b.height].every(Number.isFinite)||b.width<1||b.height<1)throw Error("PDF nema čitljive dimenzije stranice.");
          // Ne kopiramo radnje, skrivena polja, privitke ni vanjske skripte.
          for(const name of ["AA","Annots","PresSteps","Metadata","PieceInfo","AF","Thumb"])page.node.delete(PDFName.of(name));
        }
        const copied=await pdf.copyPages(src,src.getPageIndices());
        for(const page of copied)pdf.addPage(page);
        return "Preslika PDF-a";
      }
      if(/\.(?:png|jpe?g)$/i.test(e.naziv)||/^image\/(?:jpeg|png)$/.test(e.vrsta)){
        const png=data[0]===137&&data[1]===80;
        if(png&&data.length>=24){
          const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
          if(view.getUint32(16)*view.getUint32(20)>32000000)throw Error("Smanjite sliku na najviše 32 milijuna piksela.");
        }
        const img=await (png?pdf.embedPng(data):pdf.embedJpg(data));
        const dims=img.scaleToFit(width,H-2*margin), page=pdf.addPage([W,H]);
        page.drawImage(img,{...dims,x:(W-dims.width)/2,y:(H-dims.height)/2});
        return "Slika";
      }
      if(/\.(?:txt|xml)$/i.test(e.naziv)){
        if(data.length>500000)throw Error("Tekst je predug. Pretvorite izvor u PDF.");
        const raw=new TextDecoder("utf-8",{fatal:true}).decode(data);
        if(!raw.trim())throw Error("Prazan tekst.");
        const rows=raw.split(/\r?\n/).flatMap(s=>wrap(s,11.5,width));
        if(rows.length>5000)throw Error("Tekst ima previše redaka. Pretvorite izvor u PDF.");
        let page;
        for(const [j,line] of rows.entries()){
          if(j%47===0){
            page=pdf.addPage([W,H]);
            draw(page,shorten("Prijepis · "+e.naziv,11,width),margin,H-42,11,accent);
            bar(page,H-51);
          }
          draw(page,line,margin,H-73-15*(j%47),11.5);
        }
        return "Tekstualni prijepis";
      }
      throw Error("Za uvrštavanje preslike priložite PDF, JPG, PNG, TXT ili XML.");
    }
    for(const [i,e] of entries.entries()){
      await say("Pripremam ispravu "+(i+1)+" od "+entries.length+" · "+e.naziv);
      if(!e.izvori.length){
        if(!e.url)fail(e,"Nedostaje datoteka.");
        continue;
      }
      const before=pdf.getPageCount();
      try{
        const data=await read(e);
        if(!data)throw Error("Izvornik nedostaje. Vratite ga iz arhive.");
        const type=await addSource(e,data);
        e.stanje=type+(e.sha256?" · otisak provjeren":" · bez spremljenog otiska");
        startPages.set(e,{first:before,n:pdf.getPageCount()-before});
      }catch(err){
        while(pdf.getPageCount()>before)pdf.removePage(pdf.getPageCount()-1);
        const reason=clean(err?.message);
        fail(e,/^(Datoteka|Otisak|Knjiga|PDF |Provjerite|Smanjite|Tekst|Prazan|Za uvrštavanje|Izvornik)/.test(reason)?reason:"Prilog nije čitljiv. Provjerite izvornik.");
      }
    }
    await say("Slažem kazalo i povezujem stranice…");
    // Kazalo se prijelomi prije numeracije. Neispravna datoteka ne zauzima
    // izmišljenu stranicu i nikad ne dobiva raspon u Wordu.
    const rows=[];
    let y=H-105,idx=1,previous=0;
    for(const e of entries){
      const g=e.prilozi[0], newGroup=previous!==g;
      const heading=wrap(e.naziv,12,width-122).slice(0,3);
      if(heading.join(" ").length<text(e.naziv).length)heading[heading.length-1]=shorten(heading.at(-1),12,width-136)+"…";
      const flags=unique([...e.oznake,...(e.prilozi.length>1?["Prilozi "+e.prilozi.join(", ")]:[])]).join(", ");
      const status=[shorten(flags,10,(width-55)*3),e.stanje,e.pregledano?"Autor je pregledao izvor":"Pregled autora nije označen"].filter(Boolean).join(" · ");
      const lines=wrap(status,10,width-55);
      if(e.mjesto)lines.push(...wrap("Mjesto u izvorniku · "+e.mjesto,10,width-55));
      const note=e.rucniIzvadak?wrap("Izvadak · "+e.rucniIzvadak,10,width-55):[];
      const rest=e.navodi.filter(x=>x!==e.rucniIzvadak).join(" · ")||e.opis;
      if(rest&&rest!==e.rucniIzvadak)note.push(shorten(rest,10,width-55));
      const h=heading.length*15+lines.length*13+note.length*14+(e.url?14:0)+19;
      if(y-h-(newGroup?32:0)<63){idx++;y=H-105;previous=0;}
      const group=previous!==g;
      if(group)y-=32;
      previous=g;
      rows.push({e,idx,group,y,h,heading,lines,note});
      y-=h;
    }
    const front=idx+1;
    for(let i=0;i<front;i++)pdf.insertPage(i,[W,H]);
    for(const [e,v] of startPages){
      e.pocetak=front+v.first+1;e.kraj=e.pocetak+v.n-1;
    }
    const pages=pdf.getPages(),cover=pages[0];
    const count=pages.length;
    const heading=shorten(clean(p.pristupnik?.ustanova),13,width);
    center(cover,heading,H-101,13,grey);
    bar(cover,H-139);
    center(cover,"Knjiga dokaza",H-321,34,accent);
    center(cover,"Prilozi 5–17 uz izvješće stručnog povjerenstva",H-358,16,black);
    center(cover,shorten(who,21,width),H-424,21,black);
    center(cover,"Otvori kazalo",H-513,14,accent);
    go(cover,[210,H-526,W-210,H-494],pages[1]);
    bar(cover,178);
    center(cover,"Zapisa u kazalu "+entries.length+"   ·   Uvrštenih preslika i prijepisa "+startPages.size+"   ·   Stranica "+count,151,11,grey);
    if(warnings.length)center(cover,"Provjerite zapise bez preslike u kazalu ("+warnings.length+").",127,12,accent);
    center(cover,"Preslike služe za pregled. Vjerodostojnost potpisa provjerava se na izvornoj datoteci.",93,11,grey);
    center(cover,"Prijepisi mogu imati drukčiji raspored od izvornika.",75,11,grey);
    for(let n=1;n<front;n++){
      const page=pages[n];
      draw(page,"Kazalo dokaznih isprava",margin,H-51,21,accent);
      draw(page,"Brojevi zdesna označuju stranice ove knjige. Odaberite naslov za otvaranje preslike.",margin,H-73,10.5,grey);
      bar(page,H-85);
      bar(page,49);
      draw(page,shorten(who,10,width-110),margin,31,10,grey);
      right(page,(n+1)+" / "+count,31,10);
    }
    for(const r of rows){
      const {e,idx,group,y,h,heading,lines,note}=r,page=pages[idx];
      if(group)draw(page,"Prilog "+e.prilozi[0]+". "+title[e.prilozi[0]],margin,y+11,13,accent);
      let at=y-9;
      draw(page,e.id,margin,at,10,grey);
      right(page,raspon(e)||"—",at,11.5);
      for(const line of heading){draw(page,line,margin+49,at,12,e.pocetak?accent:black);at-=15;}
      for(const line of lines){draw(page,line,margin+49,at,10,grey);at-=13;}
      for(const line of note){draw(page,line,margin+49,at,10);at-=14;}
      if(e.pocetak)go(page,[margin,at+2,W-margin,y+4],pages[e.pocetak-1]);
      if(e.url){
        draw(page,shorten(e.url,10,width-56),margin+49,at,10,accent);
        go(page,[margin+49,at-2,W-margin,at+10],e.url);
      }
      page.drawLine({start:{x:margin+49,y:y-h+8},end:{x:W-margin,y:y-h+8},color:rule,thickness:.35});
      if(!e.pocetak)continue;
      for(let n=e.pocetak;n<=e.kraj;n++){
        const pg=pages[n-1],box=pg.getCropBox(),{x,y:b,width:w,height:v}=box;
        const turn=((pg.getRotation().angle%360)+360)%360;
        const horizontal=turn===0||turn===180;
        const scale=Math.min(2,Math.max(.25,(horizontal?w:v)/W));
        const gap=26*scale;
        // Dodaj zasebnu traku izvan izvorne stranice, uključujući skenove pod 90°.
        const area=turn===90?[x,b,w+gap,v]:turn===180?[x,b,w,v+gap]:turn===270?[x-gap,b,w+gap,v]:[x,b-gap,w,v+gap];
        const stripe=turn===90?[x+w,b,x+w+gap,b+v]:turn===180?[x,b+v,x+w,b+v+gap]:turn===270?[x-gap,b,x,b+v]:[x,b-gap,x+w,b];
        const tx=turn===90?x+w+gap*.63:turn===180?x+w-15*scale:turn===270?x-gap*.63:x+15*scale;
        const ty=turn===90?b+15*scale:turn===180?b+v+gap*.63:turn===270?b+v-15*scale:b-gap*.63;
        pg.setMediaBox(...area);pg.setCropBox(...area);
        const label="Kazalo   ·   "+n+" / "+count+"   ·   "+e.id+"   ·   Prilog "+e.prilozi.join(", ")+"   ·   "+e.naziv;
        draw(pg,shorten(label,10*scale,(horizontal?w:v)-30*scale),tx,ty,10*scale,accent,{rotate:degrees(turn)});
        go(pg,stripe,page);
      }
    }
    // Standardna PDF knjižna oznaka za kazalo, prilog i pojedinu presliku.
    const bookmarks=[{label:"Kazalo",page:pages[1],children:[]}];
    for(const {e,idx} of rows){
      let group=bookmarks.at(-1);
      if(group.id!==e.prilozi[0]){
        group={id:e.prilozi[0],label:e.prilozi[0]+". "+title[e.prilozi[0]],page:pages[idx],children:[]};
        bookmarks.push(group);
      }
      group.children.push({label:e.id+" · "+e.naziv,page:e.pocetak?pages[e.pocetak-1]:pages[idx]});
    }
    const outline=ctx.obj({Type:"Outlines"}),ref=ctx.register(outline);
    function tree(parent,items){
      const refs=items.map(()=>ctx.nextRef());
      for(const [i,a] of items.entries()){
        const data={Title:PDFHexString.fromText(a.label),Parent:parent,Dest:[a.page.ref,"Fit"]};
        if(i>0)data.Prev=refs[i-1];
        if(i<refs.length-1)data.Next=refs[i+1];
        if(a.children?.length)Object.assign(data,tree(refs[i],a.children));
        ctx.assign(refs[i],ctx.obj(data));
      }
      return {First:refs[0],Last:refs.at(-1),Count:parent===ref?items.length:-items.length};
    }
    for(const [k,v] of Object.entries(tree(ref,bookmarks)))outline.set(PDFName.of(k),ctx.obj(v));
    pdf.catalog.set(PDFName.of("Outlines"),ref);
    await say("Spremam PDF · "+count+" stranica…");
    const bytes=await pdf.save({addDefaultPage:false,objectsPerTick:150});
    return {bytes,manifest:entries,stranice:count,upozorenja:warnings};
  }
  const api={manifest,izradi,nadji,raspon,privatno,zaDijeljenje,route,novaVeza,validate,granice,naslovi:title};
  if(node)module.exports=api;
  else Z.knjiga=api;
})(globalThis);
