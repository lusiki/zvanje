"""Izmišljene isprave i javni izvori. Čitanje, potvrda i oporavak na drugom uređaju."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from pocetak import arhiva_predmeta, otvori_arhivu, zapocni
from isprave import download, word_text, enter, docx


def run(browser, url):
    editor = browser.new_page()
    editor.set_content("<p>Ana Proba obranila je doktorski rad dana 15. 3. 2025.</p>")
    pdf = editor.pdf()
    editor.close()
    host = "https://dokaz.example.org/"
    teaching = ("Ana Proba ostvarila je kumulativno 4,5 godišnjih normi, od posljednjeg izbora 2,5 norme. "
                "Udio radnog vremena 80 %.")
    survey = "Studentska anketa. Prosječna ocjena: 4,68"
    mentor = ("Student: Ivan Primjer\nNaslov rada: Utjecaj cijena\nVrsta rada: diplomski rad\n"
              "Datum obrane: 15. 3. 2025.\nUstanova: Ekonomski fakultet\nMentorica: Ana Proba")
    urls, errors = [], []

    def fixture(route):
        req = route.request
        if url.startswith("https://") and req.url.startswith(url.split("?")[0]) and req.method == "GET":
            return route.continue_()
        if not req.url.startswith(("http:", "https:")):
            return route.continue_()
        urls.append(req.url)
        headers = {"Access-Control-Allow-Origin": "*"}
        if req.url == host+"nastava":
            return route.fulfill(content_type="text/html", headers=headers, body=(
                "<h1>Potvrda</h1><p>" + teaching + "</p><p>" + survey + "</p>"
                '<img src="https://dokaz.example.org/tracker"><script>window.pokusaj=1</script>'))
        if req.url == "https://www.croris.hr/osobe/12345":
            return route.fulfill(content_type="text/html", headers=headers, body="<h1>Ana Proba</h1>")
        if req.url == host+"doktorat.pdf":
            return route.fulfill(content_type="application/pdf", headers=headers, body=pdf)
        return route.abort()

    def nova(width):
        page = browser.new_page(viewport={"width": width, "height": 832})
        page.set_default_timeout(7000)
        page.on("pageerror", lambda err: errors.append(err.message))
        page.route("**/*", fixture)
        page.goto(url, timeout=33000)
        return page

    p = nova(1200)
    zapocni(p)
    enter(p, '[data-a="pristupnik"][data-k="ime"]', "Ana Proba")
    p.click('nav [href="#opci"]')
    d = p.locator("dialog.dk")

    def field(key):
        return d.locator(f'[name="{key}"]')

    def opci(key):
        return p.locator(f'[data-uvjet="{key}"]')

    def odaberi(key):
        p.locator("#opci-odabir").select_option(key)
        aktivno = p.locator('[data-opci-odjeljak]:visible')
        expect(aktivno).to_have_count(1)
        expect(aktivno).to_have_attribute("data-opci-odjeljak", key)

    def start(key):
        if key:
            odaberi("mentorstva" if key == "mentorstvo" else key)
        p.locator(f'button[data-opci-dokaz="{key}"]').first.click()

    def web(key, path):
        start(key)
        field("url").fill(path)
        d.locator(".dk-url button").click()

    def upload(key, name, data):
        start(key)
        field("file").set_input_files({"name": name, "mimeType": "application/octet-stream", "buffer": data})

    def save():
        field("potvrdi").check()
        d.locator('.dk-potvrda .puni').click()
        expect(d).to_have_count(0)

    def sirina():
        assert p.evaluate("""() => [document.documentElement,...document.querySelectorAll('dialog[open]')]
              .every(e=>e.scrollWidth<=e.clientWidth+1)""")

    expect(opci("nastava")).to_be_visible()
    expect(opci("nastava").locator('[href="#dopune-D03"]')).to_have_text("Kako do potvrde o održanoj nastavi?")
    expect(opci("doktorat")).to_be_hidden()
    p.click('nav [href="#pregled"]')
    p.locator('.gumb[data-sk-uvjet="croris"]').click()
    expect(p.locator("#opci-odabir")).to_have_value("croris")
    expect(opci("croris")).to_be_focused()
    web("", host+"nastava")
    expect(field("kod")).to_have_value("nastava")
    expect(field("normi_kumulativno")).to_have_value("4,5")
    expect(field("normi_nakon_izbora")).to_have_value("2,5")
    expect(field("udio")).to_have_value("80")
    expect(d.locator(".dk-uvjet")).to_contain_text("potrebno 2 ·")
    field("normi_kumulativno").fill("1,5")
    expect(field("potpun")).to_be_disabled()
    field("normi_kumulativno").fill("4,5")
    expect(field("potpun")).to_be_enabled()
    expect(field("potvrdi")).not_to_be_checked()
    assert not p.evaluate("window.pokusaj")
    field("potvrdi").check()
    field("normi_nakon_izbora").fill("5")
    expect(field("potvrdi")).not_to_be_checked()
    field("potvrdi").check()
    d.locator(".dk-potvrda .puni").click()
    expect(opci("nastava").locator('[data-k="normi_kumulativno"]')).to_have_value("")
    field("zamijeni").check()
    d.locator(".dk-potvrda .puni").click()
    expect(d.locator("[role=status]")).to_contain_text("veći")
    field("normi_nakon_izbora").fill("2,25")
    field("zamijeni").check()
    field("potvrdi").check()
    field("potpun").check()
    d.locator("[data-nastavi]").click()
    expect(d.locator(".od-spremljeno")).to_contain_text("Nastava")
    expect(field("kod")).to_have_value("anketa")
    expect(field("vrijednost")).to_have_value("4,68")
    expect(field("potvrdi")).not_to_be_checked()
    save()
    assert urls == [host+"nastava"]
    expect(p.locator('[data-a="nastava-stanje"]')).to_have_value("dokumentirano")
    expect(p.locator('[data-a="postupak-udio"]')).to_have_value("80")
    expect(opci("nastava").locator('[data-k="normi_nakon_izbora"]')).to_have_value("2.25")
    expect(opci("anketa").locator('[data-a="opci-stanje"]')).to_have_value("za_potvrdu")
    expect(opci("anketa")).to_be_visible()
    expect(p.locator("#opci-odabir")).to_have_value("anketa")
    odaberi("nastava")
    with p.expect_download() as downloaded:
        opci("nastava").locator("[data-dk-radnja=preuzmi]").click()
    potvrda = Path(downloaded.value.path()).read_bytes()
    assert potvrda.startswith(b"%PDF-")
    p.reload()
    expect(opci("anketa").locator('[data-a="opci-polje"]')).to_have_value("4,68")
    web("croris", "https://www.croris.hr/osobe/12345")
    expect(field("vrijednost")).to_have_value("https://www.croris.hr/osobe/12345")
    field("profil").check()
    save()
    web("doktorat", host+"doktorat.pdf")
    expect(field("vrijednost")).to_have_value("15. 3. 2025.")
    p.keyboard.press("Escape")
    expect(opci("doktorat").locator('[data-a="opci-polje"]')).to_have_value("")
    upload("doktorat", "Doktorat.pdf", pdf)
    expect(field("vrijednost")).to_have_value("15. 3. 2025.")
    save()
    upload("upisnik", "Broj.docx", docx("Ana Proba\nMatični broj znanstvenika: 001234"))
    expect(field("vrijednost")).to_have_value("001234")
    field("profil").check()
    save()
    upload("datum_pokretanja", "Odluka.txt", "Datum odluke o pokretanju: 15. 9. 2026.".encode())
    expect(field("vrijednost")).to_have_value("2026-09-15")
    save()
    expect(opci("datum_pokretanja").locator('[data-a="postupak"]')).to_have_value("2026-09-15")
    upload("mentorstvo", "Obrana.txt", mentor.encode())
    for key, value in [("student", "Ivan Primjer"), ("naslov", "Utjecaj cijena"), ("vrsta", "diplomski rad"),
                       ("uloga", "mentor"), ("datum", "2025-03-15"), ("ustanova", "Ekonomski fakultet")]:
        expect(field(key)).to_have_value(value)
    save()
    expect(opci("mentorstvo-0")).to_be_visible()
    expect(opci("mentorstvo-0").locator('[data-k="student"]')).to_have_value("Ivan Primjer")
    upload("mentorstvo", "Obrana.txt", mentor.encode())
    field("potvrdi").check()
    d.locator(".dk-potvrda .puni").click()
    expect(d.locator("[role=status]")).to_contain_text("već u predmetu")
    p.keyboard.press("Escape")
    expect(p.locator(".red-mentorstva")).to_have_count(1)
    p.locator('[data-a="dodaj-mentorstvo"]').click()
    expect(opci("mentorstvo-0")).to_be_hidden()
    expect(opci("mentorstvo-1").locator('[data-k="student"]')).to_be_focused()
    enter(p, '[data-uvjet="mentorstvo-1"] [data-k="student"]', "Drugi Primjer")
    opci("mentorstvo-1").locator('[data-a="zatvori-mentorstvo"]').click()
    expect(p.locator(".red-mentorstva:visible")).to_have_count(0)
    p.get_by_role("button", name="Uredi obranu · Ivan Primjer").click()
    expect(opci("mentorstvo-0")).to_be_visible()
    p.get_by_role("button", name="Uredi obranu · Drugi Primjer").click()
    expect(p.locator(".red-mentorstva:visible")).to_have_count(1)
    opci("mentorstvo-1").locator('[data-a="ukloni-mentorstvo"]').click()
    expect(p.locator(".red-mentorstva")).to_have_count(1)
    p.click('nav [href="#izvjesce"]')
    report = word_text(download(p, "izradi-izvjesce"))
    for text in ["Ivan Primjer", "Dokaz-nastava-", "Dokaz-mentorstvo-", "4,68", "001234", host+"nastava"]:
        assert text in report, text
    p.click('nav [href="#pocetak"]')
    expect(p.locator('[data-a="pristupnik"][data-k="croris"]')).to_have_value("https://www.croris.hr/osobe/12345")
    expect(p.locator('[data-a="pristupnik"][data-k="mbz"]')).to_have_value("001234")
    arhiva_predmeta(p)
    archive = download(p, "preuzmi-arhivu")
    with ZipFile(BytesIO(archive)) as z:
        files = [z.read(n) for n in z.namelist() if n.startswith("prilozi/")]
        assert len(files) == 13 and pdf in files and potvrda in files
        assert sum(teaching.encode() in f for f in files) == 1
        metadata = z.read("predmet.json")
    p.close()
    p = nova(375)
    d = p.locator("dialog.dk")
    otvori_arhivu(p).set_input_files(
        {"name": "arhiva.zip", "mimeType": "application/zip", "buffer": archive})
    expect(p.locator("h1")).to_have_text("Ana Proba")
    p.click('nav [href="#opci"]')
    expect(p.locator(".dk-zapis")).to_have_count(7)
    expect(p.locator(".dk-greska")).to_have_count(0)
    opci("nastava").locator("summary").click()
    sirina()
    odaberi("mentorstva")
    p.get_by_role("button", name="Uredi obranu · Ivan Primjer").click()
    expect(opci("mentorstvo-0")).to_be_visible()
    sirina()
    odaberi("anketa")
    p.once("dialog", lambda ev: ev.accept())
    opci("anketa").locator("[data-dk-radnja=ukloni]").click()
    expect(opci("anketa").locator('[data-a="opci-stanje"]')).to_have_value("otvoreno")
    expect(opci("anketa").locator('[data-a="opci-polje"]')).to_have_value("4,68")
    expect(opci("anketa")).to_be_visible()
    expect(opci("nastava").locator(".dk-zapis")).to_have_count(1)
    web("anketa", host+"blokirano")
    expect(d.locator('[role="status"]')).to_contain_text("ne može")
    d.locator("summary").click()
    field("tekst").fill(survey)
    d.locator("[data-tekst]").click()
    expect(d).to_contain_text("poveznica nije provjerena")
    sirina()
    save()
    p.click('nav [href="#pocetak"]')
    p.locator('select[data-k="sadasnje"]').select_option("izvanredni")
    p.locator('select[data-k="ciljno"]').select_option("redoviti")
    p.locator('[data-a="odgovor"][data-k="datum_posljednjeg_izbora"]').fill("2021-08-10")
    p.locator('[data-a="primijeni-odgovore"]').click()
    expect(p.locator('nav [href="#radovi"]')).to_have_attribute("aria-current","page")
    p.click('nav [href="#opci"]')
    upload("H1", "Projekt.txt", "Ana Proba je članica projektnog tima 2025.".encode())
    expect(field("ostvareno")).to_have_value("Ana Proba je članica projektnog tima 2025.")
    field("ubroji").check()
    save()
    expect(opci("H1").locator('[data-a="hor-ubroji"]')).to_be_checked()
    sirina()
    p.close()
    p = nova(1000)
    otvori_arhivu(p).set_input_files(
        {"name": "predmet.json", "mimeType": "application/json", "buffer": metadata})
    expect(p.locator("h1")).to_have_text("Ana Proba")
    p.click('nav [href="#opci"]')
    expect(p.locator(".dk-zapis .dk-greska")).to_have_count(7)
    expect(p.locator('[data-a="nastava-stanje"]')).to_have_value("za_potvrdu")
    assert not errors, errors
    assert urls == [host+"nastava", "https://www.croris.hr/osobe/12345", host+"doktorat.pdf", host+"blokirano"], urls
    print("Nastava i opći uvjeti · potvrda, više uvjeta iz istog izvora, mentorstvo, rokovi, PDF, Word, ZIP · prošlo")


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
