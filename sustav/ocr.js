/* Lokalni OCR za PDF i slike. U memoriji je u jednom trenutku samo jedna stranica. */
(function (Z) {
  "use strict";
  let worker, pending, sequence=Promise.resolve(), generation=0, idle;
  const cancelled=()=>Error("Čitanje je prekinuto.");

  // Funkcija se izvodi u zasebnoj niti. Jezični modeli i ulazni PNG
  // ostaju u memorijskom datotečnom sustavu WebAssemblyja.
  function runWorker() {
    let api, engine;
    self.onmessage=({data})=>{
      (async()=>{
        if(!api){
          engine=await TesseractCore({printErr:()=>{}});
          for(const [code,bytes] of Object.entries(data.models)) engine.FS.writeFile(code+".traineddata",bytes);
          api=new engine.TessBaseAPI();
          if(api.Init(".","hrv+eng",1)!==0) throw Error();
          // PSM 6 čita redak preko svih stupaca umjesto stupaca odozgo prema dolje.
          api.SetPageSegMode(6);
        }
        engine.FS.writeFile("/input",data.png);
        try {
          api.SetImageFile(1,0);
          api.SetSourceResolution(data.dpi);
          if(api.Recognize(null)<0) throw Error();
          self.postMessage({text:api.GetUTF8Text()});
        } finally {
          api.Clear();
          engine.FS.unlink("/input");
        }
      })().catch(()=>self.postMessage({error:true}));
    };
  }
  async function unpack(base64) {
    const raw=atob(base64), bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  function dispose() {
    clearTimeout(idle);
    if(worker) worker.terminate();
    worker=null;
  }
  function close(){
    generation++;
    dispose();
    if(pending) pending(cancelled());
  }
  function check(id) { if(id!==generation) throw cancelled(); }
  async function recognize(canvas,id,dpi) {
    check(id);
    const blob=await new Promise(ok=>canvas.toBlob(ok,"image/png"));
    if(!blob) throw Error("Stranica se ne može pretvoriti u sliku.");
    const png=new Uint8Array(await blob.arrayBuffer());
    check(id);
    clearTimeout(idle);
    let models;
    if(!worker) {
      if(!Z.ocrAssets) await new Promise((ok,fail)=>{
        const script=document.createElement("script");
        script.src="sustav/ocr/tesseract.js";
        script.onload=ok;
        script.onerror=()=>fail(Error("Nije učitan lokalni paket za OCR."));
        document.head.append(script);
      });
      if(typeof DecompressionStream==="undefined" || typeof WebAssembly==="undefined")
        throw Error("Za OCR otvorite aplikaciju u novijem pregledniku s podrškom za WebAssembly.");
      const {core,hrv,eng}=Z.ocrAssets;
      models={hrv:await unpack(hrv),eng:await unpack(eng)};
      const source=new Blob([await unpack(core),"\n(",runWorker.toString(),")();"],{type:"text/javascript"});
      check(id);
      const url=URL.createObjectURL(source);
      try { worker=new Worker(url); } finally { URL.revokeObjectURL(url); }
    }
    return new Promise((ok,fail)=>{
      const timer=setTimeout(()=>reject(Error("OCR predugo traje. Pokušajte s manjom slikom.")),90000);
      const done=()=>{clearTimeout(timer);pending=null;};
      function reject(err){done();dispose();fail(err);}
      pending=reject;
      worker.onerror=()=>reject(Error("Preglednik nije mogao pokrenuti lokalni OCR."));
      worker.onmessage=({data})=>{
        if(data.error) return reject(Error("OCR nije uspio pročitati stranicu."));
        done();
        idle=setTimeout(dispose,60000);
        ok(data.text.trim());
      };
      try { worker.postMessage({png,models,dpi},[png.buffer]); } catch(err){reject(err);}
    });
  }
  // Ograničenja površine i dulje stranice vrijede i za nestandardne formate.
  function scale(width,height,desired) {
    return Math.min(desired,Math.sqrt(6000000/(width*height)),4096/Math.max(width,height));
  }
  // Pojačaj kontrast skena, uz očuvanje sivih rubova kod decimalnih
  // zareza i drugih sitnih znakova. Vektorski tekst ne treba taj korak.
  function contrast(ctx) {
    const {width,height}=ctx.canvas;
    const frame=ctx.getImageData(0,0,width,height), d=frame.data;
    for(let i=0;i<d.length;i+=4){
      const gray=(d[i]+d[i+1]+d[i+2])/3;
      d[i]=d[i+1]=d[i+2]=(gray-170)*2+128;
    }
    ctx.putImageData(frame,0,0);
  }
  async function renderScan(page,image,id,invalid,retry) {
    check(id);
    const canvas=document.createElement("canvas");
    const {width,height}=page?page.getViewport({scale:1}):image;
    const dpi=retry?260:invalid?216:200;
    const factor=scale(width,height,page?dpi/72:retry?1.5:1);
    canvas.width=Math.ceil(width*factor);
    canvas.height=Math.ceil(height*factor);
    const ctx=canvas.getContext("2d",{alpha:false,willReadFrequently:true});
    try {
      ctx.fillStyle="#fff";
      ctx.fillRect(0,0,canvas.width,canvas.height);
      if(page) await page.render({canvasContext:ctx,viewport:page.getViewport({scale:factor})}).promise;
      else ctx.drawImage(image,0,0,canvas.width,canvas.height);
      if(!invalid && !retry) contrast(ctx);
      return await recognize(canvas,id,dpi);
    } finally { canvas.width=canvas.height=0; }
  }
  async function scan(page,image,id,invalid=false) {
    const first=await renderScan(page,image,id,invalid,false);
    if(/[\p{L}\d]/u.test(first)) return first;
    // Pojačanje kontrasta može izbrisati blijedi tekst. Ponovi bez filtra i
    // u većoj razlučivosti, bez spajanja dvaju prijepisa iste stranice.
    const second=await renderScan(page,image,id,invalid,true);
    return /[\p{L}\d]/u.test(second) ? second : "";
  }
  async function process(file,name,{progress=()=>{},maxPages=12,layout=false,report=false,retryImages=false,onPage},id) {
    check(id);
    if(/\.pdf$/i.test(name)||file.type==="application/pdf")
      return Z.citanje.readPdf(file,{maxPages,layout,report,retryImages,onPage,
        progress:(...args)=>{check(id);progress(...args);},scan:(page,invalid)=>scan(page,null,id,invalid)});
    progress("OCR · slika");
    let image;
    try { image=await createImageBitmap(file); }
    catch { throw Error("Preglednik ne može otvoriti sliku. Pokušajte s PNG-om ili JPEG-om."); }
    try {
      const tekst=(await scan(null,image,id)).slice(0,80000);
      onPage?.({stranica:1,tekst,ocr:true});
      return tekst;
    } finally { image.close(); }
  }
  function read(file,name,options={}) {
    const id=generation;
    const result=sequence.then(()=>process(file,name,options,id));
    sequence=result.then(()=>{},()=>{});
    return result;
  }
  Z.ocr={read,close};
})(window.ZVANJE);
