"""Stvarno prepoznavanje slike i miješanog PDF-a bez vanjskih zahtjeva."""
import base64
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni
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
    image.set_content('<canvas width="1700" height="250"></canvas>')
    bibliography = image.evaluate("""() => {
        const c = document.querySelector("canvas"), ctx = c.getContext("2d");
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "black";
        ctx.font = "55px Arial, sans-serif";
        ctx.fillText("Model trgovine a2 1,50 bodova", 55, 96);
        return c.toDataURL();
    }""")
    picture = f'<img width="620" src="{bibliography}">'
    image.set_content(picture)
    scan = image.pdf(format="A4")
    native = '<p style="break-after:page">Model industrije a3 0,75 bodova</p>'
    # Prvi filtar pretvara blijeda slova u bijelu podlogu. Drugi pokušaj
    # treba sačuvati zbroj s isprave i prepoznati obje jedinice.
    image.set_content('<canvas width="1800" height="350"></canvas>')
    faint = image.evaluate("""() => {
        const c = document.querySelector("canvas"), ctx = c.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "#eee";
        ctx.font = "56px Arial";
        ctx.fillText("Akademska godina 2015./2016.",55,90);
        ctx.fillText("UKUPNO: 63 norma sati / 168 radnih sati",55,180);
        return c.toDataURL();
    }""")
    image.set_content('<p style="break-after:page">Potvrda o izvedenoj nastavi iz evidencije učilišta.</p>'
                      f'<img width="690" src="{faint}"><p style="break-before:page">&nbsp;</p>')
    hours = image.pdf(format="A4")
    image.set_content(native + '<p style="break-after:page">Uvod</p>' * 24 + picture)
    mixed = image.pdf(format="A4")
    image.set_content(native + '<p>Druga stranica izvješća ima zaglavlje s duljim tekstom na vrhu slike.</p>' + picture)
    overlay = image.pdf(format="A4")
    image.close()

    p = browser.new_page()
    p.set_default_timeout(10000)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.context.on("request", lambda r: unexpected.append(r.url) if not r.url.startswith(
        ("file:", "blob:", "data:", url.rsplit("/", 1)[0] + "/")) else None)
    p.goto(url)
    review = p.evaluate("""async data => {
        const progress=[];
        const file=new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:"application/pdf"});
        const tekst=await ZVANJE.ocr.read(file,"sati.pdf",{report:true,progress:t=>progress.push(t)});
        const rez=ZVANJE.opciAnaliza.analiziraj({tekst,kljuc:"nastava"});
        return {tekst,progress,polja:rez.polja};
    }""", base64.b64encode(hours).decode())
    assert review["tekst"].startswith("Potvrda o izvedenoj nastavi")
    assert review["tekst"].upper().count("UKUPNO") == 1
    assert review["polja"] == {"norma_sati": 63, "radni_sati": 168, "razdoblje": "2015./2016."}, review
    assert "OCR nije uspio · stranica 3" in review["progress"], review
    p.evaluate("ZVANJE.ocr.close()")
    zapocni(p)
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
    expect(p.locator("[data-tijek=dalje]")).to_contain_text("Nastavi pregled")
    p.locator('nav [href="#radovi"]').click()
    expect(p.locator("#rl-prijepis")).to_be_focused()
    expect(transcript).to_have_value(re.compile("Potvrda o nastavi", re.I))
    p.locator("#rl-zatvori").click()
    expect(p.locator("[data-tijek=natrag]")).to_be_visible()
    p.locator('nav [href="#radovi"]').click()
    p.set_viewport_size({"width": 390, "height": 850})
    p.locator("#radovi-ranije > summary").click()
    before = p.evaluate("JSON.stringify(localStorage)")

    def control(key):
        return p.locator(f'#ranije-izvjesce [data-ri="{key}"]')

    def report(buffer):
        control("file").set_input_files({"name": "odluka.pdf", "mimeType": "application/pdf", "buffer": buffer})
        expect(control("txt")).to_be_visible(timeout=30000)

    def download():
        with p.expect_download() as dl:
            control("txt").click()
        assert dl.value.suggested_filename.endswith(".txt")
        return Path(dl.value.path()).read_text(encoding="utf-8")

    report(scan)
    expect(control("skupina")).to_have_value("a2")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert "Model trgovine" in download()
    control("dismiss").click()
    report(mixed)
    expect(control("skupina")).to_have_count(2)
    text = download()
    assert text.count("Model trgovine") == 1 and text.startswith("Model industrije")
    control("dismiss").click()
    report(overlay)
    expect(control("skupina")).to_have_count(1)
    assert "stranica izvješća" in download()
    control("naslov").fill("Ispravljen naslov")
    p.once("dialog", lambda dialog: dialog.dismiss())
    control("scan").click()
    expect(control("naslov")).to_have_value("Ispravljen naslov")
    p.once("dialog", lambda dialog: dialog.accept())
    control("scan").click()
    expect(control("skupina")).to_have_count(2, timeout=30000)
    text = download()
    assert text.count("Model trgovine") == 1 and text.startswith("Model industrije")
    control("dismiss").click()
    control("file").set_input_files({"name": "prijepis.txt", "mimeType": "text/plain", "buffer": text.encode()})
    expect(control("skupina")).to_have_count(2)
    assert p.evaluate("""async () => {
        const txt = "č".repeat(310000) + " završetak";
        return (await ZVANJE.citanje.extract(new Blob([txt]),"tekst.txt",{report:true})) === txt;
    }""")
    assert before == p.evaluate("JSON.stringify(localStorage)")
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
