"""Fiktivna stranica djelatnice, potvrda, ručni unos i rokovi bez preuzimanja."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni
import re


def paste(field, text, html=""):
    """Simuliraj lijepljenje bez pristupa međuspremniku računala."""
    field.focus()
    field.evaluate("""(el, [text, html]) => {
        const data = new DataTransfer();
        data.setData("text/plain", text);
        if (html) data.setData("text/html", html);
        el.select();
        const event = new ClipboardEvent("paste", {clipboardData:data, bubbles:true, cancelable:true});
        // Sintetički događaj nema zadani unos teksta ako ga aplikacija ne obradi.
        if (el.dispatchEvent(event)) {
            el.setRangeText(text, el.selectionStart, el.selectionEnd, "end");
            el.dispatchEvent(new Event("input", {bubbles:true}));
        }
    }""", [text, html])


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
    zapocni(p, datum="2022-03-15", postupak="reizbor")
    expect(loc('[data-a="vrsta-puta"][value="reizbor"]')).to_be_checked()
    name = loc('[data-a="pristupnik"][data-k="ime"]')
    name.fill("Iva Proba Test")
    loc('.profil-izbor [aria-controls=profil]').click()
    loc('#profil input[type="url"]').press("Enter")
    expect(loc('#profil input[type="url"]')).to_be_focused()
    expect(loc('#profil input[type="url"]')).to_have_attribute("aria-invalid", "true")
    expect(loc('#profil textarea')).not_to_be_visible()
    paste(loc('#profil input[type="url"]'), url)
    expect(loc('#profil input[type="url"]')).to_have_value(url)
    expect(loc('[data-prijedlog]')).to_have_count(0)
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
    suggested = loc('[data-prijedlog="croris"] + label input')
    original = suggested.input_value()
    suggested.fill("https://example.org/pogresna")
    loc('[data-profil="prihvati"]').click()
    expect(suggested).to_be_focused()
    expect(name).to_have_value("Iva Proba Test")
    suggested.fill(original)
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
    loc('.profil-izbor [aria-controls=profil]').click()
    loc('#profil input[type="url"]').fill(url+"/blokirano")
    loc('[data-profil="link"]').click()
    expect(loc('#profil textarea')).to_be_visible()
    expect(loc('.profil-tekst')).to_have_js_property("open", True)
    expect(loc('.profil-tekst a#profil-otvori')).to_have_attribute("href", url + "/blokirano")
    paste(loc("#profil textarea"), url + "/drugi")
    expect(loc("#profil-stanje")).to_contain_text("Kopirali ste adresu")
    expect(loc("#profil-otvori")).to_have_attribute("href", url + "/drugi")
    expect(loc("#profil input[type=url]")).to_have_value(url + "/drugi")
    assert zahtjevi == [url, url + "/blokirano"]

    # U vidljivom tekstu piše samo CroRIS. Poveznica je dostupna isključivo u HTML-u.
    croris = "https://www.croris.hr/osobe/profil/98765"
    text = "doc. dr. sc. Petra Ogledna\nUstanova: Sveučilište Pokus\nCroRIS\nkontakt@example.org"
    rich = ('<h1>doc. dr. sc. Petra Ogledna</h1><p>Ustanova: Sveučilište Pokus</p>'
            f'<a href="{croris}">CroRIS</a><p>kontakt@example.org</p>'
            '<img src="https://blocked.example.org/image"><script>document.title="unsafe"</script>')
    def check_paste(selector, current_name):
        before = p.evaluate("JSON.stringify([localStorage, sessionStorage])")
        paste(loc(selector), text, rich)
        expect(loc("#profil-prijedlog a")).to_have_attribute("href", croris)
        for key, value in {"ime": "Petra Ogledna", "ustanova": "Sveučilište Pokus", "croris": croris}.items():
            check = loc(f'[data-prijedlog="{key}"]')
            expect(check.locator('..').locator('label input')).to_have_value(value)
            expect(check).not_to_be_checked()
        expect(name).to_have_value(current_name)
        expect(loc('[data-a="pristupnik"][data-k="ustanova"]')).to_have_value("Sveučilište Primjer")
        expect(loc('[data-a="pristupnik"][data-k="croris"]')).to_have_value("https://www.croris.hr/crosbi/searchByContext/2/00123")
        assert p.evaluate("JSON.stringify([localStorage, sessionStorage])") == before
        assert p.title() != "unsafe" and not loc("#profil-prijedlog img").count()
        assert zahtjevi == [url, url + "/blokirano"]
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")

    check_paste('#profil textarea', "Iva Proba")
    loc('[data-profil="odustani"]').click()
    loc('#profil textarea').fill(text.replace("Petra Ogledna", "Marta Proba"))
    expect(loc('[data-prijedlog]')).to_have_count(0)
    loc('[data-profil="tekst"]').click()
    expect(loc('#profil-prijedlog input[type="text"]').first).to_have_value("Marta Proba")
    expect(loc('[data-prijedlog="croris"]')).to_have_count(0)
    loc('[data-profil="odustani"]').click()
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
    # Lijepljenje izravno u adresu, bez prethodnog otvaranja tekstualnog unosa.
    loc('.profil-izbor [aria-controls=profil]').click()
    expect(loc('#profil textarea')).not_to_be_visible()
    check_paste('#profil input[type="url"]', "Žana Školjić")
    loc('[data-prijedlog="croris"]').check()
    loc('[data-profil="prihvati"]').click()
    expect(loc('[data-a="pristupnik"][data-k="croris"]')).to_have_value(croris)
    p.reload()
    expect(name).to_have_value("Žana Školjić")
    expect(loc('[data-a="pristupnik"][data-k="ustanova"]')).to_have_value("Sveučilište Primjer")
    expect(loc('[data-a="pristupnik"][data-k="croris"]')).to_have_value(croris)
    assert p.evaluate("!JSON.stringify([localStorage, sessionStorage]).includes('@example.org')")
    assert zahtjevi == [url, url+"/blokirano"]
    p.close()


def missing_croris(browser, width):
    p = browser.new_page(viewport={"width": width, "height": 844})
    p.set_default_timeout(5000)
    calls = []
    url = "https://profile.example.org/osoba"
    def serve(route):
        calls.append(route.request.url)
        if route.request.url == url:
            return route.fulfill(content_type="text/html; charset=utf-8",
                body="<h1>Ana Proba</h1><p>Ustanova: Sveučilište Primjer</p>",
                headers={"Access-Control-Allow-Origin": "*"})
        return route.abort()

    p.route(re.compile("^https?://"), serve)
    p.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    q = p.locator
    q("[data-a=novi-predmet]").click()
    manual = q("[aria-controls=profil-rucno]")
    link = q(".profil-izbor [aria-controls=profil]")
    expect(manual).to_have_attribute("aria-pressed", "true")
    expect(q("#sljedeci")).to_be_hidden()
    link.click()
    expect(q("#profil-rucno")).to_be_hidden()
    q("#profil input[type=url]").fill(url)
    q("[data-profil=link]").click()
    expect(q("#profil-croris")).to_be_visible()
    manual.click()
    name = q("#profil-rucno [data-k=ime]")
    name.fill("Mira Proba")
    link.click()
    expect(q("#profil-prijedlog")).to_be_empty()
    expect(q("#profil input[type=url]")).to_have_value(url)
    q("[data-profil=link]").click()
    expect(q("[data-prijedlog=ime]")).not_to_be_checked()
    extra = q("#profil-croris")
    paste(extra, "https://example.org/pogresna")
    q("[data-profil=prihvati]").click()
    expect(extra).to_be_focused()
    expect(q("#profil-croris-greska")).to_be_visible()
    expect(q("#profil-rucno [data-k=ustanova]")).to_have_value("")
    cro = "https://www.croris.hr/osobe/profil/123"
    paste(extra, cro)
    expect(q("#profil-croris-greska")).to_be_hidden()
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    q("[data-profil=prihvati]").click()
    expect(name).to_be_visible()
    expect(name).to_have_value("Mira Proba")
    expect(q("#profil-rucno [data-k=ustanova]")).to_have_value("Sveučilište Primjer")
    p.reload()
    expect(q("#profil-rucno [data-k=croris]")).to_have_value(cro)
    invalid = q("#profil-rucno [data-k=croris]")
    invalid.fill("https://example.org/pogresna")
    invalid.blur()
    expect(q("#croris-greska")).to_be_visible()
    expect(q("#sljedeci")).to_be_hidden()
    p.reload()
    expect(invalid).to_have_value(cro)
    expect(q("#tijek [data-tijek=dalje]")).to_be_visible()
    link.click()
    expect(q("#sljedeci")).to_be_hidden()
    manual.click()
    q("[data-tijek=dalje]").click()
    expect(q("#cb-profil")).to_have_value(cro)
    expect(q("#naslov")).to_be_focused()
    expect(q("#cb-pokreni")).to_be_visible()
    expect(q("#ru-uvoz")).to_be_hidden()
    q("#ru-pojedinacno > summary").click()
    expect(q("#ru-url")).to_be_visible()
    assert calls == [url, url], calls
    p.close()


def delayed_lookup(browser):
    p = browser.new_page(viewport={"width": 390, "height": 750})
    p.set_default_timeout(4000)
    waiting = []
    p.route("https://slow.example.org/**", lambda route: waiting.append(route))
    p.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    q = p.locator
    q("[data-a=novi-predmet]").click()
    link = q(".profil-izbor [aria-controls=profil]")
    link.click()
    url = q("#profil input[type=url]")
    url.fill("https://slow.example.org/profil")
    q("[data-profil=link]").click()
    expect(url).to_be_disabled()
    q("[aria-controls=profil-rucno]").click()
    q("#profil-rucno [data-k=ime]").fill("Ana Proba")
    link.click()
    expect(url).to_be_enabled()
    paste(url, "Ime i prezime: Iva Proba")
    expect(q("[data-prijedlog=ime]")).not_to_be_checked()
    waiting[0].fulfill(content_type="text/html", body="<h1>Mira Test</h1>",
                       headers={"Access-Control-Allow-Origin": "*"})
    expect(q("[data-prijedlog=ime] + label input")).to_have_value("Iva Proba")
    q("[data-prijedlog=ime]").check()
    q("[data-profil=prihvati]").click()
    expect(q("#pocetak-poruka")).to_be_focused()
    expect(q("#pocetak-poruka")).to_be_in_viewport()
    expect(q("#profil-rucno [data-k=ime]")).to_have_value("Iva Proba")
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
    calls, online = [], []
    reader = "https://zvanje-profili.luxxio.chatgpt.site/profil"

    def handle(route):
        req = route.request
        if req.url == staff and req.is_navigation_request():
            assert "referer" not in req.headers
            return route.fulfill(content_type="text/html", body=html)
        if req.url.startswith(pages) and req.method == "GET":
            path = req.url[len(pages):].split("?")[0] or "index.html"
            file = (root / path).resolve()
            return route.fulfill(path=file) if file.is_relative_to(root) and file.is_file() else route.abort()
        if req.url == reader:
            assert req.method == "POST" and "cookie" not in req.headers and "referer" not in req.headers
            online.append(req.post_data_json)
            if len(online) > 1:
                return route.abort()
            assert req.headers["content-type"] == "application/json"
            return route.fulfill(json={"url": staff, "profil": {"ime": "Nika Proba", "ustanova": "Institut", "croris": personal,
                "sadasnje": "docent", "privatno": "nepoznato"}}, headers={"Access-Control-Allow-Origin":"https://lusiki.github.io"})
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
    loc('.profil-izbor [aria-controls=profil]').click()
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
    loc('.profil-izbor [aria-controls=profil]').click()
    expect(loc('.profil-lokalno')).not_to_be_checked()
    assert len(calls) == 2 and not online
    auto = loc("#profil-auto")
    field = loc("#profil input[type=url]")
    expect(loc("#profil-izvor")).to_contain_text("Mrežni čitač Zvanja")
    expect(auto).to_be_hidden()
    loc(".profil-nacini > summary").click()
    auto.uncheck()
    paste(field, staff)
    assert not online
    auto.check()
    loc(".profil-nacini > summary").click()
    paste(field, "https://127.0.0.1/")
    expect(field).to_have_attribute("aria-invalid", "true")
    assert not online
    paste(field, staff + "?access_token=secret")
    expect(loc("#profil-stanje")).to_contain_text("bez pristupnih podataka")
    assert not online
    paste(field, staff + "#opis")
    expect(loc("[data-prijedlog=ime]")).to_be_visible()
    expect(loc("#profil-stanje")).to_contain_text("Čitač Zvanja")
    expect(loc("[data-prijedlog=ime] + label input")).to_have_value("Nika Proba")
    expect(loc("[data-prijedlog=ime]")).not_to_be_checked()
    expect(loc("[data-prijedlog=privatno]")).to_have_count(0)
    expect(loc("[data-prijedlog=sadasnje] + label select")).to_have_value("docent")
    expect(loc('[data-a=pristupnik][data-k=ime]')).to_have_value("Ana Proba")
    assert online == [{"url": staff}] and len(calls) == 2
    loc('[data-profil=odustani]').click()
    loc('#profil input[type=url]').fill(staff)
    loc('#profil input[type=url]').press("Enter")
    expect(loc('#profil-stanje')).to_contain_text("izravno")
    expect(loc('.profil-tekst')).to_have_js_property("open", True)
    expect(loc('#profil textarea')).to_be_visible()
    expect(loc('.profil-nacini')).to_have_js_property("open", False)
    loc(".profil-nacini > summary").click()
    expect(loc('.profil-upute')).to_be_visible()
    expect(loc('.profil-upute')).to_have_js_property("open", False)
    expect(loc('.profil-opcije [data-profil=lokalno]')).to_be_visible()
    expect(loc('.profil-upute [data-profil=lokalno]')).to_have_count(0)
    source = loc('.profil-tekst a#profil-otvori')
    expect(source).to_have_attribute("href", staff)
    expect(source).to_have_attribute("target", "_blank")
    assert {"noopener", "noreferrer"} <= set(source.get_attribute("rel").split())
    with ctx.expect_page() as tab:
        source.click()
    expect(tab.value).to_have_url(staff)
    assert tab.value.evaluate("window.opener === null")
    tab.value.close()
    assert calls[2:] == [staff] and online == [{"url": staff}] * 2
    saved = html + '<img src="https://blocked.example.org/image"><script>document.body.innerText="wrong"</script>'
    upload = loc('#profil-html')
    upload.set_input_files(dict(name="osoba.html", mimeType="text/html", buffer=saved.encode()))
    expect(loc('#profil-stanje')).to_contain_text("osoba.html")
    expect(loc('#profil-stanje')).to_be_in_viewport()
    expect(loc('#profil-prijedlog a')).to_have_attribute("href", resolver)
    expect(loc('#profil-prijedlog')).to_contain_text("konačnu adresu profila")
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
    loc("#profil-mrezni").uncheck()
    paste(field, staff)
    expect(loc("#profil-stanje")).to_contain_text("izravno")
    assert calls[2:] == [staff, staff] and len(online) == 2
    loc('[data-profil=lokalno]').click()
    expect(loc('#profil-prijedlog a')).to_have_attribute("href", personal)
    assert calls[4:] == [{"url": staff}, {"url": resolver}] and len(online) == 2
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
            for width in (1360, 390):
                missing_croris(browser, width)
            delayed_lookup(browser)
            local_reader(browser)
            print("Preglednik · profil, lijepljenje, poveznice, rokovi i prijenos podataka · prošlo")
        finally:
            browser.close()
