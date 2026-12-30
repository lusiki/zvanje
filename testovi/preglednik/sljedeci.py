"""Sljedeći korak kroz sintetički predmet. Vodič ne smije odlučiti, poslati ili preuzeti išta."""
from pathlib import Path
import re
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni
from isprave import download, word_text

URL = (Path(__file__).resolve().parents[2] / "index.html").as_uri()
KORACI = ("pocetak", "radovi", "doprinosi", "opci", "dopune", "pregled", "izvjesce")
DALJE = "#tijek [data-tijek=dalje]"
NATRAG = "#tijek [data-tijek=natrag]"


def korak(p, ekran):
    q = p.locator
    i = KORACI.index(ekran) + 1
    expect(q(f'.nav-veze a[href="#{ekran}"]')).to_have_attribute("aria-current", "page")
    expect(q("#tijek .tk-polozaj span")).to_have_text(f"Korak {i} od 7")
    expect(q(NATRAG)).to_have_count(0 if i == 1 else 1)
    expect(q(DALJE)).to_have_count(0 if i == 7 else 1)
    expect(q("#tijek")).to_be_in_viewport()
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")


def prijedi(p, ekran, natrag=False):
    gumb = p.locator(NATRAG if natrag else DALJE)
    expect(gumb).to_be_in_viewport()
    gumb.click()
    korak(p, ekran)
    expect(p.locator("#naslov")).to_be_focused()


def run(browser, width):
    p = browser.new_page(viewport={"width": width, "height": 850})
    p.set_default_timeout(4500)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("download", lambda d: errors.append(d.suggested_filename))
    p.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    q = p.locator
    panel = q("#sljedeci")

    def navigate(screen):
        link = q('.nav-veze a[href="#' + screen + '"]')
        link.click()
        expect(link).to_have_attribute("aria-current", "page")
        if screen in KORACI:
            korak(p, screen)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")

    def go(id_):
        panel.locator('[data-sk="' + id_ + '"]').click()

    def enter(key, value):
        field = q('[data-a="pristupnik"][data-k="' + key + '"]')
        field.fill(value)
        field.blur()

    p.goto(URL)
    expect(panel).to_have_count(0)
    expect(q("#tijek")).to_have_count(0)
    zapocni(p)
    korak(p, "pocetak")
    expect(q('[data-a=pristupnik][data-k=ime]')).to_be_visible()
    expect(q("#profil input[type=url]")).to_be_hidden()
    enter("ime", "Ana Proba")
    enter("ustanova", "Ogledno sveučilište")
    enter("croris", "123")
    go("datum")
    expect(q("#izbor-odgovor")).to_be_focused()
    q("#izbor-odgovor").fill("15/03/2022")
    q("#izbor-odgovor").blur()
    expect(q(DALJE)).to_have_attribute("data-a", "primijeni-odgovore")
    expect(q('[data-a="primijeni-odgovore"]')).to_have_count(1)
    prijedi(p, "radovi")
    expect(q("#cb-pokreni")).to_be_visible()
    expect(panel).to_be_hidden()
    expect(q("#cb-profil")).to_have_value("123")
    p.evaluate("""() => {ZVANJE.veze.crosbi=async data=>data.publikacija?
      {id:1234,naslov:"Model gradskog rasta",autori:"Proba, Ana",uloge:["autor"],godina:2024,
        vrsta:"Rad u časopisu",status:"Objavljeno",doi:"10.0000/grad"}:
      {id:123,ime:"Ana Proba",radovi:[{id:1234,godina:2024}]};}""")
    q("#cb-pokreni").click()
    q("#cb-dodaj").click()
    expect(q("#ru-url")).to_be_hidden()
    expect(q("#cb-dodatno")).to_be_visible()
    expect(q("#cb-dodatno")).to_have_js_property("open", False)
    expect(q("#cb-pokreni")).to_be_hidden()
    expect(q("#radovi-bodovi")).to_have_js_property("open", False)
    with p.expect_file_chooser():
        go("izvjesce-radova")
    expect(q('[data-ri="file"]')).to_be_focused()
    expect(panel.locator("[data-odgodi]")).to_have_text("Nastavi bez izvješća")
    panel.locator("[data-odgodi]").click()
    go("nacrt")
    expect(q("#ru-pregled")).to_be_visible()
    if not q("#ru-podaci").evaluate("el=>el.open"):
        q("#ru-podaci > summary").click()
    q("#ru-pregled [name=casopis]").fill("Časopis za provjeru")
    q("[data-ru=nacrt]").click()
    p.reload()
    navigate("pregled")
    expect(panel).to_be_hidden()
    navigate("radovi")
    go("nacrt")
    expect(q("#ru-pregled [name=casopis]")).to_have_value("Časopis za provjeru")
    q("[data-ru=odustani]").click()
    q("#radovi-ranije > summary").click()
    with p.expect_file_chooser() as picker:
        q('#ranije-izvjesce label:has([data-ri="file"])').click()
    picker.value.set_files({"name":"Izvješće.txt","mimeType":"text/plain",
        "buffer":"Rad „Cijene goriva“ vrednovan je u skupini a1 s 1,50 bodova.".encode("utf-8")})
    q('[data-ri=naslov]').fill("Ručno ispravljen naslov")
    expect(q(DALJE)).to_contain_text("Nastavite pregled")
    expect(q(NATRAG)).to_have_count(0)
    q(DALJE).click()
    expect(q('[data-ri=overview]:focus, [data-ri=summary]:focus')).to_be_in_viewport()
    expect(panel).to_be_hidden()
    expect(q(".sk-nastavak button")).to_have_count(0)
    q('.nav-veze a[href="#doprinosi"]').click()
    expect(q('[data-ri=overview]:focus, [data-ri=summary]:focus')).to_be_in_viewport()
    expect(q("[data-ri=naslov]")).to_have_value("Ručno ispravljen naslov")
    q("[data-ri=dismiss]").click()
    q("#raniji-datumi > summary").click()
    q('[data-rz-polje="granica"]').fill("2022-03-15")
    expect(q(DALJE)).to_contain_text("Do spremanja")
    expect(q(NATRAG)).to_have_count(0)
    q(DALJE).click()
    expect(q('[data-rz-gumb="spremi-datume"]')).to_be_focused()
    expect(panel).to_be_hidden()
    expect(q('[data-rz-polje="granica"]')).to_have_value("2022-03-15")
    expect(q('[data-a="raniji"][data-k=a1]')).to_have_value("")
    q('[data-rz-polje="granica"]').fill("")
    expect(q(DALJE)).to_contain_text("Nastavi na doprinose")
    for screen, selector in (("doprinosi", '[data-dk="A1"]'), ("opci", '[data-opci-dokaz=""]')):
        prijedi(p, screen)
        expect(panel).to_be_hidden()
        q(selector).click()
        expect(q("dialog.dk")).to_be_visible()
        p.keyboard.press("Escape")
        expect(q("dialog.dk")).to_have_count(0)
    prijedi(p, "dopune")
    q('[data-stavka="8"]').click()
    expect(q("#ev-detalji")).to_be_focused()
    prijedi(p, "pregled")
    q('.gumb[data-sk-uvjet="croris"]').click()
    expect(q('[data-uvjet="croris"]')).to_be_focused()
    q('[data-uvjet="croris"] [data-opci-dokaz=croris]').first.click()
    expect(q('dialog.dk [name=url]')).to_have_value("https://www.croris.hr/osobe/123")
    p.keyboard.press("Escape")
    navigate("izvjesce")
    q('.gumb[data-sk-uvjet="nastava"]').click()
    expect(q('[data-uvjet="nastava"]')).to_be_focused()
    navigate("kako")
    expect(q("#tijek")).to_have_count(0)
    expect(panel).to_have_count(0)
    navigate("izvjesce")
    expect(q('#izvjesce-izvoz [data-a="izradi-izvjesce"]')).to_be_visible()
    assert not errors, errors
    p.close()

    p = browser.new_page(viewport={"width": width, "height": 850})
    p.set_default_timeout(4500)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("download", lambda d: errors.append(d.suggested_filename))
    p.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    q = p.locator
    p.goto(URL)
    zapocni(p, polje="1|")
    korak(p, "pocetak")
    enter("ime", "Ana Proba")
    enter("ustanova", "Ogledno sveučilište")
    expect(q("#sljedeci")).to_be_hidden()
    before = p.evaluate("JSON.stringify(localStorage)")
    for ekran in KORACI[1:]:
        prijedi(p, ekran)
        expect(q("#sljedeci")).to_be_hidden()
        expect(q("dialog[open]")).to_have_count(0)
    expect(q("h1")).to_have_text("Nacrt bez bodovanja")
    expect(q('#izvjesce-podaci [data-k="ime"]')).to_have_value("Ana Proba")
    expect(q('#izvjesce-podaci [data-k="ustanova"]')).to_have_value("Ogledno sveučilište")
    q('a[href="#izvjesce-isprave"]').first.click()
    expect(q("#rl-odabir")).to_be_focused()
    q('a[href="#izvjesce-tekst"]').first.click()
    expect(q('[data-odbor=zivotopis]')).to_be_focused()
    expect(q('[data-odbor=radovi]')).to_be_visible()
    expect(q("#izvoz-broj")).not_to_contain_text("karijerni zbroj")
    for ekran in reversed(KORACI[:-1]):
        prijedi(p, ekran, natrag=True)
    assert before == p.evaluate("JSON.stringify(localStorage)")
    # Klik bez prethodnog napuštanja zadnjeg polja mora spremiti zadnju izmjenu.
    q('[data-a="pristupnik"][data-k="ustanova"]').fill("Probno učilište")
    prijedi(p, "radovi")
    prijedi(p, "pocetak", natrag=True)
    expect(q('[data-a="pristupnik"][data-k="ustanova"]')).to_have_value("Probno učilište")
    assert not errors, errors
    p.close()


def nakon_procjene(browser, width):
    """Raniji rad, aktualni rad i izdvojeni rad. Nastavak ne potvrđuje procjenu."""
    p = browser.new_page(viewport={"width": width, "height": 850})
    p.set_default_timeout(5000)
    q, errors = p.locator, []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    p.goto(URL)
    zapocni(p, datum="15/03/2022")
    q('[data-a=pristupnik][data-k=ime]').fill("Ana Proba")
    q('[data-a=pristupnik][data-k=ustanova]').fill("Ogledno sveučilište")
    q('[data-a=pristupnik][data-k=ustanova]').blur()
    q('nav [href="#radovi"]').click()
    p.evaluate("""() => {
      const lista=[{id:21,naslov:"Model rasta grada",godina:2020},{id:22,naslov:"Kretanje cijena",godina:2024},
        {id:23,naslov:"Tržište rada u proljeće",godina:2025}];
      ZVANJE.veze.crosbi=async data=>data.publikacija?
        {...lista.find(x=>x.id===data.publikacija),autori:"Proba, Ana",uloge:["autor"],vrsta:"Rad u časopisu",status:"Objavljeno"}:
        {id:123,ime:"Ana Proba",radovi:lista};
    }""")
    q("#cb-profil").fill("123")
    q("#cb-pokreni").click()
    q("#cb-dodaj").click()
    izvjesce = q("#sljedeci [data-sk=izvjesce-radova]")
    expect(izvjesce).to_have_text("Učitaj prethodno izvješće")
    with p.expect_file_chooser() as picker:
        izvjesce.click()
    picker.value.set_files({"name":"Prijašnji izbor.txt","mimeType":"text/plain",
        "buffer":"1. Model rasta grada\nSkupina: a2".encode()})
    q("[data-ri=select]").check()
    q("[data-ri=confirmMatch]").check()
    q("[data-ri=save]").click()
    expect(q("[data-ri=status]")).to_contain_text("Spremljeno")
    expect(q(".rad-karijera")).to_contain_text("1 rad")
    expect(q(".rad-karijera")).to_contain_text("a1, a2, a3")
    expect(q("#raniji-iznosi")).to_have_js_property("open", False)
    q("#radovi-ranije > summary").click()
    q("#radovi-bodovi > summary").click()
    q("[data-a=do-iznosa]").click()
    expect(q('[data-a=raniji][data-k=a1]')).to_be_focused()
    q("#radovi-ranije > summary").click()
    q("[data-a=do-prijenosa]").click()
    expect(q("[data-rb=transfer]")).not_to_be_checked()
    q("[data-rb=transfer]").check()
    q("#rb-dialog [type=submit]").click()
    expect(q("[data-ri=status]")).to_contain_text("Procjena je spremljena")
    expect(q(".rad-karijera")).to_contain_text("ranije 0,75 (procjena)")
    expect(q(".rad-karijera")).not_to_contain_text("još trebaju")
    after = q("#radovi-ranije .sk-nastavak button")
    expect(after).to_be_in_viewport()
    expect(after).to_have_attribute("data-sk", "nacrt")
    q("[data-cb-popis]").click()
    q("[data-popis] [data-a=izvan-vrednovanja][data-o=N1]").click()
    nacrt = q("#sljedeci [data-sk=nacrt]")
    expect(nacrt).to_have_text("Provjeri rad N2")
    nacrt.click()
    form = q("#ru-pregled")
    if not q("#ru-podaci").evaluate("el=>el.open"):
        q("#ru-podaci > summary").click()
    form.locator("[name=casopis]").fill("Pregled gospodarstva")
    for field, value in [("recenziran","da"),("baza","scopus"),("uloga","samostalni"),
                         ("ranije_bodovan","ne"),("skupina","a2|")]:
        form.locator("[name="+field+"]").select_option(value)
    form.locator("[name=ubrojen]").check()
    form.locator("[type=submit]").click()
    expect(q(DALJE)).to_contain_text("Nastavi na doprinose")
    expect(q(DALJE)).to_be_in_viewport()
    expect(q(".sk-nastavak button, #sljedeci .sk-red button")).to_have_count(0)
    for tab in ("prije","izvan","zbroj"):
        expect(q("[data-kartica="+tab+"] span")).to_have_text("1")
    p.reload()
    korak(p, "radovi")
    expect(q("#sljedeci .sk-red")).to_contain_text("U radnom zbroju · 1 rad")
    expect(q("#sljedeci .sk-red")).to_contain_text("Raniji bodovi ostaju procjena")
    expect(q("#ru-url")).to_be_hidden()
    expect(q("#cb-profil")).to_be_hidden()
    q("[data-kartica=izvan]").click()
    q("#trazi-rad").fill("Ne postoji")
    q("[data-cb-popis]").click()
    expect(q("#trazi-rad")).to_have_value("")
    expect(q('[data-broj=N2]')).to_be_visible()
    before = p.evaluate("JSON.stringify(localStorage)")
    for odjeljak in ("popis", "procjena", "vrh"):
        if odjeljak == "popis":
            expect(q("#radovi-popis")).to_be_in_viewport()
        elif odjeljak == "procjena":
            q("#sljedeci [data-sk=procjena]").click()
            expect(q("[data-a=raniji][data-k=a1]")).to_be_focused()
            expect(q("[data-a=raniji][data-k=a1]")).to_be_in_viewport()
        else:
            expect(q("#naslov")).to_be_in_viewport()
        expect(q(DALJE)).to_contain_text("Nastavi na doprinose")
        prijedi(p, "doprinosi")
        expect(q("dialog[open]")).to_have_count(0)
        prijedi(p, "radovi", natrag=True)
        expect(q("[data-a=raniji-stanje]")).to_have_value("za_potvrdu")
        assert before == p.evaluate("JSON.stringify(localStorage)")
    # Samo izričita potvrda prema odluci uklanja procjenu i kad su iznosi isti.
    q("#sljedeci [data-sk=procjena]").click()
    totals = q(".raniji-iznosi input").evaluate_all("els=>els.map(el=>el.value)")
    q("[data-a=raniji-stanje]").select_option("dokumentirano")
    expect(q("#sljedeci [data-sk=procjena]")).to_have_count(0)
    p.reload()
    expect(q("[data-a=raniji-stanje]")).to_have_value("dokumentirano")
    expect(q("#sljedeci .sk-red")).not_to_contain_text("Raniji bodovi ostaju procjena")
    assert totals == q(".raniji-iznosi input").evaluate_all("els=>els.map(el=>el.value)")
    assert not errors, errors
    p.close()


def od_profila_do_nacrta(browser, width):
    """Prođi samo ponuđene korake, bez prečaca u navigaciji. Svi su izvori izmišljeni."""
    p = browser.new_page(viewport={"width": width, "height": 850})
    p.set_default_timeout(6200)
    q, errors, requests = p.locator, [], []
    profile = "https://university.example.org/ana"
    html = """<html><head><script type="application/ld+json">
      {"@type":"Person","givenName":"Ana","familyName":"Proba","jobTitle":"docent",
       "worksFor":{"name":"Sveučilište Primjer"},"sameAs":["https://www.croris.hr/osobe/123"]}
      </script></head><body><h1>Ana Proba</h1></body></html>"""

    def serve(route):
        requests.append(route.request.url)
        if route.request.url == profile:
            return route.fulfill(content_type="text/html; charset=utf-8", body=html,
                                 headers={"Access-Control-Allow-Origin": "*"})
        return route.abort()

    p.route(re.compile("^https?://"), serve)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(URL)
    guide = q("#sljedeci")

    def evidence(name, content):
        dialog = q("dialog.dk")
        dialog.locator('[name=file]').set_input_files({
            "name": name + ".txt", "mimeType": "text/plain", "buffer": content.encode("utf-8")})
        return dialog

    def save(dialog):
        dialog.locator('[name=potvrdi]').check()
        dialog.locator(".dk-potvrda .puni").click()
        expect(dialog).to_have_count(0)

    zapocni(p)
    korak(p, "pocetak")
    q(".profil-izbor [aria-controls=profil]").click()
    q("#profil input[type=url]").fill(profile)
    q("#profil input[type=url]").press("Enter")
    expect(q("[data-profil=prihvati]")).to_be_visible()
    expect(guide).to_be_hidden()
    expect(q(DALJE)).to_contain_text("Pregledaj profil")
    q(DALJE).click()
    expect(q("#profil-prijedlog")).to_be_focused()
    q("[data-profil=prihvati]").click()
    expect(guide).to_be_focused()
    expect(guide.locator("[data-sk=datum]")).to_be_in_viewport()
    expect(guide.locator(".sk-red")).to_contain_text("Ekonomija")
    guide.locator("[data-sk=datum]").click()
    q("#izbor-odgovor").fill("15/03/2022")
    q("#izbor-odgovor").blur()
    expect(q(DALJE)).to_have_attribute("data-a", "primijeni-odgovore")
    prijedi(p, "radovi")
    expect(q("#cb-pokreni")).to_be_visible()
    expect(guide).to_be_hidden()
    expect(q("#cb-profil")).to_have_value(re.compile("123$"))
    p.evaluate("""() => {ZVANJE.veze.crosbi=async data=>data.publikacija?
      {id:data.publikacija,naslov:data.publikacija==1234?"Tržište u proljeće":"Cijena plina",
        autori:"Proba, Ana",uloge:["autor"],godina:2024,vrsta:"Rad u časopisu",status:"Objavljeno"}:
      {id:123,ime:"Ana Proba",radovi:[{id:1234,godina:2024},{id:2345,godina:2024}]};}""")
    q("#cb-pokreni").click()
    q("#cb-dodaj").click()
    expect(guide.locator("[data-sk=izvjesce-radova]")).to_be_in_viewport()
    expect(guide).to_contain_text("Nacrti iz CroRIS-a · 2")
    guide.locator("[data-odgodi]").click()
    guide.locator("[data-sk=nacrt]").click()
    if not q("#ru-podaci").evaluate("el=>el.open"):
        q("#ru-podaci > summary").click()
    q("#ru-pregled [name=casopis]").fill("Pregled tržišta")
    q("[data-ru=nacrt]").click()
    expect(guide).to_be_focused()
    guide.locator("[data-sk=drugi-rad]").click()
    expect(q("#ru-pregled [name=casopis]")).not_to_have_value("Pregled tržišta")
    q("[data-ru=odustani]").click()
    prijedi(p, "doprinosi")
    q('[data-dk="B13"]').click()
    d = evidence("Recenzije", "Ana Proba recenzirala je pet znanstvenih članaka za časopis Primjer u 2025. godini.")
    expect(d.locator("[name=kod]")).to_have_value("B13")
    d.locator("[name=potpun]").check()
    d.locator("[name=ubroji]").check()
    d.locator("[name=nakon]").check()
    save(d)
    expect(q('[data-kriterij="B13"] .dk-zapis')).to_have_count(1)
    prijedi(p, "opci")
    q('[data-opci-dokaz="nastava"]').click()
    d = evidence("Potvrda", "Ana Proba ostvarila je kumulativno 4,5 godišnjih normi, od posljednjeg izbora 2,5 norme.")
    expect(d.locator("[name=normi_kumulativno]")).to_have_value("4,5")
    d.locator("[name=potpun]").check()
    save(d)
    expect(q('[data-a=nastava-stanje]')).to_have_value("dokumentirano")
    prijedi(p, "dopune")
    q('[data-stavka="11"]').click()
    expect(q("#ev-detalji")).to_be_focused()
    prijedi(p, "pregled")
    expect(q("#nedostaje")).to_be_visible()
    prijedi(p, "izvjesce")
    expect(q("[data-a=izradi-izvjesce]")).to_be_visible()
    expect(q("#izvoz-broj")).to_contain_text("U radnom zbroju: 0")
    expect(q("#izvoz-broj")).to_contain_text("Uvezeni radovi za provjeru · 2")
    doc = word_text(download(p, "izradi-izvjesce"))
    expect(q("#izvjesce-poruka")).to_contain_text("Pokrenuto je preuzimanje")
    for text in ("Ana Proba", "Sveučilište Primjer", "15. 3. 2022.", "Tržište u proljeće",
                 "Nacrti iz CroRIS-a čekaju provjeru (2)", "B13", "4,5"):
        assert text in doc, text
    q('[data-sk-uvjet="nacrt"]').click()
    expect(q("#ru-pregled [name=casopis]")).to_have_value("Pregled tržišta")
    p.keyboard.press("Escape")
    p.reload()
    expect(guide.locator("[data-sk=nacrt]")).to_be_visible()
    expect(q('[data-a=raniji][data-k=a1]')).to_have_value("")
    assert requests == [profile] and not errors, (requests, errors)
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            for width in (1280, 390):
                nakon_procjene(browser, width)
                run(browser, width)
                od_profila_do_nacrta(browser, width)
            print("Sedam koraka · naprijed i natrag, fokus, procjena, nacrti, Word i ručni unos · prošlo")
        finally:
            browser.close()
