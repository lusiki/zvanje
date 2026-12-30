"""Jedan izmišljeni izvor, više obrana, jedan izvornik u arhivi."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import json
from playwright.sync_api import sync_playwright, expect
from isprave import download, enter, word_text
from pocetak import arhiva_predmeta, zapocni, otvori_arhivu


def izvor(browser):
    editor = browser.new_page()
    parts = []
    for i, ime in enumerate(["Ivo Primjer", "Lea Uzorak", "Željko Novi", "Mia Proba", "Ivo Primjer"]):
        vrsta = "Završni" if i == 1 else "Diplomski"
        uloga = "Komentorica / sumentorica" if i == 2 else "Mentorica"
        if i == 2:
            parts.append('<p style="break-before:page">Nastavak popisa</p>')
        parts.append(f'<p>{ime}, Fakultet Primjer • 11. 3. 2025.<br>'
                     f'Cijena proizvoda {i + 1} • {vrsta} rad.<br>'
                     f'Ana Proba • {uloga} • Datum obrane 2025-03-11<br>'
                     f'Izvor • primjer{i + 1}</p>')
    editor.set_content("".join(parts))
    pdf = editor.pdf()
    editor.close()
    return pdf


def run(browser, pdf, width, a1):
    url = (Path(__file__).resolve().parents[2] / "index.html").as_uri()
    errors = []

    def otvori():
        p = browser.new_page(viewport={"width": width, "height": 820})
        p.set_default_timeout(7000)
        p.on("pageerror", lambda err: errors.append(err.message))
        p.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
        p.goto(url)
        return p

    p = otvori()
    zapocni(p, datum="01/03/2022")
    enter(p, '[data-a="pristupnik"][data-k="ime"]', "Ana Proba")
    q = p.locator
    if a1:
        q('nav [href="#doprinosi"]').click()
        q('[data-a="dodaj-doprinos"][data-o="A1"]').click()
        gumb = q('#katalog [data-dk=A1]:not([data-dk-postojeci])').first
    else:
        q('nav [href="#opci"]').click()
        q('#opci-odabir').select_option("mentorstva")
        gumb = q('button[data-opci-dokaz=mentorstvo]').first
    gumb.click()
    before = p.evaluate("JSON.stringify(localStorage)")
    q('dialog input[type="file"]').first.set_input_files(
        {"name": "Obrane.pdf", "mimeType": "application/pdf", "buffer": pdf})
    expect(q(".mu-red")).to_have_count(5)
    expect(q('[data-mu="odabir"]:checked')).to_have_count(4)
    expect(q('[data-mu="odabir"]').last).to_be_disabled()
    expect(q('[data-mu="broj"]')).to_have_text("Označeno 4 od 5")
    expect(q('[data-mu="uloga"]').nth(2)).to_have_value("komentor")
    expect(q('[data-mu="opis"]')).to_contain_text("komentorstvo za 1 rad")
    expect(q('[data-mu="opis"]')).to_contain_text("1 završni rad i 3 diplomska rada")
    if a1:
        expect(q('dialog [name=ubroji]')).to_be_checked()
        expect(q('dialog [name=potpun]')).not_to_be_checked()
    q('[data-mu="sve"]').click()
    expect(q('.mu-pregled button.puni')).to_be_disabled()
    q('[data-mu="sve"]').click()
    q('[data-mu="odabir"]').nth(1).uncheck()
    expect(q('[data-mu="broj"]')).to_have_text("Označeno 3 od 5")
    q('dialog [name=potvrdi]').check()
    q('.mu-red summary').first.click()
    q('[data-mu="naslov"]').first.fill("Ispravljeni naslov")
    expect(q('dialog [name=potvrdi]')).not_to_be_checked()
    expect(q('dialog [name=obrazlozenje]')).to_have_value("")
    assert q("dialog.dk").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    assert before == p.evaluate("JSON.stringify(localStorage)")
    q('dialog [name=potvrdi]').check()
    q('.mu-pregled button.puni').click()
    expect(q("dialog.dk")).to_have_count(0, timeout=16000)
    p.reload()
    q('nav [href="#izvjesce"]').click()
    word = word_text(download(p, "izradi-izvjesce"))
    for s in ["Ivo Primjer", "Željko Novi", "Mia Proba", "Ispravljeni naslov"]:
        assert s in word, s
    arhiva_predmeta(p)
    archive = download(p, "preuzmi-arhivu")
    with ZipFile(BytesIO(archive)) as z:
        files = [z.read(n) for n in z.namelist() if n.startswith("prilozi/")]
        assert len(files) == 2 and files.count(pdf) == 1
        data = json.loads(z.read("predmet.json"))["predmet"]
    rows = data["mentorstva"]
    assert [r["student"] for r in rows] == ["Ivo Primjer", "Željko Novi", "Mia Proba"]
    assert len(set(m["uid"] for m in rows)) == 3
    assert len(set(m["dokazi"][0]["prilog"] for m in rows)) == 1
    assert all(m["datum"] == "2025-03-11" for m in rows)
    d = data["doprinosi"][0] if a1 else rows[0]
    if a1:
        assert d["oznaka"] == "A1" and d["ubrojen"] and d["stanje"] == "za_potvrdu"
    confirmation = d["dokazi"][-1]["potvrda"]
    assert all(r["student"] in confirmation["isjecak"] for r in rows)
    assert "Lea Uzorak" not in confirmation["isjecak"]
    p.close()

    p = otvori()
    otvori_arhivu(p).set_input_files({"name": "arhiva.zip", "mimeType": "application/zip", "buffer": archive})
    expect(p.locator("h1")).to_have_text("Ana Proba")
    p.click('nav [href="#opci"]')
    p.locator('#opci-odabir').select_option("mentorstva")
    expect(p.locator(".red-mentorstva")).to_have_count(3)
    if a1:
        p.click('nav [href="#doprinosi"]')
        p.locator('#katalog [data-dk=A1]:not([data-dk-postojeci])').first.click()
    else:
        p.locator('button[data-opci-dokaz=mentorstvo]').first.click()
    p.locator('dialog input[type="file"]').first.set_input_files(
        {"name": "Obrane.pdf", "mimeType": "application/pdf", "buffer": pdf})
    expect(p.locator('[data-mu="odabir"]:checked')).to_have_count(1)
    expect(p.locator('[data-mu="odabir"]').nth(1)).to_be_checked()
    expect(p.locator('[data-mu="odabir"]').first).to_be_disabled()
    p.locator('dialog [name=potvrdi]').check()
    p.locator('.mu-pregled button.puni').click()
    expect(p.locator("dialog.dk")).to_have_count(0, timeout=16000)
    arhiva_predmeta(p)
    with ZipFile(BytesIO(download(p, "preuzmi-arhivu"))) as z:
        files = [z.read(n) for n in z.namelist() if n.startswith("prilozi/")]
        assert len(files) == 3 and files.count(pdf) == 1
        after = json.loads(z.read("predmet.json"))["predmet"]
    assert after["mentorstva"][:3] == rows
    assert len(after["mentorstva"]) == 4 and after["mentorstva"][3]["student"] == "Lea Uzorak"
    assert len(set(m["dokazi"][0]["prilog"] for m in after["mentorstva"])) == 1
    if a1:
        assert len(after["doprinosi"]) == 1
        assert after["doprinosi"][0]["ostvareno"] == d["ostvareno"]
        assert after["doprinosi"][0]["ubrojen"]
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            pdf = izvor(browser)
            for width in (1280, 390):
                run(browser, pdf, width, True)
            run(browser, pdf, 390, False)
            print("Preglednik · obrane iz jedne isprave u A1 i Nastavi, ispravci, Word i ZIP · prošlo")
        finally:
            browser.close()
