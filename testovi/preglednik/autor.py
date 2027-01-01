"""Reverzibilan odabir po profilu i identifikatoru. Samo izmišljeni zapisi."""
from playwright.sync_api import sync_playwright, expect
from crosbi import PAGES, CORS, READER, DESKTOP, static_file
from pocetak import zapocni


def run(browser, width):
    base = PAGES if width < 500 else DESKTOP
    reader = READER if base == PAGES else DESKTOP + "api/crosbi"
    p = browser.new_page(viewport={"width": width, "height": 780})
    errors, calls = [], []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(7000)

    def serve(route):
        req = route.request
        if req.url.startswith(base) and req.method == "GET":
            return static_file(route, base)
        if req.url != reader or req.method != "POST":
            errors.append(req.url)
            return route.abort()
        data = req.post_data_json
        calls.append(data)
        assert data["osoba"] in (123, 456)
        if "publikacija" not in data:
            assert list(data) == ["osoba"]
            return route.fulfill(headers=CORS, json={"id": data["osoba"], "ime": "Ana Proba",
                                 "radovi": [{"id": n, "godina": "2025"} for n in (10, 21, 22)]})
        n = data["publikacija"]
        assert n in (10, 21, 22) and set(data) == {"osoba", "publikacija"}
        return route.fulfill(headers=CORS, json={"id": n, "naslov": f"Pokus {n}", "uloge": ["autor"],
                             "autori": "Proba, Ana", "doi": "10.0000/primjer" if n > 10 else ""})

    def case():
        return p.evaluate("""()=>{const z=ZVANJE;return JSON.parse(localStorage.getItem(z.pohrana.kljuc(z.predmet.id))).predmet}""")

    q = p.locator

    def start(profile=123):
        if not q("#cb-profil").is_visible():
            q("#cb-dodatno > summary").click()
        q("#cb-profil").fill(str(profile))
        q("#cb-pokreni").click()
        expect(q("[data-cb-id='22']")).to_have_count(1)

    action = q("[data-cb-autorstvo='22']")
    paper = q("[data-cb-id='22']")
    p.route("**/*", serve)
    p.goto(base)
    zapocni(p, datum="13.12.2021.")
    q('nav [href="#radovi"]').click()
    q("#ru-pojedinacno > summary").click()
    for link, url in zip(q("#ru-registri a").all(), ["https://orcid.org/orcid-search/search", "https://openalex.org/works"], strict=True):
        expect(link).to_have_attribute("href", url)
        expect(link).to_have_attribute("rel", "noopener noreferrer")
    assert not calls
    start()
    expect(paper).to_be_checked()
    expect(q("[data-cb-id='21']")).to_be_disabled()
    action.click()
    expect(paper).to_be_disabled()
    expect(q("[data-cb-id='21']")).to_be_enabled()
    expect(q("[data-cb-id='21']")).not_to_be_checked()
    expect(action).to_have_text("Poništi oznaku")
    assert q("#cb-uvoz").evaluate("el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1")
    action.click()
    expect(paper).to_be_checked()
    expect(q("#cb-samo-oznake")).to_be_hidden()
    action.click()
    p.keyboard.press("Escape")
    assert "tudji_radovi" not in case()
    start()
    action.click()
    q("#cb-samo-oznake").click()
    expect(q("#rad-uvoz-ishod")).to_contain_text("Popis radova i bodovi ostali su isti")
    assert case()["tudji_radovi"] == [{"osoba": 123, "publikacija": 22}] and not case()["radovi"]
    p.reload()
    start(456)
    expect(paper).to_be_checked()
    expect(q("#cb-tudji")).to_have_count(0)
    p.keyboard.press("Escape")
    start()
    expect(paper).to_be_disabled()
    expect(q("[data-cb-id='21']")).not_to_be_checked()
    q("#cb-sve").uncheck()
    q("#cb-sve").check()
    expect(paper).not_to_be_checked()
    q("[data-cb-autorstvo='21']").click()
    expect(q("#cb-dodaj")).to_contain_text("Spremi oznake i dodaj (1)")
    q("#cb-dodaj").click()
    expect(q("#rad-uvoz-ishod")).to_contain_text("Dodano u Radove · 1")
    existing = case()["radovi"]
    assert len(existing) == 1 and existing[0]["crosbi"]["id"] == 10 and not existing[0]["ubrojen"]
    assert len(case()["tudji_radovi"]) == 2
    p.reload()
    start()
    expect(q("[data-cb-autorstvo='10']")).to_have_count(0)
    expect(q("#cb-tudji")).to_contain_text("Nije moj rad")
    q("#cb-tudji > summary").click()
    expect(action).to_have_text("Vrati u izbor")
    action.click()
    expect(paper).to_be_enabled()
    expect(paper).not_to_be_checked()
    expect(q("#cb-dodaj")).to_have_text("Spremi oznake")
    q("#cb-dodaj").click()
    expect(q("#cb-uvoz")).to_have_count(0)
    assert case()["radovi"] == existing
    assert case()["tudji_radovi"] == [{"osoba": 123, "publikacija": 21}]
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            for width in (1280, 390):
                run(browser, width)
            print("CroRIS · pogrešna atribucija, povrat, ponovni uvoz i drugi profil · prošlo")
        finally:
            browser.close()
