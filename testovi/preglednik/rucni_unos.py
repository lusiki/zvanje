"""Doprinosi i nastava prije odabira polja i u polju bez automatskog bodovanja."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from isprave import download, enter, word_text
from pocetak import arhiva_predmeta, zapocni


def run(browser, width, polje):
    p = browser.new_page(viewport={"width": width, "height": 840}, accept_downloads=True)
    p.set_default_timeout(6000)
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    p.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    loc = p.locator

    def nav(screen):
        loc(f'nav [href="#{screen}"]').click()
        expect(loc(f'nav [href="#{screen}"]')).to_have_attribute("aria-current", "page")
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")

    if polje:
        zapocni(p, polje=polje)
    else:
        loc('[data-a="novi-predmet"]').click()
    enter(p, '#pocetak-podaci [data-k="ime"]', "Nika Proba")
    values = {"doprinosi": "Urednica zbornika u 2025.", "nastava": "Seminar iz metodologije.",
              "ankete": "Odaziv na anketu 45 %.", "doktorat": "Tema rada o obrazovanju."}
    nav("doprinosi")
    enter(p, '[data-odbor="doprinosi"]', values["doprinosi"])
    nav("opci")
    for key in ["nastava", "ankete", "doktorat"]:
        loc("#opci-odabir").select_option("anketa" if key == "ankete" else key)
        expect(loc("#rl-unos [data-opci-odjeljak]:visible")).to_have_count(1)
        enter(p, f'[data-odbor="{key}"]', values[key])
    loc("#opci-odabir").select_option("nastava")
    loc('[data-uvjet="nastava"] [data-a="ucitaj-prilog"]').set_input_files(
        {"name": "nastava.txt", "mimeType": "text/plain", "buffer": b"Potvrda za provjeru"})
    expect(loc(".veza-prilog")).to_have_text("nastava.txt")
    p.reload()
    expect(loc('[data-odbor="nastava"]')).to_have_value(values["nastava"])
    expect(loc(".veza-prilog")).to_have_text("nastava.txt")
    nav("izvjesce")
    for key, text in values.items():
        expect(loc(f'[data-odbor="{key}"]')).to_have_value(text)
    backup = json.loads(download(p, "preuzmi-kopiju"))
    case = backup["predmet"]
    assert case["postupak"]["odabrani_put"] is None
    assert case["postupak"]["polje_sifra"] == ("5.02" if polje else "")
    assert case["opci_uvjeti"]["nastava"]["stanje"] == "otvoreno"
    assert not case["doprinosi"]
    report = word_text(download(p, "izradi-izvjesce"))
    assert "Radni zbroj" not in report and all(text in report for text in values.values())
    # Uvezene retke ispravite bez ponovnog unosa i bez gubitka već spremljene isprave.
    case["opci_uvjeti"]["nastava"]["redovi"] = [{"kolegij": "Metodologija", "radni_sati": 10}]
    case["mentorstva"] = [{"naslov": "Povijest škole", "uloga": "mentor"}]
    arhiva_predmeta(p).set_input_files(
        {"name": "unos.json", "mimeType": "application/json", "buffer": json.dumps(backup).encode()})
    expect(loc("#pv-usporedba")).to_contain_text("Dostupno samo u ovom pregledniku · 1")
    loc("#pv-primijeni").click()
    expect(loc("#pocetak-poruka")).to_contain_text("Predmet je učitan")
    nav("opci")
    expect(loc('[data-rucno="mentorstva"]')).to_have_count(0)
    loc('[data-rucno="nastava"] summary').click()
    enter(p, '[data-kljuc="radni_sati"]', "12,5")
    expect(loc(".veza-prilog")).to_have_text("nastava.txt")
    nav("doprinosi")
    expect(loc('[data-rucno="nastava"]')).to_have_count(0)
    loc('[data-rucno="mentorstva"] summary').click()
    enter(p, '[data-kljuc="naslov"]', "Povijest knjižnice")
    p.reload()
    nav("izvjesce")
    corrected = word_text(download(p, "izradi-izvjesce"))
    assert "12,5" in corrected and "Povijest knjižnice" in corrected
    if polje:
        nav("pocetak")
        loc('[data-a="odgovor"][data-k="polje"]').select_option("5.01")
        enter(p, "#izbor-odgovor", "25/10/2023")
        loc('[data-a="primijeni-odgovore"]').click()
        nav("doprinosi")
        expect(loc('[data-odbor="doprinosi"]')).to_have_value(values["doprinosi"])
        nav("opci")
        for key in ["nastava", "ankete", "doktorat"]:
            expect(loc(f'[data-odbor="{key}"]')).to_have_value(values[key])
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser, 360, None)
            run(browser, 1280, "5|5.02")
            print("Preglednik · ručni unos doprinosa i nastave, privitak i prijenos u Word · prošlo")
        finally:
            browser.close()
