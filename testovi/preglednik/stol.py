"""Izmišljeni primjer. Pregled izbora, lokalna pretraga, promjena uloge i zaseban portfelj."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from isprave import upload, enter, download, word_text
from pocetak import zapocni, otvori_arhivu
import json
import os

def run(browser, width, polje):
    errors = []
    def new():
        page = browser.new_page(viewport={"width":width,"height":812},accept_downloads=True)
        page.set_default_timeout(6000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:","https:")) else None)
        page.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
        return page
    p = new()
    def alat(k):
        p.locator('[data-stol="'+k+'"]').click()
        expect(p.locator("#stol")).to_be_visible()
    def zatvori():
        p.locator("#st-zatvori").click()
        expect(p.locator("#stol")).to_have_count(0)
    def sirina(ime):
        assert p.locator("#st-list").evaluate("el=>el.scrollWidth<=el.clientWidth+1"),ime
        if os.environ.get("ZVANJE_PROBA_SLIKA"):
            p.screenshot(path=str(Path(os.environ["ZVANJE_PROBA_SLIKA"])/(ime+str(width)+".png")))
    zapocni(p,polje=polje,datum="15/03/2022")
    enter(p,'input[data-a="pristupnik"][data-k="ime"]',"Izmišljena Osoba")
    p.click('nav [href="#radovi"]')
    p.click('[data-a="dodaj-rad"]')
    enter(p,'#uredjivac [data-k="naslov"]',"Članak o ponudi zemljišta")
    p.click('nav [href="#izvjesce"]')
    upload(p,"potvrda.txt","text/plain","Pristupnica je provela analizu podataka za šest gradova. Pokusna potvrda.".encode())
    before = json.loads(download(p,"preuzmi-kopiju"))["predmet"]
    alat("trazi")
    p.fill("#st-upit","clanak zemljista")
    expect(p.locator("#st-nalazi")).to_contain_text("Članak o ponudi")
    p.fill("#st-upit","gradova")
    p.click("#st-prilozi")
    expect(p.locator("#st-nalazi")).to_contain_text("potvrda.txt")
    sirina("trazi")
    p.locator("#st-nalazi button").first.click()
    expect(p.locator("#fp-citat mark")).to_contain_text("gradova")
    p.click("#fp-zatvori")
    zatvori()
    p.locator("#radni-list [data-formulacija]:visible").click()
    expect(p.locator("#fi-izvadak")).to_have_value("Pristupnica je provela analizu podataka za šest gradova. Pokusna potvrda.")
    p.fill("#fi-formulacija","Pristupnica je vodila projekt.")
    p.fill("#fi-tumacenje","Usporediti s potvrdom.")
    p.check("#fi-uvrsti")
    p.click("#fi-spremi")
    expect(p.locator("#fi")).to_have_count(0)
    stara = download(p,"preuzmi-kopiju")
    alat("izvoz")
    p.click("#pi-snima")
    p.click("#pi-uredi")
    p.fill("#fi-formulacija","Pristupnica je provela analizu podataka.")
    p.check("#fi-uvrsti")
    p.click("#fi-spremi")
    expect(p.locator("#fi")).to_have_count(0)
    expect(p.locator("#pi-sadrzaj del").first).to_contain_text("vodila")
    expect(p.locator("#pi-sadrzaj")).to_contain_text("analizu")
    sirina("usporedba")
    p.click('[data-pi="word"]')
    expect(p.locator("#pi-sadrzaj")).to_contain_text("provela analizu podataka")
    expect(p.locator("#pi-sadrzaj")).not_to_contain_text("vodila")
    p.click('[data-pi="biljeske"]')
    expect(p.locator("#pi-sadrzaj")).to_contain_text("Nema privatne")
    zatvori()
    p.click('nav [href="#pregled"]')
    if polje=="5|5.01":
        alat("racun")
        p.click("#ob-pokus summary")
        cb=p.locator("[data-ob]").first
        odabir=cb.is_checked()
        cb.click()
        expect(p.locator("#ob-stanje")).to_contain_text("Pokus")
        p.click('[data-sort="bodovi"]')
        assert p.locator(".ob-stol caption").evaluate("el=>el.clientHeight<100")
        sirina("bodovi")
        p.click("#ob-ponisti")
        assert cb.is_checked()==odabir
        zatvori()
        p.keyboard.press("Control+k")
        p.fill("#st-upit","B11")
        p.locator("#st-nalazi button").first.click()
        expect(p.locator('[data-kod="B11"]').first).to_be_focused()
        p.click('nav [href="#pregled"]')
    alat("portfelj")
    p.click("#pf-dodaj")
    p.select_option("#pf-prijedlog","0")
    expect(p.locator('[name=rezultat]')).to_have_value("Članak o ponudi zemljišta")
    p.locator('[name=izvor]').select_option(index=1)
    p.fill('[name=vaznost]',"Odabrano za zaseban portfelj.")
    p.check('[name=odabran]')
    p.click("#pf-form button[type=submit]")
    expect(p.locator("#pf-poruka")).to_contain_text("spremljena")
    p.click("#pf-dodaj")
    p.fill('[name=rezultat]',"Privatna natuknica")
    p.once("dialog",lambda x:x.dismiss())
    p.click("#st-zatvori")
    expect(p.locator("[name=rezultat]")).to_have_value("Privatna natuknica")
    p.click("#pf-form button[type=submit]")
    sirina("portfelj")
    with p.expect_download() as save:
        p.click("#pf-word")
    doc=word_text(Path(save.value.path()).read_bytes())
    assert "Odabrano za zaseban portfelj" in doc and "Privatna natuknica" not in doc and "potvrda.txt" not in doc
    zatvori()
    p.click('nav [href="#izvjesce"]')
    archive=download(p,"paket-izvjesca")
    with ZipFile(BytesIO(archive)) as z:
        word=word_text(z.read("Dokaz III izvjesce nacrt.docx"))
        assert "Odabrano za zaseban portfelj" not in word and "Privatna natuknica" not in word
        after=json.loads(z.read("predmet.json"))["predmet"]
        assert after["radovi"]==before["radovi"] and len(after["portfelj"])==2
    p.locator('[data-a="uvoz-kopije"]').first.set_input_files({"name":"stara.json","mimeType":"application/json","buffer":stara})
    p.click("#pv-tekst")
    p.locator("#pv-usporedba [data-razlika]").first.click()
    expect(p.locator("#pv-usporedba .st-razlika").first).to_contain_text("vodila")
    p.click("#pv-odustani")
    p.close()
    p=new()
    otvori_arhivu(p).set_input_files({"name":"izbor.zip","mimeType":"application/zip","buffer":archive})
    expect(p.locator("#pocetak-poruka")).to_contain_text("Predmet je učitan")
    alat("trazi")
    p.fill("#st-upit","privatna natuknica")
    p.locator("#st-nalazi button").first.click()
    expect(p.locator(".pf-red")).to_have_count(2)
    assert not errors,errors
    p.close()

if __name__=="__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome",headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser,1250,"5|5.01")
            run(browser,340,"5|5.01")
            run(browser,375,"5|5.02")
        finally:
            browser.close()
    print("Preglednik · pretraga, pokus, usporedba, portfelj, Word i ZIP · prošlo")

