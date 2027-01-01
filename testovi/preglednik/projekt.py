"""Javni podaci izmišljenog projekta, spremanje bez potvrde i povrat izvornika."""
from io import BytesIO
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from crosbi import ROOT, PAGES, DESKTOP, READER, CORS, static_file
from isprave import download
from pocetak import zapocni, otvori_arhivu

PROJECT = "https://www.croris.hr/projekti/projekt/123"


def run(browser, width):
    base = PAGES if width < 500 else DESKTOP
    reader = READER if base == PAGES else DESKTOP + "api/crosbi"
    errors, calls = [], []

    def serve(route):
        req = route.request
        if req.url.startswith(base) and req.method == "GET":
            return static_file(route, base)
        if req.url != reader or req.method != "POST":
            errors.append(req.url)
            return route.abort()
        assert not {"referer", "cookie"}.intersection(req.headers)
        body = req.post_data_json
        calls.append(body)
        if body == {"projekt": 456}:
            return route.fulfill(status=404, headers=CORS, json={})
        assert body == {"projekt": 123}
        return route.fulfill(headers=CORS, json={
            "id": 123, "naslov": "Pokusna analiza cijena", "akronim": "PAC",
            "pocetak": "01.03.2024", "kraj": "31.12.2025", "osobeResources": "Tajno"
        })

    def width_ok(d):
        assert d.evaluate("el=>el.scrollWidth<=el.clientWidth+1")

    p = browser.new_page(viewport={"width": width, "height": 810})
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.route("**/*", serve)
    p.set_default_timeout(6000)
    p.goto(base)
    zapocni(p, datum="15/03/2022")
    p.click('nav [href="#doprinosi"]')
    d = p.locator("dialog.dk")
    add = p.locator('#katalog [data-dk=B11]:not([data-dk-postojeci])')
    add.click()
    link = d.locator("[name=url]")
    link.fill("0")
    link.press("Enter")
    expect(d.locator("[role=status]")).to_contain_text("broj projekta")
    link.fill(PROJECT + "?lang=hr&privatno=Tajno#podatak")
    expect(d.locator(".dk-projekt-uputa a").first).to_have_attribute("href", PROJECT)
    expect(d.locator(".dk-url button")).to_have_text("Dohvati projekt")
    assert not calls
    width_ok(d)
    link.press("Enter")
    expect(d.locator(".dk-projekt")).to_contain_text("Akronim: PAC")
    expect(d.locator(".dk-projekt")).to_contain_text("31. 12. 2025.")
    expect(d.locator(".dk-izvor a")).to_have_attribute("href", PROJECT)
    expect(d).not_to_contain_text("Tajno")
    expect(d.locator("[name=potvrdi]")).not_to_be_checked()
    expect(p.locator("[data-kriterij=B11]")).to_have_count(0)
    width_ok(d)
    p.keyboard.press("Escape")
    expect(p.locator("[data-kriterij=B11]")).to_have_count(0)
    add.click()
    link.fill("123")
    link.press("Enter")
    d.locator("[data-dk-spremi]").click()
    row = p.locator("[data-kriterij=B11]")
    expect(row.locator("[data-a=ubroji-doprinos]")).not_to_be_checked()
    expect(row.locator(".veza-prilog")).to_have_count(1)
    expect(row.locator("[data-a=doprinos-polje]")).to_have_value("")
    expect(p.locator(".dk-sazetak")).to_contain_text("Ubrojeno 0 od")
    add.click()
    link.fill("456")
    link.press("Enter")
    expect(d.locator("[role=status]")).to_contain_text("zalijepite tekst")
    expect(d.locator("[name=tekst]")).to_be_visible()
    d.locator("[name=tekst]").fill("Naziv projekta: Drugi pokus")
    d.locator("[data-tekst]").click()
    expect(d).to_contain_text("poveznica nije provjerena")
    p.keyboard.press("Escape")
    p.click('nav [href="#arhiva"]')
    data = download(p, "preuzmi-arhivu")
    with ZipFile(BytesIO(data)) as archive:
        files = [archive.read(f) for f in archive.namelist() if f.startswith("prilozi/")]
        assert len(files) == 1 and PROJECT.encode() in files[0] and b"Tajno" not in files[0]
    assert calls == [{"projekt": 123}, {"projekt": 123}, {"projekt": 456}]
    p.close()

    other = browser.new_page(viewport={"width": width, "height": 810}, offline=True)
    other.on("pageerror", lambda e: errors.append(str(e)))
    other.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    other.goto((ROOT / "index.html").as_uri())
    otvori_arhivu(other).set_input_files({"name":"kopija.zip", "mimeType":"application/zip", "buffer":data})
    expect(other.locator("h1")).to_have_text("Moji podaci")
    other.click('nav [href="#doprinosi"]')
    other.locator("[data-kriterij=B11] [data-dk-postojeci]").click()
    expect(other.locator("dialog.dk .dk-projekt")).to_contain_text("Pokusna analiza cijena")
    other.keyboard.press("Escape")
    other.locator('#katalog [data-dk=B11]:not([data-dk-postojeci])').click()
    other.locator("dialog.dk [name=url]").fill("123")
    other.locator("dialog.dk .dk-url button").click()
    expect(other.locator("dialog.dk [name=tekst]")).to_be_visible()
    expect(other.locator("dialog.dk [name=url]")).to_have_value(PROJECT)
    other.close()
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            for width in (1280, 390):
                run(browser, width)
            print("CroRIS projekt · čitači, izvor bez potvrde, ručni unos i ZIP na računalu i telefonu · prošlo")
        finally:
            browser.close()
