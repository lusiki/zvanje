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
    loc('#profil input[type="url"]').press("Enter")
    expect(loc('#profil input[type="url"]')).to_be_focused()
    expect(loc('#profil input[type="url"]')).to_have_attribute("aria-invalid", "true")
    expect(loc('#profil textarea')).not_to_be_visible()
    loc('#profil input[type="url"]').fill(url)
    assert not zahtjevi
    loc('[data-profil="link"]').click()
    expect(loc('#profil-stanje')).to_contain_text("university.example.org")
    expect(loc('#profil-stanje')).to_be_in_viewport()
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
    loc('#profil textarea').fill("Početna\nKontakt\nCroRIS")
    loc('[data-profil="tekst"]').click()
    expect(loc('#profil [role="status"]')).to_contain_text("ime s titulom")
    expect(loc('#profil [role="status"]')).not_to_contain_text("Zalijepite tekst profila")
    loc('#profil textarea').fill(
        "Glavna navigacija\nHrvatski English\nPretraga\nŽana Školjić\n"
        "Doc. dr. sc. Žana Školjić zaposlena je na Primjerskome tehničkom sveučilištu. "
        "Doktorirala je na Sveučilištu u Primjeru. Prije toga radila je u inozemstvu.\n"
        + "Kolegij iz statistike\n" * 27 +
        "Projekti\nIstraživanje (voditelj: Ivan Test)\ndoc. dr. sc. Žana Školjić\n"
        "Sveučilišni odjel/Fakultet\nSveučilišni odjel za statistiku\nE-pošta\nprimjer@example.org\n"
        "Publikacije\nCroRIS\nPoveznice\nHR – 31 000 Osijek\n© 2026 | Primjersko tehničko sveučilište")
    loc('[data-profil="tekst"]').click()
    expect(loc('[data-prijedlog]')).to_have_count(6)
    expect(name).to_have_value("Iva Proba")
    for key, value in {"ime": "Žana Školjić", "titula": "dr. sc.", "ustanova": "Primjersko tehničko sveučilište",
                       "jedinica": "Sveučilišni odjel za statistiku", "mjesto": "Osijek", "sadasnje": "docent"}.items():
        check = loc(f'[data-prijedlog="{key}"]')
        expect(check.locator('..').locator('label input, label select')).to_have_value(value)
        if key != "titula":
            expect(check).not_to_be_checked()
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    loc('[data-prijedlog="ime"]').check()
    loc('[data-prijedlog="jedinica"]').check()
    loc('[data-profil="prihvati"]').click()
    expect(name).to_have_value("Žana Školjić")
    expect(loc('[data-a="pristupnik"][data-k="jedinica"]')).to_have_value("Sveučilišni odjel za statistiku")
    expect(loc('[data-a="pristupnik"][data-k="ustanova"]')).to_have_value("Sveučilište Primjer")
    expect(loc('[data-a="pristupnik"][data-k="croris"]')).to_have_value("https://www.croris.hr/crosbi/searchByContext/2/00123")
    assert p.evaluate("!JSON.stringify(localStorage).includes('primjer@example.org')")
    assert zahtjevi == [url, url+"/blokirano"]
    p.close()


def local_reader(browser):
    root = Path(__file__).resolve().parents[2]
    pages = "https://lusiki.github.io/zvanje/"
    actor = "http://127.0.0.1:41763/api/link"
    staff = "https://faculty.example.org/people/ana"
    resolver = "https://www.croris.hr/osobe/profil/resolve/irb/crosbi/12345"
    personal = "https://www.croris.hr/osobe/profil/54321"
    html = """<title>Ana Proba | Staff</title><h2>Ana Proba</h2><p>Assistant Professor</p>
        <p>Department of Statistics</p><p>Example University</p>
        <a href="https://www.bib.irb.hr:8443/pregled/profil/12345">CroRIS</a>
        <a href="https://www.croris.hr/">Portal</a><a href="https://example.org/private">Other</a>"""
    ctx = browser.new_context(viewport={"width": 390, "height": 890}, service_workers="block")
    p = ctx.new_page()
    p.set_default_timeout(6000)
    calls = []

    def handle(route):
        req = route.request
        if req.url.startswith(pages) and req.method == "GET":
            path = req.url[len(pages):].split("?")[0] or "index.html"
            file = (root / path).resolve()
            return route.fulfill(path=file) if file.is_relative_to(root) and file.is_file() else route.abort()
        if req.url == actor and req.method == "POST":
            assert req.headers.get("x-zvanje-user") == "desktop"
            assert "cookie" not in req.headers
            calls.append(req.post_data_json)
            url = calls[-1]["url"]
            return route.fulfill(content_type="application/octet-stream",
                headers={"Access-Control-Allow-Origin": "https://lusiki.github.io",
                         "Access-Control-Expose-Headers": "X-Zvanje-URL, X-Zvanje-Type",
                         "X-Zvanje-URL": staff if url == staff else personal, "X-Zvanje-Type": "text/html"},
                body=html if url == staff else "<h5>Ana Proba</h5>")
        calls.append(req.url)
        route.abort()

    ctx.route("**/*", handle)
    p.goto(pages + "?citac=lokalni#pocetak")
    loc = p.locator
    loc('[data-a="novi-predmet"]').click()
    loc('#profil > summary').click()
    expect(loc('.profil-lokalno')).to_be_checked()
    loc('#profil input[type=url]').fill(staff)
    assert not calls
    loc('[data-profil=link]').click()
    expect(loc('#profil-prijedlog a')).to_have_attribute("href", personal)
    assert calls == [{"url": staff}, {"url": resolver}]
    expect(loc('[data-a=pristupnik][data-k=croris]')).to_have_value("")
    loc('[data-profil=prihvati]').click()
    expect(loc('[data-a=pristupnik][data-k=croris]')).to_have_value(personal)
    expect(loc('[data-a=pristupnik][data-k=ime]')).to_have_value("Ana Proba")
    expect(loc('[data-a=pristupnik][data-k=ustanova]')).to_have_value("Example University")
    p.goto(pages + "#pocetak")
    loc('#profil > summary').click()
    expect(loc('.profil-lokalno')).not_to_be_checked()
    assert len(calls) == 2
    loc('#profil input[type=url]').fill(staff)
    loc('#profil input[type=url]').press("Enter")
    expect(loc('#profil-stanje')).to_contain_text("učitajte spremljenu stranicu")
    expect(loc('[data-profil=lokalno]')).to_be_visible()
    assert calls[2:] == [staff]
    loc('.profil-tekst summary').click()
    saved = html + '<img src="https://blocked.example.org/image"><script>document.body.innerText="wrong"</script>'
    upload = loc('#profil-html')
    upload.set_input_files(dict(name="osoba.html", mimeType="text/html", buffer=saved.encode()))
    expect(loc('#profil-stanje')).to_contain_text("osoba.html")
    expect(loc('#profil-stanje')).to_be_in_viewport()
    expect(loc('#profil-prijedlog a')).to_have_attribute("href", resolver)
    expect(loc('[data-prijedlog=croris]')).not_to_be_checked()
    expect(loc('#profil-prijedlog .profil-razlika')).to_contain_text("Za zamjenu označite polje")
    loc('[data-prijedlog=croris]').check()
    expect(loc('.profil-razlika > span:visible')).to_contain_text("zamijeniti")
    expect(loc('[data-a=pristupnik][data-k=croris]')).to_have_value(personal)
    assert calls[2:] == [staff]
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    loc('[data-profil=odustani]').click()
    expect(loc('#profil input[type=url]')).to_have_value(staff)
    expect(loc('#profil input[type=url]')).to_be_focused()
    loc('[data-profil=lokalno]').click()
    expect(loc('#profil-prijedlog a')).to_have_attribute("href", personal)
    assert calls[3:] == [{"url": staff}, {"url": resolver}]
    assert p.evaluate("!JSON.stringify(localStorage).includes('osoba.html')")
    loc('[data-profil=odustani]').click()
    expect(loc('.profil-lokalno')).to_be_checked()
    ctx.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser, 1360)
            run(browser, 390)
            local_reader(browser)
            print("Preglednik · profil, početni postupak, rokovi i prijenos podataka · prošlo")
        finally:
            browser.close()
