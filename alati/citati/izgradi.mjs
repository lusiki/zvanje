// U mapi alati/citati pokrenite npm ci --ignore-scripts pa node izgradi.mjs.
// Privatna bibliografija ostaje u kratkotrajnom radniku. Nema dodataka za DOI ili URL.
import {build} from "esbuild";
import {readFileSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL(".",import.meta.url));
const out=name=>new URL("../../sustav/"+name,import.meta.url);
const read=name=>readFileSync(new URL("node_modules/"+name,import.meta.url),"utf8").replace(/\r\n/g,"\n").trim();
const bundle=await build({
  absWorkingDir:root, entryPoints:["radnik.js"], target:"es2020", bundle:true,
  minify:true, write:false, metafile:true, legalComments:"inline", platform:"browser",
  plugins:[{name:"bez-dohvata", setup(ctx){
    ctx.onLoad({filter:/[\\/]core[\\/]lib-mjs[\\/]util[\\/]fetchFile\.js$/},()=>({
      contents:'export function fetchFile(){throw Error("Dohvat je isključen.")} export const fetchFileAsync=fetchFile; export function setUserAgent(){}'
    }));
  }}]
});
const source=bundle.outputFiles[0].text;
if(/\bfetch\(|XMLHttpRequest/.test(source))throw Error("Provjerite mrežne dodatke paketa.");
const packages=[...new Set(Object.keys(bundle.metafile.inputs).map(p=>p.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean))].sort();
const notice=packages.map(p=>{
  if(p!=="moo"&&!p.startsWith("@citation-js/")) throw Error("Dodajte licencu za "+p);
  return p+" "+JSON.parse(read(p+"/package.json")).version;
}).join("\n")+"\nhttps://github.com/citation-js/citation-js\n\n"+read("@citation-js/core/LICENSE.md")+
  "\n\nmoo · https://github.com/no-context/moo\n\n"+read("moo/LICENSE")+"\n";
writeFileSync(out("LICENCA-citati.txt"),notice);
writeFileSync(out("citati.min.js"),"/* Citation.js · alati/citati/izgradi.mjs · LICENCA-citati.txt */\n"+
  '(typeof module!=="undefined"?module.exports:window.ZVANJE).citatiRadnik='+JSON.stringify(source)+";\n");
