/* Izmišljeni tekstovi. U izvješće ide oznaka mjesta, bez prijepisa i konteksta. */
"use strict";
const assert=require("node:assert/strict");
const I=require("../sustav/izvornik.js"),F=require("../sustav/formulacije.js");
const hash="a".repeat(64),drugi="b".repeat(64);
const stranice=[
  {stranica:1,tekst:"Stara odluka. Ana Primjer sudjeluje. Kraj prvog lista."},
  {stranica:2,tekst:"Novi tim.\nAna\tPrimjer sudjeluje.              Zapisnik.\nAna Primjer sudjeluje."},
  {stranica:3,tekst:"Potvrda.\nAna Primjer sudjeluje.",ocr:true}
];
const citat="Ana Primjer sudjeluje.";
const nalazi=I.pronadji(stranice,citat,hash);
assert.deepEqual(nalazi.map(m=>m.stranica),[1,2,2,3]);
assert.equal(I.pronadji(stranice,"prvog lista. Novi tim.",hash).length,0);
assert.equal(I.pronadji(stranice," \n\t  ",hash).length,0);
assert.equal(I.pronadji(stranice,citat,"").length,0);
const m=nalazi[1],t=stranice[1].tekst;
assert.equal(m.prije,"Novi tim. ");
assert.ok(m.poslije.startsWith(" Zapisnik."));
assert.equal(I.provjeri(t,m,hash),m.pocetak);
assert.equal(I.provjeri(t,nalazi[2],hash),nalazi[2].pocetak);
assert.equal(I.provjeri("Uvod. "+t,m,hash),m.pocetak+6);
assert.equal(I.provjeri("Uvod. "+t+" "+t,m,hash),null);
assert.equal(I.provjeri(t.replace("Novi","Bivši"),m,hash),null);
assert.equal(I.provjeri(t,m,drugi),null);
assert.equal(I.provjeri(t,nalazi[3],hash),null);
assert.equal(I.oznaka(nalazi[3]),"str. 3 · OCR");
const nacrt={verzija:1,mjesto:m,izvadak:"Ispravljeni izvadak",formulacija:"Potvrda tima.",tumacenje:"Provjeriti datume.",uvrsti:true};
const d={prilog:"p",naziv:"Primjer.pdf",sha256:hash,id:"t",nacrt_izvora:nacrt};
const p={odbor:{stavke:[{id:"14",naziv:"Dodaci",dokazi:[d]}]}};
const kopija=JSON.parse(JSON.stringify(p));
assert.deepEqual(F.zaIzvoz(kopija),[{izvor:"14. Dodaci · Primjer.pdf · str. 2",formulacija:nacrt.formulacija,tumacenje:nacrt.tumacenje}]);
assert.equal(F.zaIzvoz(p).length,1);
assert.equal(I.pripada(m,{...d,naziv:"Primjer.txt"}),false);
assert.equal(I.pripada(m,{...d,naziv:"Primjer.png",vrsta:"image/png"}),false);
assert.equal(I.pripada({...m,stranica:null},d),false);
assert.equal(I.pripada({...m,stranica:null},{...d,naziv:"Primjer.txt"}),true);
for(const krivo of [{sha256:drugi},{stranica:0},{stranica:"2"},{pocetak:-1},{prije:"x".repeat(49)},{citat:""}]){
  nacrt.mjesto={...m,...krivo};
  assert.deepEqual(F.zaIzvoz(p),[]);
}
delete nacrt.mjesto;
assert.equal(F.zaIzvoz(p)[0].izvor,"14. Dodaci · Primjer.pdf");
console.log("Izvornik · stranica, kontekst, ponovljeni odlomak, sken, otisak i izvoz · prošlo");
