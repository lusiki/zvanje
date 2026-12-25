// Zasebna ulazna točka za čitač javnih profila. Ne uključuje sučelje ni podatke predmeta.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
export function bundle() {
  const [izvor, ui] = read("sustav/profil.js").split('  if (typeof document === "undefined") return;');
  if (!ui || !izvor.includes("Z.profil = {izvor,")) throw Error("Provjerite izvoz funkcije za čitanje profila.");
  return "globalThis.ZVANJE={};\n" + izvor + "})(globalThis.ZVANJE);\n" + read("server/profil-worker.mjs");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw Error("Navedite izlaznu datoteku čitača.");
  writeFileSync(process.argv[2], bundle());
}
