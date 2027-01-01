"""Brisanje izmišljenog predmeta u izoliranom pregledniku, bez korisničkog računa."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from pocetak import arhiva_predmeta


def run(browser, url=None):
    root = Path(__file__).resolve().parents[2]
    base = url.split("?")[0] if url else "https://zvanje.test/"
    ctx = browser.new_context(service_workers="block")
    errors = []

    def fixture(route):
        req = route.request
        if req.method != "GET" or not req.url.startswith(base):
            errors.append(req.url)
            return route.abort()
        if url:
            return route.continue_()
        path = req.url[len(base):].split("?", 1)[0] or "index.html"
        file = (root / path).resolve()
        if not file.is_relative_to(root) or not file.is_file():
            return route.fulfill(status=404)
        return route.fulfill(path=file)

    ctx.route("**/*", fixture)

    def tab(stale=False):
        page = ctx.new_page()
        page.set_default_timeout(10000)
        page.on("pageerror", lambda err: errors.append(err.message))
        if stale:
            page.add_init_script("window.addEventListener('storage',e=>e.stopImmediatePropagation())")
        page.goto(url or base)
        return page

    p = tab()
    start = p.locator('[data-a="novi-predmet"]')
    name = p.locator('[data-a="pristupnik"][data-k="ime"]')
    reset = p.locator('[data-a="pocni-iznova"]')
    delete = p.locator("#iznova-potvrdi")

    def create(person):
        start.click()
        name.fill(person)
        name.blur()
        p.locator('nav [href="#opci"]').click()
        p.locator("#opci-odabir").select_option("doktorat")
        row = p.locator('[data-uvjet="doktorat"]')
        row.locator('[data-a="ucitaj-prilog"]').set_input_files(
            {"name": person + ".txt", "mimeType": "text/plain", "buffer": person.encode()})
        expect(row.locator(".veza-prilog")).to_have_text(person + ".txt")

    def files():
        return p.evaluate("async () => (await ZVANJE.datoteke.popis()).map(x=>x.naziv).sort()")

    create("Prvi Primjer")
    arhiva_predmeta(p)
    p.once("dialog", lambda ev: ev.accept())
    create("Drugi Primjer")
    reset.click()
    expect(p.locator("#iznova-odustani")).to_be_focused()
    expect(p.locator("#iznova-posluzitelj")).to_have_count(0)
    with p.expect_download() as downloaded:
        p.locator("#iznova-zip").click()
    with ZipFile(BytesIO(downloaded.value.path().read_bytes())) as archive:
        assert b"Drugi Primjer" in archive.read("predmet.json")
        assert any(archive.read(k) == b"Drugi Primjer" for k in archive.namelist() if k.startswith("prilozi/"))
    p.keyboard.press("Escape")
    expect(reset).to_be_visible()
    peer, stale = tab(), tab(stale=True)
    for page in [peer, stale]:
        expect(page.locator(".nav-predmet b")).to_have_text("Drugi Primjer")
    peer.click('nav [href="#pregled"]')
    peer.click('[data-stol="portfelj"]')
    peer.click("#pf-dodaj")
    peer.fill("#pf-form [name=rezultat]", "Nespremljena stavka")

    assert p.evaluate("""async () => {
        const z=ZVANJE, k=z.pohrana.kljuc(z.predmet.id);
        localStorage.setItem(k+':izvor:stariji','marker');
        localStorage.setItem(k+':v1','1');
        localStorage.setItem('zvanje_predmet_v1','1');
        localStorage.setItem('other','keep');
        await z.datoteke.spremi(z.predmet.id,'orphan.txt','text/plain',new ArrayBuffer(4));
        await z.datoteke.spremi('OTHER','keep.txt','text/plain',new ArrayBuffer(4));
        return localStorage.getItem(k+':kopije').includes('Prvi Primjer');
    }""")
    before = files()
    assert before == ["Drugi Primjer.txt", "Prvi Primjer.txt", "keep.txt", "orphan.txt"], before
    reset.click()
    p.evaluate("""() => {
        const sp=ZVANJE.spremiste.trenutno;
        window.brisi=sp.izbrisiPredmet;
        sp.izbrisiPredmet=()=>false;
    }""")
    delete.click()
    expect(p.locator("#iznova-poruka")).to_contain_text("Brisanje zapisa nije")
    assert files() == before
    p.evaluate("() => {ZVANJE.spremiste.trenutno.izbrisiPredmet=window.brisi;}")
    delete.click()
    for page in [p, peer]:
        expect(page.locator("h1")).to_have_text("Pratite svoje napredovanje")
        expect(page.locator("#stol")).to_have_count(0)
        assert page.url.endswith("#pocetak")
    # Kartica koja je propustila obavijest pokušava ponovo upisati staru ispravu.
    assert stale.evaluate("""async () => {
        try {
            await ZVANJE.datoteke.spremi(ZVANJE.predmet.id,'stale.txt','text/plain',new ArrayBuffer(4));
            return false;
        } catch {return true;}
    }""")
    expect(stale.locator("h1")).to_have_text("Pratite svoje napredovanje")
    p.reload()
    expect(start).to_be_visible()
    assert p.evaluate("""() => localStorage.other==='keep' &&
        Object.keys(localStorage).every(k=>k==='other'||k.startsWith('zvanje_novi_pocetak:'))""")
    assert files() == ["keep.txt"]
    start.click()
    expect(name).to_have_value("")
    name.fill("Novi Primjer")
    name.blur()
    p.reload()
    expect(name).to_have_value("Novi Primjer")
    assert files() == ["keep.txt"]
    assert not errors, errors
    ctx.close()
    print("Ponovni početak · ZIP, odustajanje, povrat nakon greške, brisanje kopija i isprava, druge kartice · prošlo")


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser)
        finally:
            browser.close()
