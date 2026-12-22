"""Fiktivna stranica djelatnice, potvrda, ručni unos i rokovi bez preuzimanja."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import re


def run(browser, width):
    p = browser.new_page(viewport={"width": width, "height": 900})
    p.set_default_timeout(5000)
    zahtjevi = []
    url = "https://university.example.org/iva"
    html = """<html><head><script type="application/ld+json">
    {"@type":"ProfilePage","mainEntity":{"@type":"Person","givenName":"Iva",
     "familyName":"Proba","jobTitle":"Associate Professor",
     "worksFor":{"name":"Sveučilište Primjer","address":{"addressLocality":"Zagreb"}},
     "sameAs":["https://www.croris.hr/crosbi/searchByContext/2/00123"]}}</script></head>
     <body><h1>Izv. prof. dr. sc. Iva Proba</h1><p>Katedra za ekonomiju</p>
     <img src="https://blocked.example.org/image"><script>document.title='unsafe'</script></body></html>"""

    def serve(route):
        zahtjevi.append(route.request.url)
        if route.request.url == url:
            route.fulfill(content_type="text/html; charset=utf-8", body=html,
                          headers={"Access-Control-Allow-Origin": "*"})
        else:
            route.abort()

    p.route(re.compile("^https?://"), serve)
    loc = p.locator
    root = (Path(__file__).resolve().parents[2] / "index.html").as_uri()
    p.goto(root)
    loc('[data-a="brza"][data-k="vrsta"]').select_option("reizbor")
    loc('[data-a="brza"][data-k="datum"]').fill("2022-03-15")
    loc('[data-a="novi-predmet"]').click()
    expect(loc('[data-a="vrsta-puta"][value="reizbor"]')).to_be_checked()
    name = loc('[data-a="pristupnik"][data-k="ime"]')
    name.fill("Iva Proba Test")
    loc('#profil > summary').click()
    loc('#profil input[type="url"]').fill(url)
    assert not zahtjevi
    loc('[data-profil="link"]').click()
    expect(loc('[data-prijedlog="ime"]')).not_to_be_checked()
    expect(loc('[data-prijedlog="sadasnje"]')).not_to_be_checked()
    expect(name).to_have_value("Iva Proba Test")
    expect(loc('[data-a="pristupnik"][data-k="ustanova"]')).to_have_value("")
    loc('[data-prijedlog="ime"]').check()
    loc('[data-prijedlog="sadasnje"]').check()
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    loc('[data-profil="prihvati"]').click()
    expect(name).to_have_value("Iva Proba")
    expect(loc('[data-a="pristupnik"][data-k="ustanova"]')).to_have_value("Sveučilište Primjer")
    expect(loc('[data-a="pristupnik"][data-k="jedinica"]')).to_have_value("Katedra za ekonomiju")
    expect(loc('[data-a="pristupnik"][data-k="croris"]')).to_have_value("https://www.croris.hr/crosbi/searchByContext/2/00123")
    expect(loc('select[data-k="sadasnje"]')).to_have_value("izvanredni")
    loc('[data-a="primijeni-odgovore"]').click()
    expect(loc('.nav-veze [href="#radovi"]')).to_have_attribute("aria-current","page")
    assert zahtjevi == [url]
    loc('.nav-veze [href="#pregled"]').click()
    expect(loc('.rok-tijek time[datetime="2027-03-15"]').first).to_be_visible()
    loc('.rok-unos input').fill("2026-09-10")
    expect(loc('.rok-datumi')).to_contain_text("Predaja dokaza")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    p.goto(root+"#putovi")
    expect(loc('#pocetak-postupak')).to_be_visible()
    expect(loc('select[data-k="sadasnje"]')).to_have_value("izvanredni")
    loc('#profil > summary').click()
    loc('#profil input[type="url"]').fill(url+"/blokirano")
    loc('[data-profil="link"]').click()
    expect(loc('#profil textarea')).to_be_visible()
    loc('#profil textarea').fill("doc. dr. sc. Eva Osoba\nUstanova: Druga ustanova\nCroRIS ID: 00009")
    loc('[data-profil="tekst"]').click()
    expect(loc('#profil-prijedlog input[type="text"]').first).to_have_value("Eva Osoba")
    loc('[data-profil="odustani"]').click()
    expect(name).to_have_value("Iva Proba")
    assert zahtjevi == [url, url+"/blokirano"]
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser, 1360)
            run(browser, 390)
            print("Preglednik · profil, početni postupak, rokovi i prijenos podataka · prošlo")
        finally:
            browser.close()
