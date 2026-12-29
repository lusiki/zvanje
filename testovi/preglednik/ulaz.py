"""
PREGLEDNIK · ulaz u aplikaciju
------------------------------------------------------------------------------
Prolazi ono što posjetitelj vidi prije nego što upiše ijedan rad: brzu provjeru s tri odgovora, rokove za kalendar,
nastavak u vlastiti predmet s tim odgovorima, popis onoga što nedostaje na Pregledu, pregled nacrta izvješća,
dohvat podataka o radu po DOI-ju i stranice s kriterijima. Stolna i telefonska širina.

Registar Crossref se u provjeri ne zove. Upit se presreće i na njega odgovara zapis iz ove datoteke, a provjerava se
da je poslan samo DOI, na adresu registra, i da osim toga upita nijedan zahtjev ne ide na drugi poslužitelj.

Traži Python s paketom playwright i preglednik Chrome ili Chromium.
Pokretanje: python3 testovi/preglednik/ulaz.py [mapa aplikacije] [mapa za slike]
"""
import functools
import http.server
import json
import os
import sys
import threading

from playwright.sync_api import sync_playwright
from pocetak import odaberi_mjesto_i_polje, zapocni

APP = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SLIKE = sys.argv[2] if len(sys.argv) > 2 else None
REGISTAR = "https://api.crossref.org/works/"
DOI = "10.1000/zvanje.proba-2024"
ODGOVOR = {"status": "ok", "message": {
    "DOI": DOI, "type": "journal-article", "title": ["Plaće i produktivnost u malom gospodarstvu"], "container-title": ["Ekonomski pregled proba"],
    "author": [{"given": "Ivana", "family": "Proba"}, {"given": "Marko", "family": "Uzorak"}], "published": {"date-parts": [[2024, 3, 12]]},
    "volume": "75", "issue": "2", "page": "101-128", "language": "hr", "abstract": "<jats:p>Sažetak iz registra, sa slovima čćžšđ.</jats:p>"}}
nalazi, poruke, vanjski, upiti = [], [], [], []


class Tiho(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def ocekuj(uvjet, opis):
    print(("  ✓ " if uvjet else "  ✗ ") + opis)
    if not uvjet:
        nalazi.append(opis)


def otvori(page, zaslon):
    page.locator("nav a", has_text=zaslon).first.click()
    page.wait_for_timeout(250)


def upisi(page, selektor, vrijednost):
    polje = page.locator(selektor).first
    polje.fill(vrijednost)
    polje.dispatch_event("change")
    page.wait_for_timeout(200)


def odaberi(page, kljuc, vrijednost):
    page.locator(f'select[data-a="brza"][data-k="{kljuc}"]').select_option(value=vrijednost)
    page.wait_for_timeout(200)


def bez_prelijevanja(page, gdje):
    m = page.evaluate("() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]")
    ocekuj(m[0] <= m[1], f"{gdje}: stranica se ne prelijeva vodoravno ({m[0]} / {m[1]})")


def prati(page):
    page.on("console", lambda m: poruke.append(m.text[:300]) if m.type == "error" else None)
    page.on("pageerror", lambda e: poruke.append(str(e)[:300]))
    page.on("request", lambda r: vanjski.append(r.url) if not r.url.startswith(("http://127.0.0.1", "data:", "blob:", "about:", REGISTAR)) else None)


def presretni(ctx):
    def odgovori(route):
        z = route.request
        upiti.append({"url": z.url, "metoda": z.method, "zaglavlja": z.headers, "tijelo": z.post_data})
        if z.url.endswith("/10.1000/ne-postoji"):
            route.fulfill(status=404, content_type="application/json", body='{"status":"error"}')
        else:
            route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(ODGOVOR))
    ctx.route(REGISTAR + "**", odgovori)


class TestServer(http.server.ThreadingHTTPServer):
    request_queue_size = 64


srv = TestServer(("127.0.0.1", 0), functools.partial(Tiho, directory=APP))
threading.Thread(target=srv.serve_forever, daemon=True).start()
baza = f"http://127.0.0.1:{srv.server_address[1]}/"
adresa = baza + "index.html"

with sync_playwright() as p:
    try:
        b = p.chromium.launch(channel="chrome", headless=True)
    except Exception:
        b = p.chromium.launch(headless=True)

    for sirina, visina, naziv in [(1280, 800, "stolno"), (390, 844, "telefon")]:
        print(f"\n{naziv}, {sirina} × {visina}")
        ctx = b.new_context(viewport={"width": sirina, "height": visina}, accept_downloads=True, locale="hr-HR")
        presretni(ctx)
        page = ctx.new_page()
        prati(page)
        page.goto(adresa)
        page.wait_for_timeout(500)

        # Početni podaci
        tekst = page.inner_text("body").lower()
        ocekuj(all(x not in tekst for x in ["ana primjer", "ogledni predmet", "izvješ", "nacrt", "word"]),
               "početni zaslon prikazuje samo vlastiti unos i praćenje napredovanja")
        brza = page.locator("#brza")
        ocekuj(all(brza.locator(f'[data-k="{k}"]').input_value() == "" for k in ("sadasnje","polje","datum")),
               "mjesto, polje i datum nemaju zadanu vrijednost")
        nastavi = page.locator('[data-a="novi-predmet"]')
        ocekuj(nastavi.is_enabled() and not brza.locator(".rok-plan").count(), "moguć je nastavak i bez datuma")
        odaberi_mjesto_i_polje(page)
        upisi(page, 'input[data-a="brza"][data-k="datum"]', "2022-03-15")
        page.locator('#brza .po-pomoc summary').click()
        tekst = brza.inner_text()
        ocekuj("15. 3. 2026." in tekst and "15. 3. 2027." in tekst and "izvanrednog profesora" in tekst, "datum izbora daje najraniji dan pokretanja i istek izbora")
        ocekuj("14 (7 / 4 / 3)" in tekst and "8 (4 / 2 / 2)" in tekst and "Redovni kriteriji" in tekst and "Prijelazni kriteriji" in tekst, "uvjeti za izvanrednog profesora ispisani su uz redovne i uz prijelazne kriterije")
        izvori = brza.locator("#propisi a")
        ocekuj(izvori.count() == 11 and all(a.get_attribute("href").startswith("https://narodne-novine.nn.hr/") and
               a.get_attribute("target") == "_blank" and "noreferrer" in a.get_attribute("rel") for a in izvori.all()),
               "uvjeti vode izravno na propise i priloge u novoj kartici")
        ocekuj(nastavi.is_enabled(), "s datumom se može nastaviti")
        bez_prelijevanja(page, "brza provjera")
        if SLIKE:
            page.screenshot(path=os.path.join(SLIKE, f"ulaz_brza_{naziv}.png"), full_page=True)
        upisi(page, 'input[data-a="brza"][data-k="datum"]', "2031-01-01")
        ocekuj("ne može biti u budućnosti" in brza.inner_text() and nastavi.is_disabled(), "datum u budućnosti se odbija")
        upisi(page, 'input[data-a="brza"][data-k="datum"]', "2022-03-15")
        odaberi(page, "polje", "5|5.02")
        tekst = brza.inner_text()
        veza = brza.locator('a[target="_blank"]')
        ocekuj("još nisu unesena" in tekst and "14 (7 / 4 / 3)" not in tekst and "15. 3. 2027." in tekst, "polje bez pravila ne dobiva uvjete ni bodove, a rokove dobiva")
        ocekuj(nastavi.is_enabled() and veza.count() == 1 and veza.get_attribute("href").startswith("https://") and "noopener" in veza.get_attribute("rel"), "svako polje ima isti nastavak i poveznicu za prijedlog ako pravila nedostaju")
        odaberi(page, "polje", "1|")
        ocekuj("još nisu unesena" in brza.inner_text(), "područje bez popisanih polja također kaže da pravila nisu unesena")
        odaberi(page, "polje", "5|5.01")
        odaberi(page, "sadasnje", "nema")
        page.locator('#brza .po-pomoc summary').click()
        tekst = brza.inner_text()
        ocekuj("Javni natječaj" in tekst and "Docent" in tekst and "6 (3 / 2 / 1)" in tekst and page.locator('input[data-a="brza"][data-k="datum"]').is_disabled(), "prvi izbor ide natječajem i ne traži datum")
        odaberi(page, "sadasnje", "docent")
        ocekuj("15. 3. 2027." in brza.inner_text(), "povratak na docenta vraća upisani datum")

        # Rokovi su vidljivi bez preuzimanja, izvoz je neobvezan.
        ocekuj(brza.locator(".rok-tijek").is_visible() and not brza.locator('[data-a="kalendar-brza"]').is_visible(), "rokovi se vide bez preuzimanja")
        brza.locator(".kalendar-opcija summary").click()
        try:
            with page.expect_download(timeout=15000) as d:
                page.get_by_role("button", name="Preuzmi rokove za kalendar").click()
            ics = open(d.value.path(), "rb").read().decode("utf-8")
            ocekuj(d.value.suggested_filename == "zvanje_rokovi.ics" and ics.startswith("BEGIN:VCALENDAR\r\n") and "DTSTART;VALUE=DATE:20270315" in ics and ics.count("BEGIN:VEVENT") == 2, "rokovi se preuzimaju kao datoteka za kalendar, s istekom izbora")
        except Exception as e:
            ocekuj(False, "rokovi se preuzimaju kao datoteka za kalendar: " + str(e)[:160])
        ocekuj("zvanje_rokovi.ics" in page.inner_text("#kalendar-brza-poruka"), "preuzimanje je potvrđeno porukom")

        # Stranica s kriterijima
        brza.locator(".po-pomoc summary").click()
        kriteriji = brza.locator('a[href$="ekonomija.html"]')
        ocekuj(kriteriji.count() == 1, "brza provjera vodi na stranicu s kriterijima polja")
        kriteriji.click()
        page.wait_for_load_state()
        ocekuj("ekonomija" in page.inner_text("h1") and "14 (7 / 4 / 3)" in page.inner_text("main") and page.locator("script").count() == 0, "stranica s kriterijima otvara se, nosi iste brojeve i nema skripti")
        bez_prelijevanja(page, "stranica s kriterijima")
        if SLIKE:
            page.screenshot(path=os.path.join(SLIKE, f"ulaz_kriteriji_{naziv}.png"))
        page.goto(baza + "kriteriji/index.html")
        ocekuj(page.locator('a[href="ekonomija.html"]').count() >= 1 and "Pravo" in page.inner_text("main"), "popis polja navodi unesena i neunesena polja")
        bez_prelijevanja(page, "popis polja")
        page.get_by_role("link", name="Provjerite svoj predmet").first.click()
        page.wait_for_load_state()
        page.wait_for_timeout(400)
        ocekuj("Pratite svoje napredovanje" in page.inner_text("h1"), "sa stranice s kriterijima vraća se u aplikaciju")

        # Nastavak u vlastiti predmet
        odaberi_mjesto_i_polje(page)
        upisi(page, 'input[data-a="brza"][data-k="datum"]', "2022-03-15")
        nastavi.click()
        page.wait_for_timeout(500)
        glavno = page.inner_text("main")
        ocekuj("Moji podaci" in glavno and "Korak 1 od 7" in page.inner_text("#tijek"), "nastavak otvara prvi od sedam koraka")
        ocekuj(page.locator('[data-a="odgovor"][data-k="datum_posljednjeg_izbora"]').input_value() == "15/03/2022"
               and "Nastavi na radove" in page.inner_text("#tijek"), "odgovori iz brze provjere upisani su u predmet")
        ocekuj("Put null" not in page.inner_text("body") and "nije otvoren za ovaj predmet" not in page.inner_text("body"), "predmet ne započinje s putom koji ne postoji")
        ocekuj("Ana Primjer" not in page.inner_text("body"), "izmišljeni predmet više nije otvoren")
        upisi(page, 'input[data-a="pristupnik"][data-k="ime"]', "Ivana Proba")
        upisi(page, 'input[data-a="pristupnik"][data-k="ustanova"]', "Sveučilište Proba")

        # Pregled: što još nedostaje
        page.goto(adresa)
        page.wait_for_timeout(500)
        ocekuj("Ivana Proba" in page.inner_text("h1") and page.locator("#pocetak-postupak").is_visible(), "vlastiti predmet otvara se na Početku s odabirom postupka")
        otvori(page,"Pregled")
        ocekuj(page.inner_text("h1") == "Moje napredovanje" and
               "Izbor na radno mjesto izvanrednog profesora" in page.inner_text("main header .uvod") and
               "revizija" not in page.inner_text("main").lower(), "Pregled prikazuje odabrani postupak ispod naslova bez interne revizije")
        nedostaje = page.locator("#nedostaje")
        ocekuj(nedostaje.count() == 1 and "Što još nedostaje" in nedostaje.inner_text() and nedostaje.locator(".stavka").count() >= 5, "Pregled ispisuje što još nedostaje, uvjet po uvjet")
        ocekuj("Bodovi nakon prethodnog izbora" in nedostaje.inner_text() and "Potrebno 4 (2 / 1 / 1)" in nedostaje.inner_text() and "Nedostaje 4,00 boda" in nedostaje.inner_text(), "uz bodove piše koliko se traži i koliko nedostaje")
        ocekuj(nedostaje.locator('a[href="#radovi"]').count() >= 1 and nedostaje.locator('a[href="#izvjesce"]').count() == 0, "svaki uvjet vodi na zaslon na kojem se rješava, a izvješće se ne nudi dok uvjeti nisu ispunjeni")
        bez_prelijevanja(page, "Pregled vlastitog predmeta")
        if SLIKE:
            page.screenshot(path=os.path.join(SLIKE, f"ulaz_pregled_{naziv}.png"), full_page=True)
        ocekuj(page.locator('.rok-tijek time[datetime="2027-03-15"]').count() >= 1, "Pregled prikazuje istek bez uvoza u kalendar")
        page.locator(".kalendar-opcija summary").click()
        try:
            with page.expect_download(timeout=15000) as d:
                page.get_by_role("button", name="Preuzmi rokove za kalendar").click()
            ocekuj("20270315" in open(d.value.path(), "rb").read().decode("utf-8"), "rokovi vlastitog predmeta preuzimaju se s Pregleda")
        except Exception as e:
            ocekuj(False, "rokovi vlastitog predmeta preuzimaju se s Pregleda: " + str(e)[:160])

        # Dohvat po DOI-ju
        otvori(page, "Radovi")
        page.get_by_role("button", name="Dodaj rad").click()
        page.wait_for_timeout(300)
        oznaka = page.locator("#uredjivac").get_attribute("aria-label").split()[-1]
        o = f'[data-o="{oznaka}"]'
        dohvati = page.get_by_role("button", name="Dohvati podatke po DOI-ju")
        prije = len(upiti)
        dohvati.click()
        page.wait_for_timeout(300)
        ocekuj("Ništa nije poslano" in page.inner_text("#uredjivac") and len(upiti) == prije, "bez DOI-ja se ništa ne šalje")
        upisi(page, f'#uredjivac input[data-k="doi"]{o}', "ovo nije doi")
        dohvati.click()
        page.wait_for_timeout(300)
        ocekuj("Ništa nije poslano" in page.inner_text("#uredjivac") and len(upiti) == prije, "tekst koji nije DOI se ne šalje")
        upisi(page, f'#uredjivac input[data-k="doi"]{o}', "10.1000/ne-postoji")
        dohvati.click()
        page.wait_for_timeout(600)
        ocekuj("ne poznaje ovaj DOI" in page.inner_text("#uredjivac") and page.locator(f'#uredjivac input[data-k="naslov"]{o}').input_value() == "", "nepoznat DOI javlja se porukom i ne mijenja rad")
        upisi(page, f'#uredjivac input[data-k="doi"]{o}', "https://doi.org/" + DOI)
        dohvati.click()
        pregled = page.locator("#ru-pregled")
        pregled.wait_for()
        ocekuj(page.locator(f'#uredjivac input[data-k="naslov"]{o}').input_value() == "", "podaci iz Crossrefa čekaju potvrdu")
        for kljuc, vrijednost in [("status_objave","objavljen"), ("recenziran","da"), ("baza","wos"), ("uloga","glavni"), ("ranije_bodovan","ne")]:
            pregled.locator(f'select[name="{kljuc}"]').select_option(vrijednost)
        pregled.get_by_role("button", name="Potvrdi i spremi rad").click()
        page.wait_for_timeout(700)
        ur = page.locator("#uredjivac")
        ocekuj(page.locator(f'#uredjivac input[data-k="naslov"]{o}').input_value() == ODGOVOR["message"]["title"][0], "naslov je preuzet iz registra")
        ocekuj(page.locator(f'#uredjivac input[data-k="autori"]{o}').input_value() == "Ivana Proba, Marko Uzorak" and page.locator(f'#uredjivac input[data-k="broj_autora"]{o}').input_value() == "2", "autori i njihov broj su preuzeti")
        ocekuj(page.locator(f'#uredjivac input[data-k="casopis"]{o}').input_value() == "Ekonomski pregled proba" and page.locator(f'#uredjivac input[data-k="godina"]{o}').input_value() == "2024" and page.locator(f'#uredjivac input[data-k="datum_objave"]{o}').input_value() == "2024-03-12", "publikacija, godina i datum objave su preuzeti")
        ocekuj(page.locator(f'#uredjivac input[data-k="doi"]{o}').input_value() == DOI and page.locator(f'#uredjivac textarea[data-k="sazetak"]{o}').input_value().startswith("Sažetak iz registra") and page.locator(f'#uredjivac input[data-k="hrvatski"]{o}').is_checked(), "DOI je očišćen, a sažetak i jezik preuzeti")
        ocekuj("Preuzeto iz registra Crossref" in ur.inner_text() and "skupinu i kvartil odredite sami" in ur.inner_text(), "preuzimanje je potvrđeno porukom koja podsjeća na razvrstavanje")
        ocekuj(not page.locator(f'input[data-a="ubroji-rad"]{o}').is_checked(), "preuzeti rad ne ulazi u zbroj dok ga pristupnik ne razvrsta")
        zadnji = upiti[-1]
        ocekuj(zadnji["url"] == REGISTAR + DOI and zadnji["metoda"] == "GET" and not zadnji["tijelo"], "registru je poslan samo DOI: " + zadnji["url"])
        ocekuj("cookie" not in zadnji["zaglavlja"] and "referer" not in zadnji["zaglavlja"] and "Ivana" not in json.dumps(zadnji), "upit ne nosi ni kolačiće, ni adresu stranice, ni podatke o pristupniku")
        page.locator(f'select[data-a="skupina-rada"]{o}').select_option(value="a1|Q2")
        page.wait_for_timeout(300)
        ocekuj("2,00" in page.inner_text("main") and page.locator(f'input[data-a="ubroji-rad"]{o}').is_checked(), "nakon razvrstavanja preuzeti rad nosi bodove")
        bez_prelijevanja(page, "Radovi nakon dohvata po DOI-ju")
        page.reload()
        page.wait_for_timeout(500)
        ocekuj(ODGOVOR["message"]["title"][0][:20] in page.inner_text("main"), "preuzeti podaci ostaju nakon ponovnog učitavanja")

        # Pregled nacrta izvješća
        otvori(page, "Izvješće")
        nacrt = page.locator("#pregled-nacrta")
        ocekuj(nacrt.count() == 1 and nacrt.locator(".kazalo li").count() >= 10 and "Ivana Proba" in nacrt.inner_text() and "Podaci o predmetu" in nacrt.inner_text(), "zaslon Izvješće pokazuje početak nacrta i popis odjeljaka")
        bez_prelijevanja(page, "Izvješće s pregledom nacrta")
        if SLIKE:
            page.screenshot(path=os.path.join(SLIKE, f"ulaz_izvjesce_{naziv}.png"), full_page=True)
        try:
            with page.expect_download(timeout=20000) as d:
                page.get_by_role("button", name="Izradi izvješće u Wordu").click()
            ocekuj(os.path.getsize(d.value.path()) > 5000, "cijeli nacrt i dalje se preuzima u Wordu")
        except Exception as e:
            ocekuj(False, "cijeli nacrt i dalje se preuzima u Wordu: " + str(e)[:160])

        otvori(page, "Početak")
        ocekuj(not page.locator("#putovi-podrucja, .putovi-izvori, [data-a=uvoz-arhive], main [href='#izvjesce-isprave']").count(),
               "na Početku nema dodatnih izbornika o propisima, ispravama i arhivi")
        propisi = page.locator('nav a[href$="index.html#propisi"]')
        ocekuj(propisi.is_visible() and propisi.get_attribute("target") == "_blank", "propisi ostaju dostupni iz izbornika")
        ocekuj(page.locator('nav a[href="#arhiva"]').is_visible(), "arhiva je izvan koraka za unos")
        bez_prelijevanja(page, "Postupak")
        man = page.evaluate("() => fetch(document.querySelector('link[rel=manifest]').href).then(r => r.json())")
        ikone = page.evaluate("(popis) => Promise.all(popis.map(s => fetch(s).then(r => r.ok)))", [i["src"] for i in man["icons"]])
        ocekuj(man["name"] == "Zvanje" and man["display"] == "standalone" and all(ikone), "stranica nosi manifest i ikone, pa se može dodati na početni zaslon")
        ocekuj(page.locator('input[data-a="fotografiraj-prilog"]').count() == 0, "bez zaslona na dodir nema gumba za fotografiranje")
        ctx.close()

    # Uređaj s dodirom nudi fotografiranje isprave
    print("\ntelefon s dodirom")
    ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="hr-HR")
    page = ctx.new_page()
    prati(page)
    page.goto(adresa)
    zapocni(page)
    page.locator('nav a[href="#doprinosi"]').click()
    page.locator("#dk-rucno").click()
    page.locator('[data-a="dodaj-doprinos"]').first.click()
    page.wait_for_timeout(500)
    foto = page.locator('input[data-a="fotografiraj-prilog"]')
    ocekuj(foto.count() >= 1 and foto.first.get_attribute("capture") == "environment" and foto.first.get_attribute("accept") == "image/*", "na uređaju s dodirom uz svaku tvrdnju stoji gumb koji otvara kameru")
    slika = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "sustav", "ikone", "ikona-192.png")
    foto.first.set_input_files(slika)
    page.wait_for_timeout(700)
    ocekuj("Učitano datoteka: 1" in page.inner_text("main") and page.locator(".veza-prilog").count() == 1, "snimljena fotografija sprema se kao dokaz uz tvrdnju")
    bez_prelijevanja(page, "Doprinosi na uređaju s dodirom")
    ctx.close()
    b.close()
srv.shutdown()

ocekuj(len(upiti) == 4 and all(u["url"].startswith(REGISTAR + "10.1000/") for u in upiti), f"registru su otišla samo četiri upita, po jedan za svaki pritisak gumba s ispravnim DOI-jem ({len(upiti)})")
ocekuj(not poruke or all("404" in m for m in poruke), "nema grešaka u konzoli" + (": " + " | ".join(poruke[:3]) if poruke else ""))
ocekuj(not vanjski, "osim upita registru nijedan zahtjev ne ide na drugi poslužitelj" + (": " + ", ".join(vanjski[:3]) if vanjski else ""))
print(f"\nPreglednik, ulaz: palo {len(nalazi)}")
sys.exit(1 if nalazi else 0)
