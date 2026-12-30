"""Lokalni izvoz Google Scholara. Izmišljeni radovi i blokirana mreža."""
from playwright.sync_api import expect, sync_playwright
from crosbi import PAGES, static_file
from pocetak import zapocni

CSV = '''Authors,Title,Publication,Volume,Number,Pages,Year,Publisher
"Proba, Ana; Primjer, Ivo; ","Izmišljeni primjer, prvi dio",Časopis,9,1,55-67,2025,Primjer
"Proba, Ana","Drugi rad <img src=bad>",Časopis,9,2,68-72,2025,Primjer
"Proba, Ana; Primjer, Ivo",Izmišljeni primjer prvi dio,Časopis,9,1,55-67,2025,Primjer'''


def run(browser, width):
    ctx = browser.new_context(viewport={"width": width, "height": 780}, service_workers="block")
    page = ctx.new_page()
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def serve(route):
        if route.request.url.startswith(PAGES) and route.request.method == "GET":
            return static_file(route, PAGES)
        errors.append(route.request.url)
        return route.abort()

    def upload(text):
        page.locator("#cb-scholar").set_input_files({
            "name": "citations.csv", "mimeType": "text/csv", "buffer": text.encode("utf-8")})

    ctx.route("**/*", serve)
    page.goto(PAGES)
    zapocni(page, datum="13.12.2021.")
    q = page.locator
    q('nav [href="#radovi"]').click()
    q("#cb-google > summary").click()
    upload("ime,opis\n1,2")
    expect(q("#cb-scholar-rezultat")).to_contain_text("Authors i Title")
    expect(q("#cb-uvoz")).to_have_count(0)
    upload(CSV)
    expect(q("#cb-naslov")).to_contain_text("Google Scholar")
    expect(q("#cb-dodaj")).to_be_disabled()
    expect(q("#cb-preskoceni small")).to_contain_text("isti naslov i godina")
    expect(q("#cb-uvoz img")).to_have_count(0)
    assert q("#cb-uvoz").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    q("#cb-sve").check()
    expect(q("#cb-dodaj")).to_contain_text("(2)")
    q("#cb-odustani").click()
    expect(q("#radovi-popis .cb-potvrdi")).to_have_count(0)

    upload(CSV)
    q(".cb-stavka input").first.check()
    expect(q("#cb-dodaj")).to_contain_text("(1)")
    q("#cb-dodaj").click()
    expect(q("#rad-uvoz-ishod")).to_contain_text("Google Scholar · Dodano u Radove · 1")
    page.reload()
    expect(q(".radovi-tablica")).to_contain_text("Google Scholar")
    expect(q("#sljedeci")).not_to_contain_text("iz CroRIS-a")
    expect(q("#radovi-popis .rad-koraci li")).to_have_count(3)
    q("#rad-stanja > summary").click()
    for name in ("Za provjeru", "Otvoreno", "Za potvrdu", "Dokumentirano"):
        expect(q("#rad-stanja")).to_contain_text(name)
    q("#rad-stanja > summary").click()
    expect(q(".radovi-tablica")).to_contain_text("U zbroju, 0 radova")
    expect(q("#cb-google")).to_be_hidden()
    q("#cb-dodatno > summary").click()
    q("#cb-google > summary").click()
    upload(CSV)
    expect(q("#cb-preskoceni")).to_contain_text("N1 · isti naslov i godina")
    expect(q(".cb-stavka input:enabled")).to_have_count(1)
    q("#cb-odustani").click()
    q("#radovi-popis .cb-potvrdi").click()
    form = q("#ru-pregled")
    expect(form).to_contain_text("Google Scholar")
    expect(form.locator(".cb-izvori a")).to_have_count(0)
    expect(form.locator("[name=autori]")).to_have_value("Ana Proba\nIvo Primjer")
    for key, value in [("vrsta", "clanak"), ("status_objave", "objavljen"), ("recenziran", "da"),
                       ("baza", "scopus"), ("uloga", "koautor"), ("ranije_bodovan", "ne")]:
        field = form.locator(f"[name={key}]")
        expect(field).to_have_value("")
        field.select_option(value)
    expect(form.locator("#ru-podaci")).to_have_js_property("open", False)
    expect(form.locator("#ru-skupine a").first).to_have_attribute("href", "https://narodne-novine.nn.hr/eli/sluzbeni/2026/42/506/pdf#page=15")
    expect(form.locator("option[value=hein]")).to_have_count(1)
    expect(form.locator("option[value=pq-sspc]")).to_have_count(0)
    form.locator("[name=skupina]").select_option("a2|")
    expect(form.locator("#ru-nesklad")).to_contain_text("a1")
    form.locator("[name=baza]").select_option("econlit")
    expect(form.locator("#ru-nesklad")).to_be_hidden()
    form.locator("[name=baza]").select_option("scopus")
    form.locator("[name=skupina]").select_option("a1|Q2")
    form.locator("[name=ubrojen]").check()
    form.locator("[type=submit]").click()
    page.reload()
    expect(q(".radovi-tablica")).to_contain_text("U zbroju, 1 rad")
    expect(q("#radovi-popis .cb-potvrdi")).to_have_count(0)
    expect(q(".rad-stanje")).to_have_text("Radna procjena")
    q("[data-a=stanje-rada]").select_option("otvoreno")
    expect(q("tr.zbroj")).to_contain_text("0 radova")
    expect(q(".rad-stanje")).to_have_text("Izvan zbroja")
    q("[data-a=stanje-rada]").select_option("dokumentirano")
    expect(q("tr.zbroj")).to_contain_text("1 rad")
    expect(q(".rad-stanje")).to_have_text("Provjereno prema dokazu")
    q("[data-a=uredi-rad]").click()
    expect(q("#uredjivac [data-k=baza]")).to_have_value("scopus")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    assert not errors, errors
    ctx.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            for width in (1360, 390):
                run(browser, width)
            print("Preglednik · Google Scholar CSV, odabir, duplikati i provjera nakon ponovnog otvaranja · prošlo")
        finally:
            browser.close()
