"""Provjera upita, službenih izvora, evidencije predaje i obiju inačica Worda."""
from io import BytesIO
import re
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from pocetak import otvori_arhivu, zapocni
from isprave import word_text, enter


def export(page, selector):
    with page.expect_download(timeout=18000) as saving:
        page.locator(selector).click()
    return Path(saving.value.path()).read_bytes()


def run(browser, url):
    errors, unexpected = [], []

    def new(width=1280):
        page = browser.new_page(viewport={"width": width, "height": 900}, accept_downloads=True)
        page.set_default_timeout(6000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda q: unexpected.append(q.url) if not q.url.startswith(
            ("file:", "data:", "blob:", url.split("index.html")[0])) else None)
        page.goto(url)
        return page

    p = new()
    zapocni(p)
    enter(p, 'input[data-a="pristupnik"][data-k="ime"]', 'Test Predaja')
    expect(p.locator("h1")).to_have_text("Test Predaja")
    p.locator('nav [href="#dopune"]').click()
    expect(p.locator("[data-stavka]")).to_have_count(39)
    expect(p.locator("#ev-trazi")).to_be_in_viewport()
    expect(p.locator("#dopis-tekst, #ev-predaja")).to_have_count(0)
    p.locator('[data-ev="dopis"]').click()
    expect(p.locator("#dopis-tekst")).to_be_focused()
    expect(p.locator("#dopis-tekst")).to_have_value(re.compile(".*Test Predaja", re.S))
    expect(p.locator("#ev-stavka")).to_be_hidden()
    assert "članka 43." in p.locator("#dopis-tekst").input_value()
    p.locator('[data-ev="zatvori-dopis"]').click()
    expect(p.locator('[data-ev="dopis"]')).to_be_focused()
    p.locator('[data-ev="predaja"]').click()
    enter(p, "#ev-kome", "Probni primatelj")
    forward = p.locator('#tijek [data-tijek="dalje"]')
    expect(forward).to_contain_text("Do zapisa o predaji")
    forward.click()
    expect(p.locator('[data-ev="predaj"]')).to_be_focused()
    p.locator('[data-stavka="8"]').click()
    expect(p.locator("#ev-greska")).to_contain_text("spremite zapis")
    p.locator("#ev-filter").select_option("predano")
    expect(p.locator("#ev-filter")).to_have_value("sve")
    p.locator("#ev-trazi").fill("knjižnica")
    expect(p.locator("#ev-trazi")).to_have_value("")
    expect(p.locator("#ev-kome")).to_have_value("Probni primatelj")
    p.locator('[data-ev="odustani"]').click()
    expect(p.locator('[data-ev="predaja"]')).to_be_focused()
    expect(forward).not_to_contain_text("Do zapisa o predaji")
    expect(p.locator("#ev-zapisi")).to_contain_text("0 zapisa")
    p.locator("#ev-trazi").fill("knjižnica")
    p.locator('[data-stavka="8"]').click()
    expect(p.locator("#ev-detalji")).to_be_focused()
    assert "knjižnica" in p.locator(".ev-info").inner_text().lower()
    assert "narodne-novine.nn.hr" in p.locator('#ev-detalji a[target="_blank"]').first.get_attribute("href")
    expect(p.locator('#ev-detalji a[href="https://nsk.hr/bibliometrijske-usluge/"]')).to_be_visible()
    p.locator('[data-ev="dopis"]').click()
    text = p.locator("#dopis-tekst").input_value()
    assert "indeksiranosti" in text
    enter(p, "#dopis-tekst", text + "\nPosebna molba za probu")
    letter = word_text(export(p, '[data-ev="word"]'))
    assert "Test Predaja" in letter and "Posebna molba za probu" in letter
    p.locator('[data-ev="zatvori-dopis"]').click()
    expect(p.locator('[data-ev="dopis"]')).to_have_text("Uredi dopis")
    enter(p, "#ev-upit", "2024-01-08")
    expect(p.locator("#ev-stanje")).to_have_value("zatrazeno")
    expect(p.locator("#ev-zapisi")).to_contain_text("0 zapisa")
    p.locator('#ev-detalji input[data-a="ucitaj-prilog"]').set_input_files(
        {"name": "probna-potvrda.txt", "mimeType": "text/plain", "buffer": b"Probna potvrda"})
    expect(p.locator("#ev-detalji .veza-prilog")).to_have_count(1)
    expect(p.locator("#ev-zapisi")).to_contain_text("0 zapisa")
    p.locator('[data-ev="predaja"]').click()
    expect(p.locator("#ev-kome")).to_have_value("")
    expect(p.locator("#dopis-tekst")).to_have_count(0)
    p.locator('[data-ev="predaj"]').click()
    expect(p.locator("#ev-greska")).to_contain_text("Odaberite")
    p.locator("[data-predaj]").check()
    enter(p, "#ev-datum", "2024-02-01")
    enter(p, "#ev-kome", "Povjerenstvo za probu")
    enter(p, "#ev-potvrda", "Potvrda X-994")
    # Neispravno prepisan datum ne smije tiho spremiti prethodni.
    upis = p.locator(".datum-unos:has(#ev-datum) .datum-tekst")
    upis.fill("31. 2. 2024.")
    upis.blur()
    p.locator('[data-ev="predaj"]').click()
    expect(p.locator("#ev-greska")).to_contain_text("Odaberite")
    expect(p.locator("#ev-zapisi")).to_contain_text("0 zapisa")
    upis.fill("1. 2. 2024.")
    upis.blur()
    expect(p.locator("#ev-datum")).to_have_value("2024-02-01")
    p.locator('[data-ev="predaj"]').click()
    expect(p.locator("#ev-stavka")).to_be_visible()
    expect(p.locator("#ev-zapisi")).to_contain_text("1 zapis")
    p.locator("#ev-filter").select_option("predano")
    expect(p.locator("[data-stavka]")).to_have_count(1)
    checklist = word_text(export(p, '[data-ev="popis"]'))
    for t in ["Povjerenstvo za probu", "Potvrda X-994", "probna-potvrda.txt", "Dokaz VII", "NN 42/26"]:
        assert t in checklist, t
    p.locator('a[href="#izvjesce-8"]').click()
    expect(p.locator("#rl-odabir")).to_have_value("8")
    expect(p.locator("#radni-list .veza-prilog")).to_have_count(1)
    p.locator("#opseg-izvjesca").select_option("opsirno")
    p.locator("summary").filter(has_text="Obrazloženja za opširno").click()
    enter(p, "#rl-razrada", "Zabilježena provjera indeksiranja")
    enter(p, '[data-analiza="znanost"]', "Sinteza istraživanja za ogledni predmet")
    archive = export(p, '[data-a="paket-izvjesca"]')
    with ZipFile(BytesIO(archive)) as z:
        draft = word_text(z.read("Dokaz III izvjesce nacrt.docx"))
        for t in ["Sinteza istraživanja", "Zabilježena provjera indeksiranja", "Potvrda X-994",
                  "Povjerenstvo za probu", "probna-potvrda.txt", "Evidencija potrebnih"]:
            assert t in draft, t
        assert "Posebna molba za probu" not in draft
    restored = new(390)
    otvori_arhivu(restored).set_input_files(
        {"name": "predmet.zip", "mimeType": "application/zip", "buffer": archive})
    expect(restored.locator("h1")).to_have_text("Test Predaja")
    restored.locator('nav [href="#dopune"]').click()
    expect(restored.locator("#ev-zapisi")).to_contain_text("Potvrda X-994")
    restored.locator('[data-stavka="8"]').click()
    expect(restored.locator("#ev-detalji")).to_be_focused()
    expect(restored.locator('[data-ev="dopis"]')).to_have_text("Uredi dopis")
    assert restored.evaluate("document.documentElement.scrollWidth <= innerWidth")
    restored.locator('[data-ev="dopis"]').click()
    assert "Posebna molba za probu" in restored.locator("#dopis-tekst").input_value()
    assert restored.evaluate("document.documentElement.scrollWidth <= innerWidth")
    restored.locator('[data-ev="zatvori-dopis"]').click()
    restored.locator('[data-ev="predaja"]').click()
    restored.locator("[data-predaj]").check()
    expect(restored.locator("#tijek")).to_contain_text("Do zapisa o predaji")
    assert restored.evaluate("document.documentElement.scrollWidth <= innerWidth")
    restored.locator('[data-ev="odustani"]').click()
    expect(restored.locator("#ev-zapisi")).to_contain_text("1 zapis")
    restored.locator('nav [href="#izvjesce"]').click()
    expect(restored.locator("#opseg-izvjesca")).to_have_value("opsirno")
    restored.locator("#opseg-izvjesca").select_option("osnovno")
    expect(restored.locator('[data-analiza="znanost"]')).to_have_count(0)
    standard = word_text(export(restored, '[data-a="izradi-izvjesce"]'))
    assert "Potvrda X-994" in standard and "Sinteza istraživanja" not in standard
    assert not errors, errors
    assert not unexpected, unexpected
    print("Preglednik · 39 stavki, dopis, predaja, popis, Word, ZIP, povrat · prošlo")


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser, (Path(__file__).resolve().parents[2] / "index.html").as_uri())
        finally:
            browser.close()
