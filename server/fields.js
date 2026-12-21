"use strict";

// Smjernice služe pisanju nacrta. Bodovanje i formalni uvjeti ostaju u pravilima aplikacije.
const fields = {
  "ekonomija": "Poveži gospodarsko pitanje, podatke i nalaze. Razlikuj povezanost od uzročnog učinka.",
  "pravo": "Razlikuj propis, sudsku praksu i tumačenje autora. Navedi obuhvaćeni pravni poredak i razdoblje ako su poznati.",
  "politologija": "Pojasni politički proces, jedinice usporedbe i granice zaključivanja.",
  "informacijske znanosti": "Razmotri organizaciju, dostupnost i korištenje informacija te način vrednovanja postupka.",
  "komunikacijske znanosti": "Razmotri izbor sadržaja, medij, publiku i način mjerenja komunikacijskih učinaka.",
  "sociologija": "Poveži teorijski okvir i društveni kontekst s odabirom slučajeva ili uzorka.",
  "psihologija": "Razmotri nacrt istraživanja, uzorak, valjanost mjerenja i doseg zaključaka.",
  "pedagogija": "Razmotri uvjete poučavanja i način praćenja ishoda učenja.",
  "edukacijsko-rehabilitacijske znanosti": "Razmotri ciljanu skupinu, uvjete podrške i mjerene ishode.",
  "logopedija": "Opiši jezične ili komunikacijske mjere, odabir ispitanika i uvjete procjene.",
  "kineziologija": "Razmotri postupak mjerenja, režim aktivnosti i praćenje ishoda.",
  "demografija": "Navedi populaciju, prostorni i vremenski obuhvat te izvore pokazatelja.",
  "socijalne djelatnosti": "Opiši kontekst pružanja usluga, ciljanu skupinu i način procjene ishoda.",
  "prirodne znanosti": "Razmotri hipoteze, ograničenja mjerenja ili pretpostavke teorijskog izvoda.",
  "tehničke znanosti": "Pojasni tehnički problem, ograničenja i način provjere predloženog rješenja.",
  "računarstvo": "Razmotri algoritam, usporedne postupke, uvjete pokusa i ponovljivost rezultata.",
  "biomedicina i zdravstvo": "Razmotri ustroj istraživanja, uključivanje ispitanika i mjerene ishode. Razlikuj statističku od kliničke važnosti.",
  "biotehničke znanosti": "Razmotri uvjete pokusa, uzorkovanje i doseg primjene rezultata.",
  "humanističke znanosti": "Razlikuj izvore, njihovo tumačenje i odnos prema postojećim interpretacijama.",
  "povijest": "Razmotri podrijetlo i kritiku izvora te mjesto nalaza u historiografiji.",
  "umjetničko područje": "Opiši dokumentirani umjetnički postupak, autorski udio i javnu izvedbu ili predstavljanje.",
  "interdisciplinarno područje": "Pojasni vezu između disciplina i doprinos pojedinih metoda."
};
fields["medicina"] = fields["biomedicina i zdravstvo"];
fields["interdisciplinarne društvene znanosti"] = fields["interdisciplinarno područje"];

function guidance(field) {
  const name = field.trim().toLocaleLowerCase("hr").replace(/^\d+\.\d+\s+|\s*\(\d+\.\d+\)$/g, "");
  return Object.hasOwn(fields, name) ? fields[name] :
    "Poveži pitanje ili cilj, pristup i rezultate s navedenim poljem. Istakni granice dostupnih dokaza.";
}

module.exports = { guidance };
