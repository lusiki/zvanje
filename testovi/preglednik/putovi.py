"""Od Putova do spremljenog profila, izbora kriterija i ručnog nacrta."""
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from isprave import download
from pocetak import zapocni, odaberi_mjesto_i_polje


def run(browser, width, profile):
    context = browser.new_context(viewport={"width": width, "height": 844}, accept_downloads=True)
    page = context.new_page()
    page.set_default_timeout(6000)
    external = []

    def block_external(route):
        external.append(route.request.url)
        route.abort()

    context.route(re.compile("^https?://"), block_external)
    loc = page.locator
    page.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    zapocni(page)

    def nav(screen):
        link = loc(f'.nav-veze a[href="#{screen}"]')
        link.click()
        expect(link).to_have_attribute("aria-current", "page")

    def answer(key):
        return loc(f'[data-a="odgovor"][data-k="{key}"]')

    nav("pocetak")
    expect(loc('nav a[href="#putovi"]')).to_have_count(0)
    institution = loc('[data-a="pristupnik"][data-k="ustanova"]')
    croris = loc('[data-a="pristupnik"][data-k="croris"]')
    apply = loc('[data-a="primijeni-odgovore"]')
    for field in (institution, croris):
        expect(field).to_be_editable()
        expect(field).to_have_value("")
    croris.fill("00001")
    loc('[data-a="vrsta-puta"][value="reizbor"]').check()
    expect(apply).to_be_visible()
    nav("pregled")
    expect(loc('main [role="status"] a[href="#pocetak-postupak"]')).to_be_visible()
    nav("pocetak")
    expect(croris).to_have_value("00001")
    # Izmjena iz druge kartice ne smije obrisati neposlane odgovore.
    croris.blur()
    other = context.new_page()
    other.goto(page.url.split("#")[0] + "#pocetak")
    name = other.locator('[data-a="pristupnik"][data-k="ime"]')
    name.fill("Ivana Proba")
    name.blur()
    expect(other.locator("h1")).to_contain_text("Ivana Proba")
    other.close()
    expect(croris).to_have_value("00001")
    loc('[data-a="odbaci-odgovore"]').click(delay=120)
    expect(loc(".nav-predmet")).to_contain_text("Ivana Proba")
    expect(croris).to_have_value("00001")
    expect(loc('[data-a="vrsta-puta"][value="izbor"]')).to_be_checked()

    # Klik izravno iz polja, bez prethodnog gubitka fokusa i bez upisanog datuma.
    institution.fill("Probno sveučilište")
    croris.fill(profile)
    expect(answer("datum_posljednjeg_izbora")).to_have_value("")
    expect(apply).to_be_hidden()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    loc('.nav-veze a[href="#pregled"]').first.click(delay=120)
    expect(loc("main")).to_contain_text("Nedostaje datum izbora")
    nav("pocetak")
    page.reload()
    expect(loc('[data-a="pristupnik"][data-k="ustanova"]')).to_have_value("Probno sveučilište")
    expect(loc('[data-a="pristupnik"][data-k="croris"]')).to_have_value(profile)
    nav("izvjesce")
    case = json.loads(download(page, "preuzmi-kopiju"))["predmet"]
    assert case["pristupnik"]["croris"] == profile and not case["pristupnik"]["mbz"]
    assert case["opci_uvjeti"]["croris"]["stanje"] == "otvoreno"
    assert not case["opci_uvjeti"]["croris"]["dokazi"] and not case["radovi"]

    nav("pocetak")
    expect(croris).to_have_value(profile)
    loc('[data-a="vrsta-puta"][value="reizbor"]').check()
    loc('[data-a="kriteriji-puta"][value="prijelazni"]').check()
    apply.click()
    expect(answer("datum_posljednjeg_izbora")).to_be_focused()
    answer("datum_posljednjeg_izbora").fill("2022-03-15")
    expect(loc('[data-a="kriteriji-puta"][value="prijelazni"]')).to_be_checked()
    expect(croris).to_have_value(profile)
    apply.click()
    expect(loc('.nav-veze [href="#radovi"]')).to_have_attribute("aria-current","page")
    nav("pregled")
    expect(loc(".nav-predmet")).to_contain_text("Reizbor")
    expect(loc("article.put.odabran")).to_contain_text("prijelazni kriteriji")
    expect(loc("article.put:visible")).to_have_count(1)
    expect(loc("article.put.odabran")).to_contain_text("prijelazni kriteriji")
    loc("#pregled-usporedba summary").click()
    expect(loc("article.put:visible")).to_have_count(5)
    page.reload()
    expect(loc(".nav-predmet")).to_contain_text("Reizbor")
    expect(loc("article.put.odabran")).to_contain_text("prijelazni kriteriji")

    nav("pocetak")
    answer("polje").select_option("5.02")
    expect(loc('[data-a="vrsta-puta"], [data-a="kriteriji-puta"]')).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    apply.click()
    expect(loc("h1")).to_have_text("Moji radovi")
    page.reload()
    expect(loc("h1")).to_have_text("Moji radovi")
    nav("pregled")
    expect(loc(".napredovanje")).to_contain_text("nema automatskog bodovanja")
    expect(loc("h1")).to_have_text("Moje napredovanje")
    nav("izvjesce")
    expect(loc("h1")).to_have_text("Nacrt bez bodovanja")
    expect(loc('[data-a="pristupnik"][data-k="polje"]')).to_have_value("pravo")
    assert not external, external
    context.close()


def prvi_odabir(browser, width):
    p = browser.new_page(viewport={"width": width, "height": 844}, accept_downloads=True)
    p.set_default_timeout(5000)
    q = p.locator
    p.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    izbor = q('#brza [data-k=rezim]')
    expect(izbor).to_have_count(0)
    odaberi_mjesto_i_polje(p)
    expect(izbor).to_have_value("redovni")
    izbor.select_option("prijelazni")
    q('#brza [data-k=vrsta]').select_option("natjecaj")
    expect(izbor).to_have_count(0)
    q('#brza [data-k=vrsta]').select_option("izbor")
    expect(izbor).to_have_value("redovni")
    izbor.select_option("prijelazni")
    q("#izbor-brza").fill("15/03/2022")
    q("#izbor-brza").blur()
    q("[data-a=novi-predmet]").click()
    expect(q('[data-a=kriteriji-puta][value=prijelazni]')).to_be_checked()
    q("[data-tijek=dalje]").click()
    for naslov in ["Radovi pristupnika", "Doprinosi"]:
        expect(q("#naslov")).to_have_text(naslov)
        expect(q("header .oznaka")).to_contain_text("Prijelazni kriteriji")
        if naslov == "Radovi pristupnika":
            q('[data-a="dodaj-rad"]').click()
            expect(q("#uredi-skupine a").first).to_have_attribute("href", "https://narodne-novine.nn.hr/eli/sluzbeni/2026/42/506/pdf#page=49")
            baze = q("#uredjivac [data-k=baza]")
            expect(baze.locator("option[value=pq-sspc]")).to_have_count(1)
            expect(baze.locator("option[value=hein],option[value=proquest]")).to_have_count(0)
            expect(q("#radovi-bodovi")).to_contain_text("WoSCC ili Scopus")
            p.once("dialog", lambda d: d.accept())
            q('#uredjivac [data-a="ukloni-rad"]').click()
            expect(q("#uredjivac")).to_have_count(0)
        expect(q(".prekidac, [data-a=rezim], [data-a=kriteriji-puta]")).to_have_count(0)
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        q("[data-tijek=dalje]").click()
    q('nav a[href="#izvjesce"]').click()
    p.reload()
    expect(q("#izvjesce-izvoz")).to_contain_text("prijelazni kriteriji")
    expect(q('[data-a=odabrani-put]')).to_have_count(0)
    case = json.loads(download(p, "preuzmi-kopiju"))["predmet"]
    assert case["postupak"]["odabrani_put"] == "visi_prijelazni"
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser, 1280, "00042")
            run(browser, 390, "https://www.croris.hr/crosbi/searchByContext/2/00042")
            for width in [390, 1280]:
                prvi_odabir(browser, width)
            print("Preglednik · Putovi, CroRIS, reizbor i ručni nacrt · prošlo")
        finally:
            browser.close()
