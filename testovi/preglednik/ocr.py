"""Stvarno prepoznavanje slike i miješanog PDF-a bez vanjskih zahtjeva."""
import base64
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from isprave import upload


def run(browser, url):
    errors, unexpected = [], []
    image = browser.new_page()
    image.set_content('<canvas width="1140" height="330"></canvas>')
    png = image.evaluate("""() => {
        const c = document.querySelector("canvas"), ctx = c.getContext("2d");
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "black";
        ctx.font = "55px Arial, sans-serif";
        ctx.fillText("Potvrda o nastavi", 60, 90);
        ctx.fillText("Statistika  120 sati", 60, 175);
        ctx.fillText("Teaching hours", 60, 260);
        return c.toDataURL("image/png");
    }""")
    image.set_content('<p style="break-after:page">Prva stranica ima izvorni tekst.</p>'
                      f'<img width="620" src="{png}">')
    pdf = image.pdf(format="A4")
    image.close()

    p = browser.new_page()
    p.set_default_timeout(10000)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.context.on("request", lambda r: unexpected.append(r.url) if not r.url.startswith(
        ("file:", "blob:", "data:", url.rsplit("/", 1)[0] + "/")) else None)
    p.goto(url)
    p.locator('[data-a="novi-predmet"]').click()
    p.locator('nav [href="#izvjesce"]').click()
    upload(p, "slika.png", "image/png", base64.b64decode(png.split(",")[1]))
    p.locator('#radni-list button[data-ocr="da"]').click()
    transcript = p.locator("#rl-prijepis textarea")
    expect(transcript).to_have_value(re.compile(
        r"Potvrda o nastavi\s+Statistika\s+120 sati\s+Teaching hours", re.I), timeout=30000)
    expect(p.locator("#rl-biljeska")).to_have_value("")
    p.locator("#rl-zatvori").click()
    p.evaluate("ZVANJE.ocr.close()")
    upload(p, "dvije-stranice.pdf", "application/pdf", pdf)
    p.locator('#radni-list button[data-ocr="da"]').filter(has_text="skenove").click()
    expect(transcript).to_have_value(re.compile(
        r"Prva stranica ima izvorni tekst.*Potvrda o nastavi\s+Statistika\s+120 sati", re.S | re.I),
        timeout=30000)
    assert transcript.input_value().count("Potvrda o nastavi") == 1
    assert p.evaluate(r'ZVANJE.citanje.needsOCR("tekst\u0004\u0006\u0007\u0012".repeat(50))')
    p.evaluate("ZVANJE.ocr.close()")
    p.close()
    assert not errors, errors
    assert not unexpected, unexpected
    print("Preglednik · OCR slike i PDF-a, očuvanje izvornog teksta, bez vanjskih zahtjeva · prošlo")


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
