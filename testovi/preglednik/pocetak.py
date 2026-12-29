"""Ulaz u probni predmet ili povrat predmeta iz arhive."""


def otvori_arhivu(page):
    """Pri prvom posjetu do arhive se dolazi bez ispunjavanja obrasca."""
    assert page.locator('[data-a="uvoz-arhive"]').count() == 0
    page.get_by_role("button", name="Nastavi na unos").click()
    page.get_by_role("heading", name="Arhiva predmeta").wait_for()
    page.locator("label", has_text="Učitaj predmet iz arhive").wait_for()
    return page.locator('[data-a="uvoz-arhive"]')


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
