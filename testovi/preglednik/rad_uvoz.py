"""Uvoz iz izmišljenog časopisa, izolirani preglednik bez stvarnih upita."""
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from isprave import download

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
    loc('[data-a="novi-predmet"]').click()
    loc('nav a[href="#radovi"]').click()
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
    expect(loc('[data-a="ubroji-rad"]')).to_have_count(0)
    loc("#ru-pregled button[type=submit]").click()
    expect(loc("#ru-pregled")).to_be_visible()
    validate()
    expect(loc('[data-a="ubroji-rad"]')).not_to_be_checked()
    page.reload()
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
    blocked = "https://nedostupan.example/test"
    search(blocked)
    expect(loc("#ru-uvoz .ru-status")).to_contain_text("Unesite DOI")
    search(blocked + "/" + DOI + "?token=izostavi")
    expect(loc("#ru-upozorenje")).to_contain_text("već postoji")
    expect(loc("#ru-pregled button[type=submit]")).to_be_disabled()
    assert requests[-2:] == [blocked + "/" + DOI + "?token=izostavi", CROSSREF]
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser, 1280)
            run(browser, 390)
            print("Preglednik · DOI, poveznica izdavača, PDF, potvrda, duplikati i privatnost · prošlo")
        finally:
            browser.close()
