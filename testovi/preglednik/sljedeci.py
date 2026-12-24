"""Sljedeći korak kroz sintetički predmet. Vodič ne smije odlučiti, poslati ili preuzeti išta."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

URL = (Path(__file__).resolve().parents[2] / "index.html").as_uri()


def run(browser, width):
    p = browser.new_page(viewport={"width": width, "height": 850})
    p.set_default_timeout(4500)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("download", lambda d: errors.append(d.suggested_filename))
    p.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    q = p.locator
    panel = q("#sljedeci")
    primary = panel.locator(".sk-red button")

    def navigate(screen):
        link = q('.nav-veze a[href="#' + screen + '"]')
        link.click()
        expect(link).to_have_attribute("aria-current", "page")
        expect(primary).to_be_visible()
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")

    def go(id_):
        expect(primary).to_have_attribute("data-sk", id_)
        primary.click()

    def alternative(id_):
        if not panel.locator("details").evaluate("el=>el.open"):
            panel.locator("summary").click()
        panel.locator('[data-sk="' + id_ + '"]').click()

    def enter(key, value):
        field = q('[data-a="pristupnik"][data-k="' + key + '"]')
        field.fill(value)
        field.blur()

    p.goto(URL)
    expect(q("#dobrodoslica-korak")).to_be_visible()
    navigate("pregled")
    go("primjer")
    expect(q('[data-a="novi-predmet"]')).to_be_focused()
    q('[data-a="novi-predmet"]').click()
    go("profil")
    expect(q("#profil input[type=url]")).to_be_focused()
    alternative("osoba")
    expect(q('[data-a=pristupnik][data-k=ime]')).to_be_focused()
    enter("ime", "Ana Proba")
    enter("ustanova", "Ogledno sveučilište")
    enter("croris", "123")
    go("datum")
    expect(q("#izbor-odgovor")).to_be_focused()
    q("#izbor-odgovor").fill("15/03/2022")
    q("#izbor-odgovor").blur()
    go("primijeni")
    apply = q('[data-a="primijeni-odgovore"]')
    expect(apply).to_be_focused()
    apply.click()
    go("uvoz")
    expect(q("#cb-pokreni")).to_be_focused()
    expect(q("#cb-profil")).to_have_value("123")
    p.evaluate("""() => {ZVANJE.veze.crosbi=async data=>data.publikacija?
      {id:1234,naslov:"Model gradskog rasta",autori:"Proba, Ana",uloge:["autor"],godina:2024,
        vrsta:"Rad u časopisu",status:"Objavljeno",doi:"10.0000/grad"}:
      {id:123,ime:"Ana Proba",radovi:[{id:1234,godina:2024}]};}""")
    q("#cb-pokreni").click()
    q("#cb-dodaj").click()
    go("izvjesce-radova")
    expect(q('[data-ri="file"]')).to_be_focused()
    alternative("nacrt")
    expect(q("#ru-pregled")).to_be_visible()
    q("#ru-pregled [name=casopis]").fill("Časopis za provjeru")
    q("[data-ru=nacrt]").click()
    p.reload()
    navigate("pregled")
    go("nacrt")
    expect(q("#ru-pregled [name=casopis]")).to_have_value("Časopis za provjeru")
    q("[data-ru=odustani]").click()
    alternative("izvjesce-radova")
    expect(q('[data-ri="file"]')).to_be_focused()
    q('[data-ri="file"]').set_input_files({"name":"Izvješće.txt","mimeType":"text/plain",
        "buffer":"Rad „Cijene goriva“ vrednovan je u skupini a1 s 1,50 bodova.".encode("utf-8")})
    q('[data-ri=naslov]').fill("Ručno ispravljen naslov")
    go("pregled-uvoza")
    expect(q("[data-ri=naslov]")).to_have_value("Ručno ispravljen naslov")
    q("[data-ri=dismiss]").click()
    q('[data-rz-polje="granica"]').fill("2022-03-15")
    go("datumi")
    expect(q('[data-rz-polje="granica"]')).to_have_value("2022-03-15")
    expect(q('[data-a="raniji"][data-k=a1]')).to_have_value("")
    q('[data-rz-polje="granica"]').fill("")
    for screen in ("doprinosi", "opci"):
        navigate(screen)
        primary.click()
        expect(q("dialog.dk")).to_be_visible()
        p.keyboard.press("Escape")
        expect(q("dialog.dk")).to_have_count(0)
    navigate("dopune")
    primary.click()
    expect(q("#ev-detalji")).to_be_focused()
    navigate("pregled")
    q('[data-sk-uvjet="croris"]').click()
    expect(q('[data-uvjet="croris"]')).to_be_focused()
    q('[data-uvjet="croris"] [data-opci-dokaz=croris]').first.click()
    expect(q('dialog.dk [name=url]')).to_have_value("https://www.croris.hr/osobe/123")
    p.keyboard.press("Escape")
    navigate("izvjesce")
    q('[data-sk-uvjet="nastava"]').click()
    expect(q('[data-uvjet="nastava"]')).to_be_focused()
    alternative("pregled")
    expect(q("#nedostaje")).to_be_focused()
    navigate("kako")
    alternative("izvjesce-izvoz")
    expect(q('[data-a="izradi-izvjesce"]')).to_be_focused()
    q(".sk-povratak").click()
    expect(panel).to_be_focused()
    assert not errors, errors
    p.close()

    p = browser.new_page(viewport={"width": width, "height": 850})
    p.on("pageerror", lambda e: errors.append(str(e)))
    q = p.locator
    p.goto(URL)
    q('[data-a="brza"][data-k="polje"]').select_option("1|")
    q('[data-a="brza-rucno"]').click()
    panel = q("#sljedeci")
    primary = panel.locator(".sk-red button")
    go("izvjesce-naslovnica")
    expect(q('[data-a="pristupnik"][data-k=ime]')).to_be_focused()
    enter("ime", "Ana Proba")
    enter("ustanova", "Ogledno sveučilište")
    go("izvjesce-isprave")
    expect(q("#rl-odabir")).to_be_focused()
    alternative("izvjesce-radovi")
    expect(q('[data-odbor=radovi]')).to_be_focused()
    expect(panel).not_to_contain_text("karijerni zbroj")
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            for width in (1280, 390):
                run(browser, width)
            print("Sljedeći korak · prijedlozi, fokus, nastavak nakon obnove i ručni nacrt · prošlo")
        finally:
            browser.close()
