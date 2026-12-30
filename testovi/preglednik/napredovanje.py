"""Ulaz bez oglednih podataka, osobni pregled i raniji format pohrane."""
from datetime import datetime, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from isprave import enter

URL = (Path(__file__).resolve().parents[2] / "index.html").as_uri()


def run(browser, width):
    p = browser.new_page(viewport={"width": width, "height": 850})
    p.set_default_timeout(5000)
    p.clock.set_fixed_time(datetime(2026, 12, 24, 10, tzinfo=timezone.utc))
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    q = p.locator
    for suffix in ["#pregled", "#radovi-N1", "#izvjesce-izvoz", "#pocetak"]:
        p.goto(URL + suffix)
        expect(q("h1")).to_have_text("Pratite svoje napredovanje")
        assert not any(word in p.inner_text("body").lower()
                       for word in ("ana primjer", "izvješ", "nacrt", "word", "ogledni predmet"))
        assert p.evaluate("!localStorage.length && !ZVANJE.predmet.radovi.length")
        assert p.evaluate("!performance.getEntriesByType('resource').some(r=>r.name.includes('primjer.js'))")
    q('[data-a="novi-predmet"]').click()
    expect(q('[data-a=odgovor][data-k=sadasnje]')).to_have_value("")
    expect(q('[data-a=odgovor][data-k=ciljno]')).to_have_value("")
    expect(q('[data-a=odgovor][data-k=podrucje]')).to_have_value("")
    expect(q('[data-a=odgovor][data-k=vrsta_mjesta]:checked')).to_have_count(0)
    enter(p, '#pocetak-podaci [data-k="ime"]', "Mira Proba")
    q('.nav-veze [href="#radovi"]').click()
    q('[data-a="dodaj-rad"]').click()
    title = "Terenska istraživanja i nastava"
    enter(p, '#uredjivac [data-k="naslov"]', title)
    q('.nav-veze [href="#pregled"]').click()
    summary = q(".napredovanje")
    expect(summary.locator("strong")).to_have_text(["1", "—", "Odaberite mjesto"])
    expect(q(".moji-radovi")).to_contain_text(title)
    q(".moji-radovi li a").click()
    expect(q('#uredjivac [data-k="naslov"]')).to_have_value(title)
    q('.nav-veze [href="#pocetak"]').click()
    q('[data-a=odgovor][data-k=vrsta_mjesta][value=znanstveno-nastavno]').check()
    q('[data-a=odgovor][data-k=sadasnje]').select_option("docent")
    q('[data-a=odgovor][data-k=podrucje]').select_option("5")
    expect(q('[data-a=odgovor][data-k=polje]')).to_have_value("")
    q('[data-a=odgovor][data-k=polje]').select_option("5.02")
    enter(p, "#izbor-odgovor", "25/12/2022")
    q('[data-a="primijeni-odgovore"]').click()
    q('.nav-veze [href="#pregled"]').click()
    expect(summary.locator("strong")).to_have_text(["1", "—", "Za 1 dan"])
    expect(summary).to_contain_text("Najranije pokretanje postupka")
    expect(summary).to_contain_text("nema automatskog bodovanja")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    summary.locator('[href="#pregled-rokovi"]').click()
    expect(q("#pregled-rokovi")).to_be_focused()
    start = q('#pregled-rokovi input[data-k="datum_pokretanja"]')
    start.fill("2027-01-15")
    start.blur()
    expect(q(".rok-tijek")).to_contain_text("Planirano pokretanje postupka")
    expect(summary.locator("strong")).to_have_text(["1", "—", "Za 1 dan"])
    start.fill("")
    start.blur()
    expect(q(".rok-tijek")).not_to_contain_text("Planirano pokretanje postupka")
    # Datum se upisuje kao u tekstu. Stari oblik s kosom crtom i dalje vrijedi, a neispravan upis ne mijenja spremljeno.
    typed = q("#pregled-rokovi .datum-tekst")
    expect(typed).to_have_attribute("placeholder", "d. m. gggg.")
    expect(typed).to_have_value("")
    typed.fill("15/01/2027")
    typed.blur()
    expect(typed).to_have_value("15. 1. 2027.")
    expect(start).to_have_value("2027-01-15")
    expect(q(".rok-tijek")).to_contain_text("Planirano pokretanje postupka")
    typed.fill("31. 2. 2027.")
    typed.blur()
    expect(typed).to_have_attribute("aria-invalid", "true")
    expect(q("#pregled-rokovi .izbor-uputa")).to_contain_text("na primjer 15. 3. 2022.")
    expect(start).to_have_value("2027-01-15")
    typed.fill("16. 1. 2027.")
    typed.blur()
    expect(start).to_have_value("2027-01-16")
    expect(typed).not_to_have_attribute("aria-invalid", "true")
    start.fill("2027-01-15")
    start.blur()
    expect(typed).to_have_value("15. 1. 2027.")
    typed.fill("")
    typed.blur()
    expect(start).to_have_value("")
    expect(q(".rok-tijek")).not_to_contain_text("Planirano pokretanje postupka")
    # Cijeli osobni predmet spremljen uz predložak iz 2.21 mora ostati čitljiv.
    p.evaluate("""() => {
        const key=ZVANJE.pohrana.kljuc(ZVANJE.predmet.id);
        const record=JSON.parse(localStorage.getItem(key));
        if (record.predmet.postupak.nepotpun) throw Error("Odabir nije dovršen");
        record.izvor_otisak="7f7e846cee18b711:12637";
        localStorage.setItem(key,JSON.stringify(record));
    }""")
    p.reload()
    expect(q(".nav-predmet b")).to_have_text("Mira Proba")
    expect(q(".moji-radovi")).to_contain_text(title)
    expect(summary.locator("strong")).to_have_text(["1", "—", "Za 1 dan"])
    q('.nav-veze [href="#pocetak"]').click()
    expect(q('[data-a=odgovor][data-k=polje]')).to_have_value("5.02")
    expect(q("#izbor-odgovor")).to_have_value("25. 12. 2022.")
    enter(p, '#pocetak-podaci [data-k="ustanova"]', "Sveučilište Proba")
    p.reload()
    expect(q('#pocetak-podaci [data-k="ustanova"]')).to_have_value("Sveučilište Proba")
    expect(summary).to_have_count(0)
    q('.nav-veze [href="#pregled"]').click()
    expect(summary.locator("strong")).to_have_text(["1", "—", "Za 1 dan"])
    # Nečitljiv zapis ostaje dostupan za preuzimanje i prije prvog unosa.
    p.evaluate("localStorage.setItem(ZVANJE.pohrana.kljuc(ZVANJE.predmet.id),'nečitljivo')")
    p.reload()
    expect(q("h1")).to_have_text("Pratite svoje napredovanje")
    q('.poruka [href="#pocetak-kopije"]').click()
    expect(q("#pocetak-kopije summary")).to_be_focused()
    with p.expect_download() as save:
        q('[data-a="preuzmi-spremljenu-kopiju"]').click()
    assert save.value.path().read_text(encoding="utf-8") == "nečitljivo"
    q('[data-a="brza"][data-k="sadasnje"]').select_option("trajni")
    enter(p, "#izbor-brza", "25/12/2022")
    expect(q("body")).not_to_contain_text("Istek sadašnjeg izbora")
    q('[data-a="novi-predmet"]').click()
    q('.nav-veze [href="#pregled"]').click()
    expect(summary.locator("strong")).to_have_text(["0", "—", "Trajni izbor"])
    expect(q(".rok-tijek")).not_to_contain_text("Najranije pokretanje postupka")
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            for width in (360, 1280):
                run(browser, width)
            print("Preglednik · napredovanje, unos bez polja, rokovi i ranija pohrana · prošlo")
        finally:
            browser.close()
