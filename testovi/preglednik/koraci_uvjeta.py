"""Slijed dostupnih uvjeta, preskakanje i nastavak bez potvrde."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni


def run(browser, width, polje):
    p = browser.new_page(viewport={"width": width, "height": 790}, offline=True)
    p.set_default_timeout(5000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    q = p.locator
    p.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    zapocni(p, polje=polje, datum="08/04/2023")
    q('nav [href="#opci"]').click()
    selector = q("#opci-odabir")
    expect(selector).to_be_visible()
    options = selector.locator("option").evaluate_all("els=>els.map(e=>e.value)")
    assert options[:2] == ["nastava", "anketa"]
    prev = q('[data-uvjet-smjer="-1"]')
    next_item = q('[data-uvjet-smjer="1"]')

    def check(i):
        expect(selector).to_have_value(options[i])
        expect(q("[data-opci-odjeljak]:visible")).to_have_count(1)
        expect(q("[data-opci-odjeljak]:visible")).to_have_attribute("data-opci-odjeljak", options[i])
        expect(q(".opci-koraci [role=status]")).to_contain_text(f"Stavka {i+1} od {len(options)}")
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
        assert prev.is_disabled() == (i == 0) and next_item.is_disabled() == (i == len(options)-1)

    check(0)
    if polje == "5|5.01":
        expect(q("#opci-norme")).to_have_js_property("open", False)
        expect(q("[data-a=nastava-stanje]")).to_have_value("otvoreno")
        q("#opci-norme > summary").click()
        q("[data-a=nastava][data-k=normi_kumulativno]").fill("1.5")
        q("[data-a=nastava][data-k=normi_kumulativno]").blur()
        expect(q("[data-a=nastava][data-k=normi_kumulativno]")).to_have_value("1,5")
    for i in range(1, len(options)):
        next_item.click()
        check(i)
        if i == 1 and polje == "5|5.01":
            summary = q("[data-a=opci-polje][data-k=anketa]")
            summary.fill("Primjer A, zimski semestar 2025./26., 4,25\nPrimjer B, ljetni semestar 2025./26., 4,50")
            summary.blur()
            expect(summary).to_have_value("Primjer A, zimski semestar 2025./26., 4,25\nPrimjer B, ljetni semestar 2025./26., 4,50")
    selector.select_option("anketa")
    check(1)
    prev.press("Enter")
    check(0)
    p.reload()
    check(0)
    if polje == "5|5.01":
        expect(q("[data-a=nastava][data-k=normi_kumulativno]")).to_have_value("1,5")
        expect(q("[data-a=nastava-stanje]")).to_have_value("otvoreno")
        next_item.click()
        expect(summary).to_have_value("Primjer A, zimski semestar 2025./26., 4,25\nPrimjer B, ljetni semestar 2025./26., 4,50")
        expect(q("[data-a=opci-stanje][data-k=anketa]")).to_have_value("otvoreno")
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        for width, field in [(1280, "5|5.01"), (390, "5|5.01"), (320, "5|5.02")]:
            run(browser, width, field)
        browser.close()
        print("Opći uvjeti · slijed, odabir, povratak i očuvanje vrijednosti · prošlo")
