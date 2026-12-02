"""
PREGLEDNIK · put pristupnika kroz aplikaciju, u pravom pregledniku
------------------------------------------------------------------------------
Otvara aplikaciju s lokalnog poslužitelja, prolazi sve zaslone, prazni predmet za vlastiti unos, upisuje podatke,
dodaje rad, izrađuje izvješće u Wordu, ponovno učitava stranicu i vraća izvorni predmet. Pada na svaku grešku
u konzoli, na zahtjev prema drugom poslužitelju i na vodoravno prelijevanje stranice.

Traži Python s paketom playwright i preglednik Chrome ili Chromium.
Pokretanje: python3 testovi/preglednik/vlastiti_predmet.py [mapa aplikacije] [mapa za slike]
"""
import functools
import http.server
import os
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

APP = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SLIKE = sys.argv[2] if len(sys.argv) > 2 else None
ZASLONI = ["Pregled", "Putovi", "Radovi", "Doprinosi", "Nastava i opći uvjeti", "Dopune", "Izvješće", "Kako radi"]
nalazi, poruke, vanjski = [], [], []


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


def bez_prelijevanja(page, gdje):
    m = page.evaluate("() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]")
    ocekuj(m[0] <= m[1], f"{gdje}: stranica se ne prelijeva vodoravno ({m[0]} / {m[1]})")


srv = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Tiho, directory=APP))
threading.Thread(target=srv.serve_forever, daemon=True).start()
adresa = f"http://127.0.0.1:{srv.server_address[1]}/index.html"

with sync_playwright() as p:
    try:
        b = p.chromium.launch(channel="chrome", headless=True)
    except Exception:
        b = p.chromium.launch(headless=True)
    for sirina, visina, naziv in [(1280, 800, "stolno"), (390, 844, "telefon")]:
        print(f"\n{naziv}, {sirina} × {visina}")
        ctx = b.new_context(viewport={"width": sirina, "height": visina}, accept_downloads=True, locale="hr-HR")
        page = ctx.new_page()
        page.on("console", lambda m: poruke.append(m.text[:300]) if m.type == "error" else None)
        page.on("pageerror", lambda e: poruke.append(str(e)[:300]))
        page.on("request", lambda r: vanjski.append(r.url) if not r.url.startswith(("http://127.0.0.1", "data:", "blob:")) else None)
        page.goto(adresa)
        page.wait_for_timeout(500)
        ocekuj("Ana Primjer" in page.inner_text("body"), "otvara se izmišljeni predmet")
        for z in ZASLONI:
            otvori(page, z)
            ocekuj(len(page.inner_text("main")) > 300 and "nije mogao prikazati" not in page.inner_text("main"), f"zaslon {z} se prikazuje")
            bez_prelijevanja(page, z)

        # Vlastiti predmet
        otvori(page, "Izvješće")
        page.get_by_role("button", name="Isprazni predmet za vlastiti unos").click()
        page.wait_for_timeout(300)
        ocekuj("Predmet je ispražnjen" in page.inner_text("main"), "predmet se prazni uz poruku")
        for k, v in [("ime", "Ivana Proba"), ("titula", "doc. dr. sc."), ("ustanova", "Sveučilište Proba"), ("ustanova_genitiv", "Sveučilišta Proba"), ("jedinica", "Odjel za ekonomiju"), ("mjesto", "Zagreb")]:
            polje = page.locator(f'input[data-a="pristupnik"][data-k="{k}"]')
            polje.fill(v)
            polje.dispatch_event("change")
            page.wait_for_timeout(120)
        ocekuj("Ivana Proba" in page.inner_text("body") and "Ana Primjer" not in page.inner_text("body"), "ime pristupnika vidi se u izborniku, a staro više ne")
        ime = page.locator('input[data-a="pristupnik"][data-k="ime"]')
        ime.fill("")
        ime.dispatch_event("change")
        page.wait_for_timeout(200)
        ocekuj("ne može ostati prazno" in page.inner_text("main") and "Ivana Proba" in page.inner_text("body"), "prazno ime se odbija, a staro ostaje")
        for z in ZASLONI:
            otvori(page, z)
            ocekuj("nije mogao prikazati" not in page.inner_text("main"), f"prazan predmet: zaslon {z} se prikazuje")
            bez_prelijevanja(page, "prazan predmet, " + z)

        # Rad u vlastitom predmetu
        otvori(page, "Radovi")
        page.get_by_role("button", name="Dodaj rad").click()
        page.wait_for_timeout(300)
        tekst = page.inner_text("main")
        ocekuj("N1" in tekst, "dodani rad dobiva oznaku")
        if SLIKE:
            page.screenshot(path=os.path.join(SLIKE, f"vlastiti_radovi_{naziv}.png"), full_page=True)

        # Izvješće u Wordu
        otvori(page, "Izvješće")
        try:
            with page.expect_download(timeout=20000) as d:
                page.get_by_role("button", name="Izradi izvješće u Wordu").click()
            put = d.value.path()
            ocekuj(os.path.getsize(put) > 5000, f"izvješće u Wordu se preuzima ({os.path.getsize(put)} bajtova, {d.value.suggested_filename})")
        except Exception as e:
            ocekuj(False, "izvješće u Wordu se preuzima: " + str(e)[:160])
        if SLIKE:
            page.screenshot(path=os.path.join(SLIKE, f"vlastiti_izvjesce_{naziv}.png"), full_page=True)

        # Trajnost i povratak
        page.reload()
        page.wait_for_timeout(500)
        ocekuj("Ivana Proba" in page.inner_text("body"), "nakon ponovnog učitavanja vlastiti predmet je i dalje tu")
        vrati = page.get_by_role("button", name="Vrati izvorni predmet")
        ocekuj(vrati.count() > 0, "nudi se povratak izvornog predmeta")
        if vrati.count():
            vrati.first.click()
            page.wait_for_timeout(400)
            ocekuj("Ana Primjer" in page.inner_text("body"), "izvorni predmet se vraća")
            ocekuj("sačuvano" in page.inner_text("body").lower(), "prethodno stanje je sačuvano među kopijama")
        ctx.close()
    b.close()
srv.shutdown()

ocekuj(not poruke, "nema grešaka u konzoli" + (": " + " | ".join(poruke[:3]) if poruke else ""))
ocekuj(not vanjski, "nijedan zahtjev ne ide na drugi poslužitelj" + (": " + ", ".join(vanjski[:3]) if vanjski else ""))
print(f"\nPreglednik: palo {len(nalazi)}")
sys.exit(1 if nalazi else 0)
