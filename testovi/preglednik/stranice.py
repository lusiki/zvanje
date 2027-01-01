"""Lokalni pregled A4 i privatnost stranica, isključivo izmišljeni podaci."""
import re
from base64 import b64encode
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni


ROOT = Path(__file__).resolve().parents[2]


def pregled(page):
    page.locator("#ispis-a4").click()
    expect(page.locator("#ispis-poruka")).to_have_text(
        re.compile(r"^A4 · \d+ str\."), timeout=45000)
    return page.locator("#ispis-okvir").element_handle().content_frame()


def provjeri_pdf(browser, page, frame, count):
    # Chromium ispisuje vršni dokument. Isprobaj isti prijelom i sva pravila
    # njegovih stilova u praznom prozoru, bez ostatka zaslona aplikacije.
    probe = browser.new_page()
    markup = frame.evaluate("""()=>{
        const style=Array.from(document.styleSheets,s=>Array.from(s.cssRules,r=>r.cssText).join('')).join('');
        return '<!DOCTYPE html><html lang="hr"><head><style>'+style+'</style></head>'+document.body.outerHTML+'</html>'
    }""")
    probe.set_content(markup)
    data = probe.pdf(prefer_css_page_size=True, print_background=True)
    probe.close()
    pages = page.evaluate("""async b64=>{
        const pages=[];
        const f=new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))]);
        await ZVANJE.citanje.readPdf(f,{maxPages:160,report:true,onPage:p=>pages.push(p.tekst)});
        return pages
    }""", b64encode(data).decode())
    assert len(pages) == count
    for i, text in enumerate(pages):
        assert f"{i+1}/{count}" in "".join(text.split())
        assert "Pregled za ispis" not in text
    assert "Iva Proba" in pages[0]
    assert "RADNI LIST ZA DOPUNE" in pages[-1]


def run(browser):
    p = browser.new_page(viewport={"width": 1260, "height": 875})
    errors, requests = [], []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("request", lambda r: requests.append(r.url))
    p.goto((ROOT / "index.html").as_uri())
    zapocni(p)
    p.locator('[data-a="pristupnik"][data-k=ime]').fill("Iva Proba")
    p.locator('nav [href="#izvjesce"]').click()
    p.locator("#opseg-izvjesca").select_option("opsirno")
    p.locator('[data-a="ispis-izvjesca"]').click()
    expect(p.locator("#ispis-list")).to_contain_text("Iva Proba")
    assert not any("paged.min.js" in x for x in requests)
    frame = pregled(p)
    count = frame.locator(".pagedjs_page").count()
    assert count > 6
    expect(frame.locator(".podnozje").last).to_contain_text(f"{count} / {count}")
    assert frame.locator(".zaglavlje").count() == count
    expect(frame.locator(".pagedjs_pages")).to_contain_text("RADNI LIST ZA DOPUNE")
    expect(frame.locator(".pagedjs_pages")).to_contain_text("Iva Proba")
    links = frame.locator("p.kazalo .broj")
    assert links.count() > 15
    assert links.evaluate_all("""list=>list.every(a=>{
        const h=document.getElementById(a.dataset.cilj);
        return h && a.href==='about:blank#'+h.id && h.closest('.pagedjs_page').dataset.pageNumber === a.textContent;
    })""")
    links.last.click()
    assert frame.evaluate("scrollY>0")
    p.locator("#ispis-skok").select_option("-1")
    assert frame.evaluate("scrollY<20")
    provjeri_pdf(browser, p, frame, count)
    frame.evaluate("window.print=()=>window.poziv=true")
    p.locator("#ispis-pdf").click()
    assert frame.evaluate("window.poziv")
    p.locator("#ispis-a4").click()
    expect(p.locator("#ispis-okvir")).to_have_count(0)
    expect(p.locator("#ispis-list")).to_be_visible()
    p.locator("#ispis-zatvori").click()
    expect(p.locator("#ispis")).to_have_count(0)

    p.set_viewport_size({"width": 340, "height": 780})
    p.evaluate("""async() => {
      const subject = JSON.parse(localStorage.getItem(ZVANJE.pohrana.kljuc(ZVANJE.predmet.id))).predmet;
      subject.radovi = Array.from({length:16},(_,i)=>({oznaka:'N'+(i+1),naslov:'Rad '+(i+1),uid:'rad'+(i+1),
        prikaz:{opis:'Vrlo dugi opis rada. '.repeat(i===9?400:15)+'Kraj zapisa '+(i+1)}}));
      subject.odbor = {zivotopis:'<img src=x> Tekst životopisa. '+ 'Primjer dugog odlomka. '.repeat(320),
        zakljucak:"Posljednja rečenica zaključka. Vidi rad [[rad:rad4]]."};
      document.getElementById("app").textContent = "PRIVATNO IZVAN ISPISA";
      await ZVANJE.ispis.open(await ZVANJE.odbor.rucno(subject));
    }""")
    frame = pregled(p)
    expect(frame.locator("img")).to_have_count(0)
    expect(frame.locator("body")).not_to_contain_text("PRIVATNO IZVAN ISPISA")
    expect(frame.locator("body")).to_contain_text("Posljednja rečenica zaključka.")
    expect(frame.locator("a[data-cilj=odlomak-rad_4]")).to_have_text("N4")
    assert "Rad 4" in frame.locator("#odlomak-rad_4").inner_text()
    assert frame.locator("body").inner_text().count("Kraj zapisa") == 16
    assert frame.locator("p.kazalo .broj").count() >= 4
    assert p.locator("#ispis").evaluate("d=>d.scrollWidth<=d.clientWidth")
    assert frame.evaluate("document.documentElement.scrollWidth <= innerWidth")
    p.locator("#ispis-mjera").click()
    assert frame.evaluate("document.documentElement.scrollWidth > innerWidth")
    p.locator("#ispis-mjera").click()
    assert frame.evaluate("document.documentElement.scrollWidth <= innerWidth")
    p.locator("#ispis-a4").click()
    # Oštećena unutarnja poveznica mora vratiti dostupni obični prikaz.
    p.locator('#ispis-list [data-veza="rad_4"]').evaluate("el=>el.dataset.veza='nedostaje'")
    p.locator("#ispis-a4").click()
    expect(p.locator("#ispis-poruka")).to_contain_text("nije uspio", timeout=45000)
    expect(p.locator("#ispis-list")).to_be_visible()
    expect(p.locator("#ispis-pdf")).to_be_enabled()
    expect(p.locator("#ispis-list")).to_contain_text("Posljednja rečenica zaključka.")
    p.locator("#ispis-zatvori").click()
    expect(p.locator("#ispis-okvir")).to_have_count(0)
    assert not any(x.startswith(("http:", "https:")) for x in requests)
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser)
        finally:
            browser.close()
    print("Preglednik · A4, brojevi stranica, sadržaj, mobilni prikaz i izvorni ispis · prošlo")
