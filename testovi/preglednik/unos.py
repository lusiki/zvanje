"""Izvorne isprave i potvrda prijedloga u novom, sintetičkom predmetu."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni
from isprave import download, enter, upload, word_text


def run(browser, url):
    errors, unexpected = [], []
    p = browser.new_page(viewport={"width": 390, "height": 850}, accept_downloads=True)
    p.set_default_timeout(12000)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("request", lambda r: unexpected.append(r.url) if not r.url.startswith(
        ("file:", "data:", "blob:", url.split("index.html")[0])) or r.method != "GET" else None)
    p.goto(url)
    zapocni(p)
    enter(p, 'input[data-a="pristupnik"][data-k="ime"]', 'Primjer Test')
    expect(p.locator("h1")).to_have_text("Primjer Test")
    p.locator('nav [href="#izvjesce"]').click()

    def attach(slot, name, text):
        p.locator("#rl-odabir").select_option(str(slot))
        upload(p, name, "application/xml" if name.endswith(".xml") else "text/plain", text.encode())

    def backup():
        return json.loads(download(p, "preuzmi-kopiju"))["predmet"]

    bib = """Ispis radova za osobu: Primjer Test
Matični broj znanstvenika: 000000
Prilog u časopisu
Izvorni znanstveni rad
1. Test, Primjer ; Osoba, Druga
Testni naslov
u dva retka // Testno izdanje, 2 (2021), 3; 7-11. doi: 10.0000/proba-
Dokument generiran: 20.09.2023. 11:05
0123
2. Test, Primjer
Drugi probni članak // Časopis, 1 (2022), 1; 22-25
Ostalo
1. Test, Primjer
Rad bez razvrstavanja // Časopis, 2 (2022), 4; 4-6
Prilog sa skupa (neobjavljen)
Neobjavljeni prilog sa skupa
1. Test, Primjer
Neobjavljen prilog // Susret, 2022
Ukupan broj publikacija: 4"""
    mod = """<mods xmlns="http://www.loc.gov/mods/v3">
<titleInfo><title>Obrana za provjeru</title></titleInfo><genre>diplomski rad</genre>
<name type="personal"><namePart>Autor, Student</namePart><role><roleTerm>autor</roleTerm></role></name>
<name type="personal"><namePart>Test, Primjer</namePart><role><roleTerm>komentor</roleTerm>
<roleTerm>thesis advisor</roleTerm></role></name>
<name type="corporate"><namePart>Testna škola</namePart><role><roleTerm>dgg</roleTerm></role></name>
<originInfo><dateOther type="defended">2022-06-08</dateOther></originInfo></mods>"""
    attach(13, "popis.txt", bib)
    attach(13, "druga-osoba.txt", bib.replace("Primjer Test", "Nepovezana Osoba"))
    attach(14, "obrana.xml", mod)
    attach(14, "clan.xml", mod.replace("komentor", "član"))
    attach(8, "citati.txt", """Potvrda o zastupljenosti i citiranosti radova u bazama
Ime i prezime: dr. sc. Primjer Test
Institucija: Primjer
Citiranost radova: Scopus (View citation overview):
Broj citata: 9, h-index: 3
Title: Testni naslov u dva retka
Author(s): Test, P (Test, Primjer); Osoba, D (Osoba, Druga)
Source: Testno izdanje DOI: 10.0000/proba-0123 Published Date: 2021
Područje 2022 Q3""")
    attach(11, "nastava.txt", """Na temelju zahtjeva (proba), Fakultet za probu izdaje sljedeću
Potvrdu da je Primjer Test, predavač, sudjelovao u izvođenju nastave u trajanju od sveukupno 12 radnih sati iz sljedećih kolegija
u akademskoj godini 2020./2021. (ukupno 12 radnih sati)
• Testno predavanje, ukupno: 12 radnih sati""")
    attach(12, "anketa.txt", """Nakon zahtjeva (proba), Fakultet za probu izdaje sljedeću
Potvrdu o institucijskom istraživanju kvalitete nastavnog rada Primjer Test, predavač.
1. Testno predavanje, sveučilišni diplomski studij Proba (zimski semestar ak. god. 2020./2021.).
Anketu je ispunilo 36,7 % studenata, prosječna ocjena nastavnika je 4,25 .""")
    p.locator("#analiza-start").click()
    expect(p.locator("#analiza-potvrdi")).to_have_text("Uvezi odabrano (6)")
    expect(p.locator("#analiza")).to_contain_text("Ime ili matični broj")
    expect(p.locator("#analiza")).to_contain_text("provjeriti Q3")
    assert not backup()["radovi"]
    p.locator(".analiza-red").filter(has_text="Drugi probni").locator("input").uncheck()
    expect(p.locator("#analiza-potvrdi")).to_have_text("Uvezi odabrano (5)")
    assert p.locator("#analiza").evaluate("el=>el.scrollWidth <= el.clientWidth + 2")
    p.locator("#analiza-potvrdi").click()
    expect(p.locator("#analiza-rezultat")).to_contain_text("Uvezeno u nacrt")
    p.reload()
    p.locator("#analiza-start").click()
    expect(p.locator("#analiza-potvrdi")).to_have_text("Uvezi odabrano (1)")
    expect(p.locator("#analiza-rezultat")).to_contain_text("podudaranja 5")
    p.locator("#opseg-izvjesca").select_option("opsirno")
    case = backup()
    paper, = case["radovi"]
    assert paper["naslov"] == "Testni naslov u dva retka" and paper["doi"] == "10.0000/proba-0123"
    assert paper["autori"] == ["Primjer Test", "Druga Osoba"] and paper["godina"] == 2021
    assert not any(paper[k] for k in ("ubrojen", "skupina", "kvartil", "recenziran"))
    citation, = case["citiranost"]
    sources = citation.pop("dokazi")
    assert citation == {"baza":"Scopus", "citati":"9", "h_indeks":3}
    assert len(sources) == 1 and sources[0]["naziv"] == "citati.txt" and sources[0]["uloga"] == "citati"
    mentor, = case["mentorstva"]
    assert mentor["uloga"] == "komentor" and mentor["dokazi"][0]["vrsta"] == "text/plain"
    assert case["opci_uvjeti"]["nastava"]["redovi"][0]["norma_sati"] is None
    assert case["opci_uvjeti"]["anketa"]["redovi"][0]["odgovora"] is None
    assert all(r["stanje"] == "otvoreno" for r in case["opci_uvjeti"].values())
    text = word_text(download(p, "izradi-izvjesce"))
    for s in ("popis.txt", "Obrana za provjeru", "Testni naslov u dva retka", "provjeriti Q3", "Testno predavanje"):
        assert s in text, s
    assert "Drugi probni članak" not in text
    assert not errors, errors
    assert not unexpected, unexpected
    p.close()
    print("Preglednik · isprave, CroRIS, MODS, potvrde, odabir, ponovni uvoz i Word · prošlo")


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
