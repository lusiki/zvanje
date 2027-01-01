"""
PREGLEDNIK · novi pristupnik od početka do arhive
------------------------------------------------------------------------------
Prolazi put osobe koja aplikaciju otvara prvi put: započinje svoj predmet, upisuje podatke, datum izbora i ranije
bodove, dodaje radove sa sažetkom i učitanim radom, odabire posebne kriterije iz popisa i uz njih učitava potvrde,
upisuje obrane i opće uvjete, otvara učitanu datoteku, izrađuje izvješće i preuzima arhivu. Arhivu zatim učitava
u potpuno novom pregledniku i provjerava da je sve stiglo, zajedno s datotekama.

Traži Python s paketom playwright i preglednik Chrome ili Chromium.
Pokretanje: python3 testovi/preglednik/novi_pristupnik.py [mapa aplikacije] [mapa za slike]
"""
import functools
import http.server
import io
import json
import os
import sys
import tempfile
import threading
import zipfile

from playwright.sync_api import sync_playwright
from pocetak import arhiva_predmeta, otvori_arhivu, vrati_kopiju, zapocni

APP = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SLIKE = sys.argv[2] if len(sys.argv) > 2 else None
ZASLONI = ["Početak", "Radovi", "Doprinosi", "Nastava i opći uvjeti", "Dopune", "Pregled", "Izvješće", "Kako radi"]
PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n" + b"x" * 3000
PNG = bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082")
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


def upisi(page, selektor, vrijednost):
    polje = page.locator(selektor).first
    polje.fill(vrijednost)
    polje.dispatch_event("change")
    page.wait_for_timeout(150)


def bez_prelijevanja(page, gdje):
    m = page.evaluate("() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]")
    ocekuj(m[0] <= m[1], f"{gdje}: stranica se ne prelijeva vodoravno ({m[0]} / {m[1]})")


def prati(page):
    page.on("console", lambda m: poruke.append(m.text[:300]) if m.type == "error" else None)
    page.on("pageerror", lambda e: poruke.append(str(e)[:300]))
    page.on("request", lambda r: vanjski.append(r.url) if not r.url.startswith(("http://127.0.0.1", "data:", "blob:", "about:")) else None)


def dodaj_rad(page, naslov, casopis, kvartil, datum, mapa, s_datotekom):
    page.get_by_role("button", name="Dodaj rad ručno", exact=True).click()
    page.wait_for_timeout(300)
    oznaka = page.locator("#uredjivac").get_attribute("aria-label").split()[-1]
    o = f'[data-o="{oznaka}"]'
    upisi(page, f'#uredjivac input[data-k="naslov"]{o}', naslov)
    upisi(page, f'#uredjivac input[data-k="kratki_naslov"]{o}', naslov[:30])
    upisi(page, f'#uredjivac input[data-k="autori"]{o}', "Ivana Proba")
    upisi(page, f'#uredjivac input[data-k="casopis"]{o}', casopis)
    upisi(page, f'#uredjivac input[data-k="godina"]{o}', datum[:4])
    upisi(page, f'#uredjivac input[data-k="datum_objave"]{o}', datum)
    upisi(page, f'#uredjivac input[data-k="url"]{o}', "https://example.org/rad")
    upisi(page, f'#uredjivac textarea[data-k="sazetak"]{o}', "Sažetak rada u dvije rečenice. Druga rečenica sa slovima čćžšđ.")
    if s_datotekom:
        put = os.path.join(mapa, "Rad " + oznaka + " čćž.pdf")
        open(put, "wb").write(PDF)
        page.locator(f'#uredjivac input[data-a="ucitaj-prilog"][data-cilj="rad"]{o}').set_input_files(put)
        page.wait_for_timeout(600)
        ocekuj("Učitano datoteka: 1" in page.inner_text("#uredjivac"), f"rad {oznaka}: PDF je učitan uz poruku")
        ocekuj(page.locator("#uredjivac .veza-prilog").count() == 1, f"rad {oznaka}: učitana datoteka je među dokazima")
    for k, v in [("recenziran","da"), ("ranije_bodovan","ne"), ("baza","wos")]:
        page.locator(f'#uredjivac [data-k="{k}"]{o}').select_option(v)
        page.wait_for_timeout(120)
    page.locator(f'select[data-a="skupina-rada"]{o}').select_option(value="a1|" + kvartil)
    page.wait_for_timeout(150)
    page.locator(f'input[data-a="ubroji-rad"]{o}').check()
    page.wait_for_timeout(250)
    return oznaka


class TestServer(http.server.ThreadingHTTPServer):
    request_queue_size = 64


srv = TestServer(("127.0.0.1", 0), functools.partial(Tiho, directory=APP))
threading.Thread(target=srv.serve_forever, daemon=True).start()
adresa = f"http://127.0.0.1:{srv.server_address[1]}/index.html"
mapa = tempfile.mkdtemp(prefix="zvanje_")
arhiva = os.path.join(mapa, "arhiva.zip")

with sync_playwright() as p:
    try:
        b = p.chromium.launch(channel="chrome", headless=True)
    except Exception:
        b = p.chromium.launch(headless=True)

    for sirina, visina, naziv in [(1280, 800, "stolno"), (390, 844, "telefon")]:
        print(f"\n{naziv}, {sirina} × {visina}")
        ctx = b.new_context(viewport={"width": sirina, "height": visina}, accept_downloads=True, locale="hr-HR")
        page = ctx.new_page()
        prati(page)
        page.goto(adresa)
        page.wait_for_timeout(500)
        ocekuj("Pratite svoje napredovanje" in page.inner_text("h1"), "prvi zaslon nudi praćenje napredovanja")
        ocekuj("Ana Primjer" not in page.inner_text("body") and
               all(page.locator(f'[data-a="brza"][data-k="{k}"]').input_value() == "" for k in ("sadasnje", "polje")),
               "radno mjesto i polje čekaju korisnikov izbor")
        bez_prelijevanja(page, "prvi posjet")
        zapocni(page)
        ocekuj("Moji podaci" in page.inner_text("h1") and
               page.locator('select[data-a="odgovor"][data-k="polje"]').input_value() == "5.01",
               "vlastiti predmet preuzima odabrano polje")
        for z in ZASLONI:
            otvori(page, z)
            ocekuj("nije mogao prikazati" not in page.inner_text("main") and len(page.inner_text("main")) > 200, f"prazan predmet: zaslon {z} se prikazuje")
            bez_prelijevanja(page, "prazan predmet, " + z)
        otvori(page, "Početak")
        ocekuj("Ana Primjer" not in page.inner_text("body") and
               all(page.locator(f'input[data-a="pristupnik"][data-k="{k}"]').input_value() == "" for k in ("ime", "ustanova")),
               "vlastiti predmet nema ime ni ustanovu iz primjera")
        page.locator("#dodatni-podaci summary").click()
        for k, v in [("ime", "Ivana Proba"), ("titula", "doc. dr. sc."), ("ustanova", "Sveučilište Proba"), ("ustanova_genitiv", "Sveučilišta Proba"), ("jedinica", "Odjel za ekonomiju"), ("mjesto", "Zagreb")]:
            upisi(page, f'input[data-a="pristupnik"][data-k="{k}"]', v)
        ocekuj("Ivana Proba" in page.inner_text("h1") and "Ana Primjer" not in page.inner_text("body"), "ime je u naslovu i u izborniku")
        upisi(page, 'input[data-a="pristupnik"][data-k="ime"]', "")
        ocekuj("ne može ostati prazno" in page.inner_text("main") and "Ivana Proba" in page.inner_text("h1"), "prazno ime se odbija, a staro ostaje")

        otvori(page, "Početak")
        upisi(page, 'input[data-a="odgovor"][data-k="datum_posljednjeg_izbora"]', "2021-06-01")
        page.get_by_role("button", name="Primijeni i nastavi").click()
        page.wait_for_timeout(400)

        otvori(page, "Radovi")
        ocekuj(page.locator('[data-a="ubroji-rad"]').count() == 0, "vlastiti predmet ne preuzima radove iz primjera")
        page.locator("#radovi-ranije > summary").click()
        for k, v in [("a1", "5"), ("a2", "3"), ("a3", "2"), ("glavni_autor", "1")]:
            upisi(page, f'input[data-a="raniji"][data-k="{k}"]', v)
        n1 = dodaj_rad(page, "Prvi rad o tržištu rada", "Časopis za ekonomiju", "Q1", "2023-05-10", mapa, True)
        ocekuj(page.locator("#ru-uvoz").is_hidden(), "nakon prvog rada dodatni unos je sklopljen")
        ocekuj(page.locator('[data-a="dodaj-rad"]').is_visible(), "drugi ručni unos dostupan je bez otvaranja dodatnog obrasca")
        n2 = dodaj_rad(page, "Drugi rad o inflaciji", "Ekonomski pregled proba", "Q2", "2024-03-12", mapa, sirina > 500)
        tekst = page.inner_text("main")
        ocekuj("4,50" in tekst, "dva rada, Q1 i Q2, daju 4,50 bodova u skupini a1 nakon odabira za zbroj")
        ocekuj(page.locator(f'input[data-a="ubroji-rad"][data-o="{n1}"]').is_checked(), "označeni rad je ubrojen kao tvrdnja koja čeka potvrdu")
        ocekuj(page.locator(f'#uredjivac textarea[data-k="sazetak"]').input_value().startswith("Sažetak rada"), "sažetak rada ostaje upisan")
        bez_prelijevanja(page, "Radovi s uređivačem")
        if SLIKE:
            page.screenshot(path=os.path.join(SLIKE, f"novi_radovi_{naziv}.png"), full_page=True)

        otvori(page, "Doprinosi")
        ocekuj(page.locator('input[data-a="dodaj-doprinos"]').count() == 40, "popis za više mjesto izostavlja A15 koji vrijedi samo za docenta")
        for oz in ["A13", "A7", "B4", "B13", "C10"]:
            page.locator(f'input[data-a="dodaj-doprinos"][data-o="{oz}"]').click()
            page.wait_for_timeout(200)
        ocekuj(page.locator(".stavka").count() == 5 and page.locator('input[data-a="dodaj-doprinos"]').count() == 35, "pet odabranih kriterija je u predmetu, a u popisu stoje kao dodani")
        ocekuj("Ubrojeno 4" in page.locator(".dk-sazetak").inner_text(), "ručni B13 čeka potvrdu razdoblja")
        page.locator('[data-kriterij="B13"] [data-a="doprinos-kvacica"]').check()
        ocekuj("Ubrojeno 5" in page.inner_text("header") or "5 ubrojeno" in page.inner_text("main") or "Ubrojeno 5" in page.inner_text("main"), "kriteriji su ubrojeni: " + page.inner_text("header")[:140].replace("\n", " "))
        indeks = page.locator('input[data-a="doprinos-polje"]').nth(3).get_attribute("data-i")
        upisi(page, f'input[data-a="doprinos-polje"][data-i="{indeks}"]', "Pet recenzija za dva časopisa, 2023. do 2025.")
        slika = os.path.join(mapa, "Potvrda uredništva.png")
        open(slika, "wb").write(PNG)
        page.locator(f'input[data-a="ucitaj-prilog"][data-cilj="doprinos"][data-o="{indeks}"]').set_input_files(slika)
        page.wait_for_timeout(600)
        ocekuj(page.locator(".stavka .veza-prilog").count() == 1 and "Učitano datoteka: 1" in page.inner_text("main"), "fotografija potvrde je učitana uz kriterij")
        losa = os.path.join(mapa, "tablica.xlsx")
        open(losa, "wb").write(b"PK\x03\x04 nije dopustena vrsta")
        page.locator(f'input[data-a="ucitaj-prilog"][data-cilj="doprinos"][data-o="{indeks}"]').set_input_files(losa)
        page.wait_for_timeout(400)
        ocekuj("nije podržana" in page.inner_text("main") and page.locator(".stavka .veza-prilog").count() == 1, "nepodržana tablica odbija se s porukom")
        bez_prelijevanja(page, "Doprinosi s popisom")
        if SLIKE:
            page.screenshot(path=os.path.join(SLIKE, f"novi_doprinosi_{naziv}.png"), full_page=True)

        otvori(page, "Nastava i opći uvjeti")
        page.locator("#opci-norme > summary").click()
        upisi(page, 'input[data-a="nastava"][data-k="normi_kumulativno"]', "3")
        page.locator("#opci-odabir").select_option("doktorat")
        isprava = os.path.join(mapa, "Diploma doktorata.pdf")
        open(isprava, "wb").write(PDF + b"diploma")
        page.locator('input[data-a="ucitaj-prilog"][data-cilj="opci"][data-o="doktorat"]').set_input_files(isprava)
        page.wait_for_timeout(600)
        upisi(page, 'input[data-a="opci-polje"][data-k="doktorat"]', "Doktorat znanosti, 12. 5. 2019.")
        page.locator('select[data-a="opci-stanje"][data-k="doktorat"]').select_option(value="dokumentirano")
        page.wait_for_timeout(250)
        page.locator("#opci-odabir").select_option("mentorstva")
        for i, datum in enumerate(["2022-07-01", "2023-07-03", "2024-09-20"]):
            page.get_by_role("button", name="Dodaj obranu", exact=True).click()
            page.wait_for_timeout(200)
            upisi(page, f'input[data-a="mentorstvo-polje"][data-i="{i}"][data-k="student"]', f"Student {i + 1}")
            upisi(page, f'input[data-a="mentorstvo-polje"][data-i="{i}"][data-k="naslov"]', f"Diplomski rad {i + 1}")
            upisi(page, f'input[data-a="mentorstvo-polje"][data-i="{i}"][data-k="datum"]', datum)
        ocekuj("Obrana u tom razdoblju: 3 od 3" in page.inner_text("main"), "tri upisane obrane broje se u razdoblje nakon izbora")
        bez_prelijevanja(page, "Nastava i opći uvjeti s obranama")
        otvori(page, "Doprinosi")
        page.locator('input[data-a="dodaj-doprinos"][data-o="A1"]').click()
        page.wait_for_timeout(300)
        ocekuj("Obrane u razdoblju · 3 od 3" in page.inner_text("main"), "kriterij mentorstva A1 broji se iz upisanih obrana")

        for z in ZASLONI:
            otvori(page, z)
            ocekuj("nije mogao prikazati" not in page.inner_text("main") and len(page.inner_text("main")) > 200, f"vlastiti predmet: zaslon {z} se prikazuje")
            bez_prelijevanja(page, "vlastiti predmet, " + z)
        otvori(page, "Pregled")
        pregled = page.inner_text(".napredovanje")
        ocekuj("U zbroju 2" in pregled and "4,50 od 4" in pregled and "14,50 od 14" in pregled,
               "Pregled razlikuje dva rada, radne bodove i karijerni zbroj")
        ocekuj("Prvi rad o tržištu rada" in page.inner_text(".moji-radovi") and
               "Drugi rad o inflaciji" in page.inner_text(".moji-radovi"), "Pregled navodi oba rada")
        if SLIKE:
            page.screenshot(path=os.path.join(SLIKE, f"novi_pregled_{naziv}.png"), full_page=True)

        # Otvaranje učitane datoteke
        otvori(page, "Doprinosi")
        try:
            with page.expect_popup(timeout=8000) as pp:
                page.locator(".stavka .veza-prilog").first.click()
            pp.value.wait_for_timeout(500)
            ocekuj(pp.value.url.startswith("blob:"), "učitana datoteka otvara se u novoj kartici")
            pp.value.close()
        except Exception as e:
            ocekuj(False, "učitana datoteka otvara se u novoj kartici: " + str(e)[:120])

        # Izvješće i arhiva
        otvori(page, "Izvješće")
        try:
            with page.expect_download(timeout=20000) as d:
                page.get_by_role("button", name="Izradi izvješće u Wordu").click()
            ocekuj(os.path.getsize(d.value.path()) > 5000, "izvješće u Wordu za vlastiti predmet se preuzima")
        except Exception as e:
            ocekuj(False, "izvješće u Wordu za vlastiti predmet se preuzima: " + str(e)[:160])
        otvori(page, "Početak")
        ocekuj("Korak 1 od 7" in page.inner_text("#tijek") and "Nastavi na radove" in page.inner_text("#tijek")
               and page.locator('[data-k="ime"]').first.input_value() == "Ivana Proba",
               "povratak na prvi korak prikazuje spremljeni profil i nastavak na radove")
        if SLIKE:
            page.screenshot(path=os.path.join(SLIKE, f"novi_pocetak_{naziv}.png"), full_page=True)
        # Na širem zaslonu oba rada upotrebljavaju isti izmišljeni PDF pod dva naziva.
        ocekivano_datoteka = 3
        arhiva_predmeta(page)
        bez_prelijevanja(page, "Arhiva predmeta")
        try:
            with page.expect_download(timeout=20000) as d:
                page.get_by_role("button", name="Preuzmi cijeli predmet s prilozima").click()
            d.value.save_as(arhiva)
            z = zipfile.ZipFile(arhiva)
            imena = z.namelist()
            prilozi = [i for i in imena if i.startswith("prilozi/")]
            ocekuj("U izborniku Arhiva" in z.read("PROCITAJ.txt").decode("utf-8"), "upute za vraćanje kopije vode do izbornika Arhiva")
            ocekuj(z.testzip() is None and "predmet.json" in imena and "PROCITAJ.txt" in imena and len(prilozi) == ocekivano_datoteka, f"arhiva je ispravan zip s predmetom i {len(prilozi)} datoteka ({d.value.suggested_filename})")
            ocekuj(any(z.read(i) == PDF for i in prilozi) and any(z.read(i) == PNG for i in prilozi), "datoteke u arhivi jednake su učitanima, bajt po bajt")
            pred = json.loads(z.read("predmet.json").decode("utf-8"))["predmet"]
            if sirina > 500:
                veze = [next(d for d in r["dokazi"] if d.get("prilog")) for r in pred["radovi"]]
                ocekuj(veze[0]["prilog"] == veze[1]["prilog"] and veze[0]["naziv"] != veze[1]["naziv"]
                       and sum(z.read(i) == PDF for i in prilozi) == 1, "zajednički izvornik i odvojeni nazivi uz svaki rad")
            ocekuj(pred["pristupnik"]["ime"] == "Ivana Proba" and len(pred["radovi"]) == 2 and len(pred["doprinosi"]) == 6 and pred["radovi"][0]["sazetak"].startswith("Sažetak"), "zapis predmeta u arhivi sadrži radove, sažetke i kriterije")
        except Exception as e:
            ocekuj(False, "arhiva se preuzima i čita: " + str(e)[:200])
        page.reload()
        page.wait_for_timeout(500)
        ocekuj("Ivana Proba" in page.inner_text("body"), "nakon ponovnog učitavanja stranice predmet je i dalje tu")
        ctx.close()

        # Novi preglednik bez ikakvih podataka: arhiva vraća sve
        ctx2 = b.new_context(viewport={"width": sirina, "height": visina}, accept_downloads=True, locale="hr-HR")
        p2 = ctx2.new_page()
        prati(p2)
        p2.goto(adresa)
        p2.wait_for_timeout(500)
        ocekuj("Ana Primjer" not in p2.inner_text("body") and
               p2.locator('[data-a="novi-predmet"]').is_visible() and p2.evaluate("localStorage.length") == 0,
               "novi preglednik otvara početnu stranicu bez spremljenog predmeta")
        otvori_arhivu(p2).set_input_files(arhiva)
        p2.locator("#pocetak-poruka").filter(has_text="Predmet je učitan").wait_for()
        ocekuj("Ivana Proba" in p2.inner_text("body") and p2.url.endswith("#pocetak"), "arhiva se učitava u novom pregledniku: " + p2.inner_text("#pocetak-poruka")[:90])
        otvori(p2, "Radovi")
        ocekuj("4,50" in p2.inner_text("main"), "bodovi su nakon učitavanja arhive isti")
        otvori(p2, "Doprinosi")
        ocekuj(p2.locator(".stavka").count() == 6 and p2.locator(".stavka .veza-prilog").count() == 1, "kriteriji i njihove potvrde stigli su arhivom")
        try:
            with p2.expect_popup(timeout=8000) as pp:
                p2.locator(".stavka .veza-prilog").first.click()
            pp.value.wait_for_timeout(400)
            ocekuj(pp.value.url.startswith("blob:"), "datoteka iz arhive otvara se u novom pregledniku")
            pp.value.close()
        except Exception as e:
            ocekuj(False, "datoteka iz arhive otvara se u novom pregledniku: " + str(e)[:120])
        losa_arhiva = os.path.join(mapa, "nije_arhiva.zip")
        open(losa_arhiva, "wb").write(b"ovo nije arhiva nego obican tekst " * 20)
        arhiva_predmeta(p2).set_input_files(losa_arhiva)
        p2.locator("#arhiva-poruka").filter(has_text="Arhiva nije učitana").wait_for()
        ocekuj(p2.url.endswith("#arhiva") and "Ivana Proba" in p2.inner_text("body"), "datoteka koja nije arhiva se odbija, a predmet ostaje")
        p2.once("dialog", lambda dialog: dialog.accept())
        p2.locator('[data-a="novi-predmet"]').click()
        ocekuj(p2.locator('[data-a="pristupnik"][data-k="ime"]').input_value() == "" and
               all(p2.locator(f'select[data-a="odgovor"][data-k="{k}"]').input_value() == "" for k in ("sadasnje", "podrucje")),
               "novi unos uz kopiju ne preuzima ime, radno mjesto ni područje iz arhive")
        vrati_kopiju(p2)
        otvori(p2, "Radovi")
        ocekuj("Ivana Proba" in p2.inner_text("body") and "4,50" in p2.inner_text("main"), "kopija vraća unesene podatke i bodove")
        ctx2.close()
    b.close()
srv.shutdown()

ocekuj(not poruke, "nema grešaka u konzoli" + (": " + " | ".join(poruke[:3]) if poruke else ""))
ocekuj(not vanjski, "nijedan zahtjev ne ide na drugi poslužitelj" + (": " + ", ".join(vanjski[:3]) if vanjski else ""))
print(f"\nPreglednik, novi pristupnik: palo {len(nalazi)}")
sys.exit(1 if nalazi else 0)
