"""Pregled za ispis i čitanje spremljenog PDF-a bez dodatnih knjižnica."""
from base64 import b64encode
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni


def run(browser):
    page = browser.new_page(viewport={"width": 390, "height": 810})
    requests = []
    page.on("request", lambda r: requests.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    page.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    zapocni(page)
    page.locator('[data-a="pristupnik"][data-k=ime]').fill("Iva Proba")
    page.locator('nav [href="#izvjesce"]').click()
    page.locator("#opseg-izvjesca").select_option("opsirno")
    page.locator('[data-a="ispis-izvjesca"]').click()
    expect(page.locator("#ispis")).to_be_visible()
    assert page.locator("#ispis-list table").count() > 5
    assert page.locator("#ispis-list h1").count() >= 4
    expect(page.locator("#ispis-list")).to_contain_text("RADNI LIST ZA DOPUNE")
    expect(page.locator("#ispis-list")).to_contain_text("Iva Proba")
    expect(page.locator("#ispis-list")).not_to_contain_text("Ana Primjer")
    page.evaluate("window.print = () => window.printed = true")
    page.locator("#ispis-pdf").click()
    assert page.evaluate("window.printed")
    page.locator("#ispis-zatvori").click()
    expect(page.locator("#ispis")).to_have_count(0)

    page.evaluate("""async() => {
      const p = JSON.parse(localStorage.getItem(ZVANJE.pohrana.kljuc(ZVANJE.predmet.id))).predmet;
      p.odbor = {zivotopis:"<img src=x> Tekst životopisa.", zakljucak:"Zadnja provjera zaključka."};
      document.getElementById("app").textContent = "PRIVATNO IZVAN ISPISA";
      await ZVANJE.ispis.open(await ZVANJE.odbor.rucno(p));
    }""")
    expect(page.locator("#ispis-list img")).to_have_count(0)
    pdf = page.pdf(prefer_css_page_size=True)
    assert pdf.startswith(b"%PDF-")
    text = page.evaluate("""data => ZVANJE.citanje.readPdf(new Blob([
      Uint8Array.from(atob(data), c => c.charCodeAt(0))
    ]), {maxPages:24})""", b64encode(pdf).decode())
    text = " ".join(text.split())
    assert "Tekst životopisa" in text and "Zadnja provjera zaključka" in text
    assert "PRILOZI I RADNI LIST ZA DOPUNE" in text
    assert "PRIVATNO IZVAN ISPISA" not in text and "Pregled za ispis" not in text
    assert not requests
    page.close()
    print("Preglednik · ispis izvješća i lokalni PDF · prošlo")


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser)
        finally:
            browser.close()
