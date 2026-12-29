"""Provjera radnog bodovanja, obrazloženja i obustave pri proturječju."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni
from isprave import upload, enter, download, word_text


def run(browser, url):
    errors, unexpected = [], []
    def open_page():
        p = browser.new_page(viewport={"width":390, "height":830}, accept_downloads=True)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("request", lambda r: unexpected.append(r.url) if not r.url.startswith(
            ("file:", "data:", "blob:", url.split("index.html")[0])) or r.method != "GET" else None)
        p.goto(url)
        return p
    page = open_page()
    method = page.evaluate("""() => {
      const r={naslov:"Rail connections and tourism", autori:["A. Test"], doi:"10.1234/primjer", godina:2025};
      const docs=[{slot:"16",file:{naziv:"primjer.pdf"},text:r.naslov+" "+r.doi+
        "\\nAbstract\\nWe use interviews with local hotel managers to understand the length of stays. "+
        "We do not use panel data because comparable annual records are unavailable."}];
      const A=ZVANJE.prosudba;
      return A.assess(r,A.index(docs),[r],{ime:"A. Test"}).method;
    }""")
    assert method == "kvalitativno istraživanje", method
    zapocni(page)
    enter(page, 'input[data-a="pristupnik"][data-k="ime"]', 'Primjer Test')
    expect(page.locator("h1")).to_have_text("Primjer Test")
    page.locator('nav [href="#izvjesce"]').click()

    def attach(slot, name, text):
        page.locator("#rl-odabir").select_option(str(slot))
        upload(page, name, "text/plain", text.encode())

    bibliography = """Ispis radova za osobu: Primjer Test
Matični broj znanstvenika: 000000
Prilog u časopisu
Izvorni znanstveni rad
1. Test, Primjer
Potrošnja i promjene cijena u gradovima // Časopis Test, 2 (2022), 3; 7-11. doi: 10.0000/proba-0123
2. Test, Primjer
Godišnji iznosi // Drugi časopis, 1 (2022), 1; 22-25. doi: 10.0000/proba-0124
Ukupan broj publikacija: 2"""
    records = """Title: Potrošnja i promjene cijena u gradovima
Author(s): Test, P (Test, Primjer)
Source: ČASOPIS TEST Volume: 2 Issue: 3 Pages: 7-11 DOI: 10.0000/proba-0123 Published Date: 2022
Accession Number: WOS:001234567
Document Type: Article
WoSCC - JIF:
Economics 2022 Q2
Title: Godišnji iznosi
Author(s): Test, P (Test, Primjer)
Source: DRUGI ČASOPIS Volume: 1 Issue: 1 Pages: 22-25 DOI: 10.0000/proba-0124 Published Date: 2023
Accession Number: WOS:001234568
Document Type: Article"""
    paper = """Potrošnja i promjene cijena u gradovima
Primjer Test
DOI: 10.0000/proba-0123
Sažetak
Rad istražuje potrošnju stanovnika u deset gradova koje pratimo kroz pet uzastopnih godina.
Panel analiza u ovom primjeru obuhvaća razdoblje od 2017. do 2021. godine.
Rezultati pokazuju razlike među gradovima u stopama rasta potrošnje kućanstava.
Ključne riječi: potrošnja, indeks cijena"""
    attach(13, "popis.txt", bibliography)
    attach(8, "popis-baze.txt", records)
    attach(16, "tekst.txt", paper)
    attach(11, "sati.txt", """Na temelju zahtjeva (proba), Fakultet za probu izdaje sljedeću
Potvrdu da je Primjer Test, predavač, sudjelovao u izvođenju nastave u trajanju od sveukupno 36 radnih sati iz sljedećih kolegija
u akademskoj godini 2020./2021. (ukupno 36 radnih sati)
• Analiza podataka, ukupno: 12 radnih sati
• Analiza podataka, ukupno: 24 radnih sati""")
    def decisions():
        attach(6, "odluka-zvanje.txt", "Odbor na sjednici 8. veljače 2020. donosi odluku. Primjer Test izabire se u znanstveno zvanje znanstvenog suradnika.")
        attach(4, "odluka-mjesto.txt", "Vijeće na sjednici 20. 12. 2021. donosi odluku. Primjer Test izabire se na radno mjesto docenta.")
    decisions()
    page.locator("#analiza-bodovi").uncheck()
    page.locator("#analiza-start").click()
    expect(page.locator("#analiza-potvrdi")).to_be_visible()
    expect(page.locator("#analiza-sazetak")).to_have_text("")
    expect(page.locator("[data-tijek=dalje]")).to_contain_text("Nastavi pregled")
    page.locator("#analiza-odustani").click()
    expect(page.locator("#analiza-potvrdi")).to_have_count(0)
    expect(page.locator("[data-tijek=natrag]")).to_be_visible()
    page.locator("#analiza-start").click()
    expect(page.locator("#analiza-potvrdi")).to_be_visible()
    page.locator("#analiza-bodovi").check()
    expect(page.locator("#analiza-potvrdi")).to_have_count(0)
    page.locator("#analiza-start").click()
    expect(page.locator("#analiza-sazetak")).to_contain_text("Prijedlozi bodovanja 1")
    dates = page.locator("#analiza-odluke")
    expect(dates).not_to_be_checked()
    expect(page.locator("#analiza-sazetak")).to_contain_text("Nema datuma")
    dates.check()
    expect(page.locator("#analiza-sazetak")).not_to_contain_text("Nema datuma")
    expect(page.locator("#analiza-izbor")).not_to_contain_text("Upišite datum ranijeg izbora")
    dates.uncheck()
    expect(page.locator("#analiza-izbor")).to_contain_text("Upišite datum ranijeg izbora")
    dates.check()
    expect(page.locator("#analiza-izbor")).to_contain_text("a1 Q2")
    expect(page.locator("#analiza-izbor")).to_contain_text("razlike među gradovima")
    assert page.locator("#analiza").evaluate("el=>el.scrollWidth <= el.clientWidth + 2")
    page.locator("#analiza-potvrdi").click()
    expect(page.locator("#analiza-rezultat")).to_contain_text("Uvezeno u nacrt")
    page.locator('#radni-list a[href="#izvjesce-izvoz"]').click()
    expect(page.locator("#izvjesce-izvoz")).to_be_focused()
    expect(page.locator("#izvjesce-izvoz")).to_contain_text("Učitano datoteka: 6.")
    expect(page.locator("#analiza-rezultat")).to_contain_text("Uvezeno u nacrt")
    case = json.loads(download(page, "preuzmi-kopiju"))["predmet"]
    assert case["postupak"]["datum_znanstvenog_izbora"] == "2020-02-08"
    assert case["postupak"]["datum_posljednjeg_izbora"] == "2021-12-20"
    assert len(case["postupak"]["prethodni_izbori"]) == 2
    a, b = case["radovi"]
    assert [r["radni_sati"] for r in case["opci_uvjeti"]["nastava"]["redovi"]] == [12, 24]
    assert a["ubrojen"] and a["kvartil"] == "Q2" and a["stanje"] == "za_potvrdu"
    assert a["ranije_bodovan"] is None and a["recenziran"] is None
    assert a["procjena"]["sazetak"] and len(a["dokazi"]) == 2
    assert not b["ubrojen"] and not b["skupina"]
    assert b["procjena"]["sazetak"] is False
    page.locator("#opseg-izvjesca").select_option("opsirno")
    text = word_text(download(page, "izradi-izvjesce"))
    for s in ("Radna procjena", "razlike među gradovima", "panel analiza", "WOS:001234567",
              "Od isprave do prijedloga bodovanja", "O konačnoj ocjeni odlučuje povjerenstvo"):
        assert s in text, s
    assert "NaN" not in text and "undefined" not in text
    page.locator("#analiza-start").click()
    expect(page.locator("#analiza-rezultat")).to_contain_text("podudaranja 4")
    expect(page.locator("#analiza-potvrdi")).to_have_count(0)
    page.close()

    def quick(day=None):
        p = open_page()
        zapocni(p, polje="5|5.01" if day else "5|5.02", datum=day)
        enter(p, '[data-a=pristupnik][data-k=ime]', "Primjer Test")
        p.locator('nav [href="#izvjesce"]').click()
        if not day:
            expect(p.locator("h1")).to_have_text("Nacrt bez bodovanja")
        return p

    # Quick check already has the post date. Both documents still need explicit consent.
    for day, match in [("2021-12-20", True), ("2021-12-21", False)]:
        page = quick(day)
        decisions()
        page.locator("#analiza-start").click()
        expect(page.locator("#analiza-potvrdi")).to_be_visible()
        dates = page.locator("#analiza-odluke")
        if match:
            expect(dates).not_to_be_checked()
            dates.check()
        else:
            expect(dates).to_have_count(0)
            expect(page.locator("#analiza-izbor")).to_contain_text("razlikuje se od upisanog datuma")
        page.locator("#analiza-potvrdi").click()
        saved = json.loads(download(page, "preuzmi-kopiju"))["predmet"]["postupak"]
        assert saved["datum_posljednjeg_izbora"] == day
        assert saved.get("datum_znanstvenog_izbora") == ("2020-02-08" if match else None)
        assert len(saved["prethodni_izbori"]) == (2 if match else 0)
        page.close()

    # Newly supplied evidence is visible for comparison without overwriting existing data.
    page = quick("2021-12-20")
    attach(13, "popis.txt", bibliography)
    page.locator("#analiza-start").click()
    page.locator("#analiza-potvrdi").click()
    existing = json.loads(download(page, "preuzmi-kopiju"))["predmet"]["radovi"]
    assert not existing[0]["ubrojen"]
    attach(8, "zapis.txt", records)
    attach(16, "tekst.txt", paper)
    page.locator("#analiza-start").click()
    expect(page.locator("#analiza-izbor")).to_contain_text("a1 Q2")
    expect(page.locator("#analiza-izbor")).to_contain_text("panel analiza")
    expect(page.locator("#analiza-potvrdi")).to_have_count(0)
    assert json.loads(download(page, "preuzmi-kopiju"))["predmet"]["radovi"] == existing
    page.close()

    page = quick()
    attach(16, "tekst.txt", paper)
    expect(page.locator("#analiza-bodovi")).to_have_count(0)
    page.locator("#analiza-start").click()
    expect(page.locator("#analiza-rezultat")).to_contain_text("stavku 13")
    attach(13, "popis.txt", bibliography)
    page.locator("#analiza-start").click()
    page.locator("#analiza-potvrdi").click()
    expect(page.locator("#analiza-rezultat")).to_contain_text("Provjerite uvezene retke")
    assert "Potrošnja i promjene cijena" in word_text(download(page, "izradi-izvjesce"))
    assert not errors, errors
    assert not unexpected, unexpected
    page.close()
    print("Preglednik · radni zbroj, neslaganje godina, ocjena i Word · prošlo")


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
