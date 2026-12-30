"""Usporedba arhive prije zamjene, provjera izvornika i povijest lokalnog predmeta."""
import json
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from isprave import download, enter
from pocetak import arhiva_predmeta, zapocni


URL = (Path(__file__).resolve().parents[2] / "index.html").as_uri()
NAME = '[data-a="pristupnik"][data-k="ime"]'
KEY = "zvanje_predmet_v2:primjer-izmisljeni"


def original(browser):
    p = browser.new_page(offline=True)
    p.goto(URL)
    zapocni(p, datum="14/02/2023")
    enter(p, NAME, "Prva Proba")
    p.click('nav [href="#doprinosi"]')
    p.click("#katalog [data-dk=B4]")
    d = p.locator("dialog.dk")
    d.locator("[name=file]").set_input_files({
        "name": "urednica.txt", "mimeType": "text/plain",
        "buffer": "Prva Proba bila je urednica časopisa Ogled 2024. i 2025.".encode()})
    d.locator("[name=potpun]").check()
    d.locator("[name=ubroji]").check()
    d.locator("[name=potvrdi]").check()
    d.locator(".dk-potvrda [type=submit]").click()
    expect(p.locator("[data-kriterij=B4] [data-a=stanje-doprinosa]")).to_have_value("dokumentirano")
    arhiva_predmeta(p)
    expect(p.locator("#pv-provjera")).to_contain_text("2 od 2")
    archive = download(p, "preuzmi-arhivu")
    with ZipFile(BytesIO(archive)) as z:
        metadata = z.read("predmet.json")
    assert "povijest" not in json.loads(metadata)
    assert "povijest" not in json.loads(metadata)["predmet"]
    p.close()
    # U drugoj kopiji uređujemo izmišljene podatke o ispravi 15 i kolegiju.
    # ZIP uz zapis sadrži i potvrdu, a u JSON-u nema datoteka.
    raw = b"Potvrda za oglednu recenziju A1."
    h = sha256(raw).hexdigest()
    obj = json.loads(metadata)
    case = obj["predmet"]
    case["evidencija"] = {"15": {"stanje": "zaprimljeno", "dokazi": [
        {"prilog": "izvor15", "naziv": "primjer15.txt", "id": "p15", "vrsta": "text/plain",
         "velicina": len(raw), "sha256": h}]}}
    case["recenzije"] = [{"uid": "r1", "oznaka": "R1", "vrsta": "potvrda", "datum": "2025-03-19",
                          "casopis": "Izmišljeni godišnjak", "izvori": [h]}]
    case["recenzije_primijeni"] = True
    case["opci_uvjeti"]["nastava"]["redovi"] = [
        {"kolegij": "Izmišljeni predmet", "godina": "2025", "radni_sati": 125}]
    metadata = json.dumps(obj).encode()
    stream = BytesIO()
    with ZipFile(BytesIO(archive)) as old, ZipFile(stream, "w") as new:
        for name in old.namelist():
            new.writestr(name, metadata if name == "predmet.json" else old.read(name))
        new.writestr("prilozi/izvor15__primjer15.txt", raw)
    return ({"name": "podaci.json", "mimeType": "application/json", "buffer": metadata},
            {"name": "prilozi.zip", "mimeType": "application/zip", "buffer": stream.getvalue()})


def run(browser, width, podaci, prilozi):
    ctx = browser.new_context(offline=True, viewport={"width": width, "height": 780})
    errors = []
    p = ctx.new_page()
    p.on("pageerror", lambda err: errors.append(err.message))
    p.set_default_timeout(6500)
    p.goto(URL)
    q = p.locator
    zapocni(p, datum="10/03/2022")
    enter(p, NAME, "Druga Proba")
    upload = arhiva_predmeta(p)
    d = q("#pv-usporedba")
    before = p.evaluate("JSON.stringify(localStorage)")
    files = "async () => (await ZVANJE.datoteke.popis()).length"
    upload.set_input_files(podaci)
    expect(d.locator(".pv-paznja h3")).to_be_in_viewport()
    d.locator("summary").click()
    for text in ["Prva Proba", "Druga Proba", "Nedostaju prilozi", "urednica.txt", "nova provjera", "B4",
                 "Recenzija R1 · nedostupni izvori uz stavku 15", "Radni sati po kolegijima — → 125"]:
        expect(d).to_contain_text(text)
    assert d.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    expect(q("#pv-primijeni")).to_be_in_viewport()
    q("#pv-odustani").click()
    expect(q("#arhiva-poruka")).to_contain_text("otkazano")
    assert p.evaluate("JSON.stringify(localStorage)") == before
    upload.set_input_files(prilozi)
    expect(d).to_contain_text("Prilozi u kopiji · 3 od 3")
    expect(d).to_contain_text("Dokumentirani doprinosi 0 → 1")
    expect(d).to_contain_text("Potvrđene recenzije u razdoblju bez primjene popisa → 1")
    expect(d).not_to_contain_text("nedostupni izvori")
    assert p.evaluate(files) == 0
    p.keyboard.press("Escape")
    expect(d).to_have_count(0)
    assert p.evaluate(files) == 0 and p.evaluate("JSON.stringify(localStorage)") == before

    # Odluka na zaslonu zastarjela je nakon spremanja u drugoj kartici.
    druga = ctx.new_page()
    druga.goto(URL)
    upload.set_input_files(prilozi)
    expect(d).to_be_visible()
    enter(druga, '[data-a="pristupnik"][data-k="ustanova"]', "Ogledno sveučilište")
    q("#pv-primijeni").click()
    expect(q("#arhiva-poruka")).to_contain_text("Ponovno odaberite kopiju")
    assert p.evaluate(files) == 0
    druga.close()
    if width == 1280:
        # Neuspjeli upis druge datoteke vraća nas na početno stanje.
        p.evaluate("""() => {
            const d = ZVANJE.datoteke;
            window.save = d.spremi;
            let n = 0;
            d.spremi = (...args) => {
                if (++n === 2) throw Error("Nema prostora.");
                return save(...args);
            };
        }""")
        upload.set_input_files(prilozi)
        q("#pv-primijeni").click()
        expect(q("#arhiva-poruka")).to_contain_text("Nema prostora")
        p.wait_for_function("async () => (await ZVANJE.datoteke.popis()).length === 0")
        p.evaluate("() => {ZVANJE.datoteke.spremi=window.save}")

    upload.set_input_files(prilozi)
    q("#pv-primijeni").click()
    expect(q(NAME)).to_have_value("Prva Proba")
    p.reload()
    arhiva_predmeta(p)
    expect(q("#pv-provjera")).to_contain_text("3 od 3")
    q("#pv-povijest summary").click()
    expect(q("#pv-povijest")).to_contain_text("Učitana arhiva")
    expect(q("#pv-povijest")).to_contain_text("Prilozi u zapisu 0 → 3")
    expect(q("#pv-povijest")).to_contain_text("Primjena popisa recenzija")
    expect(q("#pv-povijest")).to_contain_text("Radni sati po kolegijima")
    expect(q("#pv-povijest")).not_to_contain_text("Prva Proba")
    expect(q("#pv-povijest")).not_to_contain_text("urednica.txt")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    p.click('nav [href="#izvjesce"]')
    q("[data-a=uvoz-kopije]").set_input_files(podaci)
    expect(d).to_contain_text("Dostupno samo u ovom pregledniku · 3")
    q("#pv-odustani").click()
    expect(q("#kopija-poruka")).to_contain_text("otkazano")
    arhiva_predmeta(p)
    if q("#pocetak-kopije").get_attribute("open") is None:
        q("#pocetak-kopije summary").click()
    restore = q("#pocetak-kopije [data-a=vrati-kopiju]").first
    before = p.evaluate("JSON.stringify(localStorage)")
    restore.click()
    expect(d).to_contain_text("Sačuvana kopija")
    expect(d).to_contain_text("Recenzije · R1")
    expect(d).to_contain_text("B4")
    q("#pv-odustani").click()
    expect(q("#kopija-poruka")).to_contain_text("otkazano")
    assert p.evaluate("JSON.stringify(localStorage)") == before
    if width == 1280:
        # Nova kopija na početku popisa ne smije promijeniti odabranu kopiju.
        restore.click()
        expect(d).to_be_visible()
        p.evaluate("""k => {
            const rows = JSON.parse(localStorage[k]);
            rows.unshift({...rows[0], vrijeme:new Date().toISOString()});
            localStorage[k] = JSON.stringify(rows);
        }""", KEY + ":kopije")
        q("#pv-primijeni").click()
        expect(q("#kopija-poruka")).to_contain_text("Ponovno odaberite kopiju")
        expect(q(".nav-predmet")).to_contain_text("Prva Proba")
    restore.click()
    q("#pv-primijeni").click()
    expect(q("#pocetak-poruka")).to_contain_text("Kopija je vraćena")
    expect(q(NAME)).to_have_value("Druga Proba")
    expect(q('[data-a="pristupnik"][data-k="ustanova"]')).to_have_value("Ogledno sveučilište")
    arhiva_predmeta(p)
    p.once("dialog", lambda dialog: dialog.accept())
    q("[data-a=novi-predmet]").click()
    expect(q(NAME)).to_have_value("")
    assert not p.evaluate("k => JSON.parse(localStorage[k]).povijest", KEY)
    assert not errors, errors
    ctx.close()


def nepotpuna(browser, podaci):
    p = browser.new_page(offline=True)
    p.goto(URL)
    zapocni(p, datum="14/02/2023")
    arhiva_predmeta(p).set_input_files(podaci)
    p.locator("#pv-primijeni").click()
    expect(p.locator("#pocetak-poruka")).to_contain_text("Nedostupnih priloga: 3")
    case = p.evaluate("k => JSON.parse(localStorage[k]).predmet", KEY)
    assert case["recenzije"][0]["nedostupni"] == case["recenzije"][0]["izvori"]
    assert case["doprinosi"][0]["stanje"] == "za_potvrdu" and not case["doprinosi"][0]["ubrojen"]
    arhiva_predmeta(p)
    expect(p.locator("#pv-provjera")).to_contain_text("Nedostaje primjer15.txt")
    assert p.evaluate("""k => {
        let previous = JSON.parse(localStorage[k]);
        const score = data => ZVANJE.motor.ocijeniPredmet(data,ZVANJE.pravila,'2026-01-01');
        for (let i=0; i<24; i++) {
            const updated = {...previous, spremljeno:new Date(2026,1,1,6,i).toISOString()};
            ZVANJE.povijest.zabiljezi(updated,previous,previous.predmet,'Učitana arhiva',score);
            previous = updated;
        }
        return previous.povijest.length === 20 && previous.povijest[0].vrijeme === previous.spremljeno;
    }""", KEY)
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            inputs = original(browser)
            nepotpuna(browser, inputs[0])
            for width in (1280, 360):
                run(browser, width, *inputs)
        finally:
            browser.close()
        print("Arhiva · provjera priloga, usporedba, otkazivanje, druga kartica, povrat i povijest · prošlo")
