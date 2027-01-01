"""Nadzorna ploča na Pregledu, brojači rokova i stanje koraka u izborniku, na izmišljenom predmetu."""
from datetime import datetime, timezone
from pathlib import Path
import json
import re
import subprocess
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni

KORIJEN = Path(__file__).resolve().parents[2]
URL = (KORIJEN / "index.html").as_uri()
SPREMI = """([fix, pokretanje, odluka]) => {
  const key = ZVANJE.pohrana.kljuc(ZVANJE.predmet.id);
  const rec = JSON.parse(localStorage.getItem(key));
  rec.predmet = Object.assign({}, rec.predmet, fix, {id: rec.predmet.id, vlastiti: true});
  rec.predmet.postupak.datum_posljednjeg_izbora = "2022-11-15";
  if (pokretanje) rec.predmet.postupak.datum_pokretanja = pokretanje; else delete rec.predmet.postupak.datum_pokretanja;
  if (odluka) rec.predmet.odbor = Object.assign({}, rec.predmet.odbor, {datumSenata: odluka});
  localStorage.setItem(key, JSON.stringify(rec));
}"""


def primjer():
    out = subprocess.run(["node", "-e", "console.log(JSON.stringify(require(process.argv[1])))", str(KORIJEN / "testovi" / "primjer.js")],
                         capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def run(browser, width, fix):
    p = browser.new_page(viewport={"width": width, "height": 850})
    p.set_default_timeout(5000)
    p.clock.set_fixed_time(datetime(2026, 12, 2, 10, tzinfo=timezone.utc))
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    q = p.locator
    p.goto(URL)
    zapocni(p, datum="15. 11. 2022.")

    def otvori(pokretanje=None, adresa="", odluka=None):
        p.evaluate(SPREMI, [fix, pokretanje, odluka])
        p.goto("about:blank")
        p.goto(URL + adresa)

    # Predmet s postupkom otvara se na Pregledu, a izričita adresa i dalje vodi na svoj zaslon.
    otvori()
    expect(q("h1")).to_have_text("Moje napredovanje")
    otvori(adresa="#pocetak")
    expect(q("h1")).not_to_have_text("Moje napredovanje")
    otvori()

    # Svaki uvjet ima redak sa stanjem. Odsječci i legenda daju isti zbroj.
    ploca = q("#pregled-ploca")
    expect(ploca).to_be_visible()
    retci = ploca.locator(".pl-tablica tbody tr")
    expect(retci.first).to_be_visible()
    broj = retci.count()
    assert broj >= 8
    expect(retci).to_have_count(broj)
    expect(ploca.locator(".pl-segmenti i")).to_have_count(broj)
    legenda = [int(x) for x in re.findall(r"\d+", ploca.locator(".pl-legenda").inner_text())]
    assert len(legenda) == 3 and sum(legenda) == broj, legenda
    for i in range(broj):
        red = retci.nth(i)
        assert re.search(r"Dokumentirano|Za potvrdu|Otvoreno", red.locator(".pl-stanje").inner_text())
        assert red.locator("th a").get_attribute("href") in ("#radovi", "#doprinosi", "#opci")
    assert ploca.locator(".pl-traka").count() >= 4
    expect(ploca.locator(".pl-traka .pl-prag").first).to_be_visible()
    expect(retci.filter(has_text="Posebni kriteriji")).to_contain_text("Nedostaje")
    expect(retci.filter(has_text="Bodovi kumulativno").locator(".pl-rezerva")).to_contain_text("+")
    assert not re.search(r"\d\.\d", ploca.locator(".pl-tablica").inner_text()), "decimalna točka na ploči"

    # Rezerva i rizik stanu u nekoliko rečenica. Pokus bez pojedinog rada otvara izračun bodova s otvorenim odabirom radova.
    rizik = ploca.locator(".pl-rizik")
    expect(rizik.locator(".pl-kartice > li").first).to_be_visible()
    expect(q('button[data-stol="racun"]')).to_have_count(1)
    rizik.locator('[data-stol-uz="racun"]').click()
    expect(q("#stol #ob-pokus")).to_have_attribute("open", "")
    assert q("#ob-tablica tbody tr").count() >= 2
    # Sažetak pokusa navodi svaku promijenjenu mjeru, a ne samo prvu.
    q("#ob-tablica [data-ob]:checked").first.click()
    expect(q("#ob-stanje")).to_contain_text("Pokus · 1 izmjena")
    assert q("#ob-stanje").inner_text().count("→") >= 1
    q("#st-zatvori").click()
    expect(q("#stol")).to_have_count(0)

    # Pretraga vodi do retka uvjeta na ploči, a Escape je zatvara i kad je upit upisan.
    p.keyboard.press("Control+k")
    q("#st-upit").fill("bodovi kumulativno")
    q("#st-upit").press("Escape")
    expect(q("#stol")).to_have_count(0)
    p.keyboard.press("Control+k")
    q("#st-upit").fill("bodovi kumulativno")
    q("#st-nalazi li").filter(has_text="Uvjet").first.locator("button").click()
    expect(q('#pregled-ploca [data-uvjet="bodovi_kumulativno"]')).to_be_focused()

    # Na uskom zaslonu rezerva i stanje ostaju u širini zaslona, bez pomicanja u stranu.
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "vodoravno pomicanje"
    if width < 720:
        box = retci.first.locator(".pl-stanje").bounding_box()
        assert box and box["x"] + box["width"] <= width + 1
        box = retci.first.locator(".pl-rezerva").bounding_box()
        assert box and box["x"] >= 0 and box["x"] + box["width"] <= width + 1

    # Stanje koraka zapisano je u atributima. Naziv poveznice ostaje isti.
    veza = q('.nav-veze a[href="#radovi"]')
    expect(veza).to_have_text("Radovi")
    assert veza.get_attribute("data-stanje") in ("otvoreno", "za_potvrdu", "dokumentirano")
    assert veza.get_attribute("title")
    assert re.fullmatch(r"\d+ od %d" % broj, q('.nav-veze a[href="#pregled"]').get_attribute("data-broj"))
    assert q('.nav-veze a[href="#kako"]').get_attribute("data-stanje") is None
    # Broj uz korak samo se crta. Ime poveznice koje čuje čitač zaslona ostaje naziv koraka.
    expect(p.get_by_role("link", name="Pregled", exact=True)).to_have_count(1)
    expect(p.get_by_role("link", name="Radovi", exact=True)).to_have_count(1)

    # Brojači rokova. Prozor za pokretanje otvoren je 17 dana, a rok za dokaze još ne teče.
    brojaci = q("#pregled-brojaci .pl-brojac")
    expect(brojaci.nth(0)).to_contain_text("Otvoren 17 dana")
    expect(brojaci.nth(0)).to_contain_text("za 348 dana")
    expect(brojaci.nth(1)).to_contain_text("Još ne teče")
    expect(q(".pl-koraci")).to_contain_text("Zbroj 173 dana")
    otvori("2026-11-25", "#pregled")
    brojaci = q("#pregled-brojaci .pl-brojac")
    expect(brojaci.nth(0)).to_contain_text("Postupak je pokrenut")
    expect(brojaci.nth(1)).to_contain_text("Još 8 dana")
    expect(brojaci.nth(1)).to_contain_text("10. 12. 2026.")
    assert "tece" in brojaci.nth(1).get_attribute("class")
    otvori("2026-11-30", "#pregled")
    assert "tece" in q("#pregled-brojaci .pl-brojac").nth(1).get_attribute("class")
    otvori("2026-11-19", "#pregled")
    expect(q("#pregled-brojaci .pl-brojac").nth(1)).to_contain_text("Još 2 dana")
    assert "uskoro" in q("#pregled-brojaci .pl-brojac").nth(1).get_attribute("class")
    # Prošli rok piše koliko je dana prošlo i što provjeriti.
    otvori("2026-11-02", "#pregled")
    prosao = q("#pregled-brojaci .pl-brojac").nth(1)
    expect(prosao).to_contain_text("Prošao prije 15 dana")
    expect(prosao).to_contain_text("17. 11. 2026.")
    expect(prosao).to_contain_text("Provjerite s povjerenstvom")
    assert "istekao" in prosao.get_attribute("class")
    assert not re.search(r"\d{4}\.\.", q("#pregled-rokovi").inner_text()), "dvostruka točka"

    # Datum odluke upisan uz izvješće nudi se kao datum pokretanja. Nečitljiv datum se ne nudi.
    otvori(None, "#pregled", "nije datum")
    expect(q('[data-a="pokretanje-iz-odluke"]')).to_have_count(0)
    otvori(None, "#pregled", "25. 11. 2026.")
    ponuda = q('[data-a="pokretanje-iz-odluke"]')
    expect(ponuda).to_contain_text("25. 11. 2026.")
    ponuda.click()
    expect(q("#pregled-brojaci .pl-brojac").nth(1)).to_contain_text("Još 8 dana")
    expect(q('[data-a="pokretanje-iz-odluke"]')).to_have_count(0)
    spremljeno = "JSON.parse(localStorage.getItem(ZVANJE.pohrana.kljuc(ZVANJE.predmet.id))).predmet.postupak.datum_pokretanja"
    p.wait_for_function(spremljeno + " === '2026-11-25'")
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            fix = primjer()
            for width in (390, 1280):
                run(browser, width, fix)
            print("Preglednik · nadzorna ploča, brojači rokova i stanje koraka u izborniku · prošlo")
        finally:
            browser.close()
