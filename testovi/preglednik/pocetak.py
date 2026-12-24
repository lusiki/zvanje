"""Ulaz u probni predmet s izričitim izborom radnog mjesta i polja."""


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
