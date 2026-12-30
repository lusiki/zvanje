"""Uvoz iz izmišljenog časopisa, izolirani preglednik bez stvarnih upita."""
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni
from isprave import download
from crosbi import DESKTOP, PAGES, static_file

DOI = "10.0000/proba"
PUBLIC = "https://casopis.example/clanak"
CROSSREF = "https://api.crossref.org/works/" + DOI
HTML = """
<meta name="citation_title" content="Rad o plaćama">
<meta name="citation_author" content="Proba, Ana">
<meta name="citation_author" content="Primjer, Marko">
<meta name="citation_journal_title" content="Časopis test">
<meta name="citation_publication_date" content="2023/11/01">
<meta name="citation_volume" content="2">
<meta name="citation_issue" content="3">
<meta name="citation_doi" content="10.0000/proba">
<meta name="citation_abstract" content="Sažetak izdavača.">
<img src="https://nepozvan.example/test"><script>window.opasno = 1;</script>
"""
REGISTRY = {"message": {"DOI": DOI, "type": "journal-article", "title": ["Rad o plaćama"]}}


def run(browser, width):
    context = browser.new_context(viewport={"width": width, "height": 850})
    page = context.new_page()
    page.set_default_timeout(6200)
    errors, requests = [], []
    page.on("pageerror", lambda err: errors.append(str(err)))

    def respond(route):
        req = route.request
        requests.append(req.url)
        assert req.method == "GET" and not req.post_data
        assert "cookie" not in req.headers and "referer" not in req.headers
        if req.url == PUBLIC:
            return route.fulfill(content_type="text/html; charset=utf-8", body=HTML, headers={"access-control-allow-origin": "*"})
        if req.url == CROSSREF:
            return route.fulfill(content_type="application/json", body=json.dumps(REGISTRY), headers={"access-control-allow-origin": "*"})
        return route.abort()

    context.route(re.compile("^https?://"), respond)
    loc = page.locator
    page.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    zapocni(page)
    loc('nav a[href="#radovi"]').click()
    expect(loc("#ru-pojedinacno")).to_have_js_property("open", False)
    expect(loc('[data-a=dodaj-rad]')).to_be_visible()
    loc("#ru-pojedinacno > summary").click()
    expect(loc("#ru-uvoz")).to_be_visible()
    expect(loc("#ru-pravila .dva")).to_be_hidden()
    loc("#ru-pravila summary").click()
    expect(loc("#ru-pravila .dva")).to_be_visible()
    loc("#ru-pravila summary").click()
    assert not requests

    def search(value):
        loc("#ru-url").fill(value)
        loc("#ru-pretraga button[type=submit]").click()

    def field(name):
        return loc(f'#ru-pregled [name="{name}"]')

    def validate():
        for key, value in [("status_objave","objavljen"),("recenziran","da"),("baza","scopus"),("uloga","glavni"),("ranije_bodovan","ne")]:
            field(key).select_option(value)
        loc("#ru-pregled button[type=submit]").click()
        expect(loc("#ru-pregled")).to_have_count(0)

    search("neispravna adresa")
    expect(loc("#ru-uvoz .ru-status")).to_contain_text("Ništa nije poslano")
    assert not requests
    search(PUBLIC)
    expect(field("naslov")).to_have_value("Rad o plaćama")
    expect(field("autori")).to_have_value("Ana Proba\nMarko Primjer")
    expect(field("broj_autora")).to_have_value("2")
    expect(field("izdanje")).to_have_value("Časopis test 2(3), 2023.")
    expect(field("sazetak")).to_have_value("Sažetak izdavača.")
    expect(field("vrsta")).to_have_value("clanak")
    assert requests == [PUBLIC, CROSSREF], requests
    assert page.evaluate("!window.opasno && document.documentElement.scrollWidth <= innerWidth")
    assert loc("#ru-pregled").evaluate("e => e.scrollWidth <= e.clientWidth")
    expect(field("status_objave")).to_have_value("")
    expect(field("baza")).to_have_value("")
    expect(loc('#ru-pregled [data-ru="nacrt"]')).to_have_count(0)
    expect(loc('[data-a="ubroji-rad"]')).to_have_count(0)
    loc("#ru-pregled button[type=submit]").click()
    expect(loc("#ru-pregled")).to_be_visible()
    expect(field("baza")).to_be_focused()
    expect(loc("#ru-pregled [aria-invalid=true]")).to_have_count(5)
    expect(loc("#ru-pomoc-baza")).to_contain_text("potvrdi knjižnice")
    field("doi").fill("krivi unos")
    loc("#ru-pregled button[type=submit]").click()
    expect(field("doi")).to_be_focused()
    expect(loc("#ru-pomoc-doi")).to_contain_text("Provjerite DOI")
    field("doi").fill(DOI)
    expect(loc("#ru-pomoc-doi")).to_be_hidden()
    # Neispravan upisani datum zaustavlja spremanje, kao prije u polju preglednika.
    for key, value in [("status_objave","objavljen"),("recenziran","da"),("baza","scopus"),("uloga","glavni"),("ranije_bodovan","ne")]:
        field(key).select_option(value)
    upis = loc('#ru-pregled .datum-unos:has([name="datum_objave"]) .datum-tekst')
    loc("#ru-pregled details").evaluate_all("lista => lista.forEach(d => d.open = true)")
    upis.fill("31. 2. 2024.")
    upis.blur()
    loc("#ru-pregled button[type=submit]").click()
    expect(loc("#ru-pregled")).to_be_visible()
    expect(upis).to_be_focused()
    expect(upis).to_have_attribute("aria-invalid", "true")
    assert loc("#ru-pregled").evaluate("e => e.scrollWidth <= e.clientWidth")
    upis.fill("")
    upis.blur()
    validate()
    expect(loc('[data-a="ubroji-rad"]')).not_to_be_checked()
    expect(loc("#ru-pojedinacno")).to_have_js_property("open", False)
    expect(loc("#ru-pojedinacno > summary")).to_have_text("DOI, poveznica ili datoteka")
    page.reload()
    expect(loc("#ru-uvoz")).to_be_hidden()
    expect(loc("#ru-pojedinacno > summary")).to_be_hidden()
    loc("#cb-dodatno > summary").press("Enter")
    loc("#ru-pojedinacno > summary").press("Enter")
    expect(loc("#ru-url")).to_have_value("")
    loc("#ru-uvoz details summary").click()
    loc("#ru-tekst").fill("Nedovršen prijepis")
    loc('[data-a="uredi-rad"]').first.click()
    expect(loc("#uredjivac")).to_be_visible()
    expect(loc("#ru-tekst")).to_be_visible()
    expect(loc("#ru-tekst")).to_have_value("Nedovršen prijepis")
    loc('[data-a="zatvori-uredjivanje"]').click()
    expect(loc("#ru-tekst")).to_have_value("Nedovršen prijepis")
    search("https://doi.org/" + DOI)
    expect(loc("#ru-upozorenje")).to_contain_text("već postoji")
    expect(loc("#ru-pregled button[type=submit]")).to_be_disabled()
    loc('#ru-pregled [data-ru="odustani"]').click()
    assert requests == [PUBLIC, CROSSREF, CROSSREF]
    # Spremljena stranica radi i bez mreže, uključujući njezine metapodatke.
    loc("#ru-datoteka").set_input_files({"name":"zapis.html","mimeType":"text/html","buffer":HTML.encode()})
    expect(field("broj_autora")).to_have_value("2")
    expect(loc("#ru-pregled button[type=submit]")).to_be_disabled()
    loc('#ru-pregled [data-ru="odustani"]').click()
    blank = context.new_page()
    blank.set_content("<p>Naslov: Drugi probni rad</p><p>Autori: Ana Proba; Marko Primjer</p>"
                      "<p>DOI: 10.0000/papir</p><p>Godina: 2022</p><p>Abstract</p>"
                      "<p>Very short example.</p><p>Keywords: test</p>")
    pdf = blank.pdf()
    blank.close()
    loc("#ru-datoteka").set_input_files({"name":"rad.pdf","mimeType":"application/pdf","buffer":pdf})
    expect(field("doi")).to_have_value("10.0000/papir", timeout=14000)
    expect(field("naslov")).to_have_value("Drugi probni rad")
    expect(field("sazetak")).to_have_value("Very short example.")
    field("vrsta").select_option("clanak")
    validate()
    assert requests == [PUBLIC, CROSSREF, CROSSREF]
    loc('nav a[href="#izvjesce"]').click()
    case = json.loads(download(page, "preuzmi-kopiju"))["predmet"]
    assert len(case["radovi"]) == 2
    r = case["radovi"][0]
    assert r["url"] == PUBLIC and r["doi"] == DOI
    assert r["baza"] == "scopus" and r["wos_scopus"] and r["glavni_autor"]
    assert not (r["skupina"] or r["kvartil"] or r["ubrojen"] or r["autorstvo_dokumentirano"])
    loc('nav a[href="#radovi"]').click()
    loc("#cb-dodatno > summary").click()
    loc("#ru-pojedinacno > summary").click()
    blocked = "https://nedostupan.example/test"
    search(blocked)
    expect(loc("#ru-uvoz .ru-status")).to_contain_text("Unesite DOI")
    search(blocked + "/" + DOI + "?token=izostavi")
    expect(loc("#ru-upozorenje")).to_contain_text("već postoji")
    expect(loc("#ru-pregled button[type=submit]")).to_be_disabled()
    assert requests[-2:] == [blocked + "/" + DOI + "?token=izostavi", CROSSREF]
    assert not errors, errors
    context.close()


def publisher(browser, width):
    base = DESKTOP if width > 500 else PAGES
    blocked = "https://nedostupan.example/test"
    article = "https://hrcak.srce.hr/clanak/123456789"
    file_url = "https://hrcak.srce.hr/file/123456789"
    pdf_url = "https://casopis.example/test.pdf"
    html = HTML.replace('<meta name="citation_abstract" content="Sažetak izdavača.">', f"""
        <meta name="citation_firstpage" content="17"><meta name="citation_lastpage" content="32">
        <meta name="citation_pdf_url" content="{file_url}">
        <h6>Sažetak</h6><p>Ovo je početak sažetka.<br>Ovo je nastavak.</p>
        <h6>Ključne riječi</h6><p>plaće</p>""")
    ctx = browser.new_context(viewport={"width": width, "height": 860}, service_workers="block")
    p = ctx.new_page()
    p.set_default_timeout(8500)
    calls, errors = [], []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_content("""<p>Probni vjesnik, 2024, 17(3), 101–120 &nbsp; 101</p>
        <p>Izvorni znanstveni rad</p><p>Prihvaćeno: 10.1.2023.</p>
        <p>Ponašanje mladih</p><p>Rezultati istraživanja u tri grada</p>
        <p>Ana Primjer*, Ivan Probi<span style="font-style:italic">ć</span>**</p>
        <p>Sažetak</p><p>Primjer sažetka.</p><p>Ključne riječi: primjer</p>""")
    pdf = p.pdf()

    def serve(route):
        req = route.request
        if req.url.startswith(base) and req.method == "GET":
            return static_file(route, base)
        assert "cookie" not in req.headers and "referer" not in req.headers
        if base == DESKTOP and req.url == DESKTOP + "api/link" and req.method == "POST":
            assert req.headers.get("x-zvanje-user") == "desktop"
            data = req.post_data_json
            assert data in ({"url": article}, {"url": pdf_url})
            url = data["url"]
            calls.append(url)
            return route.fulfill(content_type="application/octet-stream", headers={
                "X-Zvanje-URL": url, "X-Zvanje-Type": "application/pdf" if url == pdf_url else "text/html"},
                body=pdf if url == pdf_url else html)
        if base == PAGES and req.url in (article, pdf_url, blocked) and req.method == "GET":
            assert "x-zvanje-user" not in req.headers and not req.post_data
            calls.append(req.url)
            if req.url == blocked:
                return route.abort("connectionrefused")
            return route.fulfill(headers={"Access-Control-Allow-Origin": "*"},
                content_type="application/pdf" if req.url == pdf_url else "text/html; charset=utf-8",
                body=pdf if req.url == pdf_url else html)
        if req.url == CROSSREF and req.method == "GET":
            calls.append(req.url)
            return route.fulfill(headers={"Access-Control-Allow-Origin": "*"}, json={
                "message": {"DOI": DOI, "title": ["Kraći naslov"], "container-title": ["Kratica"], "type": "journal-article"}})
        errors.append(req.url)
        return route.abort()

    ctx.route("**/*", serve)
    p.goto(base + ("?citac=lokalni" if base == PAGES else "") + "#pocetak")
    loc = p.locator
    zapocni(p)
    loc('nav [href="#radovi"]').click()
    loc('#ru-pojedinacno > summary').click()
    loc('#ru-url').fill(article)
    expect(loc("#ru-lokalno, #ru-izbor, #cb-lokalno")).to_have_count(0)
    assert "čitač" not in loc("#ru-uvoz").text_content().lower()
    assert not calls
    form = loc("#ru-pregled")
    for url in (article, file_url):
        loc("#ru-url").fill(url)
        loc("#ru-pretraga [type=submit]").click()
        expect(form.locator("[name=naslov]")).to_have_value("Rad o plaćama")
        expect(form.locator("[name=autori]")).to_have_value("Ana Proba\nMarko Primjer")
        expect(form.locator("[name=url]")).to_have_value(url)
        expect(form.locator("[name=izdanje]")).to_have_value("Časopis test 2(3), 17–32, 2023.")
        expect(form.locator("[name=sazetak]")).to_have_value("Ovo je početak sažetka. Ovo je nastavak.")
        expect(form.get_by_role("link", name="Otvori zapis")).to_have_attribute("href",article)
        form.locator('[data-ru="odustani"]').click()
    assert calls == [article, CROSSREF, article, CROSSREF]
    for upload in (True, False):
        if upload:
            loc("#ru-datoteka").set_input_files({"name":"test.pdf","mimeType":"application/pdf","buffer":pdf})
        else:
            loc("#ru-url").fill(pdf_url)
            loc("#ru-pretraga [type=submit]").click()
        expect(form.locator("[name=naslov]")).to_have_value("Ponašanje mladih: Rezultati istraživanja u tri grada", timeout=14000)
        expect(form.locator("[name=autori]")).to_have_value("Ana Primjer\nIvan Probić")
        expect(form.locator("[name=broj_autora]")).to_have_value("2")
        expect(form.locator("[name=izdanje]")).to_have_value("Probni vjesnik 17(3), 101–120, 2024.")
        expect(form.locator("[name=godina]")).to_have_value("2024")
        expect(form.locator("[name=datum_prihvata]")).to_have_value("2023-01-10")
        expect(form.locator("[name=datum_objave]")).to_have_value("")
        expect(form.locator("[name=recenziran]")).to_have_value("")
        form.locator('[data-ru="odustani"]').click()
        assert calls == [article, CROSSREF, article, CROSSREF] + ([] if upload else [pdf_url])
    if base == PAGES:
        loc("#ru-url").fill(blocked)
        loc("#ru-pretraga [type=submit]").click()
        expect(loc("#ru-uvoz .ru-status")).to_contain_text("Unesite DOI, učitajte PDF ili zalijepite tekst rada.")
        expect(loc(".rad-izvori [data-a=dodaj-rad]")).to_be_visible()
        assert calls == [article, CROSSREF, article, CROSSREF, pdf_url, blocked]
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    assert not errors, errors
    ctx.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser, 1280)
            run(browser, 390)
            publisher(browser, 1280)
            publisher(browser, 390)
            print("Preglednik · DOI, poveznica izdavača, PDF, potvrda, duplikati i privatnost · prošlo")
        finally:
            browser.close()
