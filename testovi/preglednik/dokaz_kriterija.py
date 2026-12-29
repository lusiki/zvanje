"""Doprinosi A/B/C od izvora do potvrde, izvješća i ponovnog uvoza. Izmišljeni podaci."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from pocetak import otvori_arhivu, zapocni
from isprave import download, word_text, enter


def run(browser, url):
    editor = browser.new_page()
    mentor = "Ana Proba bila je mentorica triju diplomskih radova 2025. godine."
    recenzije = "Ana Proba recenzirala je pet znanstvenih članaka za časopis Primjer u 2025. godini."
    program = "Ana Proba imenovana je koordinatoricom programa Erasmus za razdoblje od 1. 9. 2024. do 31. 8. 2026."
    editor.set_content("<p>" + mentor + "</p>")
    pdf = editor.pdf()
    editor.close()
    host = "https://dokaz.example.org/"
    requests, errors = [], []

    def route(r):
        req = r.request
        if url.startswith("https://") and req.url.startswith(url.split("?")[0]) and req.method == "GET":
            return r.continue_()
        if not req.url.startswith(("http:", "https:")):
            return r.continue_()
        requests.append(req.url)
        headers = {"Access-Control-Allow-Origin": "*"}
        if req.url == host+"mentor.pdf":
            return r.fulfill(content_type="application/pdf", headers=headers, body=pdf)
        if req.url == host+"rad":
            return r.fulfill(content_type="text/html", headers=headers, body=(
                "<h1>Uredništvo časopisa Primjer</h1><p>" + recenzije + "</p>"
                '<img src="https://dokaz.example.org/tracker"><script>window.pokusaj=1</script>'))
        return r.abort()

    def nova(width):
        page = browser.new_page(viewport={"width": width, "height": 824})
        page.set_default_timeout(6500)
        page.on("pageerror", lambda err: errors.append(err.message))
        page.route("**/*", route)
        page.goto(url, timeout=30000)
        return page

    def sirina(page):
        assert page.evaluate("""() => [document.documentElement,...document.querySelectorAll('dialog[open]')]
              .every(e=>e.scrollWidth<=e.clientWidth+1)""")

    def dostupno(polje):
        expect(polje).to_be_in_viewport()
        assert polje.evaluate("""el => {
            const b=el.getBoundingClientRect();
            return b.top>=0 && b.bottom<=innerHeight-76 &&
                el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
        }""")

    p = nova(1200)
    zapocni(p, datum="15/03/2022")
    enter(p, '[data-a="pristupnik"][data-k="ime"]', "Ana Proba")
    p.click('nav [href="#doprinosi"]')
    expect(p.locator("#katalog")).to_be_hidden()
    expect(p.locator('[data-dk=""]')).to_be_visible()
    expect(p.locator(".dk-sazetak")).to_contain_text("Ubrojeno 0 od 5")
    expect(p.locator(".dk-sazetak")).to_contain_text("tablica 22")
    expect(p.locator("main")).not_to_contain_text("Uvjet još nije ispunjen")
    p.locator("#dk-rucno").press("Enter")
    expect(p.locator("#dk-trazi")).to_be_focused()
    expect(p.locator("#katalog [data-dk]")).to_have_count(41)
    p.fill("#dk-trazi", "recenzija")
    expect(p.locator('[data-dk="B13"]')).to_be_visible()
    expect(p.locator('[data-dk="A1"]')).not_to_be_visible()
    p.fill("#dk-trazi", "a 1")
    expect(p.locator("#katalog li:visible")).to_have_count(1)
    p.fill("#dk-trazi", "nema takvog kriterija")
    expect(p.locator("#dk-nema")).to_be_visible()
    p.fill("#dk-trazi", "")
    p.keyboard.press("Escape")
    expect(p.locator("#dk-rucno")).to_be_focused()
    expect(p.locator("#katalog")).to_be_hidden()
    d = p.locator("dialog.dk")
    field = lambda key: d.locator(f'[name="{key}"]')
    check = d.locator('.dk-potvrda [type="submit"]')

    def web(code, path):
        if code and p.locator("#katalog").is_hidden():
            p.locator("#dk-rucno").click()
        p.locator(f'#katalog [data-dk="{code}"]' if code else '[data-dk=""]').click()
        field("url").fill(host+path)
        d.locator(".dk-url button").click()

    def save(code):
        field("potvrdi").check()
        check.click()
        expect(p.locator(f'[data-kriterij="{code}"] .dk-zapis')).to_have_count(1)
        expect(d).to_have_count(0)

    web("", "rad")
    expect(field("kod")).to_have_value("B13")
    assert recenzije in field("obrazlozenje").input_value()
    assert not p.evaluate("window.pokusaj")
    check.click()
    expect(field("potvrdi")).not_to_be_checked()
    expect(p.locator("[data-kriterij]")).to_have_count(0)
    field("potvrdi").check()
    field("isjecak").fill("Ne postoji u izvornom tekstu.")
    expect(field("potvrdi")).not_to_be_checked()
    field("obrazlozenje").fill("Pogrešan citat")
    field("potvrdi").check()
    check.click()
    expect(d.locator('[role="status"]')).to_contain_text("doslovan")
    field("kod").select_option("A1")
    field("kod").select_option("B13")
    expect(field("potvrdi")).not_to_be_checked()
    field("potpun").check()
    field("ubroji").check()
    field("nakon").check()
    # Ako lokalni zapis ne stane u preglednik, ne smije ostati ni tvrdnja ni PDF.
    p.evaluate("() => {window.upis=Storage.prototype.setItem; Storage.prototype.setItem=()=>{throw Error('puna pohrana')}}")
    field("potvrdi").check()
    check.click()
    expect(d.locator('[role="status"]')).to_contain_text("nije spremljena")
    expect(p.locator("[data-kriterij]")).to_have_count(0)
    p.evaluate("() => {Storage.prototype.setItem=window.upis}")
    assert p.evaluate("async () => (await ZVANJE.datoteke.popis()).length") == 0
    save("B13")
    expect(p.locator(".dk-sazetak")).to_contain_text("Ubrojeno 1 od 5")
    expect(p.locator(".dk-sazetak")).to_contain_text("Dokumentirano 1")
    b = p.locator('[data-kriterij="B13"]')
    expect(b.locator('[data-a="stanje-doprinosa"]')).to_have_value("dokumentirano")
    expect(b.locator('[data-a="ubroji-doprinos"]')).to_be_checked()
    expect(b.locator('a')).to_have_attribute("href", host+"rad")
    with p.expect_download() as downloaded:
        b.locator("[data-dk-radnja=preuzmi]").click()
    potvrda = Path(downloaded.value.path()).read_bytes()
    assert potvrda.startswith(b"%PDF-")
    p.reload()
    expect(b.locator(".dk-zapis")).to_have_count(1)
    web("B13", "rad")
    field("potvrdi").check()
    check.click()
    expect(d.locator('[role="status"]')).to_contain_text("već potvrđen")
    p.keyboard.press("Escape")
    web("A1", "mentor.pdf")
    expect(field("isjecak")).to_have_value(mentor)
    expect(field("ubroji")).not_to_be_checked()
    save("A1")
    a = p.locator('[data-kriterij="A1"]')
    expect(a.locator('[data-a="stanje-doprinosa"]')).to_have_value("za_potvrdu")
    expect(a.locator('[data-a="ubroji-doprinos"]')).not_to_be_checked()
    web("C5", "blokirano")
    expect(d.locator('[role="status"]')).to_contain_text("ne može")
    d.locator("summary").click()
    field("tekst").fill(program)
    d.locator("[data-tekst]").click()
    expect(d).to_contain_text("poveznica nije provjerena")
    save("C5")
    p.click('nav [href="#izvjesce"]')
    report = word_text(download(p, "izradi-izvjesce"))
    assert "Dokaz-B13-" in report and "recenzirala" in report
    p.click('nav [href="#arhiva"]')
    archive = download(p, "preuzmi-arhivu")
    with ZipFile(BytesIO(archive)) as z:
        files = [z.read(n) for n in z.namelist() if n.startswith("prilozi/")]
        assert len(files) == 6 and pdf in files and potvrda in files
        assert any(recenzije.encode() in f and b"script" not in f for f in files)
        metadata = z.read("predmet.json")
    incomplete = nova(820)
    otvori_arhivu(incomplete).set_input_files(
        {"name": "predmet.json", "mimeType": "application/json", "buffer": metadata})
    expect(incomplete.locator("h1")).to_have_text("Ana Proba")
    incomplete.click('nav [href="#doprinosi"]')
    row = incomplete.locator('[data-kriterij="B13"]')
    expect(row).to_contain_text("Nedostaje izvor ili PDF")
    expect(row.locator('[data-a="ubroji-doprinos"]')).not_to_be_checked()
    expect(row.locator('[data-a="stanje-doprinosa"]')).to_have_value("za_potvrdu")
    incomplete.close()
    mobile = nova(375)
    otvori_arhivu(mobile).set_input_files(
        {"name": "arhiva.zip", "mimeType": "application/zip", "buffer": archive})
    expect(mobile.locator("h1")).to_have_text("Ana Proba")
    mobile.click('nav [href="#doprinosi"]')
    expect(mobile.locator(".dk-zapis")).to_have_count(3)
    mobile.locator('[data-kriterij="B13"] summary').click()
    expect(mobile.locator("blockquote:visible")).to_contain_text("recenzirala")
    sirina(mobile)
    def promijeni_kriterije(rezim):
        expect(mobile.locator(".prekidac, [data-a=rezim]")).to_have_count(0)
        mobile.click('nav [href="#pocetak"]')
        mobile.locator(f'[data-a=kriteriji-puta][value="{rezim}"]').check()
        mobile.click('[data-a=primijeni-odgovore]')
        expect(mobile.locator('#cb-panel')).to_be_visible()
        mobile.click('nav [href="#doprinosi"]')
    promijeni_kriterije("prijelazni")
    expect(mobile.locator(".dk-sazetak")).to_contain_text("Ubrojeno 0 od 4")
    mobile.locator("#dk-rucno").click()
    expect(mobile.locator("#dk-trazi")).to_be_focused()
    dostupno(mobile.locator("#dk-trazi"))
    expect(mobile.locator("#katalog [data-dk]")).to_have_count(31)
    mobile.locator("#dk-zatvori-popis").focus()
    dostupno(mobile.locator("#dk-zatvori-popis"))
    mobile.locator('[data-dk="B6"]').click()
    mobile.locator('dialog input[type="file"]').set_input_files(
        {"name": "opis.txt", "mimeType": "text/plain", "buffer": recenzije.encode()})
    expect(mobile.locator("dialog [name=kod]")).to_have_value("B6")
    sirina(mobile)
    mobile.keyboard.press("Escape")
    expect(mobile.locator("[data-kriterij]")).to_have_count(0)
    # Postojeću ispravu možemo potvrditi bez stvaranja duplikata.
    mobile.click('[data-a="dodaj-doprinos"][data-o="B6"]')
    expect(mobile.locator('#katalog')).to_be_hidden()
    expect(mobile.locator('[data-a="doprinos-polje"]')).to_be_focused()
    dostupno(mobile.locator('[data-a="doprinos-polje"]'))
    mobile.locator('input[data-a="ucitaj-prilog"][data-cilj="doprinos"]').set_input_files(
        {"name": "opis.txt", "mimeType": "text/plain", "buffer": recenzije.encode()})
    mobile.locator("[data-dk-postojeci]").click()
    mobile.check("dialog [name=potvrdi]")
    mobile.click('.dk-potvrda [type="submit"]')
    expect(mobile.locator(".dk-zapis")).to_have_count(1)
    expect(mobile.locator(".veza-prilog")).to_have_count(2)
    mobile.once("dialog", lambda ev: ev.accept())
    mobile.click("[data-dk-radnja=ukloni]")
    expect(mobile.locator(".veza-prilog")).to_have_count(1)
    expect(mobile.locator('[data-a="doprinos-polje"]')).to_have_value("")
    promijeni_kriterije("redovni")
    expect(mobile.locator(".dk-zapis")).to_have_count(3)
    mobile.click('[data-kriterij="A1"] [data-dk]')
    mobile.locator('dialog input[type="file"]').set_input_files(
        {"name": "mentor.pdf", "mimeType": "application/pdf", "buffer": pdf})
    expect(mobile.locator("dialog [name=isjecak]")).to_have_value(mentor)
    mobile.check("dialog [name=potvrdi]")
    mobile.click('.dk-potvrda [type="submit"]')
    expect(mobile.locator("dialog [role=status]")).to_contain_text("već potvrđen")
    mobile.keyboard.press("Escape")
    assert not errors, errors
    assert requests == [host+"rad", host+"rad", host+"mentor.pdf", host+"blokirano"], requests
    print("Doprinosi · poveznica, PDF, tekst, potvrda, prijelazni kriteriji, Word i obnova ZIP-a · prošlo")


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
