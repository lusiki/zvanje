/* Osobni izbor rezultata kroz karijeru. Nije ulaz u ocjenu niti dio izvješća. */
(function(Z){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const S=node?require("./stol.js"):Z.stol,F=node?require("./formulacije.js"):Z.formulacije;
  const {e,tekst}=S;
  const podrucja={rad:"Znanstveni i stručni rad",istrazivanje:"Istraživački rad i otvorena znanost",
    nastava:"Nastava i mentorstva",drustvo:"Suradnja i društveni doprinos",vodjenje:"Vođenje i akademska služba",ostalo:"Ostala postignuća"};
  const veza=d=>d?.id&&d?.sha256?d.id+"."+d.sha256:"";
  const kratko=(s,n)=>typeof s==="string"&&s.length<=n;
  function provjeriPortfelj(p){
    const a=p?.portfelj,ids=new Set();
    if(a==null || Array.isArray(a)&&a.length<=1000&&a.every(x=>x&&kratko(x.id,100)&&/^[\w-]+$/.test(x.id)&&!ids.has(x.id)&&ids.add(x.id)
      &&typeof x.podrucje==="string"&&Object.hasOwn(podrucja,x.podrucje)&&kratko(x.godina,4)&&/^(?:\d{4})?$/.test(x.godina)
      &&kratko(x.rezultat,1200)&&x.rezultat.trim()&&kratko(x.dokaz,1000)&&kratko(x.vaznost,4000)&&kratko(x.izvor,200)&&typeof x.odabran==="boolean"))return [];
    return ["Provjerite zapise akademskog portfelja."];
  }
  function prijedlozi(p){
    const a=[];
    const da=(podrucje,rezultat,godina,dokaz,d)=>{
      if(!tekst(rezultat))return;
      a.push({podrucje,rezultat:tekst(rezultat).slice(0,1200),godina:String(godina||"").match(/\d{4}/)?.[0]||"",
        dokaz:tekst(dokaz).slice(0,1000),izvor:veza(d),vaznost:""});
    };
    for(const r of p.radovi||[])da("rad",r.naslov,r.godina,r.doi?"DOI "+r.doi:r.izdanje,!r.izvan_vrednovanja&&r.dokazi?.find(veza));
    for(const k of p.opci_uvjeti?.nastava?.redovi||[])if(k.kolegij)da("nastava",k.kolegij,k.godina,k.ustanova);
    for(const k of p.mentorstva||[])da("nastava",k.naslov||"Mentorstvo",k.datum,"",k.dokazi?.find(veza));
    for(const k of p.doprinosi||[])da(({A:"nastava",B:"istrazivanje",C:"drustvo"})[k.skupina]||"ostalo",k.ostvareno||k.naziv,"","",k.dokazi?.find(veza));
    for(const x of p.recenzije||[])if(x.casopis)da("vodjenje","Recenzija · "+x.casopis,x.datum,"");
    return a;
  }
  function odabrani(a){
    return a.filter(x=>x.odabran).sort((a,b)=>b.godina.localeCompare(a.godina));
  }
  function dokument(D,ime,a){
    const s=odabrani(a);
    if(!s.length)throw Error("Odaberite stavke za zaseban dokument.");
    const red=(text,size=23,bold=false,color="232D36")=>new D.Paragraph({spacing:{after:100},
      children:[new D.TextRun({text:String(text).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,""),size,bold,color,font:"Cambria"})]});
    const djeca=[red("Akademski portfelj",40,true),...(ime&&ime!=="Ime i prezime"?[red(ime,28)]:[])];
    for(const [k,n] of Object.entries(podrucja)){
      const xs=s.filter(x=>x.podrucje===k);if(!xs.length)continue;
      djeca.push(red(n,30,true,"1D4E9E"));
      for(const x of xs){
        djeca.push(red([x.godina,x.rezultat].filter(Boolean).join(" · "),25,true));
        if(x.dokaz)djeca.push(red("Dokaz · "+x.dokaz,21,false,"425367"));
        if(x.vaznost)djeca.push(...x.vaznost.split(/\r?\n/).map(t=>red(t)));
      }
    }
    return new D.Document({creator:"Zvanje",title:"Akademski portfelj",sections:[{children:djeca}]});
  }
  function portfelj({app,d,okvir,p,odabran}){
    const izvori=F.izvori(p).filter(x=>veza(x.d));
    const prijedlog=prijedlozi(p);
    const popis=()=>p.portfelj||[];
    const izvor=s=>{const a=izvori.filter(x=>veza(x.d)===s);return a.length===1?a[0]:null};
    let promjena=false;
    const el=s=>okvir.querySelector("#pf-"+s);
    const opcije=()=>Object.entries(podrucja).map(([v,n])=>'<option value="'+v+'">'+n+'</option>').join("");
    const moguZatvoriti=()=>!promjena||confirm("Zatvoriti bez spremanja stavke portfelja?");
    d.oncancel=ev=>{if(!moguZatvoriti())ev.preventDefault()};
    const upozori=ev=>{if(promjena&&d.open){ev.preventDefault();ev.returnValue=true}};
    d.addEventListener("close",()=>window.removeEventListener("beforeunload",upozori),{once:true});
    function prikazi(poruka=""){
      promjena=false;
      window.removeEventListener("beforeunload",upozori);
      const n=odabrani(popis()).length;
      okvir.innerHTML='<p class="tekst16">Odaberite rezultate iz cijele karijere. Ovdje možete opisati i radove izvan vrednovanja. Portfelj se čuva u predmetu i ne mijenja bodove.</p>'+
        '<div class="st-red"><button class="gumb puni" id="pf-dodaj">Dodaj rezultat</button><button class="gumb" id="pf-word"'+(n?"":" disabled")+'>Preuzmi portfelj u Wordu · '+n+'</button></div>'+
        '<p class="tekst">U zaseban Word ulaze ime, godina i javni tekst označenih stavki. Prilozi i privatne rasprave ostaju u predmetu.</p>'+
        '<p role="status" id="pf-poruka">'+e(poruka)+'</p>'+
        (popis().length?Object.entries(podrucja).map(([k,n])=>{
          const xs=popis().filter(x=>x.podrucje===k).sort((a,b)=>b.godina.localeCompare(a.godina));
          return xs.length?'<section class="stupac g12"><h3>'+n+'</h3>'+xs.map(x=>{
            const z=izvor(x.izvor);
            return '<article class="pf-red" data-pf="'+e(x.id)+'"><div class="st-red"><strong>'+e(x.godina||"Bez godine")+'</strong><span class="sitno">'+(x.odabran?"Za portfelj u Wordu":"Samo u predmetu")+'</span></div>'+
              '<div class="pf-podaci">'+[["Rezultat",x.rezultat],["Dokaz",x.dokaz],["Zašto je važno",x.vaznost]].map(([l,v])=>'<div><span class="oznaka">'+l+'</span><p class="tekst16">'+e(v||"—")+'</p></div>').join("")+'</div>'+
              '<div class="gumbi"><button class="gumb mali" data-pf-uredi>Uredi stavku</button>'+
              (z?'<button type="button" class="gumb mali" data-pf-izvor>Prikaži izvor</button>':x.izvor?'<span class="tekst">Izvor više nije dostupan ili oznaka nije jedinstvena.</span>':"")+'</div></article>';
          }).join("")+'</section>':"";
        }).join(""):'<div class="st-prazno"><h3>Rezultat · Dokaz · Zašto je važno</h3><p class="tekst16">'+(prijedlog.length?"Iz postojećih zapisa možete preuzeti početne podatke.":"Započnite radom, kolegijem, projektom ili drugim postignućem.")+'</p></div>');
      el("dodaj").onclick=()=>uredi();
      el("word").onclick=async ev=>{
        ev.target.disabled=true;
        try{
          const dat=await window.docx.Packer.toBlob(dokument(window.docx,p.pristupnik?.ime,popis()));
          if(d.open&&p===app.get())await app.preuzmi(dat,"Akademski portfelj.docx");
        }catch{if(el("poruka"))el("poruka").textContent="Izvoz nije uspio. Provjerite odabrane stavke."}
        finally{ev.target.disabled=false}
      };
      for(const a of okvir.querySelectorAll("[data-pf]")){
        const x=popis().find(z=>z.id===a.dataset.pf);
        a.querySelector("[data-pf-uredi]").onclick=()=>uredi(x);
        const b=a.querySelector("[data-pf-izvor]");
        if(b)b.onclick=()=>Z.formulacijeUI.prikaziIzvornik(izvor(x.izvor).d.id);
        if(x.id===odabran)a.scrollIntoView({block:"center"});
      }
    }
    function uredi(x){
      window.addEventListener("beforeunload",upozori);
      const zapamceno=JSON.stringify(popis());
      okvir.innerHTML='<form class="stupac g16" id="pf-form">'+(!x&&prijedlog.length?
        '<label class="polje">Preuzmi početne podatke<select id="pf-prijedlog"><option value="">Upiši samostalno</option>'+prijedlog.map((z,i)=>'<option value="'+i+'">'+e(tekst(z.godina,z.rezultat))+'</option>').join("")+'</select></label>':"")+
        '<div class="pf-izbor"><label class="polje">Područje<select name="podrucje">'+opcije()+'</select></label>'+
        '<label class="polje">Godina<input inputmode="numeric" name="godina" pattern="[0-9]{4}" maxlength="4" placeholder="2025"></label></div>'+
        '<label class="polje">Rezultat<textarea rows="2" name="rezultat" required maxlength="1200"></textarea></label>'+
        '<label class="polje">Dokaz za prikaz u portfelju<input name="dokaz" maxlength="1000" placeholder="Npr. naziv publikacije ili broj odluke"></label>'+
        '<label class="polje">Privatna veza s ispravom<select name="izvor"><option value="">Bez poveznice</option>'+
        (x?.izvor&&!izvor(x.izvor)?'<option value="'+e(x.izvor)+'">Raniji izvor nije dostupan</option>':"")+
        izvori.filter(r=>izvor(veza(r.d))).map(r=>'<option value="'+e(veza(r.d))+'">'+e(r.naziv+" · "+r.d.naziv)+'</option>').join("")+'</select></label>'+
        '<label class="polje">Zašto je važno?<textarea rows="4" name="vaznost" maxlength="4000" placeholder="Što ste učinili i tko je imao koristi?"></textarea></label>'+
        '<label><input type="checkbox" name="odabran"> Uvrsti u zaseban Word portfelj</label><p role="alert" id="pf-greska"></p>'+
        '<div class="gumbi"><button type="submit" class="gumb puni">Spremi stavku</button><button type="button" class="gumb" id="pf-odustani">Odustani</button>'+
        (x?'<button type="button" class="gumb" id="pf-ukloni">Ukloni iz portfelja</button>':"")+'</div></form>';
      const form=el("form"),f=form.elements;
      const kljucevi=["podrucje","godina","rezultat","dokaz","vaznost","izvor"];
      const napuni=y=>{for(const k of kljucevi)f[k].value=y[k]||""};
      if(x){napuni(x);f.odabran.checked=x.odabran}
      if(el("prijedlog")){
        const izbor=el("prijedlog");let prije="";
        izbor.onchange=()=>{
          if(promjena&&!confirm("Zamijeniti unesene podatke prijedlogom?")){izbor.value=prije;return}
          prije=izbor.value;
          napuni(prije===""?{podrucje:"rad"}:prijedlog[+prije]);
          f.odabran.checked=false;promjena=true;
        };
      }
      form.oninput=ev=>{if(ev.target!==el("prijedlog"))promjena=true};
      el("odustani").onclick=()=>{if(moguZatvoriti())prikazi()};
      function spremi(a,msg){
        try{
          if(zapamceno!==JSON.stringify(popis()))throw Error("Portfelj se promijenio. Ponovno otvorite stavku.");
          app.spremiPortfelj(p,a);prikazi(msg);
        }catch(err){el("greska").textContent=err.message}
      }
      if(x)el("ukloni").onclick=()=>{if(confirm("Ukloniti samo ovu stavku iz portfelja? Izvornik ostaje u predmetu."))spremi(popis().filter(y=>y!==x),"Stavka je uklonjena iz portfelja.")};
      form.onsubmit=ev=>{
        ev.preventDefault();
        const y={id:x?.id||Z.pohrana.noviId(),odabran:f.odabran.checked};
        for(const k of kljucevi)y[k]=f[k].value.trim();
        if(!y.rezultat){el("greska").textContent="Opišite rezultat.";return}
        spremi(x?popis().map(z=>z===x?y:z):[y,...popis()],"Stavka je spremljena.");
      };
      (el("prijedlog")||f.rezultat).focus();
    }
    prikazi();
  }
  if(node)module.exports={provjeriPortfelj,prijedlozi,odabrani,dokument};else Object.assign(S,{portfelj,provjeriPortfelj});
})(typeof window==="undefined"?null:window.ZVANJE);
