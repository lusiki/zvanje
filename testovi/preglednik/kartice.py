"""Početna kartica ne smije prebrisati predmet koji je započet u drugoj kartici."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pocetak import arhiva_predmeta, odaberi_mjesto_i_polje


def run(browser):
    root = Path(__file__).resolve().parents[2]
    url = "https://zvanje.test/"
    ctx = browser.new_context()
    ctx.route("**/*", lambda r: r.fulfill(path=root / (r.request.url[len(url):].split("?", 1)[0] or "index.html"))
              if r.request.url.startswith(url) else r.abort())
    first, second, stale = (ctx.new_page() for _ in range(3))
    # U trećoj kartici klik će stići prije obavijesti o promjeni pohrane.
    stale.add_init_script("window.addEventListener('storage', e => e.stopImmediatePropagation())")
    start = '[data-a="novi-predmet"]'
    name = '[data-a="pristupnik"][data-k="ime"]'
    for page in (first, second, stale):
        page.goto(url)
        expect(page.locator("body")).not_to_contain_text("Ana Primjer")
        expect(page.locator(start)).to_have_text("Nastavi na unos")
    odaberi_mjesto_i_polje(first)
    odaberi_mjesto_i_polje(second, polje="5|5.02")
    assert first.evaluate("localStorage.length") == 0
    second.locator('[data-a="brza"][data-k="datum"]').focus()
    first.locator(start).click()
    expect(second.locator(name)).to_be_visible()
    expect(second.locator('select[data-a="odgovor"][data-k="polje"]')).to_have_value("5.01")
    first.locator(name).fill("Ivana Proba")
    first.locator(name).blur()
    expect(second.locator(name)).to_have_value("Ivana Proba")
    expect(stale.locator(start)).to_have_text("Nastavi na unos")
    stale.locator(start).click()
    expect(stale.locator(name)).to_have_value("Ivana Proba")
    expect(stale.locator('select[data-a="odgovor"][data-k="polje"]')).to_have_value("5.01")
    field = second.locator('[data-a="pristupnik"][data-k="ustanova"]')
    field.fill("Sveučilište Proba")
    field.blur()
    expect(first.locator("input[data-k=ustanova]")).to_have_value("Sveučilište Proba")
    arhiva_predmeta(stale)
    stale.locator(start).click()
    expect(stale.locator('nav a[href="#pocetak"]')).to_have_attribute("aria-current", "page")
    expect(stale.locator("input[data-k=ustanova]")).to_have_value("Sveučilište Proba")
    first.reload()
    expect(first.locator(name)).to_have_value("Ivana Proba")
    expect(first.locator("input[data-k=ustanova]")).to_have_value("Sveučilište Proba")
    reopened = ctx.new_page()
    reopened.goto(url)
    expect(reopened.locator(".nav-predmet b")).to_have_text("Ivana Proba")
    expect(reopened.locator("body")).not_to_contain_text("Ana Primjer")
    reopened.click('nav [href="#pregled"]')
    reopened.click('[data-stol="portfelj"]')
    reopened.click("#pf-dodaj")
    reopened.fill("#pf-form [name=rezultat]", "Radna bilješka")
    reopened.focus("#pf-form button[type=submit]")
    first.locator(name).fill("Maja Proba")
    first.locator(name).blur()
    expect(second.locator(".nav-predmet b")).to_have_text("Maja Proba")
    reopened.click("#pf-form button[type=submit]")
    expect(reopened.locator("#pf-greska")).to_contain_text("promijenio")
    expect(reopened.locator("#pf-form [name=rezultat]")).to_have_value("Radna bilješka")
    reopened.once("dialog", lambda d:d.accept())
    reopened.click("#st-zatvori")
    expect(reopened.locator(".nav-predmet b")).to_have_text("Maja Proba")
    ctx.close()
    print("Preglednik · otvaranje predmeta u više kartica · prošlo")


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        run(browser)
        browser.close()
