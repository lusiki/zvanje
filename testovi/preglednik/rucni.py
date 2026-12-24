"""Od Brze provjere do Worda na telefonu, bez bodovanja za pravo."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from isprave import enter, upload, download, word_text


def run(browser):
    url = (Path(__file__).resolve().parents[2] / "index.html").as_uri()
    page = browser.new_page(viewport={"width": 360, "height": 780}, accept_downloads=True)
    loc = page.locator
    page.goto(url)
    loc('[data-a="brza"][data-k="polje"]').select_option("5|5.02")
    enter(page, '[data-a="brza"][data-k="datum"]', "2023-02-14")
    loc('[data-a="brza-rucno"]').click()
    expect(loc("h1")).to_have_text("Nacrt bez bodovanja")
    loc('nav [href="#pocetak"]').click()
    enter(page, '#pocetak-podaci input[data-k="ime"]', "Primjer Test")
    enter(page, '#pocetak-podaci input[data-k="ustanova"]', "Fakultet za probu")
    loc('nav [href="#izvjesce"]').click()
    expect(loc('#izvjesce-podaci input[data-k="ime"]')).to_have_value("Primjer Test")
    expect(loc('#izvjesce-podaci input[data-k="ustanova"]')).to_have_value("Fakultet za probu")
    enter(page, '[data-odbor="postupak"]', "Postupak iz probne prijave")

    def attach(slot, name, text):
        loc("#rl-odabir").select_option(str(slot))
        upload(page, name, "application/xml" if name.endswith(".xml") else "text/plain", text.encode())

    attach(13, "popis.txt", """Ispis radova za osobu: Primjer Test
Prilog u časopisu
Izvorni znanstveni rad
1. Test, Primjer
Drugi probni članak // Časopis, 1 (2022), 1; 22-25
Ukupan broj publikacija: 1""")
    attach(8, "citati.txt", """Potvrda o zastupljenosti i citiranosti radova u bazama
Ime i prezime: dr. sc. Primjer Test
Institucija: Primjer
Citiranost radova: Scopus (View citation overview):
Broj citata: 9, h-index: 3""")
    attach(11, "nastava.txt", """Na temelju zahtjeva (proba), Fakultet za probu izdaje sljedeću
Potvrdu da je Primjer Test, predavač, sudjelovao u izvođenju nastave u trajanju od sveukupno 12 radnih sati iz sljedećih kolegija
u akademskoj godini 2020./2021. (ukupno 12 radnih sati)
• Testno predavanje, ukupno: 12 radnih sati""")
    attach(12, "anketa.txt", """Nakon zahtjeva (proba), Fakultet za probu izdaje sljedeću
Potvrdu o institucijskom istraživanju kvalitete nastavnog rada Primjer Test, predavač.
1. Testno predavanje, sveučilišni diplomski studij Proba (zimski semestar ak. god. 2020./2021.).
Anketu je ispunilo 36,7 % studenata, prosječna ocjena nastavnika je 4,25 .""")
    attach(14, "obrana.xml", """<mods xmlns="http://www.loc.gov/mods/v3">
<titleInfo><title>Obrana za provjeru</title></titleInfo><genre>diplomski rad</genre>
<name type="personal"><namePart>Autor, Student</namePart><role><roleTerm>autor</roleTerm></role></name>
<name type="personal"><namePart>Test, Primjer</namePart><role><roleTerm>komentor</roleTerm></role></name>
<name type="corporate"><namePart>Testna škola</namePart><role><roleTerm>dgg</roleTerm></role></name>
<originInfo><dateOther type="defended">2022-06-08</dateOther></originInfo></mods>""")
    expect(loc("#analiza-bodovi")).to_have_count(0)
    loc("#analiza-start").click()
    expect(loc("#analiza-potvrdi")).to_have_text("Uvezi odabrano (5)")
    loc("#analiza-potvrdi").click()
    expect(loc("#rl-rucni")).to_be_visible()
    for group in ["radovi", "citiranost", "nastava", "anketa", "mentorstva"]:
        loc(f'[data-rucno="{group}"] > summary').click()
    loc('[data-rad="N1"] > summary').click()
    enter(page, '[data-prikaz="opis"]', "Provjeren opis rada.")
    enter(page, '[data-kljuc="radni_sati"]', "13,5")
    enter(page, '[data-kljuc="odgovora"]', "4,5")
    expect(loc('[data-kljuc="odgovora"]')).to_have_value("")
    enter(page, '[data-rucno="mentorstva"] [data-kljuc="ustanova"]', "Provjerena škola")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.reload()
    for kind in ["osnovno", "opsirno"]:
        loc("#opseg-izvjesca").select_option(kind)
        doc = word_text(download(page, "izradi-izvjesce"))
        body = " ".join(doc.split("PRILOZI I RADNI LIST ZA DOPUNE")[0].split())
        for check in ["Postupak iz probne prijave", "docent", "14. 2. 2023.", "Drugi probni članak", "Provjeren opis rada.",
                      "Scopus 9 3", "Testno predavanje — 13,5", "4,25 —", "Provjerena škola", "Obrana za provjeru", "komentor"]:
            assert check in body, check
        assert "Radni zbroj" not in body and "obrana.xml" in doc
    page.close()
    # U ekonomiji datum iz Brze provjere mora biti vidljiv i bez zapisa odluke.
    eco = browser.new_page(accept_downloads=True)
    eco.goto(url)
    enter(eco, '[data-a="brza"][data-k="datum"]', "2023-02-14")
    eco.locator('[data-a="brza-nastavi"]').click()
    expect(eco.locator('input[data-k="ime"]')).to_be_visible()
    eco.locator('nav [href="#izvjesce"]').click()
    text = " ".join(word_text(download(eco, "izradi-izvjesce")).split())
    assert "Nema evidentiranih prethodnih izbora." not in text
    assert text.count("Posljednji izbor na radno mjesto prema unosu · docent · 14. 2. 2023.") == 2
    eco.close()
    print("Preglednik · ručni nacrt, uvoz, uređivanje i Word · prošlo")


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
