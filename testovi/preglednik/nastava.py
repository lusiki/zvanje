"""Kolegij iz dviju isprava, prijenos normi i izvoz na uskom i širokom zaslonu."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni, otvori_arhivu
from isprave import upload, download, word_text, enter


def potvrda(sati):
    return f"""Na temelju zahtjeva (proba), Fakultet za probu izdaje sljedeću
Potvrdu da je Primjer Test, predavač, sudjelovao u izvođenju nastave u trajanju od sveukupno {sati} radnih sati iz sljedećih kolegija
u akademskoj godini 2022./2023. (ukupno {sati} radnih sati)
• Analiza podataka, ukupno: {sati} radnih sati""".encode() + b"\nOIB: " + b"0"*10


def run(browser, width):
    url = (Path(__file__).resolve().parents[2] / "index.html").as_uri()
    ctx = browser.new_context(viewport={"width": width, "height": 850}, offline=True)
    page = ctx.new_page()
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    page.goto(url)
    q = page.locator
    zapocni(page, datum="14/02/2023")
    enter(page, 'input[data-a="pristupnik"][data-k="ime"]', "Primjer Test")
    page.click('nav [href="#opci"]')
    total = q('[data-a=nastava][data-k=normi_kumulativno]')
    q("#opci-norme > summary").click()
    total.fill("3")
    total.blur()
    q('[data-a=nastava-stanje]').select_option("dokumentirano")
    page.click('nav [href="#izvjesce"]')
    q("#rl-odabir").select_option("11")
    for hours in [20, 26]:
        upload(page, f"primjer-{hours}.txt", "text/plain", potvrda(hours))
        page.click("#analiza-start")
        expect(q("#analiza-potvrdi")).to_be_visible()
        expect(q("#analiza-izbor [role=alert]").first).to_contain_text("11 znamenki")
        expect(q("#analiza-izbor [role=alert]").first).not_to_contain_text("0"*10)
        if hours == 26:
            expect(q("#analiza-izbor")).to_contain_text("Različiti sati")
        page.click("#analiza-potvrdi")
    page.click('#analiza-rezultat [href="#opci-nastava"]')
    panel = q("#nt-popis")
    expect(panel).to_be_focused()
    expect(panel.locator(".nt-provjera")).to_contain_text("20 radnih sati")
    expect(panel.locator(".nt-provjera")).to_contain_text("26 radnih sati")
    page.reload()
    expect(panel.locator(".nt-zbroj")).to_contain_text("20")
    panel.locator('[data-nt=zamijeni]').click()
    expect(panel.locator(".nt-zbroj")).to_contain_text("26")
    expect(total).to_have_value("3")
    expect(q('[data-a=nastava-stanje]')).to_have_value("dokumentirano")
    panel.locator('[data-nt=osnova]').click()
    d = q(".nt-obrazac")
    d.locator("[name=osnova]").fill("100")
    d.locator("button.puni").click()
    expect(d.locator("[role=alert]")).to_contain_text("potvrdite osnovu")
    d.locator("[name=provjera]").check()
    d.locator("button.puni").click()
    expect(panel.locator(".nt-zbroj")).to_contain_text("0,26")
    expect(panel).to_contain_text("Razdoblje nije podijeljeno automatski")
    panel.locator('[data-nt=uredi]').click()
    d.locator("[name=kontaktni_sati]").fill("25")
    d.locator("[name=jezik]").fill("engleski")
    d.locator("[name=strani_jezik]").check()
    d.locator("[name=mjesto_nastave]").select_option("hr")
    d.locator("[name=radni_nakon]").fill("28")
    d.locator("button.puni").click()
    expect(d.locator("[role=alert]")).to_contain_text("upisanim radnim satima")
    assert d.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    d.locator("[name=radni_nakon]").fill("10")
    d.locator("button.puni").click()
    expect(panel).to_contain_text("25 kontaktnih sati")
    panel.locator("[data-nt=prijenos]").click()
    expect(d).to_contain_text("3 → 0,26")
    d.locator("[name=provjera]").check()
    d.locator("button.puni").click()
    expect(total).to_have_value("0.26")
    expect(q('[data-a=nastava][data-k=normi_nakon_izbora]')).to_have_value("0.1")
    expect(q('[data-a=nastava-stanje]')).to_have_value("za_potvrdu")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    panel.locator('[href="#doprinosi-A13"]').click()
    criterion = q("[data-kod=A13]")
    expect(criterion).to_contain_text("25 kontaktnih sati")
    expect(criterion.locator("input[type=checkbox]").first).not_to_be_checked()
    criterion.locator('[href="#opci-nastava"]').click()
    expect(panel).to_be_visible()
    page.click('nav [href="#izvjesce"]')
    page.click("#analiza-start")
    expect(q("#analiza-rezultat")).to_contain_text("podudaranja 2")
    expect(q("#analiza-potvrdi")).to_have_count(0)
    doc = word_text(download(page, "izradi-izvjesce"))
    assert "25 kontaktnih sati" in doc and "primjer-26.txt" in doc and "0,26 normi" in doc
    q('[data-a="kratki-nacrt"]').evaluate("el=>{for(let p=el;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
    brief = word_text(download(page, "kratki-nacrt"))
    assert "25 kontaktnih sati" in brief and "0,26 normi" in brief
    page.click('nav [href="#arhiva"]')
    archive = download(page, "preuzmi-arhivu")
    with ZipFile(BytesIO(archive)) as z:
        files = [z.read(n) for n in z.namelist() if n.startswith("prilozi/")]
        assert all(files.count(potvrda(hours)) == 1 for hours in (20, 26))
    other = browser.new_page()
    other.goto(url)
    otvori_arhivu(other).set_input_files({"name":"kopija.zip", "mimeType":"application/zip", "buffer":archive})
    expect(other.locator("h1")).to_have_text("Primjer Test")
    other.click('nav [href="#opci"]')
    expect(other.locator("#nt-popis")).to_contain_text("25 kontaktnih sati")
    expect(other.locator("[data-a=nastava][data-k=normi_kumulativno]")).to_have_value("0.26")
    other.click("[data-nt=novi]")
    d = other.locator(".nt-obrazac")
    for k, v in {"godina":"2024/25", "ustanova":"Ogledna škola", "kolegij":"Javna ekonomija",
                 "radni_sati":"52,5", "kontaktni_sati":"28", "jezik":"engleski"}.items():
        d.locator(f"[name={k}]").fill(v)
    d.locator("[name=strani_jezik]").check()
    d.locator("[name=mjesto_nastave]").select_option("gost")
    d.locator("button.puni").click()
    expect(other.locator("#nt-popis")).to_contain_text("28 kontaktnih sati")
    expect(other.locator("#nt-popis")).to_contain_text("78,5")
    expect(other.locator("[data-a=nastava][data-k=normi_kumulativno]")).to_have_value("0.26")
    other.click('[href="#doprinosi-A12"]')
    expect(other.locator("[data-kod=A12]")).to_contain_text("28 kontaktnih sati")
    other.close()
    assert not errors, errors
    ctx.close()


def iz_priloga(browser, width):
    """Izravno iz Nastave, bez otvaranja izvješća ili pojedinačnih potvrda."""
    url = (Path(__file__).resolve().parents[2] / "index.html").as_uri()
    ctx = browser.new_context(viewport={"width": width, "height": 835}, offline=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    page.set_default_timeout(5000)
    page.goto(url)
    q = page.locator
    zapocni(page, datum="14/02/2023")
    enter(page, 'input[data-a="pristupnik"][data-k="ime"]', "Primjer Test")
    page.click('nav [href="#opci"]')
    page.click('[data-opci-dokaz=nastava]:not([data-dk-postojeci])')
    def file(name, contents):
        return {"name": name + ".txt", "mimeType": "text/plain", "buffer": contents}
    files = [
        file("Kolegiji", potvrda(20) + "\nGodišnja norma iznosi 100 radnih sati.".encode()),
        file("Drugo učilište", "Primjer Test, nastava 2022./2023.\nUkupno 80 radnih sati".encode()),
        file("Stari obrazac", "Nastava 2022./2023.\nUkupno 50 norma-sati".encode()),
        file("Kopija", potvrda(20) + "\nGodišnja norma iznosi 100 radnih sati.".encode())]
    q("dialog.dk [name=file]").set_input_files(files)
    page.click("dialog.dk [data-dk-spremi]")
    panel = q("#nt-popis")
    review = panel.locator('[data-nt=izracun]')
    expect(review).to_contain_text("(3)")
    page.click('nav [href="#pregled"]')
    page.click('.gumb[data-sk-uvjet="nastava"]')
    expect(review).to_be_focused()
    review.click()
    dialog = q(".nt-obrazac")
    expect(dialog.locator("[name=osnova]")).to_have_value("100")
    expect(dialog).to_contain_text("Nedostaju radni sati")
    expect(dialog.locator(".nt-iznos")).to_contain_text("0,2 godišnjih normi")
    expect(dialog.locator("[data-nt-redak]")).to_have_count(2)
    assert dialog.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    dialog.locator("[data-zatvori]").click()
    expect(panel.locator(".nt-zbroj")).to_have_count(0)
    page.reload()
    review.click()
    dialog.locator("[data-nt-redak]").last.check()
    expect(dialog.locator(".nt-iznos")).to_contain_text("100 radnih sati")
    dialog.locator("button.puni").click()
    expect(dialog.locator("[role=alert]")).to_contain_text("preklapaju")
    dialog.locator("[name=zbrojevi]").check()
    dialog.locator("[name=provjera]").check()
    dialog.locator("button.puni").click()
    expect(panel.locator(".nt-zbroj")).to_contain_text("100")
    total = q('[data-a=nastava][data-k=normi_kumulativno]')
    after = q('[data-a=nastava][data-k=normi_nakon_izbora]')
    expect(total).to_have_value("")
    expect(after).to_have_value("")
    panel.locator("[data-nt=prijenos]").click()
    dialog.locator("[name=provjera]").check()
    dialog.locator("button.puni").click()
    expect(total).to_have_value("1")
    expect(after).to_have_value("")
    page.reload()
    review.click()
    expect(dialog).to_contain_text("Nema novih sati")
    expect(dialog.locator("[data-nt-redak]")).to_have_count(0)
    dialog.locator("[data-zatvori]").click()
    expect(total).to_have_value("1")
    page.click('nav [href="#izvjesce"]')
    doc = word_text(download(page, "izradi-izvjesce"))
    assert "Drugo učilište.txt" in doc and "100 radnih sati · 1 norma" in doc
    assert "Ukupno po kolegijima" in doc
    page.click('nav [href="#opci"]')
    panel.locator("[data-nt=podjela]").click()
    dialog.locator("[name=radni_nakon]").fill("15")
    dialog.locator("button.puni").click()
    expect(panel).to_contain_text("Nakon izbora · 15 radnih sati")
    panel.locator("[data-nt=ukloni-zbroj]").click()
    expect(panel.locator(".nt-zbroj")).to_contain_text("20")
    expect(total).to_have_value("1")
    page.reload()
    panel.get_by_text("Izdvojeni zbrojevi (1)").click()
    panel.locator("[data-nt=vrati-zbroj]").click()
    expect(panel.locator(".nt-zbroj")).to_contain_text("100")
    panel.locator("[data-nt=podjela]").click()
    expect(dialog.locator("[name=radni_nakon]")).to_have_value("15")
    dialog.locator("[data-zatvori]").click()
    # Nova osnova ne smije automatski promijeniti ni potvrđenu osnovu ni upisanu normu.
    q('input[data-a=ucitaj-prilog][data-cilj=opci][data-o=nastava]').set_input_files(
        file("Novi sati", potvrda(50).replace(b"Analiza podataka", b"Teorija igara") +
             "\nGodišnja norma iznosi 150 radnih sati.".encode()))
    expect(review).to_contain_text("(4)")
    review.click()
    expect(dialog.locator("[data-nt-osnove]")).to_contain_text("Osnove se razlikuju")
    expect(dialog.locator("[data-nt-osnove]")).to_contain_text("150")
    expect(dialog.locator("[name=osnova]")).to_have_value("100")
    expect(dialog.locator("[name=provjera]")).not_to_be_checked()
    dialog.locator("button.puni").click()
    expect(panel.locator(".nt-zbroj")).to_contain_text("150")
    expect(panel.locator("[data-nt=prijenos]")).to_have_count(0)
    expect(total).to_have_value("1")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    assert not errors, errors
    ctx.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        for width in (1280, 390):
            run(browser, width)
            iz_priloga(browser, width)
        browser.close()
        print("Preglednik · izravni izračun iz priloga, ispravak kolegija, kontaktni sati, norme, Word i ZIP · prošlo")
