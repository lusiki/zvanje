"""Izmišljene isprave i paket za povjerenstvo. Bez mrežnih izvora i vanjskih Python čitača PDF-a."""
from base64 import b64encode
from io import BytesIO
from pathlib import Path
import re
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright
from isprave import enter, upload, word_text
from pocetak import zapocni


def run(browser, url):
    source = browser.new_page()
    source.set_content("<p>Testni zahtjev ALFA</p><p style='break-before:page'>Nastavak zahtjeva BETA</p>")
    public_pdf = source.pdf()
    source.set_content("<p>Povjerljivi zapis DELTA</p>")
    private_pdf = source.pdf()
    source.close()

    errors = []
    page = browser.new_page(viewport={"width": 360, "height": 780}, accept_downloads=True)
    page.set_default_timeout(12000)
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("dialog", lambda dialog: dialog.accept())
    page.goto(url)
    zapocni(page, datum="15/03/2022")
    enter(page, 'input[data-a="pristupnik"][data-k="ime"]', "Ogledni Pristupnik")
    page.locator('nav a[href="#izvjesce"]').click()
    expect(page.locator("#opseg-izvjesca")).to_have_value("povjerenstvo")
    page.locator('main a[href="#izvjesce-isprave"]').first.click()
    page.locator("#rl-odabir").select_option("1")
    upload(page, "javni-zahtjev.pdf", "application/pdf", public_pdf)
    upload(page, "privatna-potvrda.pdf", "application/pdf", private_pdf)
    enter(page, "#rl-biljeska", "Interna bilješka GAMMA")

    panel = page.locator("#knjiga-pregled")
    panel.locator(":scope > summary").click()
    private = panel.locator("[data-knjiga-red]").filter(has_text="privatna-potvrda.pdf")
    private.locator('[data-knjiga-polje="privatno"]').check()
    expect(private.locator('[data-knjiga-polje="privatno"]')).to_be_checked()
    expect(panel.locator(":scope > summary")).to_contain_text("1 od 2")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    # Obični pregled nema unaprijed izmišljene brojeve stranica zasebnog sveska.
    page.locator('[data-a="pregled-word"]').click()
    preview = page.locator("#ispis-list")
    expect(preview).to_be_visible()
    for part in ("Ogledni Pristupnik", "A15 vrijedi samo za docenta", "javni-zahtjev.pdf"):
        expect(preview).to_contain_text(part)
    for part in ("RADNI LIST ZA DOPUNE", "privatna-potvrda.pdf", "GAMMA", "svezak str."):
        expect(preview).not_to_contain_text(part)
    page.locator("#ispis-zatvori").click()
    expect(page.locator("#ispis")).to_have_count(0)

    with page.expect_download(timeout=45000) as saving:
        page.locator('[data-a="predaja-zip"]').click()
    with ZipFile(BytesIO(Path(saving.value.path()).read_bytes())) as archive:
        assert set(archive.namelist()) == {"Izvjesce_povjerenstva.docx", "Knjiga_dokaza.pdf"}
        text = " ".join(word_text(archive.read("Izvjesce_povjerenstva.docx")).split())
        book = archive.read("Knjiga_dokaza.pdf")
    assert book.startswith(b"%PDF-")
    for group, count in (("A", 15), ("B", 13), ("C", 13)):
        for i in range(1, count + 1):
            assert re.search(r"\b" + group + str(i) + r"\b", text), (group, i)
    assert "javni-zahtjev.pdf" in text
    assert "RADNI LIST ZA DOPUNE" not in text
    match = re.search(r"svezak str\. (\d+)–(\d+)", text)
    assert match, "Nedostaje veza od obrazloženja do stranica u zasebnom svesku."
    start, end = map(int, match.groups())
    pages = page.evaluate("""async data => {
      const pdf = new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], {type:"application/pdf"});
      const out = [];
      await ZVANJE.citanje.readPdf(pdf, {maxPages:24, onPage:p => out.push(p.tekst)});
      return out;
    }""", b64encode(book).decode())
    assert 1 < start < end <= len(pages)
    assert "ALFA" in pages[start - 1] and "BETA" in pages[end - 1]
    assert "Knjiga dokaza" in " ".join(pages[0].split())
    for forbidden in ("GAMMA", "DELTA", "privatna-potvrda.pdf"):
        assert forbidden not in text and forbidden not in " ".join(pages)
    # Isključivanje iz primjerka za čitanje ne uklanja lokalni izvornik ni bilješku.
    expect(page.locator("#radni-list .veza-prilog")).to_have_count(2)
    expect(page.locator("#rl-biljeska")).to_have_value("Interna bilješka GAMMA")
    assert not errors, errors
    page.close()
    print("Preglednik · izvješće za povjerenstvo, privatnost i uparene stranice sveska · prošlo")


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

