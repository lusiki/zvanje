"use strict";
const assert=require("node:assert/strict");
const {oznaka,polje,kazalo}=require("../sustav/stranice.js");
for (const key of ["odjeljak_1","prilog_17","dokumenti","rad_2","_Toc112"]) {
  assert(oznaka(key));
  assert.equal(polje(" PAGEREF "+key+" \\h "),key);
  assert.equal(polje("PAGEREF "+key),key);
}
for (const key of ["","123","#y","rad 2","<i>","'","https://primjer.test","x".repeat(90),null]) {
  assert(!oznaka(key));
  if (key!==null) assert.equal(polje("PAGEREF "+key+" \\h"),"");
}
for (const key of ["PAGE","HYPERLINK https://primjer.test","PAGEREF rad_2 \\x",null])
  assert.equal(polje(key),"");
const a=kazalo([[],["prvo","drugo"],["drugo","trece"],["kraj"]]);
assert.equal(a.get("prvo"),2);
assert.equal(a.get("drugo"),2);
assert.equal(a.get("trece"),3);
assert.equal(a.get("kraj"),4);
assert.equal(a.has("nema"),false);
console.log("Stranice · polja, oznake i prvo mjesto u prijelomu · prošlo");
