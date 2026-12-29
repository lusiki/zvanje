"""Ulaz u probni predmet ili povrat predmeta iz arhive."""
from playwright.sync_api import expect


def arhiva_predmeta(page):
    """Arhiva je zasebna poveznica izvan numeriranih koraka."""
    veza = page.locator('nav a[href="#arhiva"]')
    veza.click()
    expect(veza).to_have_attribute("aria-current", "page")
    expect(page.locator("h1")).to_have_text("Arhiva predmeta")
    expect(page.locator('.nav-veze a[href="#arhiva"], #tijek')).to_have_count(0)
    expect(page.locator("label", has_text="Učitaj predmet iz arhive")).to_be_visible()
    return page.locator('[data-a="uvoz-arhive"]')


def vrati_kopiju(page):
    arhiva_predmeta(page)
    page.locator("#pocetak-kopije > summary").click()
    page.locator('#pocetak-kopije [data-a="vrati-kopiju"]').first.click()
    expect(page.locator('nav a[href="#pocetak"]')).to_have_attribute("aria-current", "page")
    expect(page.locator("#pocetak-poruka")).to_contain_text("Kopija je vraćena")


def otvori_arhivu(page):
    """Pri prvom posjetu do arhive se dolazi bez ispunjavanja obrasca."""
    assert page.locator('[data-a="uvoz-arhive"]').count() == 0
    page.get_by_role("button", name="Nastavi na unos").click()
    expect(page.locator("#pocetak-podaci")).to_be_visible()
    expect(page.locator('[data-a="uvoz-arhive"], [data-a="preuzmi-arhivu"]')).to_have_count(0)
    return arhiva_predmeta(page)


def odaberi_mjesto_i_polje(page, polje="5|5.01", mjesto="docent"):
    page.locator('[data-a="brza"][data-k="sadasnje"]').select_option(mjesto)
    page.locator('[data-a="brza"][data-k="polje"]').select_option(polje)


def zapocni(page, polje="5|5.01", mjesto="docent", datum=None, postupak=None):
    odaberi_mjesto_i_polje(page, polje, mjesto)
    if postupak:
        page.locator('[data-a="brza"][data-k="vrsta"]').select_option(postupak)
    if datum:
        field = page.locator('[data-a="brza"][data-k="datum"]')
        field.fill(datum)
        field.blur()
    page.locator('[data-a="novi-predmet"]').click()
    page.locator('#pocetak-podaci').wait_for()
