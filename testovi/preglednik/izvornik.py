"""Vezanje odlomka uz izvornik, prijenos na telefon i provjera skena bez mreže."""
import json
import re
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni, otvori_arhivu
from isprave import upload, enter, download, word_text


def run(browser, url):
    errors = []

    def open_case(width):
        p = browser.new_page(viewport={"width": width, "height": 780}, accept_downloads=True)
        p.set_default_timeout(9000)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.context.on("request", lambda r: errors.append(r.url) if not r.url.startswith(
            ("file:", "blob:", "data:", url.rsplit("/", 1)[0] + "/")) else None)
        p.goto(url)
        return p

    doc = browser.new_page()
    quote = "Ana Primjer sudjeluje."
    doc.set_content(f'<p style="break-after:page">Raniji zapis. {quote}</p><p>Novi tim. {quote} Kraj potvrde.</p>')
    pdf = doc.pdf(format="A4")
    doc.set_content('<canvas width="1140" height="330"></canvas>')
    png = doc.evaluate("""() => {
        const c = document.querySelector("canvas"), ctx = c.getContext("2d");
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "black";
        ctx.font = "55px Arial, sans-serif";
        ctx.fillText("Potvrda o nastavi", 60, 90);
        ctx.fillText("Statistika 120 sati", 60, 175);
        return c.toDataURL();
    }""")
    doc.set_content(f'<p style="break-after:page">Uvod</p><img width="620" src="{png}">')
    scan = doc.pdf(format="A4")
    doc.close()

    page = open_case(1280)
    zapocni(page)
    enter(page, 'input[data-a="pristupnik"][data-k="ime"]', "Fiktivna Osoba")
    page.locator('nav [href="#izvjesce"]').click()
    upload(page, "potvrda.pdf", "application/pdf", pdf)
    page.locator("#radni-list [data-formulacija]:visible").click()
    expect(page.locator("#fi-izvadak")).to_have_value(re.compile("Raniji zapis"))
    page.locator("#fi-izvadak").fill("Nema takve rečenice.")
    page.locator("#fi-prikazi").click()
    expect(page.locator("#fp-stanje")).to_contain_text("nije pronađen")
    expect(page.locator("#fp-povezi")).to_be_hidden()
    page.locator("#fp-zatvori").click()
    page.locator("#fi-izvadak").fill("Uvod. " + quote + " Napomena.")
    page.locator("#fi-izvadak").evaluate("(el,n)=>el.setSelectionRange(6,6+n)", len(quote))
    page.locator("#fi-prikazi").click()
    expect(page.locator("#fp-stanje")).to_contain_text("ponavlja")
    expect(page.locator("#fp-povezi")).to_be_hidden()
    page.locator("#fp-nalazi").select_option("1")
    expect(page.locator("#fp-citat mark")).to_have_text(quote)
    expect(page.locator("#fp-citat")).to_contain_text("Novi tim.")
    expect(page.locator("#fp-stanje")).to_contain_text("str. 2")
    assert page.locator("#fp-slika canvas").evaluate("""c => {
      const pixels=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
      return pixels.some((v,i)=>i%4===0 && v>230 && pixels[i+1]>200 && pixels[i+2]<165);
    }""")
    page.locator("#fp-povezi").click()
    expect(page.locator("#fi-prikazi")).to_contain_text("str. 2")
    page.locator("#fi-izvadak").fill("Radna bilješka uz odlomak.")
    page.locator("#fi-formulacija").fill("Pregledan je zapis.")
    page.locator("#fi-tumacenje").fill("Sudjelovanje u timu treba razjasniti.")
    page.locator("#fi-uvrsti").check()
    page.locator("#fi-spremi").click()
    expect(page.locator("#fi")).to_have_count(0)
    page.locator('a[href="#izvjesce-dorade"]').click()
    page.locator("#dr-navodi > summary").click()
    expect(page.locator("#dr-navodi")).to_contain_text("Pregledan je zapis.")
    expect(page.locator("#dr-navodi")).not_to_contain_text("Radna bilješka")
    page.locator("#dr-navodi [data-dr-citat]").click()
    expect(page.locator("#fp-citat mark")).to_have_text(quote)
    page.locator("#fp-zatvori").click()
    page.locator("#dr-navodi [data-dr-uz]").click()
    expect(page.locator("#dr-unos")).to_contain_text("potvrda.pdf")
    page.locator("#dr-unos button[type=button]").click()
    package = download(page, "paket-izvjesca")
    with ZipFile(BytesIO(package)) as z:
        text = word_text(z.read("Dokaz III izvjesce nacrt.docx"))
        assert "potvrda.pdf · str. 2" in text and "Pregledan je zapis." in text
        assert all(t not in text for t in (quote, "Radna bilješka", "Novi tim."))
        assert quote in json.dumps(json.loads(z.read("predmet.json")), ensure_ascii=False)
    page.close()

    mobile = open_case(340)
    otvori_arhivu(mobile).set_input_files({"name": "primjer.zip", "mimeType": "application/zip", "buffer": package})
    expect(mobile.locator("#pocetak-poruka")).to_contain_text("Predmet je učitan")
    mobile.locator('nav [href="#izvjesce"]').click()
    mobile.locator("#fi-pregled > summary").click()
    mobile.locator("#fi-pregled [data-fi-izvor]").click()
    expect(mobile.locator("#fp-citat mark")).to_have_text(quote)
    expect(mobile.locator("#fp-stanje")).to_contain_text("str. 2")
    expect(mobile.locator("#fp-slika canvas")).to_be_visible()
    expect(mobile.locator("#fp-povezi")).to_be_hidden()
    mobile.locator("#fp-zum").click()
    assert mobile.locator("#fp-slika").evaluate("e=>e.scrollWidth>e.clientWidth")
    assert mobile.locator("#fi-pogled").evaluate("d=>d.scrollWidth<=d.clientWidth")
    mobile.locator("#fp-zatvori").click()
    mobile.evaluate("""() => {
        window.readOriginal=ZVANJE.datoteke.dohvati;
        ZVANJE.datoteke.dohvati=async id=>({...await readOriginal(id),podaci:new Uint8Array([0])});
    }""")
    mobile.locator("#fi-pregled [data-fi-izvor]").click()
    expect(mobile.locator("#fp-stanje")).to_contain_text("nedostaje ili se razlikuje")
    expect(mobile.locator("#fp-citat mark")).to_have_count(0)
    mobile.locator("#fp-zatvori").click()
    mobile.evaluate("() => {ZVANJE.datoteke.dohvati=readOriginal}")
    mobile.locator("#fi-pregled [data-formulacija]").click()
    expect(mobile.locator("#fi-izvadak")).to_have_value("Radna bilješka uz odlomak.")
    expect(mobile.locator("#fi-uvrsti")).to_be_checked()
    assert mobile.locator("#fi").evaluate("d=>d.scrollWidth<=d.clientWidth")
    mobile.locator("#fi-odvezi").click()
    expect(mobile.locator("#fi-uvrsti")).not_to_be_checked()
    mobile.locator("#fi-spremi").click()
    expect(mobile.locator("#fi-pregled [data-fi-izvor]")).to_be_hidden()
    assert "Pregledan je zapis." not in word_text(download(mobile, "izradi-izvjesce"))
    upload(mobile, "sken.pdf", "application/pdf", scan)
    mobile.locator('#radni-list [data-formulacija][title*="sken.pdf"]:visible').first.click()
    mobile.locator("#fi-ocr").click()
    expect(mobile.locator("#fi-puni textarea")).to_have_value(re.compile("120 sati"), timeout=30000)
    mobile.locator("#fi-izvadak").fill("120 sati")
    mobile.locator("#fi-prikazi").click()
    expect(mobile.locator("#fp-stanje")).to_contain_text("str. 2 · OCR")
    expect(mobile.locator("#fp-citat mark")).to_have_text("120 sati")
    expect(mobile.locator("#fp-slika canvas")).to_be_visible()
    mobile.locator("#fp-povezi").click()
    mobile.locator("#fi-spremi").click()
    mobile.reload()
    mobile.locator('nav [href="#izvjesce"]').click()
    mobile.locator("#fi-pregled > summary").click()
    mobile.locator("#fi-pregled [data-fi-izvor]:visible").click()
    expect(mobile.locator("#fp-stanje")).to_contain_text("str. 2 · OCR")
    expect(mobile.locator("#fp-citat mark")).to_have_text("120 sati")
    assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth")
    mobile.close()
    assert not errors, errors
    print("Preglednik · izvorni odlomak, ponovljeni navod, Word, ZIP, telefon i OCR · prošlo")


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
