"""Početna kartica ne smije prebrisati predmet koji je započet u drugoj kartici."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def run(browser):
    root = Path(__file__).resolve().parents[2]
    url = "https://zvanje.test/"
    ctx = browser.new_context()
    ctx.route("**/*", lambda r: r.fulfill(path=root / (r.request.url[len(url):] or "index.html"))
              if r.request.url.startswith(url) else r.abort())
    first, second, stale = (ctx.new_page() for _ in range(3))
    # U trećoj kartici klik će stići prije obavijesti o promjeni pohrane.
    stale.add_init_script("window.addEventListener('storage', e => e.stopImmediatePropagation())")
    start = '[data-a="novi-predmet"]'
    name = '[data-a="pristupnik"][data-k="ime"]'
    for page in (first, second, stale):
        page.goto(url)
        expect(page.locator(start)).to_have_text("Započni svoj predmet")
    second.locator('[data-a="brza"][data-k="datum"]').focus()
    first.locator(start).click()
    expect(second.locator(name)).to_be_visible()
    first.locator(name).fill("Ivana Proba")
    first.locator(name).blur()
    expect(second.locator(name)).to_have_value("Ivana Proba")
    expect(stale.locator(start)).to_have_text("Započni svoj predmet")
    stale.locator(start).click()
    expect(stale.locator(name)).to_have_value("Ivana Proba")
    field = second.locator('[data-a="pristupnik"][data-k="ustanova"]')
    field.fill("Sveučilište Proba")
    field.blur()
    expect(first.locator("input[data-k=ustanova]")).to_have_value("Sveučilište Proba")
    stale.locator(start).click()
    expect(stale.locator("input[data-k=ustanova]")).to_have_value("Sveučilište Proba")
    first.reload()
    expect(first.locator(name)).to_have_value("Ivana Proba")
    expect(first.locator("input[data-k=ustanova]")).to_have_value("Sveučilište Proba")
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
