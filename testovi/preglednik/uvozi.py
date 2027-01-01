"""Izmišljeni izvozi, javne oznake i obavijesti. Svi vanjski odgovori su simulirani."""
import json
from playwright.sync_api import sync_playwright, expect
from crosbi import PAGES, READER, DESKTOP, CORS, ROOT, static_file
from pocetak import zapocni
from isprave import download

XML = """<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet type="text/xsl" href="https://example.org/privatno"?>
<OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/">
<GetRecord><record><header><identifier>oai:hrcak.srce.hr:123</identifier></header>
<metadata><oai_dc:dc xmlns:oai_dc="http://www.openarchives.org/OAI/2.0/oai_dc/" xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:title xml:lang="eng">English translation</dc:title>
<dc:title xml:lang="hrv">Izmišljeni članak</dc:title>
<dc:creator>Primjerić, Ana</dc:creator><dc:creator>Proba, Ivan</dc:creator>
<dc:language>hrv</dc:language><dc:identifier>https://hrcak.srce.hr/123</dc:identifier>
<dc:identifier>https://doi.org/10.0000/proba</dc:identifier>
<dc:description xml:lang="hrv">Sažetak rada.</dc:description>
<dc:source>Časopis</dc:source><dc:source>ISSN 0000-0000</dc:source>
<dc:source>Volume 4</dc:source><dc:source>Issue 2</dc:source>
<dc:type>info:eu-repo/semantics/article</dc:type><dc:date>2025</dc:date>
</oai_dc:dc></metadata></record></GetRecord></OAI-PMH>"""
DOI = "10.0000/proba"
REF = "https://api.crossref.org/works/" + DOI
UPDATES = {"message": {"DOI": DOI, "title": ["Izmišljeni članak"], "updated-by": [
    {"DOI": "10.0000/v1", "type": "correction", "source": "publisher"},
    {"DOI": "10.0000/v2", "type": "retraction", "source": "retraction-watch",
     "updated": {"date-parts": [[2026, 3, 5]]}}]}}


def run(browser, width, base):
    p = browser.new_page(viewport={"width": width, "height": 810}, service_workers="block")
    p.set_default_timeout(7000)
    calls, errors = [], []
    p.on("pageerror", lambda e: errors.append(str(e)))

    def serve(route):
        req = route.request
        if base and req.url.startswith(base) and req.method == "GET":
            return static_file(route, base)
        if not req.url.startswith("http"):
            return route.continue_()
        assert not {"referer", "cookie"}.intersection(req.headers)
        if req.url == REF and req.method == "GET":
            calls.append("Crossref")
            return route.fulfill(headers=CORS, json=UPDATES)
        if base and req.url == (READER if base == PAGES else DESKTOP + "api/crosbi") and req.method == "POST":
            assert req.post_data_json == {"hrcak": 123}
            calls.append("Hrčak")
            return route.fulfill(headers=CORS, json={"id": 123, "xml": XML})
        errors.append(req.url)
        return route.abort()

    def upload(name, text):
        q("#cb-citati" if not name.endswith(".xml") else "#ru-datoteka").set_input_files({
            "name": name, "mimeType": "text/plain", "buffer": text.encode("utf-8")})

    p.route("**/*", serve)
    p.goto(base or (ROOT / "index.html").as_uri())
    q = p.locator
    zapocni(p)
    q('nav [href="#radovi"]').click()
    q('#cb-bibliografija > summary').click()
    upload("krivo.json", '{"predmet":{}}')
    expect(q("#cb-citati-rezultat")).to_contain_text("naslov")
    upload("pokus.ris", "TY  - JOUR\nTI  - Pokus\nAU  - Proba, Mia\nDO  - 10.0000/abc\nPY  - 2025\nER  - ")
    expect(q("#cb-uvoz")).to_contain_text("Mia Proba")
    q("#cb-odustani").click()
    upload("pokus.bib", "@article{n1,author={Proba, Mia and Drugić, Pero},title={Život},year={2025}}")
    expect(q("#cb-uvoz")).to_contain_text("Pero Drugić")
    q("#cb-odustani").click()
    row = {"type": "article-journal", "title": "Primjer <img src=nedopušteno>", "URL": "javascript:alert(0)",
           "issued": {"date-parts": [[2023]]}, "author": [{"literal": "Pokusni tim"}], "DOI": "10.0000/pokus"}
    upload("pokus.json", json.dumps([row, {**row, "title": "Duplikat"}]))
    expect(q("#cb-uvoz")).to_contain_text("Pokusni tim")
    expect(q("#cb-uvoz img")).to_have_count(0)
    expect(q("#cb-preskoceni")).to_contain_text("isti DOI")
    expect(q("#cb-dodaj")).to_be_disabled()
    q("#cb-sve").check()
    q("#cb-dodaj").click()
    expect(q("#rad-uvoz-ishod")).to_contain_text("CSL-JSON · Dodano u Radove · 1")
    p.reload()
    expect(q(".radovi-tablica")).to_contain_text("CSL-JSON")
    expect(q("#sljedeci")).not_to_contain_text("iz CroRIS-a")
    q("#cb-dodatno > summary").click()
    q("#ru-pojedinacno > summary").click()
    upload("neispravno.xml", XML.replace(":123</identifier>", ":555</identifier>"))
    expect(q("#ru-uvoz .ru-status")).to_contain_text("Provjerite OAI-PMH")
    assert not calls and not errors
    if base:
        q("#ru-url").fill("https://hrcak.srce.hr/123?privatno=ne#test")
        q("#ru-pretraga [type=submit]").click()
    else:
        upload("pokus.xml", XML)
    form = q("#ru-pregled")
    expect(form).to_contain_text("Hrčak – Portal hrvatskih znanstvenih i stručnih časopisa")
    expect(form.locator("a", has_text="Otvori zapis")).to_have_attribute("href", "https://hrcak.srce.hr/123")
    expect(form.locator("[name=naslov]")).to_have_value("Izmišljeni članak")
    expect(form.locator("[name=autori]")).to_have_value("Ana Primjerić\nIvan Proba")
    expect(form.locator("[name=doi]")).to_have_value(DOI)
    expect(form.locator("[name=casopis]")).to_have_value("Časopis")
    assert calls == (["Hrčak"] if base else [])
    assert form.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    if not base:
        assert not errors
        p.close()
        return
    if base == DESKTOP:
        p.close()
        return
    form.locator("[data-ru=obavijesti]").click()
    expect(q("#ru-obavijesti")).to_contain_text("Retraction Watch")
    expect(q("#ru-obavijesti")).to_contain_text("Ispravak")
    expect(q("#ru-obavijesti")).to_contain_text("5. 3. 2026.")
    expect(q("#ru-obavijesti a").last).to_have_attribute("href", "https://doi.org/10.0000/v2")
    form.locator("[name=doi]").fill("10.0000/drugi")
    expect(q("#ru-obavijesti")).to_be_empty()
    form.locator("[name=doi]").fill(DOI)
    for key, value in [("status_objave", "objavljen"), ("recenziran", "da"), ("baza", "scopus"),
                       ("uloga", "glavni"), ("ranije_bodovan", "ne")]:
        form.locator("[name=" + key + "]").select_option(value)
    form.locator("button[type=submit]").click()
    expect(form).to_have_count(0)
    expect(q("#ru-pregled-obavijesti")).to_contain_text("Povlačenje rada")
    q("[data-a=provjeri-doi]").click()
    expect(q("#uredjivac .uvoz-doi .ru-status")).to_contain_text("Provjera je spremljena")
    assert calls == ["Hrčak", "Crossref", "Crossref"]
    q('nav a[href="#izvjesce"]').click()
    case = json.loads(download(p, "preuzmi-kopiju"))["predmet"]
    a, b = case["radovi"]
    assert a["crosbi"]["ceka"] and a["url"] is None
    assert b["hrcak_id"] == 123 and b["doi"] == DOI and b["naslov"] == "Izmišljeni članak"
    assert len(b["crossref_provjera"]["promjene"]) == 2
    assert not any(x["ubrojen"] or x["skupina"] for x in [a, b])
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            for width, base in [(340, PAGES), (1280, DESKTOP), (375, "")]:
                run(browser, width, base)
        finally:
            browser.close()
    print("Preglednik · bibliografije, OAI-PMH i obavijesti o radu na računalu i telefonu · prošlo")
