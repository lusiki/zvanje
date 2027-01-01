import {plugins} from "@citation-js/core";
import "@citation-js/plugin-bibtex";
import "@citation-js/plugin-ris";

// Ne zaključuj je li sadržaj adresa. Format je ograničen na lokalne zapise.
self.onmessage=({data:{format,tekst}})=>{
  try {
    let rows;
    if(format==="CSL-JSON"){
      const json=JSON.parse(tekst);
      rows=Array.isArray(json)?json:[json];
    }else{
      if(format!=="BibTeX"&&format!=="RIS")throw Error();
      const forceType=format==="RIS"?"@ris/file":"@biblatex/text";
      rows=plugins.input.chain(tekst,{forceType,generateGraph:false});
    }
    if(rows.length>1000)return self.postMessage({veliko:true});
    self.postMessage({rows});
  }catch{self.postMessage({greska:true});}
};
