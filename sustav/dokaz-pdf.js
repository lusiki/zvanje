/* Zapis o dokazu za jedan kriterij. Izvornik ostaje zaseban prilog.
   Preglednik slaže PDF bez ispisa, mrežnih usluga ili izvršavanja sadržaja izvora. */
(function (Z) {
  "use strict";
  const W=595, H=842, LEFT=45, RIGHT=W-LEFT, WIDTH=RIGHT-LEFT, BOTTOM=778;
  const ink="#151515", blue="#1D4E9E", grey="#52575D", rule="#D4D9DF";
  const sources={web:"Javna stranica",pdf:"PDF s javne poveznice",datoteka:"Priložena datoteka",tekst:"Ručno unesen tekst"};
  const body=(size=12) => size+'px Newsreader, Georgia, serif';
  const sans=(size=11,weight=400) => weight+" "+size+"px Jost, Arial, sans-serif";
  const text=x=>String(x??"").replace(/\r\n?/g,"\n").replace(/\t/g,"    ").replace(/[\x00-\x09\x0b-\x1f\x7f]/g,"").trim();
  const number=x=>String(+x.toFixed(3));
  const two=x=>String(x).padStart(2,"0");
  function time(iso) {
    const d=new Date(iso);
    if (!iso || !Number.isFinite(d.getTime())) return "Vrijeme nije zabilježeno";
    return d.getUTCDate()+". "+(d.getUTCMonth()+1)+". "+d.getUTCFullYear()+". u "+
      [d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds()].map(two).join(":")+" UTC";
  }
  function link(value) {
    if (typeof value!=="string" || !/^https:\/\//i.test(value)) return "";
    try { return Z.veze.adresa(value); }
    catch { return ""; }
  }

  // Zadržavamo granice odlomaka. Dugi nizovi bez razmaka, npr. poveznice,
  // dijele se na više redaka bez dodavanja crtice u tekst.
  function lines(ctx,font,s,width) {
    ctx.font=font;
    const out=[];
    for (const paragraph of text(s).split("\n")) {
      let line="";
      for (const part of paragraph.match(/\S+|\s+/gu)||[]) {
        if (ctx.measureText(line+part).width<=width) { line+=part; continue; }
        if (line.trim()) out.push(line.trimEnd());
        line="";
        if (!part.trim()) continue;
        for (const c of part) {
          if (ctx.measureText(line+c).width>width) { out.push(line); line=""; }
          line+=c;
        }
      }
      out.push(line.trimEnd());
    }
    return out;
  }

  function layout(ctx,z) {
    const pages=[];
    const code=Z.dokazIzvoz.oznaka(z);
    const group=({opci:"OPĆI UVJETI",mentorstvo:"MENTORSTVO",horizontalni:"HORIZONTALNI KRITERIJI"})[z.podrucje];
    const coded=!group || z.podrucje==="horizontalni";
    const url=link(z.url);
    const file=text(z.datoteka).split(/[\\/]/).pop();
    const title=z.vrsta==="datoteka"?text(z.naslov).split(/[\\/]/).pop():text(z.naslov);
    let p,y;
    function page() {
      if (pages.length>=12) throw Error("Zapis je predug. Odaberite kraći izvadak za PDF.");
      p={runs:[],rects:[],links:[]}; pages.push(p); y=73;
    }
    function space(h) { if (y+h>BOTTOM) page(); }
    function rect(x,y,w,h,fill) { p.rects.push({x,y,w,h,fill}); }
    function run(s,x,y,font,color=ink,toRight=false,href="") {
      if (!s) return;
      ctx.font=font;
      const w=ctx.measureText(s).width;
      const size=parseFloat(font.match(/[\d.]+px/)[0]);
      const left=toRight?x-w:x;
      p.runs.push({s,x:left,y,font,color,w,size});
      if (href) {
        p.links.push({x:left,y,w,size,href});
        rect(left,y+1.6,w,0.5,color);
      }
    }
    function paragraph(s,font,leading,{x=LEFT,w=WIDTH,color=ink,bar=false,href=""}={}) {
      const rows=lines(ctx,font,s,w);
      for (let i=0;i<rows.length;i++) {
        space((rows.length-i===2 ? 2 : 1)*leading);
        if (bar) rect(LEFT,y,2,leading,blue);
        run(rows[i],x,y+leading*0.75,font,color,false,href);
        y+=leading;
      }
    }
    function section(label) {
      y+=13; space(62);
      rect(LEFT,y,WIDTH,0.6,rule);
      run(label,LEFT,y+19,sans(10,600),blue);
      y+=27;
    }
    function row(label,value,href="") {
      if (!value) return;
      const f=sans(10.3), x=LEFT+109;
      const rows=lines(ctx,f,value,RIGHT-x);
      space(15*Math.min(3,rows.length));
      run(label,LEFT,y+11,sans(10.3,500),grey);
      for (const s of rows) {
        space(15);
        run(s,x,y+11,f,href?blue:ink,false,href); y+=15;
      }
      y+=2;
    }

    page();
    paragraph(coded?code+"   "+text(z.naziv):text(z.naziv)||code,sans(20,500),25);
    y+=2;
    const regime=z.rezim==="prijelazni"?"Prijelazni kriteriji":"Redovni kriteriji";
    paragraph([regime,text(z.propis)].filter(Boolean).join("  ·  "),sans(10.5),15,{color:blue});
    y+=10;
    if (text(z.trazi)) paragraph(z.trazi,body(12.5),16);
    y+=10;
    row("Pristupnik", text(z.ime) || "Ime nije uneseno");
    row("Ustanova",text(z.ustanova));
    section("IZVOR");
    row(sources[z.vrsta],title || file);
    row("Poveznica",url,url);
    if (z.vrsta==="tekst") row("Način unosa","Tekst je unio autor. Aplikacija nije dohvatila stranicu.");
    if (z.ocr || z.ograniceno) row("Čitanje izvora",[z.ocr?"Tekst je prepoznat sa slike.":"",z.ograniceno?"Pročitan je dio izvora.":""].filter(Boolean).join(" "));
    row(z.vrsta==="web" || z.vrsta==="pdf" ? "Dohvaćeno" : "Učitano",time(z.dohvaceno));
    section("IZVADAK IZ IZVORA");
    paragraph(z.isjecak,body(12.8),17,{x:LEFT+14,w:WIDTH-14,bar:true});
    if (z.veza) {y+=6; paragraph(z.veza,sans(10.5),15,{color:blue});}
    if (text(z.obrazlozenje).replace(/\s+/g," ")!==text(z.isjecak).replace(/\s+/g," ")) {
      section(group?"POTVRĐENI PODACI":"OBRAZLOŽENJE AUTORA");
      paragraph(z.obrazlozenje,body(12.5),16);
    }
    y+=12;
    const statement=group ? Z.dokazIzvoz.izjava(z) :
      (z.potpun===true ? "Autor potvrđuje da dokaz podupire kriterij "+code+" i da je kriterij ispunjen u cijelosti." :
      "Autor potvrđuje povezanost dokaza s kriterijem "+code+". Ispunjenost cijelog kriterija ostaje za provjeru.");
    const confirmation=lines(ctx,sans(10.8),statement,WIDTH-28);
    const status="Ostvareno nakon posljednjeg izbora · "+(z.nakon_izbora===true?"da":"nije označeno");
    const boxHeight=(group?54:69)+confirmation.length*15;
    space(boxHeight+(file || z.sha256 ? 52 : 2));
    rect(LEFT,y,WIDTH,boxHeight,"#EBF1FA");
    run("POTVRDA AUTORA",LEFT+14,y+19,sans(10,600),blue);
    run(time(z.potvrdjeno_u),RIGHT-14,y+19,sans(9.8),blue,true);
    y+=27;
    for (const line of confirmation) { run(line,LEFT+14,y+10,sans(10.8)); y+=15; }
    if (!group) { run(status,LEFT+14,y+11,sans(10),grey); y+=15; }
    run("Ispunjenost uvjeta provjerava stručno povjerenstvo.",LEFT+14,y+11,sans(10),grey);
    y+=27;
    if (file || z.sha256) {
      y+=12; space(40);
      row("Spremljeni prilog",file);
      row("SHA-256 priloga",text(z.sha256));
    }

    for (const [i,page] of pages.entries()) {
      p=page;
      run("zvanje",LEFT+45,51,sans(16,600));
      run(group?"DOKAZ     /     "+group:"DOKAZ O DOPRINOSU     /     "+code,RIGHT,51,sans(10,500),grey,true);
      rect(LEFT,62,WIDTH,1,ink);
      rect(LEFT,792,WIDTH,0.6,rule);
      run(code+"   ·   "+regime,LEFT,808,sans(9.5),grey);
      run("Stranica "+(i+1)+" od "+pages.length,RIGHT,808,sans(9.5),grey,true);
      page.runs.sort((a,b)=>a.y-b.y || a.x-b.x);
    }
    return pages;
  }

  // Raspon znakova ovisi o naslovu i izvatku. Sloj za pretraživanje koristi
  // nevidljivo pismo Type 3 i izričitu mapu ToUnicode za svako upotrijebljeno slovo.
  const encoder=new TextEncoder();
  const hex=(n,pad=2)=>n.toString(16).padStart(pad,"0");
  const utf16=s=>s.split("").map(c=>hex(c.charCodeAt(0),4)).join("");
  function searchFonts(pages,add,stream) {
    const chars=new Set(pages.flatMap(p=>p.runs.flatMap(r=>Array.from(r.s))));
    const codes=new Map(), fonts=[];
    const blank=stream("","600 0 d0\n");
    const all=[...chars];
    for (let i=0;i<all.length;i+=240) {
      const group=all.slice(i,i+240), key="F"+fonts.length;
      let cmap="/CIDInit /ProcSet findresource begin 12 dict begin begincmap\n"+
        "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n"+
        "/CMapName /"+key+"Unicode def /CMapType 2 def\n1 begincodespacerange\n<00> <ff>\nendcodespacerange\n";
      for (let first=0;first<group.length;first+=100) {
        const part=group.slice(first,first+100);
        cmap+=part.length+" beginbfchar\n";
        part.forEach((c,j)=>{
          const id=hex(first+j+1);
          codes.set(c,{key,id});
          cmap+="<"+id+"> <"+utf16(c)+">\n";
        });
        cmap+="endbfchar\n";
      }
      cmap+="endcmap CMapName currentdict /CMap defineresource pop end end\n";
      const table=stream("",cmap);
      const glyphs=group.map((_,j)=>"/c"+j);
      const font=add("<< /Type /Font /Subtype /Type3 /Name /"+key+
        " /FontBBox [0 -220 600 800] /FontMatrix [0.001 0 0 0.001 0 0]"+
        " /CharProcs << "+glyphs.map(g=>g+" "+blank+" 0 R").join(" ")+" >>"+
        " /Encoding << /Type /Encoding /Differences [1 "+glyphs.join(" ")+"] >>"+
        " /FirstChar 1 /LastChar "+group.length+" /Widths ["+"600 ".repeat(group.length)+"]"+
        " /Resources << >> /ToUnicode "+table+" 0 R >>");
      fonts.push("/"+key+" "+font+" 0 R");
    }
    return {codes,fonts:fonts.join(" ")};
  }
  function searchText(ctx,r,codes) {
    const parts=[];
    for (const c of r.s) {
      const {key,id}=codes.get(c);
      if (parts.at(-1)?.key!==key) parts.push({key,ids:"",s:""});
      const last=parts.at(-1);
      last.ids+=id; last.s+=c;
    }
    let x=r.x, ops="";
    for (const part of parts) {
      const w=parts.length===1 ? r.w : ctx.measureText(part.s).width;
      const scale=w/(r.size*0.6*part.ids.length/2);
      if (scale>0) ops+="BT /"+part.key+" "+r.size+" Tf 3 Tr "+number(scale)+" 0 0 1 "+number(x)+" "+
        number(H-r.y)+" Tm <"+part.ids+"> Tj ET\n";
      x+=w;
    }
    return ops;
  }
  async function picture(canvas,ctx) {
    if (typeof CompressionStream!=="undefined") {
      const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const rgb=new Uint8Array(canvas.width*canvas.height*3);
      for (let i=0,j=0;i<rgba.length;i+=4) {
        rgb[j++]=rgba[i]; rgb[j++]=rgba[i+1]; rgb[j++]=rgba[i+2];
      }
      const deflated=new Blob([rgb]).stream().pipeThrough(new CompressionStream("deflate"));
      return {data:new Uint8Array(await new Response(deflated).arrayBuffer()),filter:"FlateDecode"};
    }
    const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.96));
    if (!jpeg) throw Error("Stranica PDF-a nije se mogla izraditi.");
    return {data:new Uint8Array(await jpeg.arrayBuffer()),filter:"DCTDecode"};
  }

  async function izradi(z) {
    if (z?.verzija!==1 || z.potvrdjeno!==true || !Z.dokazIzvoz.oznaka(z) ||
        !["redovni","prijelazni"].includes(z.rezim) || !Object.hasOwn(sources,z.vrsta))
      throw Error("Prije izrade PDF-a potvrdite dokaz uz odabrani kriterij.");
    if (!text(z.isjecak) || !text(z.obrazlozenje)) throw Error("Za PDF odaberite izvadak i upišite obrazloženje.");
    if (Object.values(z).some(v=>typeof v==="string" && v.length>8192))
      throw Error("Tekst je predug za zapis o dokazu.");
    await Promise.all([body(12),sans(),sans(11,500),sans(11,600)].map(f=>document.fonts.load(f,"Članak").catch(()=>{})));
    const canvas=document.createElement("canvas");
    const scale=3;
    canvas.width=W*scale; canvas.height=H*scale;
    const ctx=canvas.getContext("2d",{alpha:false,willReadFrequently:true});
    ctx.scale(scale,scale);
    const pages=layout(ctx,z);
    const objects=[null,null,null];
    function add(item) { return objects.push([item])-1; }
    function stream(properties,contents) {
      const bytes=typeof contents==="string"?encoder.encode(contents):contents;
      return objects.push(["<< "+properties+" /Length "+bytes.length+" >>\nstream\n",bytes,"\nendstream"])-1;
    }
    const {codes,fonts}=searchFonts(pages,add,stream);
    const kids=[];
    for (const p of pages) {
      ctx.fillStyle="#FFFFFF"; ctx.fillRect(0,0,W,H);
      ctx.fillStyle=blue; ctx.beginPath(); ctx.arc(LEFT+5,46,5,0,Math.PI*2); ctx.fill();
      ctx.fillStyle="#C4331C"; ctx.fillRect(LEFT+13,41,10,10);
      ctx.fillStyle="#E2A400"; ctx.beginPath(); ctx.moveTo(LEFT+26,51);
      ctx.lineTo(LEFT+31,41); ctx.lineTo(LEFT+36,51); ctx.fill();
      for (const r of p.rects) { ctx.fillStyle=r.fill; ctx.fillRect(r.x,r.y,r.w,r.h); }
      let ops="q "+W+" 0 0 "+H+" 0 0 cm /Izgled Do Q\n";
      for (const r of p.runs) {
        ctx.fillStyle=r.color; ctx.font=r.font; ctx.fillText(r.s,r.x,r.y);
        ops+=searchText(ctx,r,codes);
      }
      const {data,filter}=await picture(canvas,ctx);
      const image=stream("/Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8"+
        " /Width "+canvas.width+" /Height "+canvas.height+" /Filter /"+filter,data);
      const contents=stream("",ops);
      const annots=p.links.map(a=>{
        const rect=[a.x,H-a.y-3,a.x+a.w,H-a.y+a.size].map(number).join(" ");
        const uri=Array.from(encoder.encode(a.href),v=>hex(v)).join("");
        return add("<< /Type /Annot /Subtype /Link /Rect ["+rect+"] /Border [0 0 0] "+
          "/A << /S /URI /URI <"+uri+"> >> >>")+" 0 R";
      });
      const page=add("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W+" "+H+"] "+
        "/Resources << /XObject << /Izgled "+image+" 0 R >> /Font << "+fonts+" >> >> "+
        "/Contents "+contents+" 0 R /Annots ["+annots.join(" ")+"] >>");
      kids.push(page+" 0 R");
    }
    canvas.width=canvas.height=0;
    objects[1]=["<< /Type /Catalog /Pages 2 0 R /Lang (hr-HR) >>"];
    objects[2]=["<< /Type /Pages /Count "+pages.length+" /Kids ["+kids.join(" ")+"] >>"];
    const title=z.podrucje ? "Dokaz · "+Z.dokazIzvoz.oznaka(z) : "Dokaz o doprinosu "+z.oznaka;
    const info=add("<< /Title <feff"+utf16(title)+"> /Creator (Zvanje) >>");

    // Sve su naredbe ASCII. Korisnički se podaci upisuju samo heksadecimalno ili u sliku.
    const chunks=["%PDF-1.7\n",new Uint8Array([37,226,227,207,211,10])];
    let offset=chunks.reduce((n,x)=>n+x.length,0), xref="xref\n0 "+objects.length+"\n0000000000 65535 f \n";
    for (let i=1;i<objects.length;i++) {
      xref+=String(offset).padStart(10,"0")+" 00000 n \n";
      for (const chunk of [i+" 0 obj\n",...objects[i],"\nendobj\n"]) {
        chunks.push(chunk); offset+=chunk.length;
      }
    }
    chunks.push(xref+"trailer\n<< /Size "+objects.length+" /Root 1 0 R /Info "+info+" 0 R >>\nstartxref\n"+offset+"\n%%EOF\n");
    return new Blob(chunks,{type:"application/pdf"});
  }
  Z.dokazPdf={izradi};
})(window.ZVANJE);
