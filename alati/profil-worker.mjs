// Čitač javnih profila i bibliografije. Ne uključuje sučelje ni podatke predmeta.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
export function bundle() {
  const [izvor, ui] = read("sustav/profil.js").split('  if (typeof document === "undefined") return;');
  if (!ui || !izvor.includes("Z.profil = {izvor,")) throw Error("Provjerite izvoz funkcije za čitanje profila.");
  const [api, node] = read("server/crosbi.js").split("// Node adapter");
  const worker = read("server/profil-worker.mjs");
  const dependency = 'import {createCrosbiReader} from "./crosbi.js";';
  if (!node || !api.includes("function createCrosbiReader(") || !worker.includes(dependency))
    throw Error("Provjerite izvoz čitača bibliografije.");
  const reader = "const createCrosbiReader=(()=>{\n" + api + "return createCrosbiReader;\n})();";
  return "globalThis.ZVANJE={};\n" + izvor + "})(globalThis.ZVANJE);\n" + worker.replace(dependency,()=>reader);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw Error("Navedite izlaznu datoteku čitača.");
  writeFileSync(process.argv[2], bundle());
}
