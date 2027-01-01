/*
  POKRENI · sve provjere redom
  ----------------------------------------------------------------------------
  node testovi/pokreni.js          provjere koje traže samo Node
  node testovi/pokreni.js --sve    uz to neovisno bodovanje (Python, numpy, scipy) i put kroz preglednik (Python, playwright)
  Izlazni kod je 0 samo ako su sve provjere prošle.
*/
const { spawnSync } = require("child_process");
const path = require("path"), fs = require("fs"), os = require("os");
const ovdje = __dirname, sve = process.argv.indexOf("--sve") >= 0;
const build = require("../package.json").version;
if (!fs.readFileSync(path.join(ovdje, "../DIRECTION.md"), "utf8").includes("Reviewed through build " + build + " ·"))
  console.warn("::warning file=DIRECTION.md::Review product direction for build " + build + " and run node alati/smjer.js");
const koraci = ["01_pravila.js", "02_putovi.js", "03_granice.js", "04_svojstva.js", "05_pohrana.js", "06_izvjesce.js", "07_datoteke.js", "08_ulaz.js", "09_objasnjenje.js", "10_razdoblja.js", "11_odbor.js", "12_razdoblja_ui.js", "13_evidencija.js", "14_opsirno.js", "15_boduj.js", "16_tablice.js", "17_rad_uvoz.js", "18_ranije.js", "19_dokaz_analiza.js", "20_dokaz_izvoz.js", "21_opci_analiza.js", "22_opci_dokazi.js", "23_pocetak_ispocetka.js", "24_profil.js", "25_crosbi.js", "26_obrazac_rada.js", "27_izvan_vrednovanja.js", "28_profil_worker.mjs", "29_scholar.js", "30_mentorstva.js", "32_formulacije.js", "33_tumacenje_projekta.js", "34_prijedlog_rada.js", "35_tekst_rada.js", "36_dorade.js", "37_izvornik.js", "38_projekt.js", "39_propisi.js", "40_autor.js", "41_uvozi.js", "42_stranice.js", "43_uputnice.js", "44_stol.js", "45_ploca.js", "46_dorade_pregleda.js", "47_integritet.js", "48_knjiga.js", "49_odbor.js", "50_izdavanje.js", "satnica.js", "recenzije.js", "nastava.js", "predmet.js", "izgled.js"].map((f) => [process.execPath, [path.join(ovdje, f)], f]);
koraci.push([process.execPath, [path.join(ovdje, "uvjeti-vodic.js")], "uvjeti-vodic.js"]);
if (sve) {
  const python = process.platform === "win32" ? "python" : "python3";
  koraci.push([python, [path.join(ovdje, "preglednik/napredovanje.py")], "preglednik/napredovanje.py"]);
  koraci.push([python, [path.join(ovdje, "preglednik/sljedeci.py")], "preglednik/sljedeci.py"]);
  const tmp = path.join(os.tmpdir(), "zvanje_slucajevi.json");
  koraci.push([process.execPath, [path.join(ovdje, "neovisno/generiraj.js"), "800", String(Date.now() % 100000), "--u", tmp], "neovisno/generiraj.js"]);
  koraci.push([python, [path.join(ovdje, "neovisno/bodovanje.py"), tmp], "neovisno/bodovanje.py"]);
  koraci.push([python, [path.join(ovdje, "preglednik/novi_pristupnik.py")], "preglednik/novi_pristupnik.py"]);
  koraci.push([python, [path.join(ovdje, "preglednik/ulaz.py")], "preglednik/ulaz.py"]);
  koraci.push([python, [path.join(ovdje, "preglednik/isprave.py")], "preglednik/isprave.py"]);
  koraci.push([python, [path.join(ovdje, "preglednik/predaja.py")], "preglednik/predaja.py"]);
  koraci.push([python, [path.join(ovdje, "preglednik/unos.py")], "preglednik/unos.py"]);
  koraci.push([python, [path.join(ovdje, "preglednik/ocr.py")], "preglednik/ocr.py"]);
  koraci.push([python, [path.join(ovdje, "preglednik/procjena.py")], "preglednik/procjena.py"]);
  for (const ime of ["povjerenstvo", "pisanje", "ispis", "posluzitelj", "kartice", "rucni", "rucni_unos", "prvi_predmet", "putovi", "veze", "rad_uvoz", "ranije", "profil", "dokaz_pdf", "dokaz_kriterija", "opci_dokaz", "iznova", "reset_racun", "crosbi", "scholar", "mentorstva", "vise_dokaza", "recenzije", "nastava", "predmet", "povijest", "obrazac_rada", "popis", "izdvajanje", "koraci_uvjeta", "dorade", "izvornik", "projekt", "autor", "uvozi", "stranice", "uputnice", "stol", "izgled", "ploca", "dorade_pregleda"]) {
    koraci.push([python, [path.join(ovdje, "preglednik", ime + ".py")], "preglednik/" + ime + ".py"]);
  }
}
let palo = 0;
for (const [naredba, argumenti, naziv] of koraci) {
  const r = spawnSync(naredba, argumenti, { encoding: "utf8", maxBuffer: 1 << 28, env: {...process.env, PYTHONIOENCODING:"utf-8"} });
  const izlaz = (r.stdout || "") + (r.stderr || "");
  const zadnje = izlaz.trim().split("\n").filter((l) => /prošlo|palo|sjeme|Preglednik/.test(l)).slice(-1)[0] || izlaz.trim().split("\n").slice(-1)[0] || "";
  console.log((r.status === 0 ? "✓ " : "✗ ") + naziv.padEnd(34) + zadnje.trim().slice(0, 160));
  if (r.status !== 0) { palo += 1; console.log(izlaz.split("\n").slice(-40).join("\n")); }
}
console.log(palo ? "\nPalo je koraka: " + palo : "\nSve provjere su prošle.");
process.exitCode = palo ? 1 : 0;
