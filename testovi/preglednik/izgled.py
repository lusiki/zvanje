"""Prijelom, ljestvica slova, polja i gumbi, izbor teksta i tipkovnica uz izmišljeni predmet na pet širina."""
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from pocetak import odaberi_mjesto_i_polje


URL = (Path(__file__).resolve().parents[2] / "index.html").as_uri()
SIZES = [(360, 800), (390, 844), (768, 1024), (1024, 768), (1440, 900)]
TITLE = "Mjerenje pristupačnosti visokoškolskog obrazovanja u manjim sveučilišnim središtima"


def check_sizes(page, screen, selectors):
    for width, height in SIZES:
        page.set_viewport_size({"width": width, "height": height})
        problems = page.evaluate("""async selectors => {
            await document.fonts.ready;
            const problems = [], width = document.documentElement.clientWidth;
            if (document.documentElement.scrollWidth > width + 1) problems.push("širina stranice");
            const nav = document.querySelector(".nav");
            if (nav && width <= 930 && nav.offsetHeight > window.innerHeight / 2)
                problems.push("previsok izbornik");
            const bar = document.getElementById("tijek");
            if (bar) {
                const rect = bar.getBoundingClientRect();
                if (rect.top < 0 || rect.bottom > innerHeight + 1 || bar.scrollWidth > bar.clientWidth + 1)
                    problems.push("koraci izvan prikaza");
            }
            // Slova s jedne ljestvice, polja s donjom crtom i dvije visine gumba. Vlastitu mjeru imaju znak aplikacije i naslov na ulazu.
            const sizes = new Set([12, 14, 16, 19, 27, 35, 48]), weights = new Set([400, 550, 650, 700]);
            for (const el of document.querySelectorAll("#app *")) {
                if (!el.getClientRects().length || el.closest(".znak-rijec, .ulaz-uvod h1, svg")) continue;
                if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
                const style = getComputedStyle(el), size = parseFloat(style.fontSize);
                if (size && !sizes.has(size)) problems.push("slova izvan ljestvice " + size + " " + el.tagName);
                if (size && !weights.has(+style.fontWeight)) problems.push("težina izvan ljestvice " + style.fontWeight + " " + el.tagName);
            }
            const fields = "#app :is(input:not([type=checkbox],[type=radio],[type=file],[type=hidden],.izbor-kalendar), select)";
            for (const el of document.querySelectorAll(fields)) {
                const style = getComputedStyle(el);
                if (el.getClientRects().length && (parseFloat(style.borderTopWidth) || parseFloat(style.borderLeftWidth)))
                    problems.push("polje u okviru " + (el.id || el.name || el.dataset.k || el.className));
            }
            for (const el of document.querySelectorAll("#app .gumb")) {
                if (el.getClientRects().length && ![36, 44].includes(parseFloat(getComputedStyle(el).minHeight)))
                    problems.push("visina gumba " + getComputedStyle(el).minHeight + " " + el.innerText.slice(0, 24));
            }
            for (const selector of ["h1", ...selectors]) {
                const visible = [...document.querySelectorAll(selector)].filter(el => el.getClientRects().length);
                if (!visible.length) problems.push("nije prikazano " + selector);
                for (const el of visible) {
                    const box = el.getBoundingClientRect();
                    if (box.left < -1 || box.right > width + 1) problems.push("izvan zaslona " + selector);
                    // Tekstna polja smiju pomicati dulju upisanu vrijednost.
                    const clipped = ["hidden", "clip"].includes(getComputedStyle(el).overflowY)
                        && el.scrollHeight > el.clientHeight + 1;
                    if (el.clientWidth && !el.matches("input,select,textarea") &&
                        (el.scrollWidth > el.clientWidth + 1 || clipped))
                        problems.push("sadržaj ne stane " + selector + " " + el.innerText.slice(0, 36));
                }
            }
            return problems;
        }""", selectors)
        assert not problems, (screen, width, problems)


def run(browser):
    p = browser.new_page(viewport={"width": 390, "height": 844})
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(5000)
    q = p.locator
    p.goto(URL)
    check_sizes(p, "Ulaz", [".ulaz-grafika", "[data-a=novi-predmet]", "[data-a=brza][data-k=polje]", "#pocetak-brza"])
    assert p.evaluate("""() => [...document.fonts].some(f =>
        f.family.includes('Inter Variable') && f.status === 'loaded')""")
    p.emulate_media(media="print")
    expect(q(".ulaz-grafika")).to_be_hidden()
    p.emulate_media(media="screen")
    odaberi_mjesto_i_polje(p)
    expect(q('[data-a="brza"][data-k="datum"]')).to_have_attribute("placeholder", "d. m. gggg.")
    q('[data-a="brza"][data-k="datum"]').fill("15. 3. 2022.")
    q('[data-a="brza"][data-k="datum"]').blur()
    expect(q('[data-a="brza"][data-k="datum"]')).to_have_value("15. 3. 2022.")
    q("[data-a=novi-predmet]").press("Enter")

    check_sizes(p, "Ručni unos", [".profil-izbor button", ".po-ime input", "#croris-uputa"])
    expect(q(".napredovanje")).to_have_count(0)
    expect(q("#sljedeci")).to_be_hidden()
    q(".profil-izbor [aria-controls=profil]").press("Enter")
    expect(q("#profil-rucno")).to_be_hidden()
    url = q("#profil input[type=url]")
    expect(url).to_be_visible()
    for _ in range(6):
        p.keyboard.press("Tab")
        if url.evaluate("el => el === document.activeElement"):
            break
    expect(url).to_be_focused()
    url.fill("https://primjer.example.org/osoba")
    url.press("ControlOrMeta+a")
    assert url.evaluate("el => el.selectionStart === 0 && el.selectionEnd === el.value.length")
    check_sizes(p, "Podaci", [".profil-izbor [aria-controls=profil]", "#profil input[type=url]", "[data-profil=link]"])

    q('.nav-veze a[href="#radovi"]').press("Enter")
    q('[data-a="dodaj-rad"]').click()
    naslov = q('#uredjivac [data-k="naslov"]')
    naslov.fill(TITLE)
    naslov.blur()
    q('[data-a="zatvori-uredjivanje"]').click()
    expect(q("#radovi-popis")).to_contain_text(TITLE)
    check_sizes(p, "Radovi", ["#radovi-popis", ".radovi-tablica", "[data-kartica]", "#trazi-rad",
                               "[data-a=izvan-vrednovanja]"])
    q('.nav-veze a[href="#pregled"]').press("Enter")
    expect(q(".moji-radovi")).to_contain_text(TITLE)
    check_sizes(p, "Pregled", [".napredovanje strong", ".moji-radovi li", "#pregled-rokovi"])
    q('.nav-veze a[href="#doprinosi"]').press("Enter")
    expect(q("#katalog")).to_be_visible()
    check_sizes(p, "Doprinosi", ["[data-dk-filter]", ".dk-sazetak"])
    check_sizes(p, "Odabir kriterija", ["#dk-trazi", ".katalog .dk-alati", "[data-a=dodaj-doprinos]"])
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser)
            print("Izgled · ljestvica, polja i gumbi na ulazu, podacima, radovima, pregledu i doprinosima na pet širina · prošlo")
        finally:
            browser.close()
