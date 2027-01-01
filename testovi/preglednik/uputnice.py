"""Stalna poveznica u vlastitom odlomku i uz izvor. Samo izmišljeni zapisi."""
import json
import re
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni, otvori_arhivu
from isprave import upload, enter, download, word_text


def run(browser, field):
    errors = []

    def open_case(width):
        page = browser.new_page(viewport={"width": width, "height": 780}, accept_downloads=True)
        page.set_default_timeout(7000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
        page.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
        return page

    def insert(p, selector):
        block = p.locator(".up-polje").filter(has=p.locator(selector))
        block.locator("[data-up-dodaj]").click()
        dialog = p.locator("#up-izbor")
        expect(dialog).to_be_visible()
        dialog.locator("input").fill("krivi naslov")
        expect(dialog.locator("[data-up-id]")).to_have_count(0)
        dialog.locator("input").fill("clanak")
        expect(dialog.locator("[data-up-id]")).to_contain_text("Članak")
        assert dialog.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        dialog.locator("[data-up-id]").click()
        expect(dialog).to_have_count(0)
        expect(block.locator(".up-pregled")).to_contain_text("N1")
        assert block.evaluate("el=>el.scrollWidth<=el.clientWidth+1")

    p = open_case(1250)
    zapocni(p, polje=field)
    enter(p, 'input[data-a="pristupnik"][data-k="ime"]', "Fiktivna Osoba")
    p.locator('nav [href="#radovi"]').click()
    p.locator('[data-a="dodaj-rad"]').click()
    enter(p, '#uredjivac [data-k="naslov"]', 'Članak o ponudi <zemljišta>')
    p.locator('nav [href="#izvjesce"]').click()
    p.get_by_role("link", name="Uredi tekst", exact=True).click()
    selector = 'textarea[data-odbor="zakljucak"]'
    p.locator(selector).fill("Zaključak prema radu .")
    p.locator(selector).press("ArrowLeft")
    insert(p, selector)
    expect(p.locator(selector)).to_have_value(re.compile(r"Zaključak prema radu \[\[rad:[\w-]+\]\]\."))
    p.locator(selector).blur()
    upload(p, "dokaz.txt", "text/plain", "Pokusna potvrda o publikaciji.".encode())
    p.locator("#radni-list [data-formulacija]:visible").click()
    expect(p.locator("#fi-izvadak")).to_have_value("Pokusna potvrda o publikaciji.")
    p.locator("#fi-formulacija").fill("U izvoru se navodi rad ")
    p.locator("#fi-tumacenje").fill("Provjereno u potvrdi.")
    p.locator("#fi-uvrsti").check()
    insert(p, "#fi-formulacija")
    expect(p.locator("#fi-uvrsti")).not_to_be_checked()
    p.locator("#fi-uvrsti").check()
    p.locator("#fi-spremi").click()
    expect(p.locator("#fi")).to_have_count(0)
    archive = download(p, "paket-izvjesca")
    with ZipFile(BytesIO(archive)) as z:
        paper = word_text(z.read("Dokaz III izvjesce nacrt.docx"))
        assert "[[rad:" not in paper
        assert "Zaključak prema radu N1" in " ".join(paper.split())
        assert "U izvoru se navodi rad N1" in " ".join(paper.split())
        case = json.loads(z.read("predmet.json"))["predmet"]
        assert "[[rad:" + case["radovi"][0]["uid"] + "]]" in case["odbor"]["zakljucak"]
    p.close()

    p = open_case(340)
    otvori_arhivu(p).set_input_files({"name": "primjer.zip", "mimeType": "application/zip", "buffer": archive})
    expect(p.locator("#pocetak-poruka")).to_contain_text("Predmet je učitan")
    p.locator('nav [href="#izvjesce"]').click()
    p.get_by_role("link", name="Uredi tekst", exact=True).click()
    expect(p.locator(".up-pregled").filter(has_text="Zaključak prema radu N1.")).to_be_visible()
    p.locator(selector).press("Control+End")
    p.locator(selector).press("ArrowLeft")
    p.locator(selector).press("ArrowLeft")
    insert(p, selector)
    assert p.locator(selector).input_value() == case["odbor"]["zakljucak"]
    p.locator('nav [href="#radovi"]').click()
    p.locator("[data-broj=N1] [data-a=izvan-vrednovanja]").click()
    p.locator('nav [href="#izvjesce"]').click()
    p.get_by_role("link", name="Uredi tekst", exact=True).click()
    expect(p.locator(".up-pregled").filter(has_text="Zaključak prema radu")).to_contain_text("izdvojen")
    expect(p.locator("#up-upozorenja")).to_contain_text("Zaključak")
    expect(p.locator("#up-upozorenja")).to_contain_text("dokaz.txt")
    paper = word_text(download(p, "izradi-izvjesce"))
    assert "[Provjeriti poveznicu na rad]" in paper and "[[rad:" not in paper
    assert "Članak o ponudi" not in paper
    enter(p, selector, "Zaključak bez oznake rada.")
    expect(p.locator("#up-upozorenja")).not_to_contain_text("Zaključak")
    expect(p.locator("#up-upozorenja")).to_contain_text("dokaz.txt")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    p.close()
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            for field in ("5|5.01", "5|5.02"):
                run(browser, field)
        finally:
            browser.close()
    print("Preglednik · umetanje i zamjena poveznice, isprava, Word, ZIP, telefon i izdvajanje · prošlo")
