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
  async function extract(file,name) {
    if(/\.xml$/i.test(name)) {
      // Za provjeru strukture MODS-a potreban je cjelovit zapis, bez skraćivanja.
      if(file.size > 1024*1024) throw Error("Za uvoz mentorstva odaberite jedan XML zapis do 1 MB.");
      return new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()).trim();
    }
    if(/\.txt$/i.test(name)) return (await file.slice(0,80000).text()).trim();
    if(/\.docx$/i.test(name)) {
      const part=(await JSZip.loadAsync(file)).file("word/document.xml");
      if(!part || part._data.uncompressedSize>16*1024*1024) throw Error("Provjerite Word dokument.");
      const x=xml(await part.async("string"));
      return nodes(x,"p").map(p=>nodes(p,"t").map(t=>t.textContent).join("")).join("\n").trim().slice(0,80000);
    }
    if(!/\.pdf$/i.test(name)) return "";
    const lib=await (reader || (reader=pdfLib()));
    const task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useWorkerFetch:false,disableFontFace:true,useSystemFonts:true,stopAtErrors:false,verbosity:0});
    task.onPassword=()=>task.destroy();
    try {
      const pdf=await task.promise;
      let text="";
      for(let i=1;i<=Math.min(12,pdf.numPages) && text.length<80000;i++){
        const pg=await pdf.getPage(i),items=(await pg.getTextContent()).items;
        text+=items.map(r=>(r.str || "")+(r.hasEOL?"\n":" ")).join("")+"\n";
        pg.cleanup();
      }
      return text.trim().slice(0,80000);
    } finally { await task.destroy(); }
  }
  Z.citanje = { sha, extract };
})(window.ZVANJE);
