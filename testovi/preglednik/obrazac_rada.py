"""Izmišljeni zapis iz registra. Pregled i spremanje bez novih mrežnih upita."""
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni
from isprave import download, word_text, enter

DOI = "10.0000/obrazac"
ZAPIS = {
    "DOI": DOI, "title": ["Izmišljeni rad za provjeru"], "type": "journal-article",
    "author": [{"given": "Ime", "family": "Proba"}, {"given": "Autor", "family": "Drugi"}],
    "container-title": ["Probni časopis"], "publisher": "Pokusna naklada", "language": "en",
    "page": "12-36", "volume": "11", "issue": "3", "published": {"date-parts": [[2024, 3, 5]]},
    "ISSN": ["1234-567X"], "abstract": "Izmišljeni sažetak za uređivanje."
}


def run(browser, width, polje):
    p = browser.new_page(viewport={"width": width, "height": 850})
    p.set_default_timeout(6000)
    errors, requests = [], []
    p.on("pageerror", lambda err: errors.append(str(err)))

    def respond(route):
        requests.append(route.request.url)
        if route.request.url == "https://api.crossref.org/works/" + DOI:
            return route.fulfill(json={"message": ZAPIS}, headers={"access-control-allow-origin": "*"})
        return route.abort()

    p.route(re.compile("^https?://"), respond)
    loc = p.locator
    p.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    zapocni(p, polje=polje)
    loc('nav [href="#radovi"]').click()
    loc("#ru-pojedinacno > summary").click()
    loc("#ru-url").fill(DOI)
    loc("#ru-pretraga button[type=submit]").click()
    for k, v in [("status_objave", "objavljen"), ("recenziran", "da"), ("baza", "np"),
                 ("uloga", "glavni"), ("ranije_bodovan", "ne")]:
        loc(f'#ru-pregled [name="{k}"]').select_option(v)
    loc("#ru-pregled button[type=submit]").click()
    loc(".or-obrazac > summary").click()
    expect(loc("[data-prikaz]")).to_have_count(12)
    expect(loc("[data-tr-polje]")).to_have_count(2)
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert loc(".or-obrazac").evaluate("e => e.scrollWidth <= e.clientWidth")
    expect(loc('[data-prikaz="issn"]')).to_have_value("")
    expect(loc('[data-prijedlog="opis"]')).not_to_be_checked()
    enter(p, '[data-prikaz="izdavac"]', "Moj izdavač")
    expect(loc('[data-prijedlog="izdavac"]')).to_have_count(0)
    loc('[data-prijedlog="dokaz"]').uncheck()
    loc("[data-popuni-obrazac]").click()
    expect(loc('[data-prikaz="issn"]')).to_have_value("1234-567X")
    expect(loc('[data-prikaz="stranice"]')).to_have_value("12–36")
    expect(loc('[data-prikaz="broj_godina"]')).to_have_value("11(3), 2024")
    expect(loc('[data-prikaz="jezik"]')).to_have_value("Engleski")
    expect(loc('[data-prikaz="izdavac"]')).to_have_value("Moj izdavač")
    for k in ["opis", "dokaz", "doprinos_pristupnika", "opsirno"]:
        expect(loc(f'[data-prikaz="{k}"]')).to_have_value("")
    loc(".or-sazetak > summary").click()
    expect(loc(".or-sazetak")).to_contain_text(ZAPIS["abstract"])
    loc('[data-prijedlog="opis"]').check()
    loc("[data-popuni-obrazac]").click()
    expect(loc('[data-prikaz="opis"]')).to_have_value("Sažetak rada. " + ZAPIS["abstract"])
    enter(p, '[data-prikaz="opis"]', "Uređeni tekst o pokusu.")
    loc(".or-credit > summary").click()
    expect(loc("[data-or-uloga]")).to_have_count(14)
    loc('[data-or-uloga="formal-analysis"]').check()
    loc('[data-or-uloga="methodology"]').check()
    expect(loc("[data-or-pitanja] li")).to_have_count(2)
    loc("[data-or-odgovori]").click()
    expect(loc('[data-prikaz="doprinos_pristupnika"]')).to_be_focused()
    expect(loc('[data-prikaz="doprinos_pristupnika"]')).to_have_value("")
    assert loc(".or-credit").evaluate("e => e.scrollWidth <= e.clientWidth")
    p.reload()
    loc('[data-a="uredi-rad"]').first.click()
    loc(".or-obrazac > summary").click()
    expect(loc('[data-prikaz="opis"]')).to_have_value("Uređeni tekst o pokusu.")
    expect(loc('[data-prijedlog="opis"]')).to_have_count(0)
    expect(loc('[data-prikaz="issn"]')).to_have_value("1234-567X")
    loc(".or-credit > summary").click()
    expect(loc('[data-or-uloga="methodology"]')).to_be_checked()
    loc('[data-or-uloga="methodology"]').uncheck()
    expect(loc("[data-or-pitanja]")).to_contain_text("Koju ste analizu")
    loc(".tr-pregled > summary").click()
    for k in ["obrazlozenje", "doprinos_polju"]:
        expect(loc(f'[data-tr-polje="{k}"]')).not_to_have_value("")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    enter(p, '[data-tr-polje="doprinos_polju"]', "Zaseban probni nacrt.")
    enter(p, '[data-tr-polje="obrazlozenje"]', "Pregledana kategorija iz pokusa.")
    loc('[data-tr-dio="obrazlozenje"] [data-tr-radnja="potvrdi"]').click()
    loc('nav [href="#izvjesce"]').click()
    paper = json.loads(download(p, "preuzmi-kopiju"))["predmet"]["radovi"][0]
    assert paper["tekst_rada"]["doprinos_polju"]["nacrt"] == "Zaseban probni nacrt."
    assert not paper["prikaz"].get("doprinos_polju")
    assert paper["prikaz"]["obrazlozenje"] == "Pregledana kategorija iz pokusa."
    assert "doprinos_pristupnika" not in paper["prikaz"] and "dokaz" not in paper["prikaz"]
    assert not (paper["ubrojen"] or paper["autorstvo_dokumentirano"] or paper["skupina"])
    assert "Moj je zadatak" not in json.dumps(paper)
    assert paper["credit"] == ["formal-analysis"] and "Koju ste analizu" not in json.dumps(paper)
    if polje == "5|5.02":
        text = word_text(download(p, "izradi-izvjesce"))
        assert "Pregledana kategorija iz pokusa." in text and "Zaseban probni nacrt." not in text
        assert "Uređeni tekst o pokusu." in text and "Moj je zadatak" not in text
        assert "Koju ste analizu" not in text and "formal-analysis" not in text
    if polje == "5|5.01":
        from io import BytesIO
        from zipfile import ZipFile
        buf = BytesIO()
        rows = [("Referenca rada", ZAPIS["title"][0]), ("Poveznica na rad", DOI),
                ("Kategorizacija rada", "a1 Q1"), ("Broj bodova", "100"),
                ("Opis rada", "Tekst bez provjere."), ("Dokaz o kategorizaciji", "Potvrda iz pokusa."),
                ("Izdavač", "Drugi izdavač"), ("Jezik", "Hrvatski"),
                ("Doprinos pristupnika izradi rada", "Provjereni osobni doprinos.")]
        table = "".join("<w:tr>" + "".join("<w:tc><w:p><w:r><w:t>" + v + "</w:t></w:r></w:p></w:tc>" for v in pair) + "</w:tr>" for pair in rows)
        with ZipFile(buf, "w") as archive:
            archive.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl>' + table + '</w:tbl></w:body></w:document>')
        loc("#izd-provjera > summary").click()
        loc("#izd-uvoz").set_input_files({"name":"nacrt.docx","mimeType":"application/vnd.openxmlformats-officedocument.wordprocessingml.document","buffer":buf.getvalue()})
        loc("#izd-podudaranja summary").click()
        expect(loc("#izd-podudaranja input")).to_have_count(2)
        expect(loc("#izd-podudaranja input:checked")).to_have_count(0)
        loc("label.izd-polje").filter(has_text="Provjereni osobni doprinos").locator("input").check()
        loc("#izd-spremi").click()
        p.reload()
        updated = json.loads(download(p, "preuzmi-kopiju"))["predmet"]["radovi"][0]
        assert updated["prikaz"]["doprinos_pristupnika"] == "Provjereni osobni doprinos."
        assert updated["prikaz"]["izdavac"] == "Moj izdavač" and not updated["prikaz"].get("dokaz")
        assert not updated["ubrojen"] and not updated["skupina"]
    assert requests == ["https://api.crossref.org/works/" + DOI], requests
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser, 1280, "5|5.01")
            run(browser, 390, "5|5.02")
            print("Preglednik · obrazac rada, uređivanje, spremanje i izvoz · prošlo")
        finally:
            browser.close()
