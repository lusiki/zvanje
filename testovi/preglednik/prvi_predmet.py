"""Prvi ručni predmet za područje bez popisa polja, od unosa do vraćanja kopije."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from isprave import download, enter, word_text


def run(browser):
    page = browser.new_page(viewport={"width": 390, "height": 844}, accept_downloads=True)
    page.set_default_timeout(6000)
    loc = page.locator
    page.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    loc('[data-a="brza"][data-k="polje"]').select_option("1|")
    loc('[data-a="novi-predmet"]').click()
    expect(loc('h1')).to_have_text("Moji podaci")
    loc('nav a[href="#izvjesce"]').click()
    expect(loc("h1")).to_have_text("Nacrt bez bodovanja")

    def person(key):
        return f'[data-a="pristupnik"][data-k="{key}"]'

    name, institution, field = map(person, ("ime", "ustanova", "polje"))
    procedure, bio = '[data-odbor="postupak"]', '[data-odbor="zivotopis"]'
    expect(loc(field)).to_have_value("")
    for selector, value in [(name, "Nika Proba"), (institution, "Probno sveučilište"),
                            (field, "geofizika"), (procedure, "Izbor u zvanje docenta")]:
        enter(page, selector, value)
        expect(loc(selector)).to_have_value(value)

    def jump(section, target):
        loc(f'main a[href="#izvjesce-{section}"]').first.click()
        expect(loc(target)).to_be_visible()
        expect(loc(target)).to_be_focused()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    jump("isprave", "#rl-odabir")
    jump("tekst", bio)
    enter(page, bio, "Istražuje promjene razine mora.")
    jump("izvoz", "#izvjesce-izvoz")
    document = word_text(download(page, "izradi-izvjesce"))
    report = " ".join(document.split("PRILOZI I RADNI LIST ZA DOPUNE")[0].split())
    for phrase in ["Nika Proba", "Probno sveučilište", "geofizika", "Izbor u zvanje docenta",
                   "Istražuje promjene razine mora.", "Ručni nacrt"]:
        assert phrase in report, phrase
    assert "Radni zbroj" not in report
    assert "ekonomij" not in document.lower() and "društvenim znanostima" not in document.lower()

    page.reload()
    expect(loc(field)).to_have_value("geofizika")
    loc('nav a[href="#pocetak"]').click()
    page.on("dialog", lambda dialog: dialog.accept())
    loc("summary",has_text="Privatnost i novi početak").click()
    loc('[data-a="novi-predmet"]').click()
    expect(loc(name)).not_to_have_value("Nika Proba")
    loc('nav a[href="#izvjesce"]').click()
    loc('[data-a="vrati-kopiju"]').first.click()
    expect(loc(name)).to_have_value("Nika Proba")
    expect(loc(field)).to_have_value("geofizika")
    jump("tekst", bio)
    expect(loc(bio)).to_have_value("Istražuje promjene razine mora.")
    page.close()
    print("Preglednik · prvi ručni predmet, poveznice, Word i vraćanje kopije · prošlo")


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser)
        finally:
            browser.close()
