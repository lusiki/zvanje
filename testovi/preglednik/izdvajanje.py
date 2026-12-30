"""Prazan unos i dva izmišljena zapisa iz CroRIS-a, bez vanjskih upita."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni


def run(browser, width, polje):
    p = browser.new_page(viewport={"width": width, "height": 780})
    p.set_default_timeout(5000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    q = p.locator
    modal, editor, guide = q("#ru-pregled"), q("#uredjivac"), q("#sljedeci")

    def saved():
        return p.evaluate("""() => {
          const z=ZVANJE, key=z.pohrana.kljuc(z.predmet.id);
          const rows=JSON.parse(localStorage.getItem(key)).predmet.radovi;
          return Object.fromEntries(rows.map(r=>[r.oznaka,r]));
        }""")

    def remove(scope, code, accept):
        messages = []

        def answer(dialog):
            messages.append(dialog.message)
            dialog.accept() if accept else dialog.dismiss()

        p.once("dialog", answer)
        scope.locator(f"[data-a=ukloni-rad][data-o={code}]").click()
        assert len(messages) == 1 and code in messages[0] and "dokaze" in messages[0]

    p.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    zapocni(p, polje=polje, datum="15/03/2022")
    q('.nav-veze a[href="#radovi"]').click()
    q('[data-a="dodaj-rad"]').click()
    expect(editor).to_be_visible()
    editor.locator("[data-or-do=doi]").click()
    expect(editor.locator("[data-k=doi]")).to_be_focused()
    editor.locator("[data-or-do=recenziran]").click()
    expect(editor.locator("[data-k=recenziran]")).to_be_focused()
    expect(editor.locator(".or-obiljezja input")).to_have_count(3)
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    remove(editor, "N1", False)
    expect(editor).to_be_visible()

    # Nastavak postojećeg predmeta s nedovršenim uvozom. Prvi rad nema skupinu ni recenziju.
    p.evaluate("""() => {
      const z=ZVANJE, key=z.pohrana.kljuc(z.predmet.id), data=JSON.parse(localStorage.getItem(key));
      for (const i of [2,3]) {
        const r=z.crosbi.prijedlog({id:i, naslov:"Pokusni zapis "+i, autori:"Proba, Ana; Primjer, Ivo",
          godina:2025, uloge:["autor"], vrsta:i===2?"Prilog sa skupa":"Prilog u časopisu",
          status:i===2?"Neobjavljeno":"Objavljeno"});
        data.predmet.radovi.push(z.bibliografija.record(r,"N"+i,z.pohrana.noviId()));
      }
      localStorage.setItem(key,JSON.stringify(data));
    }""")
    p.reload()
    original = saved()
    expect(guide).to_contain_text("Pokusni zapis 2")
    guide.locator("[data-sk=nacrt]").click()
    expect(modal.locator("[data-ru=izdvoji]")).to_be_in_viewport()
    expect(modal.locator("[name=vrsta]")).to_have_value("ostalo")
    assert modal.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    for k, hint in [("hrvatski", "cijelog rada"), ("urednik", "član uredništva"), ("zbornik", "zbornika")]:
        expect(modal.locator(f"#ru-{k}-opis")).to_contain_text(hint)
    modal.locator("[data-ru=izdvoji]").click()
    expect(modal).to_have_count(0)
    assert saved()["N2"] == {**original["N2"], "izvan_vrednovanja": True}
    expect(guide).to_contain_text("Pokusni zapis 3")
    guide.locator("[data-a=izvan-vrednovanja][data-o=N3]").click()
    expect(guide.locator("[data-sk=nacrt]")).to_have_count(0)
    expect(guide).to_contain_text("Nedovršen zapis N1")
    remove(guide, "N1", False)
    assert saved()["N1"] == original["N1"]
    remove(q("[data-broj=N1]"), "N1", True)
    p.reload()
    assert set(saved()) == {"N2", "N3"}
    q("[data-kartica=izvan]").click()
    q("[data-broj=N2] [data-a=izvan-vrednovanja]").click()
    assert saved()["N2"] == original["N2"]
    guide.locator("[data-sk=nacrt]").click()
    modal.locator("[data-ru-polje=recenziran]").click()
    expect(modal.locator("[name=recenziran]")).to_be_focused()
    modal.locator("[name=hrvatski]").check()
    if polje == "5|5.01":
        modal.locator("[name=skupina]").select_option("a2|")
    p.evaluate("""() => {
      window.originalSet=Storage.prototype.setItem;
      Storage.prototype.setItem=()=>{throw new DOMException("Puna pohrana","QuotaExceededError")};
    }""")
    modal.locator("[data-ru=izdvoji]").click()
    expect(modal.locator(".ru-izdvoji [role=alert]")).to_be_visible()
    assert saved()["N2"] == original["N2"]
    p.evaluate("() => {Storage.prototype.setItem=window.originalSet}")
    modal.locator("[data-ru=izdvoji]").click()
    expect(modal).to_have_count(0)
    p.reload()
    row = saved()["N2"]
    assert row["izvan_vrednovanja"] and row["crosbi"]["ceka"] and not row["ubrojen"]
    assert not row["hrvatski"] and row["crosbi"]["nacrt"]["hrvatski"]
    q("[data-kartica=izvan]").click()
    q("[data-broj=N2] [data-a=izvan-vrednovanja]").click()
    guide.locator("[data-sk=nacrt]").click()
    expect(modal.locator("[name=hrvatski]")).to_be_checked()
    if polje == "5|5.01":
        expect(modal.locator("[name=skupina]")).to_have_value("a2|")
    modal.locator("[data-ru=odustani]").click()
    q("[data-kartica=sada]").click()
    q("[data-broj=N2] [data-a=uredi-rad]").click()
    editor.locator("[data-a=izvan-vrednovanja]").click()
    assert saved()["N2"] == row
    q("[data-kartica=izvan]").click()
    q("[data-broj=N3] [data-a=uredi-rad]").click()
    remove(editor, "N3", False)
    assert saved()["N3"] == {**original["N3"], "izvan_vrednovanja": True}
    # I nakon brisanja naslova zapis se može izdvojiti bez potvrde praznog polja.
    editor.locator("[data-a=izvan-vrednovanja]").click()
    q("[data-kartica=sada]").click()
    q("[data-broj=N3] [data-a=uredi-rad]").click()
    title = editor.locator("[data-k=naslov]")
    title.fill("")
    title.blur()
    editor.locator("[data-cb-rad=N3]").click()
    expect(modal.locator("[name=naslov]")).to_have_value("")
    expect(modal.locator("[name=godina]")).to_have_value("2025")
    modal.locator("[data-ru=izdvoji]").click()
    q("[data-kartica=izvan]").click()
    q("[data-broj=N3] [data-a=uredi-rad]").click()
    remove(editor, "N3", True)
    p.reload()
    assert saved() == {"N2": row}
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            for width, field in [(1360, "5|5.01"), (390, "5|5.01"), (390, "5|5.02")]:
                run(browser, width, field)
            print("Preglednik · uklanjanje zapisa, izdvajanje bez provjere, nacrt i povratak · prošlo")
        finally:
            browser.close()
