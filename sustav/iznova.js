/* Brisanje jednog lokalnog predmeta, njegovih kopija i isprava. Isti se postupak
   koristi na disku, na GitHub Pages i u odvojenom prostoru prijavljenog korisnika. */
(function (Z) {
  "use strict";
  const D=Z.datoteke;
  function postavi({sp,id,kljuc,kopije,stari,racun}) {
    // Jedina preostala oznaka je nasumična vrijednost bez podataka o predmetu.
    // Kartica koja je prespavala obavijest o brisanju ne smije vratiti stari zapis.
    const oznaka="zvanje_novi_pocetak:"+Z.pohrana.otisak(kljuc);
    const pocetno=sp.citaj(oznaka);
    let brisanje=false, odlazak=false;
    const isto=()=>sp.citaj(oznaka)===pocetno;
    function pocetak() {
      if (odlazak) return;
      odlazak=true;
      document.getElementById("stol")?.close();
      document.getElementById("app")?.replaceChildren();
      history.replaceState(null,"","#pocetak");
      location.reload();
    }
    function aktivno() {
      if (brisanje || odlazak) return false;
      if (isto()) return true;
      pocetak();
      return false;
    }
    D.postaviProvjeruUpisa(aktivno);
    window.addEventListener("storage",ev=>{
      if (ev.key===oznaka || ev.key===kljuc || ev.key===null) aktivno();
    });
    window.addEventListener("pageshow",aktivno);
    window.addEventListener("focus",aktivno);
    document.addEventListener("visibilitychange",()=>{if (!document.hidden) aktivno();});

    function gumb() {
      return '<button type="button" class="iznova-gumb" data-a="pocni-iznova" aria-haspopup="dialog">'+
        '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
        '<path d="M3 3v5h5M3 8a7 7 0 1 1 1 6"/></svg>Počni iznova</button>';
    }

    function otvori({ime,preuzmi}) {
      if (!aktivno() || document.getElementById("iznova")) return;
      const prije=sp.citaj(kljuc), prijeKopije=sp.citaj(kopije);
      const nepromijenjen=()=>isto() && sp.citaj(kljuc)===prije && sp.citaj(kopije)===prijeKopije;
      const promjena="Predmet se promijenio u drugoj kartici. Zatvorite ovaj prozor i provjerite podatke prije brisanja.";
      const dialog=document.createElement("dialog");
      dialog.id="iznova";
      dialog.setAttribute("aria-labelledby","iznova-naslov");
      dialog.setAttribute("aria-describedby","iznova-opis");
      dialog.innerHTML='<div class="stupac g16"><div class="stupac g8">'+
        '<span class="oznaka" id="iznova-ime"></span><h2 id="iznova-naslov">Izbrisati podatke i početi iznova?</h2></div>'+
        '<p id="iznova-opis">Iz ovog preglednika trajno ćete izbrisati sve unose, priložene isprave i spremljene kopije predmeta. Otvorene kartice istog predmeta vratit će se na Početak.</p>'+
        '<p class="tekst16">Preuzete datoteke i izvornici na računalu ostaju sačuvani.</p>'+
        (preuzmi?'<button class="iznova-veza" type="button" id="iznova-zip">Preuzmi ZIP prije brisanja</button>':"")+
        '<div id="iznova-racun" hidden></div>'+
        '<p id="iznova-poruka" role="status" aria-live="polite"></p>'+
        '<div class="gumbi"><button class="gumb" type="button" id="iznova-odustani" autofocus>Odustani</button>'+
        '<button class="gumb" type="button" id="iznova-potvrdi">Izbriši i počni iznova</button></div></div>';
      const el=id=>dialog.querySelector("#iznova-"+id);
      el("ime").textContent=ime;
      const poruka=el("poruka"), potvrdi=el("potvrdi"), odustani=el("odustani"), panel=el("racun");
      let radi=false, verzija=null, obrisanaKopija=false, zavrseno=false;
      function zauzeto(da) {
        radi=da;
        dialog.querySelectorAll("button,input").forEach(x=>x.disabled=da);
      }
      function javi(tekst,greska=false) {
        poruka.textContent=tekst;
        poruka.classList.toggle("iznova-greska",greska);
      }
      odustani.onclick=()=>dialog.close();
      dialog.oncancel=ev=>{if (radi) ev.preventDefault();};
      dialog.onclose=()=>{dialog.remove(); if (zavrseno) pocetak();};
      document.body.append(dialog);
      dialog.showModal();
      if (preuzmi) el("zip").onclick=async()=>{
        zauzeto(true);
        javi("Pripremam arhivu…");
        try {
          await preuzmi();
          javi("Provjerite je li ZIP preuzet prije nego što izbrišete podatke.");
        } catch (err) {javi(err.message || "Arhiva nije preuzeta. Predmet nije izbrisan.",true);}
        finally {zauzeto(false);}
      };
      if (racun?.username) {
        panel.hidden=false;
        panel.textContent="Lokalno brisanje ne uklanja kopiju s poslužitelja.";
        racun.infoKopije().then(info=>{
          if (!dialog.open || brisanje) return;
          if (!info) {panel.textContent="Na poslužitelju nema spremljene kopije.";return;}
          verzija=info.version;
          const label=document.createElement("label"), box=document.createElement("input");
          label.className="kvacica";
          box.type="checkbox";
          box.disabled=radi;
          box.id="iznova-posluzitelj";
          label.append(box,"Izbriši i kopiju s poslužitelja za račun "+racun.username+" od "+new Date(info.savedAt).toLocaleString("hr-HR")+".");
          panel.replaceChildren(label);
        }).catch(()=>{panel.textContent="Ne mogu provjeriti kopiju na poslužitelju. Izbrisat će se samo lokalni podaci.";});
      }
      potvrdi.onclick=async()=>{
        if (radi || !aktivno()) return;
        if (!nepromijenjen()) {javi(promjena,true);return;}
        const iKopija=verzija && el("posluzitelj")?.checked;
        zauzeto(true);
        brisanje=true;
        javi("Brišem podatke…");
        let razlog="";
        try {
          if (iKopija) {
            await racun.izbrisiKopiju(verzija);
            obrisanaKopija=true;
            verzija=null;
            panel.textContent="Kopija na poslužitelju je izbrisana.";
          }
          // Završi brisanje zapisa tek kad je moguće ukloniti i privitke.
          // Povratak false prekida transakciju nad ispravama.
          function ukloniZapise() {
            if (!nepromijenjen()) {razlog=promjena;return false;}
            if (!sp.izbrisiPredmet(kljuc,kopije,stari)) {
              razlog="Brisanje zapisa nije dovršeno. Provjerite dopuštenja za pohranu pa pokušajte ponovno.";
              return false;
            }
            zavrseno=true;
            const novi=Z.pohrana.noviId();
            if (!sp.pisi(oznaka,novi) || sp.citaj(oznaka)!==novi) {
              razlog="Podaci su uklonjeni, ali druge kartice nisu primile potvrdu. Zatvorite ih prije nastavka.";
            }
            return true;
          }
          if (D.dostupno()) await D.izbrisiPredmet(id,ukloniZapise);
          else {
            ukloniZapise();
            razlog=razlog||"Preglednik ne dopušta pristup ispravama. Brisanje priloga nije potvrđeno. Omogućite pohranu i ponovite brisanje.";
          }
          if (razlog || !zavrseno) throw Error(razlog || "Brisanje nije dovršeno.");
          pocetak();
        } catch (err) {
          zauzeto(false);
          if (zavrseno) {
            potvrdi.hidden=true;
            if (el("zip")) el("zip").hidden=true;
            odustani.textContent="Povratak na Početak";
          } else brisanje=false;
          const greska=zavrseno?"Zapisi su uklonjeni. Brisanje svih priloga nije potvrđeno. Ponovite brisanje.":err.message;
          javi((obrisanaKopija?"Kopija na poslužitelju je izbrisana. ":"")+(razlog||greska||"Brisanje nije uspjelo."),true);
        }
      };
    }
    return {gumb,otvori,aktivno,odlazak:()=>odlazak || brisanje};
  }
  Z.iznova={postavi};
})(window.ZVANJE);
