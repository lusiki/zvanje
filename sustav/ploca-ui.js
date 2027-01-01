/* Prikaz nadzorne ploče na Pregledu. Podatke daje ploca.js, a znakove stanja i brojeve sučelje. */
(function(Z){
  "use strict";
  const M=Z.motor;
  const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const NAZIV={dokumentirano:"Dokumentirano",za_potvrdu:"Za potvrdu",otvoreno:"Otvoreno"};
  const ZASLON={radovi:"Radovi",doprinosi:"Doprinosi",opci:"Nastava i opći uvjeti"};
  const posto=x=>Math.round(Math.min(1,Math.max(0,x))*1000)/10+"%";
  const predznak=x=>(x>0?"+":x<0?"−":"")+M.broj(Math.abs(x));
  const bezTocke=s=>String(s??"").replace(/\.\s*$/,"");
  const dan=(n,pomoc)=>pomoc.hrBroj(n,"dan","dana","dana");
  const rad=(n,pomoc)=>pomoc.hrBroj(n,"rad","rada","radova");

  // Jedan odsječak po uvjetu. Redoslijed prati stanja, da se vidi koliko je potvrđeno.
  function segmenti(pl){
    const s=pl.stanja;
    return '<div class="pl-segmenti" role="img" aria-label="'+e("Dokumentirano "+s.dokumentirano+", za potvrdu "+s.za_potvrdu+", otvoreno "+s.otvoreno+" od "+s.ukupno)+'">'+
      ["dokumentirano","za_potvrdu","otvoreno"].map(k=>('<i class="'+k+'"></i>').repeat(s[k])).join("")+'</div>';
  }
  function traka(r){
    if(!r.traka) return "";
    return '<div class="pl-traka" aria-hidden="true"><i class="pl-ostvareno '+e(r.stanje)+'" style="width:'+posto(r.traka.ostvareno)+'"></i>'+
      (r.traka.dokumentirano?'<i class="pl-dokumentirano" style="width:'+posto(r.traka.dokumentirano)+'"></i>':"")+
      (r.traka.prag<1?'<i class="pl-prag" style="left:'+posto(r.traka.prag)+'"></i>':"")+'</div>';
  }
  function redak(r,pomoc){
    const bodovi=/^bodovi/.test(r.kljuc), pisi=bodovi?M.fmt:M.broj;
    const broj=pisi(r.ostvareno_broj??0), potrebno=M.broj(r.potrebno_broj??0);
    const skupine=[r.ostvareno,r.potrebno].map(t=>/^\S+ \((.+)\)$/.exec(bezTocke(t))?.[1]);
    // Raspodjela po skupinama ispisuje se samo kad zbroj doseže prag, a uvjet je ipak otvoren. Ostalo objašnjava izračun bodova.
    const raspodjela=r.brojcano && r.stanje==="otvoreno" && r.rezerva>=0 && skupine[0] && skupine[1]?
      '<span class="sitno pl-raspodjela">Po skupinama '+e(skupine[0])+' od '+e(skupine[1])+'</span>':"";
    const opis=bezTocke(r.ostvareno)||"Bez podatka";
    const razine=r.dokumentirano_broj!=null && r.dokumentirano_broj<r.ostvareno_broj?
      '<span class="sitno pl-raspodjela">Označeno kao dokumentirano '+e(pisi(r.dokumentirano_broj))+
      ' · za potvrdu '+e(pisi(r.ostvareno_broj-r.dokumentirano_broj))+'</span>':"";
    const vrijednost=r.brojcano?
      '<div class="pl-mjera"><span class="pl-iznos"><b>'+e(broj)+'</b> od '+e(potrebno)+'</span>'+traka(r)+'</div>'+razine+raspodjela:
      '<span class="pl-opis" title="'+e(opis)+'">'+e(opis)+'</span>';
    const rezerva=r.rezerva==null?'<span class="vh">Bez brojčane rezerve</span>—':
      r.rezerva<0?'<span class="pl-manjak">Nedostaje '+e(M.broj(-r.rezerva))+'</span>':
      r.stanje==="otvoreno"?'<span class="pl-manjak">Provjerite uvjet</span>':
      '<span'+(r.rezerva===0?' class="pl-na-pragu"':"")+'>'+e(r.rezerva===0?"Na pragu":"+"+pisi(r.rezerva))+'</span>';
    const izvor=[ZASLON[r.zaslon],r.izvor].filter(Boolean).join(" · ");
    // Uloge ostaju upisane jer se na uskom zaslonu redak slaže kao mreža.
    return '<tr role="row"'+(r.rezerva==null?' class="pl-bez-rezerve"':"")+' data-uvjet="'+e(r.kljuc)+'" tabindex="-1"><th scope="row" role="rowheader"><a href="#'+e(r.zaslon)+'"'+(izvor?' title="'+e(izvor)+'"':"")+'>'+e(r.naziv)+'</a></th>'+
      '<td role="cell" class="pl-vrijednost">'+vrijednost+'</td><td role="cell" class="pl-rezerva'+(r.rezerva==null?" pl-bez":"")+'">'+rezerva+'</td><td role="cell" class="pl-stanje">'+pomoc.stanje(r.stanje)+'</td></tr>';
  }
  function tablica(pl,pomoc){
    return '<div class="klizi" tabindex="0" role="group" aria-label="Uvjeti odabranog postupka"><table class="tablica pl-tablica" role="table">'+
      '<thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Uvjet</th><th scope="col" role="columnheader">Radni zbroj i prag</th><th scope="col" role="columnheader">Rezerva</th><th scope="col" role="columnheader">Stanje</th></tr></thead>'+
      '<tbody role="rowgroup">'+pl.retci.map(r=>redak(r,pomoc)).join("")+'</tbody></table></div>'+
      '<p class="sitno">Crta označava prag, a tamniji dio zbroja prati oznaku „Dokumentirano”. Rezerva se računa iz radnog zbroja, uključujući stavke za potvrdu.</p>';
  }

  // Koliko bodovni pragovi ovise o jednom radu. Pojedinosti i pokus s drugim odabirom radova otvara izračun bodova.
  function rizik(pl,pomoc){
    if(!pl.bez_rada.length) return "";
    const po=Object.fromEntries(pl.bez_rada.map(x=>[x.oznaka,x]));
    const iznosi=x=>[x.nakon!=null?"nakon izbora "+M.fmt(x.nakon):"",x.kumulativno!=null?"kumulativno "+M.fmt(x.kumulativno):""].filter(Boolean).join(", ");
    const kartice=[];
    // Najtanje rezerve. Prikazuju se uvjeti kojima je rezerva manja od četvrtine praga.
    const tanke=pl.retci.filter(r=>r.stanje!=="otvoreno" && r.rezerva!=null && r.rezerva>=0 && r.rezerva<(r.potrebno_broj||1)/4)
      .sort((a,b)=>a.rezerva/(a.potrebno_broj||1)-b.rezerva/(b.potrebno_broj||1)).slice(0,2);
    if(tanke.length) kartice.push([tanke.length>1?"Najtanje rezerve":"Najtanja rezerva",tanke.map(r=>r.naziv+" · "+
      (r.rezerva===0?"na pragu":"rezerva "+(/^bodovi/.test(r.kljuc)?M.fmt:M.broj)(r.rezerva))).join(". ")+"."]);
    // Prvo radovi koji još mogu ispasti iz zbroja, zatim ostali presudni radovi.
    const prihvaceni=pl.radovi.prihvaceni.filter(x=>po[x.oznaka]);
    for(const r of prihvaceni.slice(0,2))
      kartice.push(['Rad '+r.oznaka+' je prihvaćen i još nije objavljen',(r.dana!=null?"Prihvaćen prije "+dan(r.dana,pomoc)+". ":"")+
        (po[r.oznaka].drzi?"Bodovni pragovi ne ovise o njemu.":"Bez njega bi bodovi bili "+iznosi(po[r.oznaka])+"." )]);
    if(pl.presudni.length) kartice.push([pl.presudni.length===1?"Jedan rad je presudan":"Presudni radovi · "+pl.presudni.length,
      "Bez "+(pl.presudni.length===1?"rada ":"bilo kojeg od radova ")+pl.presudni.join(", ")+" bodovni prag nije ispunjen."]);
    else if(pl.bez_rada.every(x=>x.drzi===true)) kartice.push(['Nijedan rad nije presudan',"Bez bilo kojeg pojedinog rada primjenjivi bodovni pragovi ostaju dosegnuti u radnom zbroju."]);
    else kartice.push(["Provjerite bodovne pragove","Za jedan ili više pragova nedostaju podaci ili bodovi. Pokus prikazuje učinak izostavljanja jednog rada."]);
    return '<section class="pl-rizik stupac g8" aria-label="Rezerva i rizik"><h3>Rezerva i rizik</h3><ul class="pl-kartice">'+
      kartice.map(k=>'<li><strong>'+e(k[0])+'</strong><span class="tekst">'+e(k[1])+'</span></li>').join("")+'</ul>'+
      '<p><button type="button" class="gumb mali" data-stol-uz="racun" data-odabran="pokus">Isprobaj zbroj bez pojedinog rada</button></p></section>';
  }

  function prikaz(pl,pomoc){
    if(!pl.ima_postupak || !pl.retci.length) return "";
    const s=pl.stanja;
    const naslov=s.otvoreno?"Što je ostvareno, a što još nedostaje":"Što je ostvareno";
    const opis="Od "+pomoc.hrBroj(s.ukupno,"uvjeta","uvjeta","uvjeta")+" u radnom obračunu kao dokumentirano označeno je "+s.dokumentirano+", potvrdu čeka "+s.za_potvrdu+", a otvoreno je "+s.otvoreno+".";
    const izvori="Povezani prilozi u cijelom predmetu · "+pl.povezani_prilozi+". Oznake stanja unosi korisnik. Prije predaje provjerite dostupnost priloga i što svaki od njih dokazuje.";
    return '<section class="pl-ploca stupac g16" id="pregled-ploca" tabindex="-1" aria-label="Nadzorna ploča"><div class="pl-glava"><div class="stupac g8"><h2>'+naslov+'</h2>'+
      '<p class="tekst16">'+e(opis)+'</p><p class="sitno">'+e(izvori)+'</p></div>'+(pomoc.gumb||"")+'</div>'+
      '<div class="pl-zbir">'+segmenti(pl)+'<div class="pl-legenda">'+["dokumentirano","za_potvrdu","otvoreno"].map(k=>pomoc.stanje(k,NAZIV[k]+" "+s[k])).join("")+'</div></div>'+
      tablica(pl,pomoc)+rizik(pl,pomoc)+'</section>';
  }

  // Brojači rokova. Svaki navodi datum i govori što znači prošli rok.
  function brojaci(v,pomoc){
    const hr=M.hrDatum, kartice=[];
    const kartica=(stanje,oznaka,glavno,opis,udio)=>'<div class="pl-brojac '+stanje+'"><span class="oznaka">'+e(oznaka)+'</span><strong>'+e(glavno)+'</strong>'+
      (udio==null?"":'<div class="pl-tijek" aria-hidden="true"><i style="width:'+posto(udio)+'"></i></div>')+'<span class="tekst">'+e(opis)+'</span></div>';
    const p=v.prozor;
    if(p) kartice.push(p.stanje==="prije"?kartica("mirno","Prozor za pokretanje","Za "+dan(p.dana,pomoc),"Postupak se može pokrenuti od "+hr(p.od)):
      p.stanje==="otvoren"?kartica("tece","Prozor za pokretanje",p.dana?"Otvoren "+dan(p.dana,pomoc):"Otvoren od danas",
        "Od "+hr(p.od)+" Sadašnji izbor istječe za "+dan(p.preostalo,pomoc)+", "+hr(p.do),p.udio):
      p.stanje==="pokrenuto"?kartica("mirno","Prozor za pokretanje","Postupak je pokrenut","Sadašnji izbor istječe "+hr(p.do)):
      kartica("istekao","Prozor za pokretanje","Izbor je istekao","Sadašnji izbor istekao je "+hr(p.do)+" Prije "+dan(p.dana,pomoc)+"."));
    const d=v.dokazi;
    if(d) {
      const traje=d.trajanje?"Traje "+dan(d.trajanje,pomoc)+" od odluke o pokretanju postupka.":"Počinje odlukom o pokretanju postupka.";
      kartice.push(d.stanje==="ne_tece"?kartica("mirno","Rok za dokaze","Još ne teče",traje):
        d.stanje==="planirano"?kartica("mirno","Rok za dokaze","Počinje "+hr(d.pokretanje),"Rok za dokaze je "+hr(d.rok)):
        d.stanje==="tece"?kartica("tece","Rok za dokaze","Još "+dan(d.dana,pomoc),"Do "+hr(d.rok),d.udio):
        d.stanje==="zadnji_dani"?kartica("uskoro","Rok za dokaze",d.dana?"Još "+dan(d.dana,pomoc):"Istječe danas","Do "+hr(d.rok)+" Provjerite jesu li sve isprave priložene.",d.udio):
        kartica("istekao","Rok za dokaze","Prošao prije "+dan(d.dana,pomoc),"Rok je bio "+hr(d.rok)+" Provjerite s povjerenstvom mogu li se dokazi još dopuniti.",1));
    }
    const pr=v.prijelazni;
    if(pr) kartice.push(pr.dana>=0?kartica("mirno","Prijelazni kriteriji","Još "+dan(pr.dana,pomoc),"Vrijede za postupke pokrenute do "+hr(pr.do)):
      kartica("mirno","Prijelazni kriteriji","Više ne vrijede","Vrijedili su za postupke pokrenute do "+hr(pr.do)));
    if(!kartice.length) return "";
    const koraci=v.koraci?.length?'<p class="tekst pl-koraci">Rokovi u postupku · '+v.koraci.map(k=>e(k.naziv.toLowerCase())+" "+k.dana).join(" · ")+
      " dana. Zbroj "+dan(v.koraci_ukupno,pomoc)+", "+e(v.koraci[0].izvor.replace(/ st\. \d\.$/,""))+" Datumi koraka ovise o odlukama tijela.</p>":"";
    return '<div class="pl-brojaci" id="pregled-brojaci">'+kartice.join("")+'</div>'+koraci;
  }

  Z.plocaUi={prikaz,brojaci};
})(window.ZVANJE);
