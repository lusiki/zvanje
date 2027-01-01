/* Pamćenje pogrešne atribucije ne dira radove, DOI ni autorstvo na drugom profilu. */
"use strict";
const assert=require("node:assert/strict");
const {valjaniTudji,tudjiZaProfil,izmjenaAutorstva}=require("../sustav/crosbi").crosbi;
const a={osoba:123,publikacija:22}, b={osoba:456,publikacija:22};
for(const bad of [null,{}, "22", [null],[a,a],[{...a,naslov:"Privatno"}],[{...b,osoba:"123"}],
    [{...b,osoba:0}],[{...a,publikacija:-1}],[{...a,publikacija:2.5}],[{...a,publikacija:2147483648}]])
  assert.equal(valjaniTudji(bad),false);
for(const good of [undefined,[],[a,b]])assert.equal(valjaniTudji(good),true);
const stari=Object.freeze([b]);
const oznake=tudjiZaProfil(stari,123);
assert.equal(oznake.size,0);
assert.equal(izmjenaAutorstva(stari,123,oznake),undefined);
oznake.add(22);
assert.equal(izmjenaAutorstva(stari,null,oznake),undefined);
const novi=izmjenaAutorstva(stari,123,oznake);
assert.deepEqual(novi,[b,a]);
assert.deepEqual(stari,[b]);
assert.equal(izmjenaAutorstva(novi,123,oznake),undefined);
oznake.delete(22);
assert.deepEqual(izmjenaAutorstva(novi,123,oznake),[b]);
assert.deepEqual(izmjenaAutorstva([a],123,oznake),[]);
console.log("CroRIS · odvojene oznake autorstva po profilima i povrat u izbor · prošlo");
