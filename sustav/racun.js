/* Samo Node dodaje oznaku računa. Na disku i na Pages nema prijave ni poziva API-ju. */
(function (Z) {
  "use strict";
  const config = document.documentElement.dataset;
  if (config.racun === undefined) return;
  const username = config.racun;
  const ai = config.pisanje === "true";
  const errors = {
    400: "Provjerite unesene podatke i pokušajte ponovno.",
    401: "Prijava je istekla ili se račun promijenio. Spremite lokalni ZIP i ponovno otvorite stranicu.",
    403: "Provjerite adresu poslužitelja.",
    409: "Kopija na poslužitelju se promijenila. Ponovno otvorite račun i provjerite datum.",
    413: "Sadržaj je prevelik. Najveća kopija na poslužitelju iznosi 100 MiB.",
    422: "Za ovaj odjeljak nedostaje potkrepa u izvoru. Dopunite izvadak.",
    429: "Dosegnuto je ograničenje zahtjeva. Pokušajte kasnije ili nastavite raditi lokalno.",
    502: "Nije primljen provjerljiv nacrt. Pokušajte ponovno ili upišite tekst ručno.",
    503: "Usluga za pisanje trenutačno nije dostupna.",
    504: "Isteklo je vrijeme za izradu nacrta."
  };
  async function request(route,method="GET",body,version,signal) {
    const headers={"X-Zvanje-User":username || "guest"};
    if (version!==undefined) headers["X-Zvanje-Version"]=version;
    if (body instanceof Blob) headers["Content-Type"]="application/zip";
    else if (body!==undefined) {
      headers["Content-Type"]="application/json";
      body=JSON.stringify(body);
    }
    let response;
    try {
      const deadline=AbortSignal.timeout(route==="backup"?180000:75000);
      response=await fetch("/api/"+route,{method,headers,body,credentials:"same-origin",redirect:"error",cache:"no-store",
        signal:signal?AbortSignal.any([signal,deadline]):deadline});
    } catch (e) {
      if (signal?.aborted) throw e;
      throw Error("Veza nije uspjela. Provjerite stanje kopije prije ponovnog slanja.");
    }
    if (!response.ok) {
      const badLogin=route==="login" && response.status===401;
      throw Object.assign(Error(badLogin?"Korisničko ime ili lozinka nisu ispravni.":
        errors[response.status] || "Zahtjev nije uspio. Lokalni rad ostaje dostupan."),{status:response.status});
    }
    return route==="backup" && method==="GET" ? response.blob() : response.json();
  }

  function account(ctx) {
    const dialog=document.createElement("dialog");
    dialog.id="racun";
    dialog.setAttribute("aria-labelledby","racun-naslov");
    dialog.innerHTML='<div class="stupac g16"><div class="red-izmedju"><h2 id="racun-naslov"></h2>'+
      '<button class="gumb mali" id="racun-zatvori" type="button">Zatvori</button></div>'+
      '<div id="racun-sadrzaj" class="stupac g16"></div><p role="status" class="tekst16"></p></div>';
    const el=sel=>dialog.querySelector(sel);
    const panel=el("#racun-sadrzaj"), note=el("[role=status]");
    el("h2").textContent=username?"Račun · "+username:"Prijava";
    el("#racun-zatvori").onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);
    let busy=false;
    dialog.oncancel=e=>{ if (busy) e.preventDefault(); };
    async function run(action) {
      if (busy) return;
      busy=true;
      note.textContent="Molimo pričekajte…";
      dialog.querySelectorAll("button").forEach(b=>b.disabled=true);
      try { await action(); }
      catch (err) { note.textContent=err.message; }
      finally {
        busy=false;
        dialog.querySelectorAll("button").forEach(b=>b.disabled=false);
      }
    }
    function reload() {
      // Refresh other open tabs on this device when the active account changes.
      channel?.postMessage("reload");
      location.reload();
    }
    if (!username) {
      panel.innerHTML='<p class="tekst16">Račun dodjeljuje administrator. Prijavom se otvara zaseban radni prostor u ovom pregledniku. Za prijenos predmeta prvo preuzmite ZIP, zatim ga učitajte nakon prijave.</p>'+
        '<form class="stupac g16"><label class="polje">Korisničko ime<input autocomplete="username" required name="username" maxlength="64" autocapitalize="none" autofocus></label>'+
        '<label class="polje">Lozinka<input type="password" name="password" autocomplete="current-password" required maxlength="512"></label>'+
        '<div class="gumbi"><button class="gumb puni" type="submit">Prijavi se</button></div></form>'+
        '<p class="tekst">Na dijeljenom računalu koristite privatan prozor. Odjava ne briše lokalne podatke.</p>';
      el("form").onsubmit=e=>{
        e.preventDefault();
        const form=e.currentTarget;
        run(async()=>{
          const data=Object.fromEntries(new FormData(form));
          form.elements.password.value="";
          await request("login","POST",data);
          reload();
        });
      };
      dialog.showModal();
      return;
    }
    panel.innerHTML='<p class="tekst16">Izmjene se spremaju u ovom pregledniku. Poslužitelj čuva jednu kopiju samo kad odaberete spremanje. ZIP sadrži podatke i isprave i nije šifriran.</p>'+
      '<div id="kopija-stanje" class="stupac g8"></div><div class="gumbi" id="kopija-radnje"></div>'+
      '<p class="tekst">Odjava ne briše lokalne podatke. Na dijeljenom računalu nakon rada zatvorite sve privatne prozore.</p>'+
      '<div class="gumbi"><button class="gumb" type="button" id="racun-odjava">Odjavi se</button></div>';
    el("#racun-odjava").onclick=()=>run(async()=>{
      try { await request("logout","POST"); } catch (e) { if (e.status!==401) throw e; }
      reload();
    });
    function update(info) {
      const versionKey="racun:"+username+":zadnja-kopija";
      const changed=info && Z.spremiste.trenutno.citaj(versionKey)!==info.version;
      const buttons=el("#kopija-radnje");
      buttons.replaceChildren();
      el("#kopija-stanje").textContent=info?"Kopija na poslužitelju · "+new Date(info.savedAt).toLocaleString("hr-HR")+
        " · "+Math.ceil(info.size/1024).toLocaleString("hr-HR")+" KiB"+
        (changed?" Ova inačica nije spremljena ni otvorena u ovom pregledniku. Prije zamjene provjerite imate li novije izmjene na drugom uređaju.":""):
        "Na poslužitelju još nema kopije.";
      function action(id,label,fn) {
        const b=document.createElement("button");
        b.type="button"; b.className="gumb"; b.id="kopija-"+id; b.textContent=label;
        b.onclick=()=>run(fn);
        buttons.append(b);
      }
      if (ctx.started()) action("spremi","Spremi na poslužitelj",async()=>{
        const archive=await ctx.archive();
        if (archive.size>100*1024*1024) throw Error(errors[413]);
        const msg=(changed?"Kopija na poslužitelju možda ima novije izmjene. ":"")+"Poslati cijeli predmet s ispravama ("+Math.ceil(archive.size/1024)+" KiB) na račun "+username+"?"+
          (info?" Time mijenjate prethodnu kopiju na poslužitelju.":"");
        if (!confirm(msg)) { note.textContent="Slanje je otkazano."; return; }
        const saved=await request("backup","PUT",archive,info?.version||"");
        Z.spremiste.trenutno.pisi(versionKey,saved.version);
        update(saved);
        note.textContent="Kopija je spremljena.";
      });
      if (info) {
        action("vrati","Otvori kopiju",async()=>{
          if (!ctx.populated() && !confirm("Otvoriti kopiju s poslužitelja u ovom pregledniku?")) {
            note.textContent="Predmet nije promijenjen."; return;
          }
          const snapshot=JSON.stringify(ctx.get());
          const blob=await request("backup","GET",undefined,info.version);
          if (snapshot!==JSON.stringify(ctx.get())) throw Error("Predmet se promijenio. Provjerite ga prije učitavanja.");
          const restored=await ctx.restore(blob,async()=>{
            if ((await request("backup/info"))?.version!==info.version) throw Error(errors[409]);
          });
          if (!restored) { note.textContent="Predmet nije promijenjen."; return; }
          Z.spremiste.trenutno.pisi(versionKey,info.version);
          dialog.close();
        });
        action("brisi","Izbriši kopiju",async()=>{
          if (!confirm("Trajno izbrisati kopiju s poslužitelja? Lokalni predmet ostaje u pregledniku.")) {
            note.textContent="Kopija je zadržana."; return;
          }
          await request("backup","DELETE",undefined,info.version);
          Z.spremiste.trenutno.brisi(versionKey);
          update(null); note.textContent="Kopija na poslužitelju je izbrisana.";
        });
      }
    }
    dialog.showModal();
    run(async()=>{
      update(await request("backup/info"));
      note.textContent=ctx.started()?"":"Za spremanje započnite ili učitajte vlastiti predmet.";
    });
  }

  const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("zvanje-racun"):null;
  if (channel) channel.onmessage=()=>location.reload();
  window.addEventListener("pageshow",e=>{ if (e.persisted) location.reload(); });
  Z.racun={
    username, ai,
    nacrt:username && ai ? (input,signal)=>request("draft","POST",input,undefined,signal):null,
    infoKopije:()=>request("backup/info"),
    async izbrisiKopiju(version) {
      if (!username || !version) throw Error("Ponovno provjerite kopiju na poslužitelju.");
      await request("backup","DELETE",undefined,version);
      Z.spremiste.trenutno.brisi("racun:"+username+":zadnja-kopija");
    },
    bind(ctx) {
      document.addEventListener("click",event=>{
        if (event.target.closest("[data-racun-otvori]")) account(ctx);
        if (username && ai && event.target.closest("[data-pisanje-otvori]")) {
          Z.pisanje.open({
            predmet:ctx.get(), get:ctx.get, field:ctx.field(), manual:ctx.manual(), apply:ctx.apply,
            request:Z.racun.nacrt
          });
        }
      });
    }
  };
})(window.ZVANJE);
