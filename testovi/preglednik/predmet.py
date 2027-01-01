"""Radni odnos, provjera inačica, otvorene stavke i Word na izmišljenom predmetu."""
from pathlib import Path
from hashlib import sha256
from io import BytesIO
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from isprave import download, enter, word_text
from pocetak import zapocni, otvori_arhivu, arhiva_predmeta


def run(browser, width):
    url = (Path(__file__).resolve().parents[2] / "index.html").as_uri()
    ctx = browser.new_context(viewport={"width": width, "height": 835}, offline=True)
    p = ctx.new_page()
    p.set_default_timeout(6500)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    p.goto(url)
    zapocni(p, datum="01/02/2023")
    q = p.locator
    nav = lambda name: q('.nav-veze [href="#' + name + '"]').click()
    fits = lambda: p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    nav("dopune")
    q('[data-stavka="4"]').click()
    f = q('#ev-detalji input[data-a="ucitaj-prilog"]')
    def upload(tekst):
        f.set_input_files({"name": "Dodatak.txt", "mimeType": "text/plain", "buffer": tekst.encode()})
    upload("Raspored rada za prvu godinu")
    expect(q("#ev-detalji .veza-prilog")).to_have_count(1)
    q("#ev-stanje").select_option("spremno")
    expect(q('[data-otvoreno="4"]')).to_have_count(0)
    upload("Izmjena rasporeda u drugoj godini")
    expect(q(".ev-usporedba .veza-prilog")).to_have_count(2)
    expect(q('[data-otvoreno="4"]')).to_contain_text("različit sadržaj")
    assert fits()
    q("#ev-stanje").select_option("spremno")
    expect(q(".ev-usporedba")).to_have_count(0)
    q('#ev-detalji a[href="#pocetak-zaposlenje"]').click()
    expect(q('[data-zr="pocetakRada"]')).to_be_visible()
    enter(p, '[data-zr="pocetakRada"]', "1. 2. 2023.")
    enter(p, '[data-zr="rok"]', "2034-08-15")
    enter(p, '#pocetak-zaposlenje > div > label [data-zr="izvor"]', "Članak 7")
    for i, unit in enumerate(["Odjel Primjer", "Odjel Uzorak"]):
        q('[data-zr-akcija="dodaj"]').click()
        row = q(".zr-red").nth(i)
        for k, v in (("jedinica", unit), ("od", "2024-01-01"), ("udio", "60")):
            field = row.locator('[data-zr="' + k + '"]')
            field.fill(v)
            field.blur()
        row.locator("select").select_option(index=i+1)
    expect(q("#zr-stanje")).to_contain_text("120 %")
    expect(q('[data-zr-akcija="udio"]')).to_have_count(0)
    assert fits()
    nav("pregled")
    q("#ev-otvoreno summary").click()
    expect(q('[data-otvoreno="4"]')).to_contain_text("120 %")
    expect(q('#pregled-rokovi time[datetime="2034-08-15"]')).to_have_count(1)
    assert fits()
    q('[data-otvoreno="4"] a[href="#pocetak-zaposlenje"]').click()
    enter(p, '.zr-red:last-child [data-zr="udio"]', "20")
    expect(q("#zr-stanje")).to_contain_text("80 %")
    p.once("dialog", lambda d: d.dismiss())
    q('[data-zr-akcija="udio"]').click()
    expect(q(".zr-sazetak b").first).to_have_text("100 %")
    p.once("dialog", lambda d: d.accept())
    q('[data-zr-akcija="udio"]').click()
    expect(q(".zr-sazetak b").first).to_have_text("80 %")
    p.reload()
    expect(q(".zr-red")).to_have_count(2)
    expect(q(".zr-sazetak b").first).to_have_text("80 %")
    entries = []
    for area in ("dopune", "pregled", "izvjesce"):
        nav(area)
        expect(q("#ev-otvoreno")).to_have_count(1)
        entries.append(q("#ev-otvoreno li").all_text_contents())
        expect(q('[data-otvoreno="4"]')).to_have_count(0)
    assert entries[0] and entries[0] == entries[1] == entries[2]
    q("#ev-otvoreno summary").click()
    q('#ev-otvoreno [data-sk-uvjet="croris"]').click()
    expect(q('[data-uvjet="croris"]')).to_be_focused()
    nav("izvjesce")
    q("#rl-odabir").select_option("4")
    expect(q('[data-odbor="pocetakRada"]')).to_have_value("1. 2. 2023.")
    enter(p, '[data-odbor="pocetakRada"]', "1. 2. 2025.")
    expect(q('[data-otvoreno="4"]')).to_contain_text("prije zaposlenja")
    enter(p, '[data-odbor="pocetakRada"]', "2. 2. 2023.")
    expect(q('[data-otvoreno="4"]')).to_have_count(0)
    # Privatni popis otvorenih stavki pripada radnom listu.
    q("#opseg-izvjesca").select_option("opsirno")
    for action in ("izradi-izvjesce", "kratki-nacrt"):
        text = word_text(download(p, action))
        for fact in ("2. 2. 2023.", "15. 8. 2034.", "Odjel Uzorak", "20 %", "Članak 7", "Dodatak.txt",
                     "Otvorene stavke · " + str(len(entries[0]))):
            assert fact in text, (action, fact)
    arhiva_predmeta(p)
    q("#pv-primici summary").click()
    expect(q("#pv-primici li")).to_have_count(2)
    assert fits()
    archive = download(p, "preuzmi-arhivu")
    with ZipFile(BytesIO(archive)) as z:
        log = z.read("PROCITAJ.txt").decode("utf-8")
        for path in (n for n in z.namelist() if n.startswith("prilozi/")):
            fingerprint = sha256(z.read(path)).hexdigest()
            expect(q("#pv-primici")).to_contain_text(fingerprint)
            assert fingerprint in log
    other = browser.new_page(viewport={"width": width, "height": 835}, offline=True)
    other.goto(url)
    otvori_arhivu(other).set_input_files({"name":"z.zip", "mimeType":"application/zip", "buffer":archive})
    expect(other.locator(".zr-red")).to_have_count(2)
    expect(other.locator('[data-zr="pocetakRada"]')).to_have_value("2. 2. 2023.")
    other.locator('.nav-veze [href="#pregled"]').click()
    expect(other.locator("#ev-otvoreno li")).to_have_count(len(entries[0]))
    assert not errors, errors
    other.close()
    ctx.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        for width in (1280, 360):
            run(browser, width)
        browser.close()
        print("Preglednik · zaposlenje, različite isprave, otvorene stavke, oba Word nacrta i povrat · prošlo")
