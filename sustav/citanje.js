/* Lokalno čitanje teksta bez slanja sadržaja na poslužitelj. */
(function (Z) {
  "use strict";
  let reader;
  const xml = s => new DOMParser().parseFromString(s,"application/xml");
  const w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const nodes = (el,name) => Array.from(el.getElementsByTagNameNS(w,name));
  async function sha(bytes) {
    return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n => n.toString(16).padStart(2,"0")).join("");
  }
  async function pdfLib(){
    if(!Z.pdfModules) await new Promise((ok,fail)=>{
      const s=document.createElement("script"); s.src="sustav/pdf-local.js"; s.onload=ok; s.onerror=fail;
      document.head.append(s);
    });
    const [main,worker]=Z.pdfModules.map(s=>URL.createObjectURL(new Blob([s],{type:"text/javascript"})));
    try {
      const lib=await import(main);
      lib.GlobalWorkerOptions.workerSrc=worker;
      return lib;
    } finally { URL.revokeObjectURL(main); }
  }
  // PDF bez ispravne mape ToUnicode katkad vraća tisuće upravljačkih
  // znakova umjesto slova (primjer su pojedini ispisi anketa iz ISVU-a).
  function garbled(text) {
    const bad=(text.match(/[\u0000-\u0008\u000b\u000e-\u001f\u007f-\u009f\ue000-\uf8ff\ufffd]/g)||[]).length;
    return (text.match(/[ðþõ]/gi)||[]).length>5 || bad>=4 && bad>text.replace(/\s/g,"").length*0.05;
  }
  function needsOCR(text) {
    return garbled(text) || (text.match(/\p{L}/gu)||[]).length<40;
  }
  async function hasImage(pg,ops) {
    const images=[ops.paintImageXObject,ops.paintInlineImageXObject,ops.paintImageMaskXObject,
      ops.paintImageXObjectRepeat,ops.paintInlineImageXObjectGroup,ops.paintImageMaskXObjectGroup];
    return (await pg.getOperatorList()).fnArray.some(op=>images.includes(op));
  }
  // Položaji glifova razlikuju razmak između riječi od promjene fonta unutar riječi.
  const reportLimit=600000;
  function reportLines(items) {
    let result="", last;
    for (const item of items) {
      if (!item.str?.trim()) {
        if (last && item.str) last.space=true;
        continue;
      }
      const [, , ,h,x,y]=item.transform;
      if(last) {
        const sameRow=Math.abs(y-last.y)<Math.max(Math.abs(h)*0.45,2);
        result+=!sameRow || x<last.x-2 ? "\n" :
          x-last.end>Math.max(Math.abs(h),6) ? "\t" : x-last.end>1 || last.space ? " " : "";
      }
      result+=item.str;
      last={x,y,end:x+item.width,space:item.hasEOL};
    }
    return result;
  }
  async function pdfTask(file){
    const lib=await (reader || (reader=pdfLib().catch(err=>{reader=null;throw err;})));
    const task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useWorkerFetch:false,disableFontFace:true,useSystemFonts:true,stopAtErrors:false,verbosity:0});
    task.onPassword=()=>task.destroy();
    return {lib,task};
  }
  const plainText=items=>items.map(r=>(r.str || "")+(r.hasEOL?"\n":" ")).join("");
  async function readPdf(file,{maxPages=12,scan,progress=()=>{},report=false,layout=false,retryImages=false,onPage}={}) {
    const {lib,task}=await pdfTask(file);
    try {
      const pdf=await task.promise, count=Math.min(pdf.numPages,report?160:24,Math.max(1,Math.floor(+maxPages)||12));
      const limit=report?reportLimit:80000;
      const pages=[];
      let size=0;
      for(let i=1;i<=count && size<limit;i++){
        const pg=await pdf.getPage(i);
        try {
          let text="",ocr=false;
          try {
            const items=(await pg.getTextContent()).items;
            text=report||layout?reportLines(items):plainText(items);
          } catch(err) { if(!scan) throw err; }
          const invalid=garbled(text);
          if(invalid) text="";
          // Zadrži i kratku čitljivu stranicu ako nema slike za prepoznavanje.
          if(scan && (!text.trim() || ((retryImages || needsOCR(text)) && await hasImage(pg,lib.OPS)))) {
            progress("OCR · stranica "+i+" od "+count);
            try {
              const recognized=await scan(pg,invalid);
              if(recognized.trim()) {text=recognized;ocr=true;}
              else if (!text.trim()) progress("OCR nije uspio · stranica "+i,i);
            } catch(err) {
              if(!report) throw err;
              // Jedna oštećena slika ne smije sakriti ostale stranice izvješća.
              progress("OCR nije uspio · stranica "+i,i);
            }
          } else progress("Tekst · stranica "+i+" od "+count);
          onPage?.({stranica:i,tekst:text.slice(0,limit-size),ocr});
          pages.push(text);
          size+=text.length+1;
        } finally { pg.cleanup(); }
      }
      if(pdf.numPages>pages.length) progress("Pročitano "+pages.length+" od "+pdf.numPages+" stranica.");
      return pages.join("\n").trim().slice(0,limit);
    } finally { await task.destroy(); }
  }
  // Prikaži jednu stranicu. Točan tekst nalazi se uz sliku, jer PDF daje
  // položaj cijelog niza znakova pa su granice unutar niza približne.
  async function prikaziPdf(file,canvas,mjesto,sha256){
    const {lib,task}=await pdfTask(file);
    try {
      const pg=await (await task.promise).getPage(mjesto.stranica);
      const {width,height}=pg.getViewport({scale:1});
      const scale=Math.min(1350/width,2300/height,Math.sqrt(3000000/(width*height)));
      const view=pg.getViewport({scale}), ctx=canvas.getContext("2d");
      canvas.width=Math.ceil(view.width);
      canvas.height=Math.ceil(view.height);
      await pg.render({canvasContext:ctx,viewport:view}).promise;
      if(mjesto.ocr) return {};
      const {items}=await pg.getTextContent();
      const start=Z.izvornik.provjeri(plainText(items),mjesto,sha256);
      if(start===null) return null;
      const end=start+mjesto.citat.length;
      let offset=0, oznaka=null;
      ctx.fillStyle="rgba(255,209,0,0.50)";
      ctx.globalCompositeOperation="multiply";
      for(const item of items){
        const text=Z.izvornik.cisto(item.str||"");
        if(!text)continue;
        if(offset>=end)break;
        if(offset+text.length>start){
          const [a,b,c,d,x,y]=lib.Util.transform(view.transform,item.transform);
          const h=Math.hypot(c,d);
          ctx.save();
          ctx.translate(x,y);
          const kut=Math.atan2(b,a);
          ctx.rotate(kut);
          ctx.font=h+"px sans-serif";
          const ratio=item.width*view.scale/(ctx.measureText(text).width||1);
          const left=ctx.measureText(text.slice(0,Math.max(0,start-offset))).width*ratio;
          const right=ctx.measureText(text.slice(0,end-offset)).width*ratio;
          ctx.fillRect(left,-h,right-left,1.25*h);
          if(!oznaka) oznaka={x:(x+left*Math.cos(kut))/canvas.width,y:(y+left*Math.sin(kut))/canvas.height};
          ctx.restore();
        }
        offset+=text.length+1;
      }
      return oznaka;
    } finally {await task.destroy();}
  }
  async function extract(file,name,{report=false}={}) {
    if(/\.xml$/i.test(name)) {
      // Za provjeru strukture MODS-a potreban je cjelovit zapis, bez skraćivanja.
      if(file.size > 1024*1024) throw Error("Za uvoz mentorstva odaberite jedan XML zapis do 1 MB.");
      return new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()).trim();
    }
    if(/\.txt$/i.test(name)) {
      // Prijepis OCR-a može sadržavati više bajtova po slovu, primjerice za č i ž.
      if(report) return (await file.slice(0,4*reportLimit).text()).trim().slice(0,reportLimit);
      return (await file.slice(0,80000).text()).trim();
    }
    if(/\.docx$/i.test(name)) {
      const part=(await JSZip.loadAsync(file)).file("word/document.xml");
      if(!part || part._data.uncompressedSize>16*1024*1024) throw Error("Provjerite Word dokument.");
      const x=xml(await part.async("string"));
      if (report) {
        const value=el=>nodes(el,"t").map(t=>t.textContent).join("");
        const rows=[];
        for(const el of x.querySelectorAll("p,tr")) {
          if(el.parentElement.closest("tr")) continue;
          rows.push(el.localName==="tr" ?
            nodes(el,"tc").map(cell=>nodes(cell,"p").map(value).join(" ")).join("\t") : value(el));
        }
        return rows.join("\n").trim().slice(0,reportLimit);
      }
      return nodes(x,"p").map(p=>nodes(p,"t").map(t=>t.textContent).join("")).join("\n").trim().slice(0,80000);
    }
    if(!/\.pdf$/i.test(name)) return "";
    return readPdf(file);
  }
  Z.citanje = { sha, extract, readPdf, needsOCR, prikaziPdf };
})(window.ZVANJE);
