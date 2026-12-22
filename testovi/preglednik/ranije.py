"""Uvoz ranijih vrednovanja iz DOCX-a, PDF-a i TXT-a. Samo izmišljeni podaci."""
from io import BytesIO
from pathlib import Path
import base64
import json
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from isprave import download

MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def table_docx():
    stream = BytesIO()
    table = [
        ["Oznaka", "Naslov rada", "Godina", "Autori", "Skupina", "Priznato"],
        ["S1", "Cijene goriva", "2020", "Ana Proba", "a1 Q3", "1,50"],
        ["S2", "Model prijevoza", "2021", "Ivan Primjer", "a2", "0,75"]
    ]

    def par(text):
        return "<w:p><w:r><w:t>" + text + "</w:t></w:r></w:p>"

    rows = "".join("<w:tr>" + "".join("<w:tc>" + par(cell) + "</w:tc>" for cell in row) + "</w:tr>" for row in table)
    with ZipFile(stream, "w") as archive:
        archive.writestr("word/document.xml", (
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            '<w:body>' + par("Datum izbora na radno mjesto: 15. 3. 2022.") +
            '<w:tbl>' + rows + '</w:tbl></w:body></w:document>'
        ))
    return stream.getvalue()


def run(browser, width):
    errors, unexpected = [], []
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.set_default_timeout(6000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: unexpected.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    page.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    page.locator('[data-a="novi-predmet"]').click()
    page.locator('.nav-veze a[href="#radovi"]').click()
    panel = page.locator("#ranije-izvjesce")

    def get(name):
        return panel.locator('[data-ri="' + name + '"]')

    def upload(name, mime, content):
        get("file").set_input_files({"name": name, "mimeType": mime, "buffer": content})
        expect(get("save")).to_be_visible(timeout=30000)

    panel.locator("summary").first.click()
    before = page.evaluate("JSON.stringify(localStorage)")
    upload("Odluka.docx", MIME, table_docx())
    expect(get("select")).to_have_count(2)
    expect(get("naslov").first).to_have_value("Cijene goriva")
    expect(get("autori").last).to_have_value("Ivan Primjer")
    expect(get("datum")).to_have_value("2022-03-15")
    expect(get("useDate")).not_to_be_checked()
    expect(get("transfer")).not_to_be_checked()
    expect(get("select").first).not_to_be_checked()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    get("save").click()
    expect(get("error")).to_contain_text("Označite")
    assert before == page.evaluate("JSON.stringify(localStorage)")
    get("dismiss").click()
    if width > 500:
        source = browser.new_page()
        source.set_content('<canvas width="1700" height="250"></canvas>')
        picture = source.evaluate("""() => {
            const canvas = document.querySelector("canvas"), ctx = canvas.getContext("2d");
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.font = "55px Arial, sans-serif";
            ctx.fillStyle = "black";
            ctx.fillText("Model trgovine a2 1,50 bodova", 55, 96);
            ctx.fillText("Model industrije a3 0,75 bodova", 55, 192);
            return canvas.toDataURL();
        }""")
        upload("Snimka.png", "image/png", base64.b64decode(picture.split(",")[1]))
        expect(get("select")).to_have_count(2)
        expect(get("select").first).not_to_be_checked()
        get("dismiss").click()
        page.evaluate("ZVANJE.ocr.close()")
        source.set_content('<p style="break-after:page">Uvod</p>' * 25 +
                           '<table cellpadding="8"><tr><td>Oznaka</td><td>Rad i godina</td><td>Kategorija</td><td>Bodovi</td></tr>'
                           '<tr><td>R1</td><td>Primjer trgovine, 2021</td><td>a1 Q2</td><td>1,25</td></tr></table>')
        upload("Izvješće.pdf", "application/pdf", source.pdf(format="A4"))
        source.close()
        expect(get("naslov")).to_have_value("Primjer trgovine")
        expect(get("bodovi")).to_have_value("1,25")
        get("dismiss").click()
    upload("Odluka.docx", MIME, table_docx())
    get("select").first.check()
    get("select").last.check()
    get("bodovi").last.fill("1,00")
    get("naslov").last.fill("Model prijevoza u Hrvatskoj")
    get("transfer").check()
    get("save").click()
    expect(get("error")).to_contain_text("datum")
    assert before == page.evaluate("JSON.stringify(localStorage)")
    get("useDate").check()
    get("save").click()
    expect(get("status")).to_contain_text("Spremljeno")
    page.reload()
    panel.locator("summary").first.click()
    txt = "Rad „Cijene goriva“ vrednovan je u skupini a1 s 1,50 bodova."
    upload("Isti rad.txt", "text/plain", txt.encode("utf-8"))
    expect(get("transfer")).to_have_count(0)
    get("select").check()
    get("save").click()
    expect(get("error")).to_contain_text("već je")
    get("dismiss").click()
    page.locator('.nav-veze a[href="#izvjesce"]').click()
    case = json.loads(download(page, "preuzmi-kopiju"))["predmet"]
    assert case["postupak"]["datum_posljednjeg_izbora"] == "2022-03-15"
    assert len(case["raniji_radovi"]) == 2 and not case["radovi"]
    assert case["raniji_radovi"][1]["naslov"] == "Model prijevoza u Hrvatskoj"
    assert case["raniji_radovi"][1]["iz_izvjesca"]["navod"].endswith("a2 0,75")
    assert [case["raniji_bodovi"][k] for k in ["a1", "a2", "a3", "stanje"]] == [1.50, 1, 0, "za_potvrdu"]
    assert not errors, errors
    assert not unexpected, unexpected
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser, 1280)
            run(browser, 390)
            print("Preglednik · ranija vrednovanja, datum, prijenos i provjera nakon ponovnog otvaranja · prošlo")
        finally:
            browser.close()
