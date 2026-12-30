"""Uvoz ranijih vrednovanja iz DOCX-a, PDF-a i TXT-a. Samo izmišljeni podaci."""
from io import BytesIO
from pathlib import Path
import base64
import json
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni
from isprave import download

MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def otvori_ranije(page):
    if not page.locator("#radovi-ranije").evaluate("el=>el.open"):
        page.locator("#radovi-ranije > summary").click()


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
    zapocni(page)
    page.locator('.nav-veze a[href="#radovi"]').click()
    panel = page.locator("#ranije-izvjesce")

    def get(name):
        return panel.locator('[data-ri="' + name + '"]')

    def upload(name, mime, content):
        otvori_ranije(page)
        get("file").set_input_files({"name": name, "mimeType": mime, "buffer": content})
        expect(get("save")).to_be_visible(timeout=30000)

    expect(panel.locator("label.ucitaj")).to_be_hidden()
    otvori_ranije(page)
    expect(panel.locator("label.ucitaj")).to_be_visible()
    expect(panel.locator("label.ucitaj")).to_contain_text("Učitaj izvješće")
    before = page.evaluate("JSON.stringify(localStorage)")
    upload("Odluka.docx", MIME, table_docx())
    expect(get("select")).to_have_count(2)
    expect(get("naslov").first).to_have_value("Cijene goriva")
    expect(get("autori").last).to_have_value("Ivan Primjer")
    expect(get("datum")).to_have_value("15. 3. 2022.")
    expect(get("useDate")).not_to_be_checked()
    expect(get("transfer")).not_to_be_checked()
    expect(get("attachment")).not_to_be_checked()
    expect(panel.locator(".ri-attachment")).to_contain_text("Odluka.docx")
    expect(panel.locator("#ri-attachment-info")).to_contain_text("ZIP arhivu predmeta")
    expect(get("select").first).not_to_be_checked()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    get("save").click()
    expect(get("error")).to_contain_text("Označite")
    assert before == page.evaluate("JSON.stringify(localStorage)")
    get("dismiss").click()
    grouped = ('a) Znanstveni radovi a1\n• Kovač, B. (2018): "Početak turističke sezone". List.\n'
               'b) Znanstveni radovi a2\n• Horvat, M. (2019): "Prognoza rasta potrošnje". Zbornik.')
    upload("Popis.txt", "text/plain", grouped.encode())
    expect(get("counts")).to_contain_text("a1 (1), a2 (1)")
    expect(get("all")).to_be_visible()
    expect(get("selected")).to_have_text("Označeno 0 od 2")
    expect(get("review")).to_be_disabled()
    get("all").click()
    expect(get("selected")).to_have_text("Označeno 2 od 2")
    get("review").click()
    expect(get("summary")).to_be_focused()
    expect(get("summary")).to_be_in_viewport()
    expect(get("save")).to_have_text("Spremi popis")
    get("back").click()
    expect(get("overview")).to_be_focused()
    expect(get("overview")).to_be_in_viewport()
    expect(get("select").last).to_be_checked()
    expect(get("transfer")).to_be_hidden()
    expect(get("noTransfer")).to_be_visible()
    get("skupina").first.select_option("a2")
    expect(get("summary")).to_contain_text("a2 (2)")
    get("skupina").last.select_option("")
    get("review").click()
    get("save").click()
    expect(get("issue").last).to_contain_text("skupinu")
    expect(get("skupina").last).to_be_focused()
    get("skupina").last.select_option("a2")
    get("all").click()
    expect(get("select").first).not_to_be_checked()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    get("dismiss").click()
    assert before == page.evaluate("JSON.stringify(localStorage)")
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
    expect(get("save")).to_have_text("Spremi i prenesi bodove")
    get("save").click()
    expect(get("error")).to_contain_text("datum")
    assert before == page.evaluate("JSON.stringify(localStorage)")
    get("useDate").check()
    get("datum").fill("31/02/2022")
    get("save").click()
    expect(get("error")).to_contain_text("na primjer 15. 3. 2022.")
    get("datum").fill("15/03/2022")
    get("save").click()
    expect(get("status")).to_contain_text("Spremljeno")
    page.reload()
    txt = "Rad „Cijene goriva“ vrednovan je u skupini a1 s 1,50 bodova."
    upload("Isti rad.txt", "text/plain", txt.encode("utf-8"))
    expect(page.locator("[data-ri-lock]")).to_be_visible()
    assert page.locator("[data-rz]").evaluate("el=>el.inert")
    expect(get("transfer")).to_have_count(0)
    get("select").check()
    get("save").click()
    expect(get("error")).to_contain_text("već je")
    get("dismiss").click()
    expect(page.locator("[data-ri-lock]")).to_have_count(0)
    assert not page.locator("[data-rz]").evaluate("el=>el.inert")
    page.locator('.nav-veze a[href="#izvjesce"]').click()
    case = json.loads(download(page, "preuzmi-kopiju"))["predmet"]
    assert case["postupak"]["datum_posljednjeg_izbora"] == "2022-03-15"
    assert len(case["raniji_radovi"]) == 2 and not case["radovi"]
    assert case["raniji_radovi"][1]["naslov"] == "Model prijevoza u Hrvatskoj"
    assert case["raniji_radovi"][1]["iz_izvjesca"]["navod"].endswith("a2 0,75")
    assert [case["raniji_bodovi"][k] for k in ["a1", "a2", "a3", "stanje"]] == [1.50, 1, 0, "za_potvrdu"]
    # Izmišljeni CroRIS zapis, izvješće s prelomljenim naslovom bez iznosa.
    page.locator('.nav-veze a[href="#radovi"]').click()
    page.evaluate("""() => {ZVANJE.veze.crosbi=async data=>data.publikacija?
      {id:1234,naslov:"Model gradskog rasta",autori:"Primjer, Ivo",uloge:["autor"],godina:2021,
        vrsta:"Rad u časopisu",status:"Objavljeno",doi:"10.0000/grad"}:
      {id:123,ime:"Ivo Primjer",radovi:[{id:1234,godina:2021}]};}""")
    page.locator("#cb-profil").fill("123")
    page.locator("#cb-pokreni").click()
    page.locator("#cb-dodaj").click()
    expect(page.locator("#rad-uvoz-ishod")).to_contain_text("Dodano u Radove · 1")
    before = page.evaluate("JSON.stringify(localStorage)")
    upload("Dopuna.txt", "text/plain", "1. Model gradskog\nrasta\nSkupina: a2".encode())
    expect(get("pair")).to_contain_text("CroRIS")
    expect(get("naslov")).to_have_value("Model gradskog rasta")
    expect(get("skupina")).to_have_value("a2")
    expect(get("bodovi")).to_have_value("")
    expect(get("estimate")).to_contain_text("0,75")
    expect(get("select")).not_to_be_checked()
    get("select").check()
    get("bodovi").fill("-1")
    get("save").click()
    expect(get("error")).to_contain_text("priznate bodove")
    expect(get("bodovi")).to_be_focused()
    get("bodovi").fill("")
    get("save").click()
    expect(get("error")).to_contain_text("Potvrdite")
    assert before == page.evaluate("JSON.stringify(localStorage)")
    get("confirmMatch").check()
    get("select").uncheck()
    expect(get("confirmMatch")).to_be_hidden()
    get("select").check()
    expect(get("confirmMatch")).not_to_be_checked()
    expect(get("matchNames")).to_contain_text("Model gradskog rasta")
    get("confirmMatch").check()
    get("save").click()
    expect(get("status")).to_contain_text("Spremljeno")
    expect(get("status")).to_contain_text("izostavljeni su iz novog zbroja")
    expect(page.locator("#radovi-ranije .veza-prilog")).to_have_count(0)
    page.reload()
    expect(panel).to_contain_text("bodovi nisu navedeni")
    expect(page.locator(".rad-ranije")).to_contain_text("Prethodni izbor · a2")
    expect(page.locator('[data-kartica="prije"] span')).to_have_text("1")
    expect(page.locator('[data-a="samo-provjera"]')).to_have_count(0)
    expect(page.locator('[data-a="skupina-rada"]')).to_have_count(0)
    page.locator('.nav-veze a[href="#izvjesce"]').click()
    after = json.loads(download(page, "preuzmi-kopiju"))["predmet"]
    assert after["raniji_bodovi"] == case["raniji_bodovi"]
    assert after["raniji_radovi"][:2] == case["raniji_radovi"]
    assert after["raniji_radovi"][2]["bodovi"] is None
    assert after["raniji_radovi"][2]["skupina"] == "a2"
    assert after["radovi"][0]["ranije_bodovan"] and not after["radovi"][0]["ubrojen"]
    assert after["radovi"][0]["skupina"] is None
    page.locator('.nav-veze a[href="#radovi"]').click()
    initial = page.evaluate("JSON.stringify(localStorage)")
    otvori_ranije(page)
    expect(page.locator('[data-rz-gumb="prenesi"]')).to_have_count(0)
    get("score").click()
    dialog = page.locator("#rb-dialog")
    points = dialog.locator('[data-rb="points"]')
    expect(points).to_have_count(1)
    expect(points).to_have_value("0,75")
    expect(dialog.locator('[data-rb="transfer"]')).to_have_count(0)
    assert dialog.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    dialog.locator('[data-rb="skupina"]').select_option("a1")
    expect(points).to_have_value("1")
    expect(dialog.locator('[data-rb="rule"]')).to_contain_text("donja procjena")
    dialog.locator('[data-rb="kvartil"]').select_option("Q2")
    expect(points).to_have_value("2")
    points.fill("1,25")
    dialog.locator('[data-rb="reset"]').click()
    expect(points).to_have_value("2")
    dialog.locator('[data-rb="cancel"]').click()
    assert initial == page.evaluate("JSON.stringify(localStorage)")
    get("score").click()
    points.fill("0,5")
    dialog.locator('[type="submit"]').click()
    page.reload()
    expect(page.locator(".rad-ranije")).to_contain_text("procjena 0,50")
    page.locator('.nav-veze a[href="#izvjesce"]').click()
    saved = json.loads(download(page, "preuzmi-kopiju"))["predmet"]
    assert saved["raniji_bodovi"] == case["raniji_bodovi"]
    assert saved["raniji_radovi"][:2] == case["raniji_radovi"]
    assert saved["raniji_radovi"][2]["procjena_bodova"]["prilagodjeno"]
    assert saved["raniji_radovi"][2]["bodovi"] == 0.5
    assert saved["radovi"] == after["radovi"]
    assert not errors, errors
    assert not unexpected, unexpected
    page.close()


def dates(browser, width):
    """Datum izvješća, dvije odluke, odgođeni prijenos i izravni povratak do polja."""
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    loc = page.locator
    page.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    zapocni(page)
    loc('.nav-veze a[href="#radovi"]').click()
    otvori_ranije(page)
    report = ('Izvješće, 1. 3. 2022.\nDatum izbora na radno mjesto: 15. 3. 2022.\n'
              'a) Znanstveni radovi a1\n• Primjer, I. (2018): "Kretanje cijena". List.\n'
              '• Primjer, I. (2018): "Kretanje cijena". List.')
    loc('[data-ri="file"]').set_input_files({"name":"Primjer.txt","mimeType":"text/plain","buffer":report.encode()})
    expect(loc('[data-ri="datum"]')).to_have_value("15. 3. 2022.")
    loc('[data-ri="useDate"]').check()
    loc('[data-ri="all"]').click()
    expect(loc('[data-ri="select"]:checked')).to_have_count(1)
    loc('[data-ri="attachment"]').check()
    loc('[data-ri="save"]').click()
    # Pričekaj ponovni prikaz nakon pohrane priloga pa provjeri ishod i sljedeći korak.
    expect(loc('#radovi-ranije .veza-prilog')).to_have_text("Primjer.txt")
    expect(loc('[data-ri="status"]')).to_contain_text("Raniji zbroj nije promijenjen.")
    expect(loc('[data-ri="status"]')).to_contain_text("Priložena je datoteka „Primjer.txt“.")
    expect(loc('#raniji-iznosi > summary')).to_be_visible()
    expect(loc('[data-a="raniji"][data-k="a1"]')).to_be_hidden()
    loc("#raniji-iznosi > summary").click()
    expect(loc('[data-a="raniji"][data-k="a1"]')).to_be_visible()
    expect(loc('[data-a="raniji"][data-k="a1"]')).to_have_value("")
    loc("#raniji-iznosi > summary").click()
    expect(loc('#raniji-datumi > summary')).to_contain_text("15. 3. 2022.")
    expect(loc('#raniji-popis > summary')).to_contain_text("(1)")
    expect(loc('[data-rz-polje="granica"]')).to_be_hidden()
    expect(loc('[data-rz-gumb="dodaj"]')).to_be_hidden()
    expect(loc('[data-rz-gumb="spremi-datume"]')).to_be_hidden()
    expect(loc('[data-rz-gumb="prenesi"]')).to_have_count(0)
    expect(loc('[data-ri="status"] button')).to_have_text("Provjeri bodove")
    expect(loc('#ranije-izvjesce button:visible', has_text="Provjeri bodove")).to_have_count(1)
    loc('[data-ri="status"] button').click()
    expect(loc('[data-rb="transfer"]')).not_to_be_checked()
    loc('[data-rb="vrsta"]').select_option("clanak")
    expect(loc('#rb-dialog [type="submit"]')).to_have_text("Spremi djelomičan unos")
    loc('#rb-dialog [type="submit"]').click()
    page.reload()
    otvori_ranije(page)
    loc('[data-ri="score"]').click()
    expect(loc('[data-rb="vrsta"]')).to_have_value("clanak")
    loc('[data-rb="broj_autora"]').fill("1")
    expect(loc('[data-rb="rule"]')).to_contain_text("donja procjena")
    expect(loc('[data-rb="effect"]')).to_contain_text("Karijerni zbroj ostaje isti")
    expect(loc('#rb-dialog [type="submit"]')).to_have_text("Spremi procjenu")
    loc('[data-rb="transfer"]').check()
    expect(loc('#rb-dialog [type="submit"]')).to_have_text("Spremi i prenesi procjenu")
    loc('[data-rb="transfer"]').uncheck()
    loc('#rb-dialog [type="submit"]').click()
    loc('[data-ri="status"] button').click()
    gran = loc('[data-rz-polje="granica"]')
    expect(gran).to_be_focused()
    expect(gran).to_have_value("")
    expect(loc('[data-rz-gumb="prenesi"]')).to_have_count(0)
    scientific = loc('[data-rz-polje="zvanje"]')
    consent = loc('[data-rz-polje="potvrdjeno"]')
    calendar = loc('[data-rz-kalendar="zvanje"]')
    for field in (scientific, gran):
        expect(field).to_have_attribute("placeholder", "d. m. gggg.")
        field.fill("31/02/2019")
        field.blur()
        expect(field).to_have_attribute("aria-invalid", "true")
        loc('[data-rz-gumb="spremi-datume"]').click()
        expect(field).to_be_focused()
        field.fill("")
    scientific.fill("15/03/2022")
    scientific.blur()
    expect(loc('#rz-greska-zvanje')).to_contain_text("prije izbora")
    expect(loc('[data-rz-gumb="zvanje"]')).to_be_hidden()
    scientific.fill("10. 5. 2019.")
    expect(calendar).to_have_value("2019-05-10")
    loc('[data-rz-gumb="spremi-datume"]').click()
    expect(consent).to_be_focused()
    consent.check()
    calendar.fill("2019-05-11")
    expect(scientific).to_have_value("11. 5. 2019.")
    expect(consent).not_to_be_checked()
    scientific.fill("10/05/2019")
    consent.check()
    loc('[data-rz-gumb="spremi-datume"]').click()
    expect(loc('[data-rz-status]')).to_contain_text("spremljeni")
    page.reload()
    otvori_ranije(page)
    loc('#raniji-datumi > summary').click()
    expect(scientific).to_have_value("10. 5. 2019.")
    expect(calendar).to_have_value("2019-05-10")
    expect(gran).to_have_value("")
    a1 = loc('[data-a="raniji"][data-k="a1"]')
    expect(a1).to_have_value("")
    gran.fill("16032022")
    gran.blur()
    expect(loc('#rz-greska-granica')).to_contain_text("najkasnije")
    loc('[data-rz-kalendar="granica"]').fill("2019-05-10")
    expect(gran).to_have_value("10. 5. 2019.")
    loc('[data-rz-gumb="mjesto"]').click()
    expect(gran).to_have_value("15. 3. 2022.")
    expect(loc('[data-rz-kalendar="granica"]')).to_have_value("2022-03-15")
    loc('[data-rz-gumb="spremi-datume"]').click()
    expect(loc('[data-rz-status]')).to_contain_text("Usporedite odluke")
    expect(loc('[data-rz-gumb="prenesi"]')).to_have_count(0)
    loc('[data-rz-status] button').click()
    expect(gran).to_be_focused()
    expect(a1).to_have_value("")
    loc('[data-rz-gumb="zvanje"]').click()
    expect(gran).to_have_value("10. 5. 2019.")
    gran.fill("10052019")
    loc('[data-rz-gumb="spremi-datume"]').click()
    loc('[data-rz-status] button').click()
    transfer = loc('[data-rz-gumb="prenesi"]')
    expect(transfer).to_be_focused()
    loc('[data-rz-gumb="dodaj"]').click()
    expect(transfer).to_be_hidden()
    expect(loc('[data-rz-gumb="spremi-datume"]')).to_be_visible()
    expect(loc('#raniji-popis > summary')).to_contain_text("(2)")
    loc('[data-rz-redak="-1"] [data-rz-gumb="ukloni"]').click()
    expect(loc('[data-rz-gumb="spremi-datume"]')).to_be_hidden()
    expect(transfer).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    expect(a1).to_have_value("")
    transfer.click()
    expect(a1).to_have_value("1")
    expect(transfer).to_have_count(0)
    page.reload()
    expect(a1).to_have_value("1")
    expect(gran).to_have_value("10. 5. 2019.")
    expect(loc('[data-rz-redak]')).to_have_count(1)
    expect(loc('[data-rz]')).to_contain_text("radnu procjenu")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    # Ručni a1 osvježava zaslon. Nespremljeni unos datuma i rada ostaje u obrascu.
    otvori_ranije(page)
    expect(a1).to_be_visible()
    loc("#raniji-datumi > summary").click()
    scientific.fill("09/05/2019")
    consent.check()
    gran.fill("09/05/2019")
    loc("#raniji-popis > summary").click()
    loc('[data-rz-gumb="dodaj"]').click()
    title = loc('[data-rz-redak="-1"] [data-rz-polje="naslov"]')
    title.fill("Politika cijena")
    before = a1.element_handle()
    a1.fill("1.25")
    a1.blur()
    page.wait_for_function("el => !el.isConnected", arg=before)
    expect(loc('[data-rz-gumb="prenesi"]')).to_be_hidden()
    expect(loc('[data-rz-gumb="spremi-datume"]')).to_be_visible()
    expect(title).to_have_value("Politika cijena")
    expect(gran).to_have_value("09/05/2019")
    expect(consent).to_be_checked()
    expect(calendar).to_have_value("2019-05-09")
    expect(loc('[data-rz-gumb="zvanje"]')).to_contain_text("9. 5. 2019.")
    page.reload()
    expect(a1).to_have_value("1,25")
    expect(gran).to_have_value("10. 5. 2019.")
    expect(loc('[data-rz-redak]')).to_have_count(1)
    assert not errors, errors
    page.close()


def long_points(browser, width):
    """Procijenjena trećina boda ima mnogo decimala i ne smije zaustaviti spremanje popisa."""
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    loc = page.locator
    page.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    zapocni(page, datum="15. 3. 2022.")
    key = page.evaluate("""() => Object.keys(localStorage).find(k => {
      try { return Array.isArray(JSON.parse(localStorage[k]).predmet.raniji_radovi) } catch (e) { return false } })""")
    page.evaluate("""k => { const o = JSON.parse(localStorage[k]);
      o.predmet.raniji_radovi = [{oznaka:"R1", naslov:"Izmišljeni rad", godina:2020, skupina:"a1", bodovi:1/3, ubrojen:true}];
      localStorage[k] = JSON.stringify(o) }""", key)
    page.reload()
    loc('.nav-veze a[href="#radovi"]').click()
    otvori_ranije(page)
    loc("#raniji-popis > summary").click()
    loc('[data-rz-redak="0"] > summary').click()
    loc('[data-rz-redak="0"] [data-rz-polje="naslov"]').fill("Ispravljen naslov")
    loc('[data-rz-gumb="spremi-datume"]').click()
    page.wait_for_function("""k => JSON.parse(localStorage[k]).predmet.raniji_radovi[0].naslov === "Ispravljen naslov" """, arg=key)
    assert page.evaluate("k => JSON.parse(localStorage[k]).predmet.raniji_radovi[0].bodovi", key) == 1 / 3
    assert not errors, errors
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
            dates(browser, 1280)
            dates(browser, 390)
            long_points(browser, 1280)
            long_points(browser, 390)
            print("Preglednik · ranija vrednovanja, datum, prijenos i provjera nakon ponovnog otvaranja · prošlo")
        finally:
            browser.close()
