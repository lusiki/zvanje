"""Od zahtjeva u izvješću do odgovora u privatnoj kopiji. Samo izmišljene isprave."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import json
from playwright.sync_api import sync_playwright, expect
from isprave import upload, enter, download, word_text
from pocetak import zapocni, otvori_arhivu, arhiva_predmeta


def dodaj(p, action, text):
    p.locator('#dorade [data-dr="' + action + '"]:visible').last.click()
    expect(p.locator("#dr-unos")).to_be_visible()
    p.locator("#dr-unos textarea").fill(text)
    assert p.locator("#dr-unos").evaluate("el=>el.scrollWidth <= el.clientWidth")
    p.locator("#dr-unos button[type=submit]").click()
    expect(p.locator("#dr-unos")).to_have_count(0)
    expect(p.locator("#dr-poruka")).to_have_text("Zapis je spremljen.")


def provjera(browser, polje):
    errors = []

    def otvori(width):
        p = browser.new_page(viewport={"width": width, "height": 780}, accept_downloads=True)
        p.set_default_timeout(6000)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
        p.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
        return p

    p = otvori(1280)
    zapocni(p, polje=polje)
    enter(p, 'input[data-a="pristupnik"][data-k="ime"]', "Fiktivna Osoba")
    p.locator('nav [href="#izvjesce"]').click()
    upload(p, "potvrda.txt", "text/plain", "Pokusna potvrda o održanoj nastavi.".encode())
    before = json.loads(download(p, "preuzmi-kopiju"))["predmet"]
    p.locator('a[href="#izvjesce-dorade"]').click()
    expect(p.locator("#dr-cilj")).to_be_visible()
    key = p.locator('#dr-cilj option[value^="izvor:"]').get_attribute("value")
    p.locator("#dr-cilj").select_option(key)
    p.locator("#dr-veza button").click()
    expect(p.locator("#fi-izvadak")).to_have_value("Pokusna potvrda o održanoj nastavi.")
    p.locator("#fi-zatvori").click()
    p.locator('.dr-novi [data-dr="zahtjev"]').click()
    p.locator("#dr-unos textarea").fill("   ")
    p.locator("#dr-unos button[type=submit]").click()
    expect(p.locator("#dr-unos [role=alert]")).to_contain_text("Upišite")
    p.evaluate("""() => {
        window.originalSet = Storage.prototype.setItem
        Storage.prototype.setItem = () => { throw new DOMException('Puna pohrana','QuotaExceededError') }
    }""")
    p.locator("#dr-unos textarea").fill("Neuspjeli unos")
    p.locator("#dr-unos button[type=submit]").click()
    expect(p.locator("#dr-unos [role=alert]")).to_contain_text("nije spremljena")
    p.evaluate("() => {Storage.prototype.setItem = window.originalSet}")
    p.locator("#dr-unos textarea").fill("")
    p.locator("#dr-unos button[type=button]").click()
    expect(p.locator(".dr-stavka")).to_have_count(0)
    question = "Privatno za provjeru <img> Treba provjeriti datum."
    dodaj(p, "zahtjev", question)
    expect(p.locator(".dr-stavka img")).to_have_count(0)
    expect(p.locator("#dr-broj")).to_have_text("· 1")
    expect(p.locator(".dr-stavka")).to_contain_text("potvrda.txt")
    p.reload()
    p.get_by_role("link", name="Pregled", exact=True).click()
    p.locator('a[href="#izvjesce-dorade"]').click()
    expect(p.locator(".dr-stavka")).to_contain_text(question)
    archive = download(p, "paket-izvjesca")
    with ZipFile(BytesIO(archive)) as z:
        paper = word_text(z.read("Dokaz III izvjesce nacrt.docx"))
        assert "Privatno za provjeru" not in paper
        case = json.loads(z.read("predmet.json"))["predmet"]
        assert case["dorade"][0]["zapisi"][0]["tekst"] == question
        for field in ("postupak", "opci_uvjeti", "doprinosi", "radovi"):
            assert before.get(field) == case.get(field)
    p.close()

    m = otvori(340)
    otvori_arhivu(m).set_input_files({"name": "primjer.zip", "mimeType": "application/zip", "buffer": archive})
    expect(m.locator("#pocetak-poruka")).to_contain_text("Predmet je učitan")
    m.locator('nav [href="#izvjesce"]').click()
    m.locator('a[href="#izvjesce-dorade"]').click()
    expect(m.locator(".dr-stavka")).to_contain_text(question)
    m.locator(".dr-stavka [data-dr-izvor]").click()
    expect(m.locator("#fi-izvadak")).to_have_value("Pokusna potvrda o održanoj nastavi.")
    m.locator("#fi-zatvori").click()
    dodaj(m, "odgovor", "Privatni odgovor u arhivi")
    expect(m.locator(".dr-stanje")).to_have_text("Za provjeru povjerenstva")
    dodaj(m, "zahtjev", "Provjeriti i drugi navod.")
    dodaj(m, "odgovor", "Drugi je navod ispravljen.")
    dodaj(m, "prihvat", "Odgovor je prihvaćen.")
    expect(m.locator("#dr-broj")).to_be_empty()
    expect(m.locator("#dr-zatvorene li")).to_have_count(5)
    expect(m.locator(".dr-stanje")).to_have_text("Odgovor prihvaćen")
    assert m.evaluate("document.documentElement.scrollWidth <= innerWidth")
    report = word_text(download(m, "izradi-izvjesce"))
    assert "Privatni odgovor" not in report and "Privatno za provjeru" not in report
    dodaj(m, "zahtjev", "Ponovljeni zahtjev.")
    dodaj(m, "povuceno", "Zahtjev je pogrešno unesen.")
    m.reload()
    m.locator('a[href="#izvjesce-dorade"]').click()
    m.locator("#dr-zatvorene summary").click()
    expect(m.locator("#dr-zatvorene li")).to_have_count(7)
    arhiva_predmeta(m).set_input_files({"name": "starija.zip", "mimeType": "application/zip", "buffer": archive})
    expect(m.locator("#pv-usporedba")).to_contain_text("Dorade povjerenstva")
    expect(m.locator("#pv-usporedba")).to_contain_text("Otvorene dorade povjerenstva 0 → 1")
    expect(m.locator("#pv-usporedba")).not_to_contain_text(question)
    m.locator("#pv-odustani").click()
    m.locator('nav [href="#izvjesce"]').click()
    m.locator('a[href="#izvjesce-dorade"]').click()
    m.locator("#dr-zatvorene summary").click()
    expect(m.locator("#dr-zatvorene li")).to_have_count(7)
    assert not errors, errors
    m.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            for field in ("5|5.01", "5|5.02"):
                provjera(browser, field)
        finally:
            browser.close()
    print("Preglednik · odgovor na doradu, izvor, ZIP, Word i telefon · prošlo")
