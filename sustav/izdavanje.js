/* Svi glavni izlazi koriste isti Word dokument. Izvornici i komentari ostaju u privatnoj sigurnosnoj kopiji. */
(function(Z){
  "use strict";
  const node=typeof module!=="undefined"&&module.exports;
  const O=node?require("./obrada.js"):Z.obrada;
  const B=node?require("./bibliografija.js"):Z.bibliografija;
  const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  const urednik=[
    [/^ISSN/i,"issn","ISSN"],[/^Izdavač/i,"izdavac","Izdavač"],[/^Stranice/i,"stranice","Stranice"],
    [/^Jezik/i,"jezik","Jezik"],[/^Obrazloženje kategorizacije/i,"obrazlozenje","Kategorizacija"],
    [/^Dokaz o kategorizaciji/i,"dokaz","Izvor kategorizacije"],
    [/^(?:Predmetna kategorija|Obrazloženje relevantnosti)/i,"predmetna_kategorija","Relevantnost kategorije"],
    [/^Opis rada/i,"opis","Opis rada"],[/^Znanstveni doprinos rada/i,"doprinos_polju","Doprinos polju"],
    [/^Doprinos pristupni(?:ka|ce) izradi/i,"doprinos_pristupnika","Osobni doprinos"]
  ];
  // Podudarne tablice moraju pripadati istom radu, a ne samo istoj oznaci ili rednom broju.
  function usporedi(p,tables){
    const hits=[], papers=(p.radovi||[]).filter(r=>!r.izvan_vrednovanja);
    const headers=tables.flat().filter(a=>/^Ime i prezime(?:$| pristupni)/iu.test(a[0])&&a[1]);
    const name=B.key(p.pristupnik?.ime);
    if(headers.length && (!name||name==="imeiprezime"||headers.some(a=>!B.key(a[1]).endsWith(name))))
      throw Error("Ime u izvješću ne odgovara pristupniku. Provjerite odabrani dokument i ime u predmetu.");
    for(const rows of tables){
      if(rows.length<9||!rows[0]?.[1]||!/^(?:Bibliografski navod|Referenca rada)/i.test(rows[0][0]))continue;
      const ref=rows[0][1], title=B.key(ref);
      const doi=(B.doi(rows.find(a=>/^Poveznica na rad/i.test(a[0]))?.[1])||B.doi(ref)).toLowerCase();
      const matches=papers.filter(r=>{
        const own=B.doi(r.doi||r.url).toLowerCase();
        if(doi&&own)return doi===own;
        const t=B.key(r.naslov);
        return t.length>=24 && title.includes(t) && !!r.godina && ref.includes(String(r.godina));
      });
      if(matches.length!==1)continue;
      const r=matches[0], fields=[];
      for(const [re,k,name] of urednik){
        let value=rows.find(a=>re.test(a[0]))?.[1]?.trim();
        if(k==="dokaz")value=value?.split(/\nUz rad priloženo za provjeru/i)[0].trim();
        if(/^Dopuniti prema|^Nema podatka|^Nije uneseno|^Nije utvrđeno|^Uz rad priloženo za provjeru/i.test(value))continue;
        if(!value||value.length>16000||/^\[|^—$|^Prijedlog za provjeru|^Podaci su promijenjeni|^Nije dostavljen|^Nije navedeno\.|^Poveznica nije evidentirana/i.test(value))continue;
        if(r.prikaz?.[k]?.trim()||r.tekst_rada?.[k]||k==="issn"&&r.prikaz?.isbn)continue;
        fields.push({k,name,value});
      }
      if(fields.length)hits.push({r,fields,ref,match:doi&&B.doi(r.doi||r.url)?"DOI":"naslov i godina"});
    }
    return hits.filter(x=>hits.filter(y=>y.r===x.r).length===1);
  }
  async function tablice(file){
    if(!file||file.size>32*1024*1024||!file.name.toLowerCase().endsWith(".docx"))throw Error("Odaberite Word dokument do 32 MiB.");
    const xml=(await JSZip.loadAsync(file)).file("word/document.xml");
    if(!xml||xml._data.uncompressedSize>16*1024*1024)throw Error("Provjerite veličinu i vrstu dokumenta.");
    const doc=new DOMParser().parseFromString(await xml.async("string"),"application/xml");
    if(doc.querySelector("parsererror"))throw Error("Word dokument nije čitljiv.");
    const kids=(a,n)=>Array.from(a.children).filter(x=>x.localName===n);
    const cell=c=>kids(c,"p").map(p=>Array.from(p.getElementsByTagNameNS("*","t")).map(n=>n.textContent).join("")).join("\n").trim();
    return Array.from(doc.getElementsByTagNameNS("*","tbl")).map(t=>kids(t,"tr").map(tr=>kids(tr,"tc").slice(0,2).map(cell)));
  }
  function stanjeIzvora(p,o,rules){
    if(!o.odabrani)return "";
    const K=node?require("./knjiga.js"):Z.knjiga;
    const visible=K.zaDijeljenje(p),files=K.manifest(visible,{rezim:o.odabrani.rezim});
    const rows=O.provjera(visible,o,rules);
    if(!files.length&&!rows.length)return "";
    const unlinked=rows.filter(x=>x.missing.includes("povezana isprava")).map(x=>x.oznaka);
    const reviewed=files.filter(f=>f.pregledano).length;
    return '<section class="stupac g8" aria-labelledby="izd-stanje"><h2 id="izd-stanje">Dokazi za povjerenstvo</h2>'+
      '<p class="tekst16">Pregled izvora označen je za <b>'+reviewed+' od '+files.length+'</b> isprava u kazalu. '+
      'Obrasci radova za provjeru · <b>'+rows.filter(x=>x.missing.length).length+' od '+rows.length+'</b>.</p>'+
      (unlinked.length?'<p class="tekst16">Bez povezane isprave za dijeljenje · '+esc(unlinked.join(", "))+'</p>':"")+
      '<p class="sitno">Oznaka „Dokumentirano” prati unos u predmetu. Pregled izvora bilježi se zasebno. Nijedna od tih oznaka nije odluka povjerenstva.</p>'+
      '<p><a href="#izvjesce-izvoz">Provjeri isprave i obrasce u izvješću</a></p></section>';
  }
  function pregled(p,o,rules){
    const view=O.opseg(p,!!o.odabrani)==="povjerenstvo"?(node?require("./knjiga.js"):Z.knjiga).zaDijeljenje(p):p;
    const rows=O.provjera(view,o,rules), open=rows.filter(x=>x.missing.length);
    return '<details id="izd-provjera" class="rl-detalji"><summary>Provjera obrazaca radova · za pregled '+open.length+' od '+rows.length+'</summary>'+
      '<div class="stupac g12"><p class="tekst">Prikaz obuhvaća radove u bodovnom obračunu. Provjerite izvore i obrazloženja čak i kada su sva polja ispunjena. Prijedlozi ne mijenjaju bodove.</p>'+
      rows.map(x=>'<div class="izd-rad"><a href="#radovi-'+esc(encodeURIComponent(x.oznaka))+'">'+esc(x.oznaka+" · "+x.naslov)+'</a><p class="tekst">'+esc(x.missing.join(", ")||"Polja su ispunjena.")+'</p></div>').join("")+
      '<p class="tekst">Ako već imate vlastiti nacrt s obrascima radova, usporedite ga s ovim predmetom. Uvoze se isključivo odabrana prazna polja. Provjerite identitet pristupnika, izdanje i upućivanja na stranice jer se numeracija knjige može promijeniti.</p>'+
      '<label class="gumb ucitaj">Usporedi obrasce iz Worda<input type="file" id="izd-uvoz" class="vh" accept=".docx"></label>'+
      '<div id="izd-podudaranja" class="stupac g12" role="status"></div></div></details>';
  }
  function izbor(p,o,rules,odabir){
    const v=O.opseg(p,!!o.odabrani), opts=[["osnovno","Standardno izvješće"],["opsirno","Opširno izvješće s obrazloženjima"]];
    if(o.odabrani)opts.unshift(["povjerenstvo","Izvješće za povjerenstvo"]);
    const excluded=O.izostavljeno(p,o.odabrani?.rezim);
    return '<div class="dva ev-izbor"><label class="polje">Opseg izvješća<select data-a="opseg" id="opseg-izvjesca">'+
      opts.map(([k,name])=>'<option value="'+k+'"'+(v===k?" selected":"")+'>'+name+'</option>').join("")+'</select></label>'+odabir+'</div>'+
      (v==="povjerenstvo"?'<p class="tekst">Cjelovit nacrt s obrazloženjima, provjerom kriterija i prilozima. Radni list i privatne isprave ostaju u predmetu. Povezane podatke i prijedloge provjerite prije predaje.</p>':
       '<p class="tekst">Interni nacrt s radnim listom i bilješkama za pripremu. '+(v==="osnovno"?'Izostavljena dodatna obrazloženja · <b>'+excluded+'</b>. Za njihov prikaz odaberite opširnu inačicu.':'Čuvajte ovu inačicu za vlastiti rad.')+'</p>');
  }
  function gumbi(p,o){
    const formal=O.opseg(p,!!o.odabrani)==="povjerenstvo";
    const button=(a,n,primary=false)=>'<button type="button" class="gumb'+(primary?' puni':'')+'" data-a="'+a+'">'+n+'</button>';
    return '<div class="gumbi izd-gumbi">'+button("pregled-word","Pregled nacrta")+button("izradi-izvjesce","Izradi izvješće u Wordu",true)+button("ispis-izvjesca","Ispis i PDF")+'</div>'+
      (formal?'<div class="izd-paket stupac g8"><h3>Izvješće i knjiga dokaza</h3><p class="tekst">Za upućivanja na točne stranice izrađujte obje datoteke zajedno. Provjerite sadržaj isprava, osobne podatke i prenesene navode. Isključivanje isprave ne uklanja već prepisani tekst.</p><div class="gumbi izd-gumbi">'+
        button("predaja-zip","Word i knjiga dokaza")+button("knjiga-pdf","Knjiga dokaza u PDF-u")+'</div></div>':"")+
      '<div class="gumbi izd-gumbi">'+button("paket-izvjesca","Word i prilozi u ZIP-u")+'<span class="tekst">Privatna kopija s podacima, raspravom i izvornicima. Nije za predaju.</span></div>'+
      '<p class="tekst" id="izvjesce-poruka" role="status">Za nastavak rada s prilozima sačuvajte privatnu kopiju.</p>';
  }
  async function paket(a,snimka,o,meta,word,download,msg){
    if(!o.odabrani||O.opseg(snimka,true)!=="povjerenstvo")throw Error("Odaberite izvješće za povjerenstvo.");
    const visible=Z.knjiga.zaDijeljenje(snimka);
    const book=await Z.knjiga.izradi(visible,{rezim:o.odabrani.rezim,progress:t=>{msg.textContent=t;}});
    if(!book.manifest?.some(d=>d.pocetak>0))throw Error("Nema dostupnih isprava za knjigu dokaza. Provjerite raspored i dostupnost isprava.");
    if(book.upozorenja?.length && !confirm("Provjerite izostavljene ili djelomično obrađene priloge.\n"+book.upozorenja.slice(0,6).join("\n")+"\nUkupno upozorenja · "+book.upozorenja.length+". Nastaviti s nacrtom?")){
      msg.textContent="Izrada zaustavljena. "+book.upozorenja.join(" ");return;
    }
    if(a==="knjiga-pdf")await download(new Blob([book.bytes],{type:"application/pdf"}),"Knjiga_dokaza.pdf");
    else {
      msg.textContent="Povezujem izvješće i stranice knjige dokaza…";
      const blob=await word(visible,o,false,{...meta,knjiga:book.manifest});
      const pack=new JSZip();
      pack.file("Izvjesce_povjerenstva.docx",await blob.arrayBuffer());
      pack.file("Knjiga_dokaza.pdf",book.bytes);
      await download(await pack.generateAsync({type:"blob",compression:"STORE"}),"Izvjesce_i_dokazi.zip");
    }
    msg.textContent="Knjiga dokaza · "+book.stranice+" str. "+(book.upozorenja||[]).join(" ");
  }
  function povezi(api){
    document.addEventListener("change",async ev=>{
      if(ev.target.id!=="izd-uvoz")return;
      const file=ev.target.files[0], box=document.getElementById("izd-podudaranja");
      if(!file||!box)return;
      const p=api.get(), before=JSON.stringify(p);
      box.textContent="Uspoređujem obrasce…";
      try{
        const matches=usporedi(p,await tablice(file));
        if(!box.isConnected)return;
        if(!matches.length){box.textContent="Nema jednoznačnih podudaranja s praznim poljima. Provjerite DOI, naslov, godinu i oblik tablice.";return;}
        box.innerHTML='<p class="tekst">Usporedite autore i svaki odlomak. Bodovi, odabir rada i stanje dokaza ostaju nepromijenjeni.</p>'+
          matches.map(({r,fields,ref,match},i)=>'<details><summary>'+esc(r.oznaka+" · "+r.naslov+" ("+match+")")+'</summary><p class="tekst">'+esc(ref)+'</p>'+
            fields.map(({name,value},j)=>'<label class="izd-polje"><input type="checkbox" data-izd="'+i+'-'+j+'"><span><b>'+esc(name)+'</b><br>'+esc(value)+'</span></label>').join("")+'</details>').join("")+
          '<button type="button" class="gumb" id="izd-spremi">Potvrdi odabrana polja</button><p class="tekst"></p>';
        box.querySelector("#izd-spremi").onclick=()=>{
          if(api.get()!==p||JSON.stringify(p)!==before){box.textContent="Predmet se promijenio. Ponovite usporedbu.";return;}
          const selected=[...box.querySelectorAll("input[data-izd]:checked")];
          if(!selected.length){box.lastElementChild.textContent="Označite polja za prijenos.";return;}
          const copy=Z.pohrana.kopija(p);
          for(const input of selected){
            const [i,j]=input.dataset.izd.split("-").map(Number), {k,value}=matches[i].fields[j];
            const r=copy.radovi[p.radovi.indexOf(matches[i].r)];
            r.prikaz={...r.prikaz,[k]:value};
            r.izvor_obrasca={...r.izvor_obrasca,[k]:file.name};
          }
          try{api.primijeni(copy);}catch(err){box.lastElementChild.textContent=err.message;}
        };
      }catch(err){box.textContent="Uvoz nije uspio. "+err.message;}
      finally{ev.target.value="";}
    });
  }
  const api={usporedi,tablice,izbor,gumbi,pregled,stanjeIzvora,paket,povezi};
  if(node)module.exports=api;
  else Z.izdavanje=api;
})(typeof window==="undefined"?null:window.ZVANJE);
