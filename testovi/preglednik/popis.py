"""Vidljivost, zbrojevi i ponovno uključivanje na dugom izmišljenom popisu."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni


def run(browser, width, polje):
    p = browser.new_page(viewport={"width": width, "height": 850})
    p.set_default_timeout(5000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    q = p.locator
    p.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    zapocni(p, polje=polje, datum="15/03/2022")
    q('.nav-veze a[href="#radovi"]').click()
    q('[data-a="dodaj-rad"]').click()
    expect(q("#uredjivac")).to_be_visible()
    p.evaluate("""() => {
        const key=ZVANJE.pohrana.kljuc(ZVANJE.predmet.id);
        const record=JSON.parse(localStorage.getItem(key)), [r]=record.predmet.radovi;
        record.predmet.radovi=Array.from({length:34},(_,i)=>({
          ...r,uid:"probni-rad-"+i,oznaka:"N"+(i+1),naslov:"Istraživanje broj "+(i+1),kratki_naslov:"Sažetak "+(i+1),
          autori:["Iva Proba"],godina:2025,datum_objave:"2025-01-05",casopis:"Izmišljeni časopis",skupina:i===0?"a1":null,
          kvartil:i===0?"Q1":null,ubrojen:i===0,stanje:"za_potvrdu",ranije_bodovan:i>=23,
          ...(i>0 && i<12?{crosbi:{id:4000+i,ceka:true}}:{})
        }));
        localStorage.setItem(key,JSON.stringify(record));
    }""")
    p.reload()
    expect(q("#radovi-ranije")).to_have_js_property("open", False)
    visible = q("[data-popis]:visible")
    expect(visible).to_have_count(23)
    expect(q('[data-kartica=prije]')).to_contain_text("11")
    expect(q('[data-kartica=izvan]')).to_contain_text("0")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    if polje == "5|5.01":
        expect(q("tr.zbroj")).to_contain_text("1 rad")
        q('[data-kartica=zbroj]').click()
        expect(visible).to_have_count(1)
        q('[data-kartica=sada]').click()
    q('[data-kartica=prije]').click()
    expect(visible).to_have_count(11)
    assert q(".rad-ranije").first.is_visible()
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    q("#trazi-rad").fill("istrazivanje broj 32")
    expect(visible).to_have_count(1)
    q('[data-kartica=sada]').click()
    expect(q("#trazi-rad")).to_have_value("")
    q('[data-a=samo-provjera]').check()
    expect(visible).to_have_count(11)
    q('[data-popis=sada] [data-a=izvan-vrednovanja][data-o=N2]').click()
    expect(visible).to_have_count(10)
    q('[data-kartica=sada]').click()
    q('[data-a=izvan-vrednovanja][data-o=N1]').click()
    expect(q("[data-kartica=izvan]")).to_contain_text("2")
    p.reload()
    expect(visible).to_have_count(21)
    if polje == "5|5.01":
        expect(q("tr.zbroj")).to_contain_text("0 radova")
    q('.nav-veze a[href="#pregled"]').click()
    counts = q(".napredovanje > div:first-child .tekst").inner_text().splitlines()
    assert "Ranije vrednovano 11" in counts and "Izvan vrednovanja 2" in counts, counts
    q('.moji-radovi [href="#radovi-izvan"]').click()
    expect(visible).to_have_count(2)
    expect(q('#radovi-popis [data-cb-rad]:visible')).to_have_count(0)
    q('[data-a=izvan-vrednovanja][data-o=N1]').click()
    expect(visible).to_have_count(1)
    q('[data-popis=izvan] [data-a=izvan-vrednovanja][data-o=N2]').click()
    expect(visible).to_have_count(23)
    expect(q('[data-provjera]')).to_have_count(11)
    if polje == "5|5.01":
        expect(q("tr.zbroj")).to_contain_text("1 rad")
        expect(q('[data-a=ubroji-rad][data-o=N1]')).to_be_checked()
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser, 1360, "5|5.01")
            run(browser, 390, "5|5.01")
            run(browser, 390, "5|5.02")
            print("Popis radova · pretraga, filtri, izdvajanje i povratak · prošlo")
        finally:
            browser.close()
