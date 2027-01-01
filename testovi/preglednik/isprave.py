"""Izrada izvješća iz lokalnih isprava. Svi se podaci stvaraju u ovoj provjeri."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
from playwright.sync_api import sync_playwright, expect
from pocetak import arhiva_predmeta, otvori_arhivu, zapocni


def docx(text):
    stream = BytesIO()
    with ZipFile(stream, "w") as z:
        z.writestr("word/document.xml", (
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            '<w:body><w:p><w:r><w:t>' + text + '</w:t></w:r></w:p></w:body></w:document>'
        ))
    return stream.getvalue()


def word_text(data):
    with ZipFile(BytesIO(data)) as z:
        xml = ET.fromstring(z.read("word/document.xml"))
        return " ".join(xml.itertext())


def download(page, action):
    with page.expect_download(timeout=12000) as saving:
        page.locator(f'[data-a="{action}"]').click()
    return Path(saving.value.path()).read_bytes()


def enter(page, selector, text):
    item = page.locator(selector)
    item.fill(text)
    item.blur()


def upload(page, name, mime, content, duplicate=False):
    page.locator('#radni-list input[data-a="ucitaj-prilog"]').set_input_files(
        {"name": name, "mimeType": mime, "buffer": content})
    if duplicate:
        return
    expect(page.locator("#radni-list .veza-prilog").filter(has_text=name)).to_have_count(1)


def run(browser, url):
    errors, requests = [], []

    def open_case(width=1280):
        p = browser.new_page(viewport={"width": width, "height": 900}, accept_downloads=True)
        p.set_default_timeout(7000)
        p.on("pageerror", lambda ex: errors.append(ex.stack or str(ex)))
        p.on("request", lambda r: requests.append(r.url) if not r.url.startswith(
            ("file:", "data:", "blob:", url.split("index.html")[0])) else None)
        p.goto(url)
        expect(p.locator("h1")).to_have_text("Pratite svoje napredovanje")
        expect(p.locator("body")).not_to_contain_text("Ana Primjer")
        expect(p.locator('[data-a="brza"][data-k="polje"]')).to_have_value("")
        expect(p.locator('[data-a="brza"][data-k="sadasnje"]')).to_have_value("")
        return p

    # Guide navigation is optional and cannot create or change the case.
    for width in (320, 390, 768, 1280):
        guide = open_case(width)
        before = guide.evaluate("JSON.stringify(localStorage)")
        field = guide.locator('[data-a="brza"][data-k="polje"]')
        field.select_option("5|5.02")
        expect(guide.locator('[data-a="novi-predmet"]')).to_be_enabled()
        assert guide.evaluate("document.documentElement.scrollWidth <= innerWidth")
        guide.locator('a[href="#kako"]').first.press("Enter")
        expect(guide.locator(".vodic-koraci li")).to_have_count(7)
        expect(guide.locator("main")).not_to_contain_text("Pripremi odlomak uz AI")
        imports = guide.locator("details").filter(has_text="Kako prenijeti podatke s profila")
        imports.locator("summary").press("Space")
        for action in ("Učitaj izvješće", "Dodaj u Radove", "Provjeri rad", "Ubroji u zbroj", "Potvrdi i spremi rad"):
            expect(imports.get_by_text(action, exact=True)).to_be_visible()
        assert guide.evaluate("document.documentElement.scrollWidth <= innerWidth")
        guide.locator('a[href="#pocetak"]').first.click()
        expect(field).to_have_value("5|5.02")
        assert before == guide.evaluate("JSON.stringify(localStorage)")
        if width == 390:
            guide.locator('[data-a="novi-predmet"]').click()
            expect(guide.locator('select[data-a="odgovor"][data-k="polje"]')).to_have_value("5.02")
            expect(guide.locator('select[data-a="odgovor"][data-k="sadasnje"]')).to_have_value("")
        guide.close()

    for width in (390, 1280):
        case = open_case(width)
        zapocni(case)
        expect(case.locator("h1")).to_have_text("Moji podaci")
        name = case.locator('[data-a="pristupnik"][data-k="ime"]')
        institution = case.locator('[data-a="pristupnik"][data-k="ustanova"]')
        expect(case.locator("body")).not_to_contain_text("Ana Primjer")
        expect(name).to_have_value("")
        expect(institution).to_have_value("")
        expect(name).to_be_in_viewport()
        name.fill("Testni Predmet")
        institution.fill("Testna ustanova")
        # A normal pointer click after typing must survive the field's change event.
        case.locator('nav a[href="#izvjesce"]').click(delay=120)
        case.locator('main a[href="#izvjesce-isprave"]').click()
        expect(case.locator("#rl-odabir")).to_be_focused()
        expect(case.locator("#rl-odabir")).to_be_in_viewport()
        expect(case.locator("#izvoz-podaci")).to_be_hidden()
        # A fresh case should retain a backup without leaking previous selections.
        arhiva_predmeta(case)
        case.once("dialog", lambda dialog: dialog.accept())
        case.locator('[data-a="novi-predmet"]').click()
        expect(case.locator('select[data-a="odgovor"][data-k="podrucje"]')).to_have_value("")
        expect(case.locator('select[data-a="odgovor"][data-k="sadasnje"]')).to_have_value("")
        expect(name).to_have_value("")
        expect(institution).to_have_value("")
        case.close()

    blank = browser.new_page()
    blank.set_content("<p>KLASA: 30-42/11-55</p><p>URBROJ: 15-33-01</p>")
    pdf = blank.pdf()
    blank.close()
    page = open_case()
    zapocni(page)
    enter(page, 'input[data-a="pristupnik"][data-k="ime"]', "Testni Predmet")
    expect(page.locator("h1")).to_have_text("Testni Predmet")
    page.locator('.nav-veze a[href="#kako"]').click()
    expect(page.locator(".vodic-koraci")).to_be_visible()
    page.locator('main a[href="#pocetak-podaci"]').click()
    expect(page.locator('input[data-a="pristupnik"][data-k="ime"]')).to_be_focused()
    expect(page.locator("h1")).to_have_text("Testni Predmet")
    page.locator('.nav-veze a[href="#kako"]').click()
    page.locator('main a[href="#izvjesce-isprave"]').click()
    expect(page.locator("#radni-list")).to_be_in_viewport()
    upload(page, "zahtjev.pdf", "application/pdf", pdf)
    expect(page.locator("#rl-stanje")).to_have_value("za_potvrdu")
    page.locator("[data-citaj]:not([data-ocr])").click()
    expect(page.locator("#rl-oznake")).to_be_visible()
    page.locator("#rl-oznake").click()
    expect(page.locator('[data-odbor="klasaZahtjeva"]')).to_have_value("30-42/11-55")
    expect(page.locator('[data-odbor="urbrojZahtjeva"]')).to_have_value("15-33-01")
    enter(page, "[data-presjek]", "2024-06-05")
    expect(page.locator("[data-presjek]")).to_have_value("2024-06-05")
    enter(page, "#rl-biljeska", "Dostava potpisa u tijeku")
    page.locator("#rl-odabir").select_option("16")
    cv = docx("Kratki probni životopis")
    mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    upload(page, "opis.docx", mime, cv)
    upload(page, "kopija.docx", mime, cv, duplicate=True)
    expect(page.locator("#radni-list")).to_contain_text("već je priložena")
    expect(page.locator("#radni-list .veza-prilog")).to_have_count(1)
    page.get_by_role("button", name="Prijedlog za izvješće", exact=True).click()
    expect(page.locator("#fi-izvadak")).to_have_value("Kratki probni životopis")
    expect(page.locator("#fi-formulacija")).not_to_have_value("")
    expect(page.locator("#fi-tumacenje")).not_to_have_value("")
    expect(page.locator("#fi-uvrsti")).not_to_be_checked()
    page.locator("#fi-zatvori").click()
    expect(page.locator("#fi")).to_be_hidden()
    page.locator("[data-citaj]:not([data-ocr])").click()
    expect(page.locator("#rl-izvadak")).to_have_value("Kratki probni životopis")
    expect(page.locator('[data-odbor="zivotopis"]')).to_have_value("")
    page.locator("#rl-prihvati").click()
    expect(page.locator('[data-odbor="zivotopis"]')).to_have_value("Kratki probni životopis")
    for key, line in [("8", "Baza test;28;3"), ("11", "Test;2023;Kolegij test;15;30"),
                      ("12", "Test;2023;Anketa test;Vježbe;Studij;4,5;12")]:
        page.locator("#rl-odabir").select_option(key)
        page.locator("#radni-list summary").filter(has_text="tablica za izvješće").click()
        page.locator("#rl-redovi").fill(line)
        if key == "8":
            expect(page.locator("[data-tijek=dalje]")).to_contain_text("Do spremanja")
            page.locator("[data-tijek=dalje]").click()
            expect(page.locator("#rl-spremi-retke")).to_be_focused()
            expect(page.locator("#rl-redovi")).to_have_value(line)
            page.locator("#rl-odustani").click()
            expect(page.locator("#rl-redovi")).to_have_value("")
            expect(page.locator("[data-tijek=natrag]")).to_be_visible()
            page.locator("#rl-redovi").fill(line)
        page.locator("#rl-spremi-retke").click()
        expect(page.locator("#rl-stat")).to_contain_text("Redaka u nacrtu 1")
        expect(page.locator("[data-tijek=natrag]")).to_be_visible()
    expected = ["Baza test", "Kolegij test", "Anketa test", "Kratki probni životopis", "Testni Predmet", "zahtjev.pdf", "opis.docx",
                "30-42/11-55", "Dostava potpisa u tijeku", "15-33-01", "5. 6. 2024."]
    # Bilješke iz radnog lista provjeravamo u internoj inačici.
    page.locator("#opseg-izvjesca").select_option("opsirno")
    report = word_text(download(page, "izradi-izvjesce"))
    assert all(t in report for t in expected), [t for t in expected if t not in report]
    assert "Ana Primjer" not in report
    archive = download(page, "paket-izvjesca")
    with ZipFile(BytesIO(archive)) as z:
        assert len(z.namelist()) == 5
        assert report == word_text(z.read("Dokaz III izvjesce nacrt.docx"))
        assert {z.read(n) for n in z.namelist() if n.startswith("prilozi/")} == {pdf, cv}
        changed = BytesIO()
        with ZipFile(changed, "w") as bad:
            for n in z.namelist():
                bad.writestr(n, b"promijenjeno" if n.endswith(".pdf") else z.read(n))
    restore = open_case(390)
    restore_input = otvori_arhivu(restore)
    for data in [changed.getvalue(), archive]:
        restore_input.set_input_files(
            {"name": "arhiva.zip", "mimeType": "application/zip", "buffer": data})
        if data != archive:
            expect(restore.locator("#arhiva-poruka")).to_contain_text("ne odgovara zapisu")
            expect(restore.locator('nav a[href="#arhiva"]')).to_have_attribute("aria-current", "page")
            expect(restore.locator("body")).not_to_contain_text("Testni Predmet")
    expect(restore.locator("#pocetak-poruka")).to_contain_text("Predmet je učitan")
    expect(restore.locator('nav a[href="#pocetak"]')).to_have_attribute("aria-current", "page")
    expect(restore.locator("h1")).to_have_text("Testni Predmet")
    restore.locator('nav [href="#izvjesce"]').click()
    expect(restore.locator("#rl-stanje")).to_have_value("za_potvrdu")
    assert restore.evaluate("document.documentElement.scrollWidth <= innerWidth")
    again = word_text(download(restore, "izradi-izvjesce"))
    assert all(t in again for t in expected)
    restore.locator("#rl-odabir").select_option("13")
    upload(restore, "ispis.txt", "text/plain", b"Ispis radova")
    enter(restore, "[data-presjek]", "2024-06-03")
    expect(restore.locator("#radni-list")).to_contain_text("ne potvrđuju taj dan")
    restore.locator("#rl-stanje").select_option("dokumentirano")
    expect(restore.locator("#rl-stanje")).to_have_value("za_potvrdu")
    restore.locator('nav [href="#radovi"]').click()
    restore.locator('[data-a="dodaj-rad"]').click()
    restore.locator('#uredjivac input[data-a="ucitaj-prilog"]').set_input_files({
        "name": "rad.txt", "mimeType": "text/plain",
        "buffer": b"DOI: 10.0000/proba Abstract: Rezultat testa. Keywords: test"})
    restore.locator("[data-citaj-rad]").click()
    expect(restore.locator("#rl-doi")).to_have_value("10.0000/proba")
    expect(restore.locator("[data-tijek=dalje]")).to_contain_text("Nastavi pregled")
    restore.locator("[data-tijek=dalje]").click()
    expect(restore.locator("#rl-rad")).to_be_focused()
    restore.locator("#rl-postavi-doi").click()
    restore.locator("#rl-sazetak").click()
    expect(restore.locator("[data-tijek=dalje]")).to_contain_text("Nastavi na doprinose")
    expect(restore.locator('#uredjivac input[data-k="doi"]')).to_have_value("10.0000/proba")
    expect(restore.locator('#uredjivac textarea[data-k="sazetak"]')).to_have_value("Rezultat testa.")
    assert restore.evaluate("document.documentElement.scrollWidth <= innerWidth")
    manual = open_case(390)
    zapocni(manual, polje="5|5.02")
    manual.locator('nav [href="#kako"]').click()
    expect(manual.locator("main")).to_contain_text("Za vaše polje nema automatskog izračuna")
    manual.locator('nav [href="#izvjesce"]').click()
    expect(manual.locator("h1")).to_have_text("Nacrt bez bodovanja")
    enter(manual, '[data-odbor="radovi"]', "Primjer objavljenog rada")
    upload(manual, "izjava.txt", "text/plain", "Ručni opis".encode())
    manual.locator("[data-citaj]:not([data-ocr])").click()
    expect(manual.locator("#rl-izvadak")).to_have_value("Ručni opis")
    manual.locator("#rl-cilj").select_option("doprinosi")
    manual.locator("#rl-prihvati").click()
    text = word_text(download(manual, "izradi-izvjesce"))
    assert all(t in text for t in ["Ručni nacrt", "Primjer objavljenog rada", "Ručni opis", "izjava.txt"])
    assert "Testni Predmet" not in text and "Ana Primjer" not in text
    assert manual.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    assert not requests, requests
    print("Preglednik · PDF, DOCX, TXT, Word, ZIP, kontrolni zbroj, ručni nacrt i privatnost · prošlo")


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
