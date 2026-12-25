"""Uvoz iz izmišljenog javnog profila. Nijedan zahtjev ne izlazi na mrežu."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni


def run(browser, width):
    root = Path(__file__).resolve().parents[2]
    pages = "https://lusiki.github.io/zvanje/"
    api = "http://127.0.0.1:41763/api/crosbi"
    calls, errors = [], []
    records = [10, 11, 12]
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
        if data == {"osoba": 456} and calls.count(data) == 1:
            return route.fulfill(status=502, headers=headers, json={})
        if data == {"osoba": 456}:
            return route.fulfill(headers=headers, json={"id":456,"ime":"Drugo Ime","radovi":[]})
        if data == {"osoba": 123}:
            return route.fulfill(headers=headers, json={"id": 123, "ime": "Ana Proba",
                "radovi": [{"id": n, "godina": 2025} for n in records]})
        assert data == {"osoba": 123, "publikacija": data["publikacija"]}
        n = data["publikacija"]
        if n == 11 and calls.count(data) == 1:
            return route.fulfill(status=502, headers=headers, json={})
        return route.fulfill(headers=headers, json={"id": n, "naslov": f"Pokus {n}",
            "autori": "Proba, Ana; Primjer, Ivo; Uzorak, Nika", "casopis": "Izmišljeni časopis",
            "vrsta": "Prilog u časopisu", "tip": "Izvorni znanstveni rad", "status": "Objavljeno",
            "uloge": ["urednik" if n == 10 else "autor"], "indeksi": ["Scopus", "ERIH+"],
            "poveznice": ["https://journal.example.org/article", "javascript:void(0)"],
            "sazetak": "<img src=bad> Tekst", "doi": "10.0000/primjer" if n != 10 else ""})

    ctx.route("**/*", serve)
    p.goto(pages + "?citac=lokalni#pocetak")
    loc = p.locator
    zapocni(p)
    loc('[data-a="pristupnik"][data-k=ime]').fill("Drugo Ime")
    link = "https://www.croris.hr/osobe/profil/123"
    loc('[data-a="pristupnik"][data-k=croris]').fill(link)
    date = loc('input[data-a=odgovor][data-k=datum_posljednjeg_izbora]')
    date.press_sequentially("13/12/2021")
    expect(date).to_have_value("13/12/2021")
    loc('[data-a=primijeni-odgovore]').click()
    expect(loc('nav [href="#radovi"]')).to_have_attribute("aria-current","page")
    p.reload()
    loc('nav [href="#pocetak"]').click()
    expect(date).to_have_value("13/12/2021")
    date.fill("31/02/2021")
    loc('[data-a=primijeni-odgovore]').click()
    expect(date).to_be_focused()
    expect(loc("#putovi-primjena")).to_contain_text("Provjerite datum")
    date.fill("13. 12. 2021.")
    loc('nav [href="#radovi"]').click()
    expect(loc('main')).to_contain_text("Posljednji izbor · 13. 12. 2021.")
    expect(loc("#cb-profil")).to_have_value(link)
    expect(loc('#cb-panel a[target="_blank"]').first).to_have_attribute("href", link)
    expect(loc("#cb-lokalno")).to_be_checked()
    assert not calls
    loc("#cb-pokreni").click()
    expect(loc("#cb-osoba-potvrda")).to_be_visible()
    assert calls == [{"osoba": 123}]
    p.keyboard.press("Escape")
    expect(loc("#cb-uvoz")).to_have_count(0)
    loc("#cb-pokreni").click()
    loc("#cb-osoba-potvrda").click()
    expect(loc("#cb-ponovi")).to_be_visible()
    expect(loc("#cb-popis details").first).to_contain_text("CROSBI 11")
    loc("[data-cb-id='12']").uncheck()
    loc("#cb-ponovi").click()
    expect(loc(".cb-stavka")).to_have_count(3)
    assert [c.get("publikacija") for c in calls] == [None, None, 12, 11, 10, 11]
    expect(loc("[data-cb-id='10']")).not_to_be_checked()
    expect(loc("[data-cb-id='11']")).to_be_disabled()
    expect(loc("[data-cb-id='12']")).not_to_be_checked()
    expect(loc("#cb-uvoz [role=status]")).to_contain_text("nacrti bez bodova")
    loc("#cb-preskoceni > summary").click()
    expect(loc("#cb-preskoceni small")).to_contain_text("CROSBI 12 · isti DOI")
    loc("#cb-sve").check()
    expect(loc("[data-cb-id='12']")).to_be_checked()
    expect(loc("[data-cb-id='10']")).not_to_be_checked()
    loc("[data-cb-id='10']").check()
    loc("#cb-sve").uncheck()
    expect(loc("[data-cb-id='10']")).to_be_checked()
    loc("[data-cb-id='10']").uncheck()
    loc("#cb-sve").check()
    expect(loc("#cb-dodaj")).to_contain_text("(1)")
    loc(".cb-stavka summary").first.click()
    expect(loc(".cb-stavka img")).to_have_count(0)
    assert loc("#cb-uvoz").evaluate("el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight+1")
    loc("#cb-dodaj").click()
    expect(loc("#cb-rezultat")).to_contain_text("Dodano u Radove · 1")
    expect(loc("#cb-panel .cb-potvrdi")).to_have_text("Provjeri rad N1")
    p.reload()
    loc("[data-cb-popis]").click()
    loc('[data-a="samo-provjera"]').check()
    expect(loc(".radovi-tablica tbody tr:visible")).to_have_count(1)
    loc('.nav-veze [href="#pregled"]').click()
    loc('.napredovanje [href="#radovi-popis"]').click()
    expect(loc('[data-a="samo-provjera"]')).not_to_be_checked()
    group = loc('[data-a=skupina-rada]')
    include = loc('[data-a=ubroji-rad]')
    expect(group).to_be_visible()
    expect(include).to_be_disabled()
    assert loc(".radovi-tablica").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    group.select_option("a1|Q2")
    expect(include).to_be_enabled()
    p.reload()
    expect(group).to_have_value("a1|Q2")
    expect(include).not_to_be_checked()
    expect(loc(".radovi-tablica")).to_contain_text("U zbroju, 0 radova")
    include.click()
    form = loc("#ru-pregled")
    expect(form.locator("[name=skupina]")).to_have_value("a1|Q2")
    expect(form.locator("[name=ubrojen]")).to_be_checked()
    form.locator("[data-ru=odustani]").click()
    expect(include).not_to_be_checked()
    loc(".cb-potvrdi").first.click()
    expect(form.locator("[name=naslov]")).to_have_value("Pokus 12")
    expect(form.locator("[name=url]")).to_have_value("https://journal.example.org/article")
    expect(form.locator(".cb-izvori a")).to_have_count(2)
    expect(form.locator(".cb-izvori a").first).to_have_attribute("href", "https://www.croris.hr/crosbi/publikacija/resolve/croris/12")
    expect(form.locator("[name=autori]")).to_have_value("Ana Proba\nIvo Primjer\nNika Uzorak")
    expect(form.locator("[name=broj_autora]")).to_have_value("3")
    expect(form.locator("[name=status_objave]")).to_have_value("objavljen")
    expect(form.locator("[name=baza]")).to_have_value("scopus")
    expect(form.locator("[name=recenziran]")).to_have_value("")
    expect(form.locator("#ru-nedostaje")).to_contain_text("recenziju, autorstvo i ranije bodovanje")
    expect(form.locator("#ru-bodovanje")).to_contain_text("Bodovi prije ograničenja")
    assert form.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    form.locator("[data-ru=prvo]").click()
    expect(form.locator("[name=recenziran]")).to_be_focused()
    form.locator("[type=submit]").click()
    expect(form.locator("[aria-invalid=true]")).to_have_count(3)
    expect(form.locator("[name=recenziran]")).to_be_focused()
    expect(form.locator("#ru-pomoc-uloga")).to_contain_text("Suautor ili Glavni autor")
    expect(form.locator("#ru-pomoc-recenziran")).to_be_in_viewport()
    form.locator("[name=uloga]").select_option("koautor")
    expect(form.locator("[aria-invalid=true]")).to_have_count(2)
    form.locator("[name=skupina]").select_option("a3|")
    form.locator("[name=baza]").select_option("np")
    form.locator("[name=hrvatski]").check()
    draft = 'Moja dopuna <img src=bad> "primjer"'
    form.locator("[name=sazetak]").fill(draft)
    form.locator("[name=ubrojen]").check()
    form.locator("[data-ru=nacrt]").click()
    expect(form).to_have_count(0)
    p.reload()
    expect(group).to_have_value("a3|")
    expect(include).not_to_be_checked()
    expect(loc(".radovi-tablica")).to_contain_text("U zbroju, 0 radova")
    expect(loc("#cb-panel .cb-potvrdi")).to_have_text("Nastavi provjeru rada N1")
    loc(".cb-potvrdi").first.click()
    expect(form.locator("[name=uloga]")).to_have_value("koautor")
    expect(form.locator("[name=baza]")).to_have_value("np")
    expect(form.locator("[name=hrvatski]")).to_be_checked()
    expect(form.locator("[name=sazetak]")).to_have_value(draft)
    expect(form.locator("img")).to_have_count(0)
    expect(form.locator("[name=skupina]")).to_have_value("a3|")
    expect(form.locator("[name=ubrojen]")).not_to_be_checked()
    expect(form.locator("[name=recenziran]")).to_have_value("")
    expect(form.locator("[name=ranije_bodovan]")).to_have_value("")
    form.locator("[name=baza]").select_option("scopus")
    form.locator("[name=recenziran]").select_option("da")
    form.locator("[name=uloga]").select_option("koautor")
    form.locator("[name=ranije_bodovan]").select_option("da")
    expect(form.locator("[name=ubrojen]")).to_be_disabled()
    form.locator("[name=ranije_bodovan]").select_option("ne")
    expect(form.locator("#ru-nedostaje")).to_be_hidden()
    if width > 500:
        form.locator("[name=skupina]").select_option("a2|")
        form.locator("[name=ubrojen]").check()
    else:
        form.locator("[name=skupina]").select_option("|")
        expect(form.locator("[name=ubrojen]")).to_be_disabled()
    form.locator("[type=submit]").click()
    expect(loc(".cb-potvrdi")).to_have_count(0)
    p.reload()
    loc("#cb-dodatno > summary").click()
    loc("#cb-pokreni").click()
    loc("#cb-osoba-potvrda").click()
    expect(loc(".cb-stavka input:disabled")).to_have_count(2)
    expect(loc("#cb-preskoceni")).to_contain_text("N1 · isti CROSBI ID")
    expect(loc("#cb-preskoceni")).to_contain_text("N1 · isti DOI")
    expect(loc("#cb-sve")).to_be_hidden()
    expect(loc("#cb-dodaj")).to_be_disabled()
    loc("#cb-odustani").click()
    records.remove(10)
    loc("#cb-pokreni").click()
    loc("#cb-osoba-potvrda").click()
    expect(loc("#cb-uvoz [role=status]")).to_contain_text("Nema novih radova")
    expect(loc("#cb-dodaj")).to_be_hidden()
    expect(loc("#cb-odustani")).to_have_text("Zatvori")
    loc("#cb-odustani").click()
    loc("#cb-dodatno details summary").first.click()
    loc("#cb-profil").fill("456")
    loc("#cb-pokreni").click()
    loc("#cb-ponovi").click()
    expect(loc("#cb-uvoz [role=status]")).to_contain_text("Na profilu nema publikacija")
    loc("#cb-odustani").click()
    row = p.evaluate("""()=>{const z=ZVANJE;return JSON.parse(localStorage.getItem(z.pohrana.kljuc(z.predmet.id))).predmet.radovi[0]}""")
    assert not row["crosbi"]["ceka"] and row["recenziran"] and row["baza"] == "scopus"
    assert "nacrt" not in row["crosbi"] and row["sazetak"] == draft
    assert row["broj_autora"] == 3 and row["hrvatski"] and not row["glavni_autor"]
    if width > 500:
        assert row["ubrojen"] and row["skupina"]=="a2" and row["stanje"]=="za_potvrdu"
        expect(loc(".radovi-tablica")).to_contain_text("U zbroju, 1 rad")
        include.uncheck()
        expect(loc(".radovi-tablica")).to_contain_text("U zbroju, 0 radova")
    else:
        assert not row["ubrojen"] and not row["skupina"]
        group.select_option("a3|")
        expect(include).not_to_be_checked()
        include.check()
        expect(loc(".radovi-tablica")).to_contain_text("U zbroju, 1 rad")
        assert loc(".radovi-tablica").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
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
