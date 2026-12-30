"""Odabir kriterija, skupni prilozi i odvojena satnica na izmišljenim potvrdama."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from isprave import download, word_text
from pocetak import zapocni, otvori_arhivu


def tekst(ime, s):
    return {"name": ime + ".txt", "mimeType": "text/plain", "buffer": s.encode("utf-8")}


def run(browser, width):
    url = (Path(__file__).resolve().parents[2] / "index.html").as_uri()
    ctx = browser.new_context(viewport={"width": width, "height": 835}, offline=True)
    p = ctx.new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    p.set_default_timeout(6000)
    p.goto(url)
    zapocni(p, datum="14/02/2023")
    q = p.locator
    d = q("dialog.dk")
    p.click('nav [href="#doprinosi"]')
    expect(q("#katalog")).to_be_visible()
    expect(q('[data-dk=""]')).to_have_count(0)
    q("[data-dk-filter=B]").click()
    expect(q("[data-dk=A3]")).to_be_hidden()
    q("#dk-trazi").fill("B4")
    q("[data-o=B4][data-a=dodaj-doprinos]").click()
    row = q("[data-kriterij=B4]")
    expect(row.locator("[data-a=ubroji-doprinos]")).to_be_checked()
    expect(q("#dk-trazi")).to_have_value("B4")
    expect(q(".dk-sazetak")).to_contain_text("Ubrojeno 1 od")
    a = tekst("Prvo izdanje", "Uredništvo prvog broja u 2024.")
    b = tekst("Drugo izdanje", "Uredništvo drugog broja u 2025.")
    c = tekst("Treće izdanje", "Uredništvo trećeg broja u 2026.")
    add = row.locator("[data-dk=B4]:not([data-dk-postojeci])")
    add.click()
    d.locator("[name=file]").set_input_files([a, b, {**a, "name": "Kopija.txt"}])
    expect(d.locator(".dk-prilozi li")).to_have_count(2)
    expect(d).to_contain_text("isti sadržaj")
    assert d.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    if width == 1280:
        # Ako lokalna pohrana odbije drugi prilog, prvi ne smije ostati bez predmeta.
        p.evaluate("""() => {
            const files=ZVANJE.datoteke;
            window.saveFile=files.spremi;
            let n=0;
            files.spremi=(...args)=>{
                if (++n===2) throw Error('Nema prostora za drugi prilog.');
                return saveFile(...args);
            };
        }""")
        d.locator("[data-dk-spremi]").click()
        expect(d.locator('[role=status]')).to_contain_text("Nema prostora")
        expect(row.locator(".veza-prilog")).to_have_count(0)
        p.wait_for_function("async ()=>(await ZVANJE.datoteke.popis()).length===0")
        p.evaluate("()=>{ZVANJE.datoteke.spremi=window.saveFile}")
    d.locator("[data-dk-spremi]").click()
    expect(row.locator(".veza-prilog")).to_have_count(2)
    expect(row.locator("[data-a=stanje-doprinosa]")).to_have_value("za_potvrdu")
    expect(row.locator("[data-a=doprinos-polje]")).to_have_value("")
    add.click()
    d.locator("[name=file]").set_input_files([b, c])
    d.locator("[data-dk-spremi]").click()
    expect(row.locator(".veza-prilog")).to_have_count(3)
    expect(row).to_contain_text("preskočeni duplikati 1")
    row.locator("[data-dk-dalje]").click()
    expect(q('[data-a=dodaj-doprinos][data-o=B5]')).to_be_focused()
    q("[data-dk-filter=odabrani]").click()
    expect(q("li[data-kod]:visible")).to_have_count(1)
    q("[data-dk-filter=svi]").click()
    q('[data-dk=A3]').click()
    d.locator('[name=file]').set_input_files(tekst("Prilog", "O normi koja se održava u književnom tekstu."))
    expect(d.locator("[name=kod]")).to_have_value("A3")
    expect(d).not_to_contain_text("A15")
    d.locator("[data-dk-spremi]").click()
    expect(q("[data-kriterij=A3] .veza-prilog")).to_have_count(1)
    expect(q("[data-kriterij=A3] [data-a=ubroji-doprinos]")).not_to_be_checked()
    p.reload()
    expect(row.locator(".veza-prilog")).to_have_count(3)
    expect(q(".dk-sazetak")).to_contain_text("Ubrojeno 1 od")
    p.click('nav [href="#opci"]')
    t = q('[data-uvjet=nastava]')
    t.locator("[data-opci-dokaz=nastava]").click()
    files = [tekst("Potvrda " + str(i), "Izvedena nastava 2023./2024.\nUkupno " + h + " norma sati / " + r + " radnih sati")
             for i, (h, r) in enumerate([("45,5", "118"), ("68", "169")])]
    d.locator("[name=file]").set_input_files(files)
    d.locator("[data-dk-spremi]").click()
    expect(t.locator("[data-dk-postojeci]")).to_have_count(2)
    for h, r in [("45,5", "118"), ("68", "169")]:
        t.locator("[data-dk-postojeci]").first.click()
        expect(d.locator("[name=norma_sati]")).to_have_value(h)
        expect(d.locator("[name=radni_sati]")).to_have_value(r)
        expect(d.locator("[name=razdoblje]")).to_have_value("2023./2024.")
        expect(d.locator("[name=normi_kumulativno]")).to_have_value("")
        expect(d.locator("[name=potpun]")).to_be_disabled()
        d.locator("[name=potvrdi]").check()
        d.locator(".dk-potvrda .puni").click()
        expect(d).to_have_count(0)
    expect(t).not_to_contain_text("Za pregled odaberite")
    p.reload()
    expect(t.locator(".od-sadrzaj")).to_have_count(2)
    expect(t.locator('[data-k=normi_kumulativno]')).to_have_value("")
    expect(t.locator('[data-k=normi_nakon_izbora]')).to_have_value("")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    p.click('nav [href="#izvjesce"]')
    word = word_text(download(p, "izradi-izvjesce"))
    assert "Norma-sati · 45,5" in word and "Radni sati · 169" in word
    p.click('nav [href="#arhiva"]')
    archive = download(p, "preuzmi-arhivu")
    with ZipFile(BytesIO(archive)) as z:
        saved = [z.read(n) for n in z.namelist() if n.startswith("prilozi/")]
        assert len(saved) == 8
        assert all(saved.count(f["buffer"]) == 1 for f in [a, b, c, *files])
    other = browser.new_page()
    other.goto(url)
    otvori_arhivu(other).set_input_files({"name":"kopija.zip", "mimeType":"application/zip", "buffer":archive})
    expect(other.locator("h1")).to_have_text("Moji podaci")
    other.click('nav [href="#doprinosi"]')
    expect(other.locator("[data-kriterij=B4] .veza-prilog")).to_have_count(3)
    other.click('nav [href="#opci"]')
    expect(other.locator("[data-uvjet=nastava] .od-sadrzaj")).to_have_count(2)
    # Nečitljiv sken se i dalje može spremiti, otvoriti i provjeriti poslije.
    p.click('nav [href="#opci"]')
    t.locator("[data-opci-dokaz=nastava]").click()
    p.evaluate("()=>{ZVANJE.ocr.read=async()=>''}")
    d.locator("[name=file]").set_input_files({
        "name":"Blijeda potvrda.pdf","mimeType":"application/pdf","buffer":b"%PDF-1.4  %blank"})
    expect(d.locator("[data-dk-spremi]")).to_be_enabled()
    d.locator("[data-dk-spremi]").click()
    expect(t.locator("[data-dk-postojeci]")).to_have_count(1)
    expect(t.locator(".od-sadrzaj")).to_have_count(2)
    assert not errors, errors
    other.close()
    ctx.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        for width in (1280, 390):
            run(browser, width)
        browser.close()
        print("Preglednik · više priloga, duplikati, sljedeći kriterij, pojedinačna satnica, Word i ZIP · prošlo")
