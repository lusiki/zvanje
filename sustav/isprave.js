/* Kratke provjerljive činjenice za nacrt. Broj isprava nije broj ostvarenih kriterija. */
(function(Z){
  "use strict";
  const clean=t=>String(t||"").replace(/\s+/g," ").trim();
  const key=s=>Z.bibliografija.key(s.normalize("NFD").replace(/[\u0300-\u036f]/g,""));
  function describe({file,text,slot},p){
    const t=clean(text),name=key(p.pristupnik.ime);
    if(!name||!key(t.slice(0,2300)).includes(name)||file.opis)return null;
    const date=String.raw`(\d{1,2}\.\s*(?:\d{1,2}\.|[a-zčćžšđ]{4,12})\s*(?:19|20)\d{2}\.)`;
    const fact=(type,opis)=>({vrsta:type,opis:clean(opis),slot,prilog:file.prilog});
    if(slot==="5"){
      const m=t.match(new RegExp(date+String.raw`\s+obran(?:io|ila)\s+doktorski rad(?:\s*\(disertaciju\))?\s+(.{12,380}?)\s+te stek`,"i"));
      if(m&&!/[\d]{8}|@/.test(m[2]))return fact("doktorat","Doktorski rad „"+m[2]+"” obranjen je "+m[1]);
    }
    if(["4","6"].includes(slot)&&/izabire/i.test(t)){
      const day=t.match(new RegExp("sjednici.{0,100}?"+date+".{0,26}?donosi","i"))?.[1];
      if(day&&/izabire se u znanstveno zvanje znanstvenog[a]? suradnik/i.test(t))
        return fact("izbor","Odluka o izboru u znanstveno zvanje znanstvenog suradnika donesena je na sjednici "+day);
      if(day&&/izabire.{0,115}radno mjesto docent/i.test(t))
        return fact("mjesto","Odluka o izboru na radno mjesto docenta donesena je na sjednici "+day);
    }
    if(slot==="15"&&/has reviewed|recenzir(?:ao|a o|ala) (?:jedan|jednu|je znanstveni)|service as a reviewer/i.test(t))
      return fact("recenzija","Uredništvo potvrđuje sudjelovanje u recenzentskom postupku. Provjerite datum dovršetka i pripadajući časopis prije prebrojavanja.");
    if(slot==="14"){
      const count=t.match(/(?:izvrši(?:o|la)|obavi(?:o|la)) (?:je )?procjenu (\d{1,4}) projektne prijave/i);
      if(count)return fact("projekti","Prema potvrdi obavljena je procjena projektnih prijava. U ispravi je naveden broj "+count[1]+". Provjerite ograničenje svrhe izdavanja prije uporabe u postupku.");
      if(/uvođenju nov\s*ih kolegija/i.test(t)){
        const courses=[...t.matchAll(/(?:^| )\d{1,2}\.\s+([^()]{5,120}?)\s+\(šifra kolegija\s*:\s*(\d{3,8}),/gi)];
        if(courses.length)return fact("kolegiji","Potvrda bilježi sudjelovanje u uvođenju kolegija "+courses.map(m=>"„"+m[1]+"” ("+m[2]+")").join(", ")+". Usporediti ulogu s izvedbenim planom.");
      }
      if(/popularizacije znanosti/i.test(t)){
        const actions=t.split("•").slice(1).map(s=>s.split(/Ova potvrda/i)[0].trim()).filter(s=>s.length<=120&&/\b20\d\d\b/.test(s));
        if(actions.length)return fact("popularizacija","U okviru popularizacije znanosti potvrđene su aktivnosti – "+actions.join(" / "));
      }
    }
    if(slot==="16"&&/autor(?:ica)?[_ :]+/i.test(t.slice(0,220))){
      const head=t.slice(0,220),issue=head.match(/\b((?:19|20)\d{2})\.\s*_?\s*broj\s*(\d{1,4})/i);
      const section=head.match(/_([^_]{4,110}?)\s+Autor(?:ica)?_/i);
      if(issue&&section){
        const label="Stručni prilog „"+section[1].trim()+"”, broj "+issue[2]+" iz "+issue[1]+". godine.";
        const entry=fact("stručni rad",label+" Redoslijed izdanja i različite godine podataka treba uzeti u obzir pri usporedbi pokazatelja.");
        const contents=text.split(/_\s*Sadržaj/i)[1]?.slice(0,3200)||"";
        const matches=[...contents.matchAll(/_\s*(\d{1,3})\s+([^\r\n_]{3,88})[\r\n]+([^_]{24,570})(?=\s*_)/g)];
        entry.odjeljci=[];
        for(const m of matches){
          const value=clean(m[3]);
          if(!/\b(?:posto|milijun|milijard|BDP|zaposlenosti|prihoda)/i.test(value)||/@|www\.|\d{9}/.test(value))continue;
          const part=value.split(/(?<=[.?!])\s+(?=[A-ZŠČŽĐĆ])/).find(x=>/\d/.test(x)&&x.length<310&&/[.?!]$/.test(x));
          if(part)entry.odjeljci.push({stranica:m[1],naziv:clean(m[2]),tekst:part});
          if(entry.odjeljci.length===4)break;
        }
        return entry;
      }
    }
    if(slot==="10"&&/potvrda o prihvaćanju/i.test(t)){
      const fixed=t.replace(/\s+\./g,".").replace(/R ad/g,"Rad").replace(/(\d{3}) (\d)\b/g,"$1$2").replace(/p rihvaćen/i,"prihvaćen");
      const day=fixed.match(new RegExp("prihvaćen za objavu\\s*:\\s*"+date,"i"))?.[1];
      const title=fixed.match(/pod naslovom:\s*(.{10,300}?) Rad je,/i)?.[1];
      if(day&&title)return fact("prihvat","Uredništvo je zabilježilo prihvat rada „"+title+"” dana "+day+" Prije priznavanja uskladiti potpis autora s prihvaćenim rukopisom.");
    }
    return null;
  }
  // Datum sjednice može biti različit od datuma stupanja odluke na snagu.
  // Brza provjera već sadrži datum izbora na radno mjesto. Ne mijenjamo ga.
  function period(p,facts,conflict){
    const po=p.postupak;
    if(po.sadasnje!=="docent"||po.ciljno!=="izvanredni"||po.polje_sifra!=="5.01"||
       po.datum_znanstvenog_izbora||po.prethodni_izbori?.length||
       p.radovi.length||p.raniji_radovi.length||p.raniji_bodovi?.datum_izbora||
       ["a1","a2","a3","glavni_autor"].some(k=>p.raniji_bodovi?.[k]!=null))return null;
    const months="siječnja veljače ožujka travnja svibnja lipnja srpnja kolovoza rujna listopada studenoga prosinca".split(" ");
    function single(kind){
      const matches=facts.filter(x=>x.row.vrsta===kind);
      if(matches.length!==1)return null;
      const m=matches[0].row.opis.match(/sjednici (\d{1,2})\.\s*(\d{1,2}\.|[a-zčćžšđ]+)\s*(\d{4})\.$/i);
      if(!m)return null;
      const month=m[2].endsWith(".")?parseInt(m[2],10):months.indexOf(m[2].toLowerCase())+1;
      const iso=m[3]+"-"+String(month).padStart(2,"0")+"-"+m[1].padStart(2,"0");
      return Z.motor.jeDatum(iso)?{iso,file:matches[0].file.naziv}:null;
    }
    const a=single("izbor"),b=single("mjesto");
    if(!a||!b||a.iso>=b.iso||b.iso>(po.datum_pokretanja||new Date().toISOString().slice(0,10)))return null;
    if(po.datum_posljednjeg_izbora && po.datum_posljednjeg_izbora!==b.iso){
      conflict?.("Datum sjednice za izbor na radno mjesto ("+Z.motor.hrDatum(b.iso)+") razlikuje se od upisanog datuma ("+
        Z.motor.hrDatum(po.datum_posljednjeg_izbora)+"). Datumi su ostali nepromijenjeni. Provjerite ih u odjeljcima Putovi i Radovi.");
      return null;
    }
    const staged={...p,postupak:{...po,datum_posljednjeg_izbora:b.iso}};
    const updated=Z.razdoblja.pripremi(staged,{zvanje:a.iso,potvrdjeno:true,radovi:[]});
    return {a,b,postupak:updated.postupak};
  }
  Z.isprave={describe,period};
})(window.ZVANJE);
