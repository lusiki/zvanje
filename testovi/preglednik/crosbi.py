"""Uvoz iz izmišljenog javnog profila. Nijedan zahtjev ne izlazi na mrežu."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def run(browser, width):
    root = Path(__file__).resolve().parents[2]
    pages = "https://lusiki.github.io/zvanje/"
    api = "http://127.0.0.1:41763/api/crosbi"
    calls, errors = [], []
    ctx = browser.new_context(viewport={"width": width, "height": 900}, service_workers="block")
    p = ctx.new_page()
    p.set_default_timeout(6000)
    p.on("pageerror", lambda e: errors.append(str(e)))

    def serve(route):
        req = route.request
        if req.url.startswith(pages) and req.method == "GET":
            f = (root / (req.url[len(pages):].split("?")[0] or "index.html")).resolve()
            return route.fulfill(path=f) if f.is_relative_to(root) and f.is_file() else route.abort()
        if req.url != api or req.method != "POST":
            errors.append(req.url)
            return route.abort()
        assert req.headers["x-zvanje-user"] == "desktop" and "cookie" not in req.headers
        data = req.post_data_json
        calls.append(data)
        headers = {"Access-Control-Allow-Origin": "https://lusiki.github.io"}
        if data == {"osoba": 123}:
            return route.fulfill(headers=headers, json={"id": 123, "ime": "Ana Proba",
                "radovi": [{"id": n, "godina": 2025} for n in (10, 11, 12)]})
        assert data == {"osoba": 123, "publikacija": data["publikacija"]}
        n = data["publikacija"]
        if n == 11 and calls.count(data) == 1:
            return route.fulfill(status=502, headers=headers, json={})
        return route.fulfill(headers=headers, json={"id": n, "naslov": f"Pokus {n}",
            "autori": "Proba, Ana; Primjer, Ivo", "casopis": "Izmišljeni časopis",
            "vrsta": "Rad u časopisu", "tip": "Znanstveni rad", "status": "Objavljeno",
            "uloge": ["urednik" if n == 10 else "autor"], "indeksi": ["Scopus"],
            "poveznice": ["https://journal.example.org/article", "javascript:void(0)"],
            "sazetak": "<img src=bad> Tekst", "doi": "10.0000/primjer" if n != 10 else ""})

    ctx.route("**/*", serve)
    p.goto(pages + "?citac=lokalni#pocetak")
    loc = p.locator
    loc('[data-a="novi-predmet"]').click()
    loc('[data-a="pristupnik"][data-k=ime]').fill("Drugo Ime")
    link = "https://www.croris.hr/osobe/profil/123"
    loc('[data-a="pristupnik"][data-k=croris]').fill(link)
    loc('nav [href="#radovi"]').click()
    expect(loc("#cb-profil")).to_have_value(link)
    expect(loc("#cb-lokalno")).to_be_checked()
    assert not calls
    loc("#cb-pokreni").click()
    expect(loc("#cb-osoba-potvrda")).to_be_visible()
    assert calls == [{"osoba": 123}]
    p.keyboard.press("Escape")
    expect(loc("#cb-uvoz")).to_have_count(0)
    loc("#cb-pokreni").click()
    loc("#cb-osoba-potvrda").click()
    loc("[data-cb-id='12']").uncheck()
    loc("#cb-ponovi").click()
    expect(loc(".cb-stavka")).to_have_count(3)
    assert [c.get("publikacija") for c in calls] == [None, None, 12, 11, 10, 11]
    expect(loc("[data-cb-id='10']")).not_to_be_checked()
    expect(loc("[data-cb-id='11']")).to_be_disabled()
    expect(loc("[data-cb-id='12']")).not_to_be_checked()
    loc("[data-cb-id='12']").check()
    loc(".cb-stavka summary").first.click()
    expect(loc(".cb-stavka img")).to_have_count(0)
    assert loc("#cb-uvoz").evaluate("el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight+1")
    loc("#cb-dodaj").click()
    expect(loc("#cb-rezultat")).to_contain_text("Dodano u Radove · 1")
    p.reload()
    loc(".cb-potvrdi").first.click()
    form = loc("#ru-pregled")
    expect(form.locator("[name=naslov]")).to_have_value("Pokus 12")
    expect(form.locator("[name=url]")).to_have_value("https://journal.example.org/article")
    expect(form.locator(".cb-izvori a")).to_have_count(2)
    expect(form.locator(".cb-izvori a").first).to_have_attribute("href", "https://www.croris.hr/crosbi/publikacija/resolve/croris/12")
    expect(form.locator("[name=autori]")).to_have_value("Ana Proba\nIvo Primjer")
    expect(form.locator("[name=baza]")).to_have_value("scopus")
    expect(form.locator("[name=recenziran]")).to_have_value("")
    form.locator("[name=recenziran]").select_option("da")
    form.locator("[name=uloga]").select_option("koautor")
    form.locator("[name=ranije_bodovan]").select_option("ne")
    form.locator("[type=submit]").click()
    expect(loc(".cb-potvrdi")).to_have_count(0)
    p.reload()
    loc("#cb-pokreni").click()
    loc("#cb-osoba-potvrda").click()
    expect(loc(".cb-stavka input:disabled")).to_have_count(2)
    expect(loc("#cb-dodaj")).to_be_disabled()
    loc("#cb-odustani").click()
    row = p.evaluate("""()=>{const z=ZVANJE;return JSON.parse(localStorage.getItem(z.pohrana.kljuc(z.predmet.id))).predmet.radovi[0]}""")
    assert not row["crosbi"]["ceka"] and row["recenziran"] and row["baza"] == "scopus"
    assert not row["ubrojen"] and not row["skupina"]
    assert not errors, errors
    ctx.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser, 1360)
            run(browser, 390)
            print("Preglednik · CroRIS, odabir, prekid, ponovni dohvat i potvrda rada · prošlo")
        finally:
            browser.close()
