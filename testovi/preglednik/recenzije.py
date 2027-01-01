"""Izmišljene potvrde uredništva i provjera ispravaka na uskom i širokom zaslonu."""
from io import BytesIO
import json
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from isprave import download, word_text
from pocetak import arhiva_predmeta, otvori_arhivu, zapocni


def run(browser, width):
    url = (Path(__file__).resolve().parents[2] / "index.html").as_uri()
    errors = []

    def open_case():
        p = browser.new_page(viewport={"width": width, "height": 830}, offline=True)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
        p.set_default_timeout(6500)
        p.goto(url)
        return p

    p = open_case()
    zapocni(p, datum="14/02/2023")
    p.click('nav [href="#doprinosi"]')
    p.fill("#dk-trazi", "B13")
    box = p.locator("#doprinosi-recenzije")
    d = p.locator("dialog.rec-obrazac")
    row = p.locator('[data-kod="B13"]')
    first = {"name": "prva.txt", "mimeType": "text/plain", "buffer": b"Potvrda za pet recenziranih radova."}
    second = {"name": "druga.txt", "mimeType": "text/plain", "buffer": b"Dodatna potvrda za prvi rad."}
    row.locator("[data-dk=B13]").click()
    p.locator("dialog.dk [name=file]").set_input_files([first, second])
    p.locator("dialog.dk [data-dk-spremi]").click()
    expect(row.locator("[data-a=ubroji-doprinos]")).not_to_be_checked()
    # Isti sadržaj na drugom mjestu mora imati vlastiti naziv i ostati u ZIP-u samo jednom.
    p.evaluate("location.hash='#dopune-15'")
    aliased = {**first, "name": "potvrda-urednistva.txt"}
    p.locator('#ev-detalji input[data-a="ucitaj-prilog"]').set_input_files(aliased)
    expect(p.locator("#ev-detalji")).to_contain_text(aliased["name"])
    p.click('nav [href="#doprinosi"]')
    box.locator("summary").click()
    box.locator("[data-rec-dodaj]").click()
    d.locator("[name=vrsta]").select_option("poziv")
    d.locator("[type=submit]").click()
    expect(box).to_contain_text("Poziv, bez potvrde dovršetka")
    expect(box).to_contain_text("potvrđeni radovi 0")
    for i in range(5):
        if i:
            box.locator("[data-rec-dodaj]").click()
        else:
            box.locator("[data-rec-uredi]").click()
        d.locator("[name=vrsta]").select_option("potvrda")
        d.locator("[name=casopis]").fill("Glasnik Primjer" if i < 3 else "Novi časopis")
        if i == 3:
            d.locator("[name=datum]").fill("2024.")
        elif i == 4:
            d.locator("[name=datum]").fill("1. 4. 2025. – 30. 4. 2025.")
        elif i:
            d.locator("[name=datum]").fill(f"0{i+1}/01/2024")
        else:
            d.locator("[name=kalendar]").fill("2024-01-01")
            expect(d.locator("[name=datum]")).to_have_value("1. 1. 2024.")
        d.locator("[name=izvor]").first.check()
        if not i:
            d.locator("[name=izvor]").last.check()
        d.locator("[name=potvrdi]").check()
        assert d.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        d.locator("[type=submit]").click()
        expect(d).to_have_count(0)
        expect(box).to_contain_text(f"potvrđeni radovi {i+1}")
    expect(box).to_contain_text("časopisi 2 · potvrde uredništava 2")
    expect(box).to_contain_text("2024. · Potvrđeno u razdoblju")
    expect(box).to_contain_text("1. 4. 2025. – 30. 4. 2025. · Potvrđeno u razdoblju")
    box.locator("[data-rec-dodaj]").click()
    d.locator("[name=oznaka]").fill("R-1")
    d.locator("[type=submit]").click()
    expect(d.locator("[role=alert]")).to_contain_text("Oznaka već postoji")
    d.locator("[name=oznaka]").fill("R6")
    d.locator("[name=datum]").fill("31/02/2025")
    d.locator("[type=submit]").click()
    expect(d.locator("[role=alert]")).to_contain_text("valjan datum")
    d.locator("[name=casopis]").fill("GLASNIK PRIMJER")
    d.locator("[name=datum]").fill("2024-01-01")
    expect(d.locator("[name=razlicit]")).to_be_visible()
    d.locator("[type=submit]").click()
    expect(d).to_be_visible()
    d.locator("[data-rec-odustani]").click()
    row.locator("[data-a=ubroji-doprinos]").check()
    row.locator("[data-a=stanje-doprinosa]").select_option("dokumentirano")
    expect(p.locator(".dk-sazetak")).to_contain_text("Dokumentirano 1")
    p.click('nav [href="#pregled"]')
    p.locator('[href="#doprinosi-recenzije"]').first.click()
    expect(box.locator("[data-rec-dodaj]")).to_be_visible()
    box.locator("[data-rec-uredi]").last.click()
    d.locator("[name=datum]").fill("2022-01-11")
    d.locator("[name=potvrdi]").check()
    d.locator("[type=submit]").click()
    expect(box).to_contain_text("Do posljednjeg izbora")
    expect(p.locator(".dk-sazetak")).to_contain_text("Dokumentirano 0")
    p.reload()
    expect(box).to_contain_text("potvrđeni radovi 4")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    p.click('nav [href="#izvjesce"]')
    word = word_text(download(p, "izradi-izvjesce"))
    assert "potvrđeni radovi 4" in word and "Do posljednjeg izbora" in word
    arhiva_predmeta(p)
    archive = download(p, "preuzmi-arhivu")
    with ZipFile(BytesIO(archive)) as z:
        metadata = z.read("predmet.json")
        case = json.loads(metadata)["predmet"]
        rows = case["recenzije"]
        item = next(s for s in case["odbor"]["stavke"] if s["id"] == "15")
        src = case["doprinosi"][0]["dokazi"][0]
        assert item["dokazi"][0]["prilog"] == src["prilog"]
        assert item["dokazi"][0]["naziv"] == aliased["name"] and src["naziv"] == first["name"]
        assert len(rows) == 5 and len(rows[0]["izvori"]) == 2
        assert rows[3]["godina"] == 2024 and rows[3]["datum"] is None
        assert len([n for n in z.namelist() if n.startswith("prilozi/")]) == 2
    p.close()
    p = open_case()
    otvori_arhivu(p).set_input_files({"name": "predmet.zip", "mimeType": "application/zip", "buffer": archive})
    expect(p.locator('h1')).to_have_text("Moji podaci")
    p.evaluate("location.hash='#doprinosi-recenzije'")
    expect(p.locator("#doprinosi-recenzije")).to_contain_text("potvrđeni radovi 4")
    expect(p.locator("#doprinosi-recenzije .rec-red")).to_have_count(5)
    # Uklanjanje jedne veze ne smije izbrisati izvor uz drugi kriterij.
    p.evaluate("location.hash='#dopune-15'")
    p.locator('#ev-detalji [data-a="ukloni-prilog"]').click()
    expect(p.locator("#ev-detalji")).not_to_contain_text(aliased["name"])
    p.evaluate("location.hash='#doprinosi-recenzije'")
    expect(p.locator("#doprinosi-recenzije")).to_contain_text("potvrđeni radovi 4")
    arhiva_predmeta(p)
    remaining = download(p, "preuzmi-arhivu")
    with ZipFile(BytesIO(remaining)) as z:
        assert any(z.read(n) == first["buffer"] for n in z.namelist() if n.startswith("prilozi/"))
    p.click('nav [href="#pocetak"]')
    p.locator('[data-a=kriteriji-puta][value="prijelazni"]').check()
    p.click('[data-a=primijeni-odgovore]')
    p.locator("#cb-panel").wait_for()
    p.click('nav [href="#doprinosi"]')
    expect(p.locator('[data-kod="B6"] #doprinosi-recenzije')).to_contain_text("potvrđeni radovi 4")
    expect(p.locator('[data-kod="B7"] #doprinosi-recenzije')).to_have_count(0)
    p.close()
    p = open_case()
    otvori_arhivu(p).set_input_files({"name": "predmet.json", "mimeType": "application/json", "buffer": metadata})
    expect(p.locator("h1")).to_have_text("Moji podaci")
    p.evaluate("location.hash='#doprinosi-recenzije'")
    expect(p.locator("#doprinosi-recenzije")).to_contain_text("potvrđeni radovi 0")
    expect(p.locator("#doprinosi-recenzije")).to_contain_text("Nedostaje izvor potvrde")
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        for width in (1280, 390):
            run(browser, width)
        browser.close()
        print("Preglednik · recenzije, ispravak datuma, Word, ZIP i povrat · prošlo")
