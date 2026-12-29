"""Ponovni početak na istom uređaju. Računi, sadržaj i odgovori poslužitelja su izmišljeni."""
from pathlib import Path
import re
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni


def run(browser):
    root = Path(__file__).resolve().parents[2]
    base = "https://zvanje.test/"
    ctx = browser.new_context(viewport={"width": 375, "height": 812}, service_workers="block")
    user = ""
    version = "ab" * 16
    deletes, errors = [], []

    def fixture(route):
        nonlocal version
        req = route.request
        if not req.url.startswith(base):
            errors.append(req.url)
            return route.abort()
        path = req.url[len(base):].split("?", 1)[0]
        if path.startswith("api/"):
            if not user or req.headers.get("x-zvanje-user") != user:
                errors.append("Zahtjev s pogrešnim računom")
                return route.fulfill(status=401)
            if path == "api/backup/info" and req.method == "GET":
                if not version:
                    return route.fulfill(content_type="application/json", body="null")
                return route.fulfill(json={"version": version, "size": 1536, "savedAt": "2026-03-12T10:00:00Z"})
            if path == "api/backup" and req.method == "DELETE":
                expected = req.headers.get("x-zvanje-version")
                deletes.append((user, expected))
                if not expected or expected != version:
                    return route.fulfill(status=409)
                version = None
                return route.fulfill(json={"ok": True})
            errors.append((req.method, path))
            return route.abort()
        if path in ("", "index.html"):
            flags = f'data-racun="{user}" data-pisanje="false" data-veze="false"'
            html = (root / "index.html").read_text("utf-8").replace('<html lang="hr">', f'<html lang="hr" {flags}>')
            return route.fulfill(content_type="text/html; charset=utf-8", body=html)
        file = (root / path).resolve()
        if not file.is_relative_to(root) or not file.is_file():
            return route.fulfill(status=404)
        return route.fulfill(path=file)

    ctx.route("**/*", fixture)
    p = ctx.new_page()
    p.set_default_timeout(7000)
    p.on("pageerror", lambda err: errors.append(err.message))
    start = p.locator('[data-a="novi-predmet"]')
    name = p.locator('[data-a="pristupnik"][data-k="ime"]')
    reset = p.locator('[data-a="pocni-iznova"]')
    server = p.locator("#iznova-posluzitelj")
    delete = p.locator("#iznova-potvrdi")
    cancel = p.locator("#iznova-odustani")

    def create(person):
        zapocni(p)
        name.fill(person)
        name.blur()
        p.locator('nav [href="#opci"]').click()
        p.locator("#opci-odabir").select_option("doktorat")
        row = p.locator('[data-uvjet="doktorat"]')
        row.locator('[data-a="ucitaj-prilog"]').set_input_files(
            {"name": person + ".txt", "mimeType": "text/plain", "buffer": person.encode()})
        expect(row.locator(".veza-prilog")).to_have_text(person + ".txt")

    def files():
        return p.evaluate("async () => (await ZVANJE.datoteke.popis()).map(x=>x.naziv)")

    def open_reset():
        reset.click()
        expect(server).to_be_visible()
        expect(server).not_to_be_checked()
        expect(delete).to_be_enabled()
        assert p.locator("#iznova").evaluate("el=>el.scrollWidth<=el.clientWidth+1")

    def cleared():
        expect(start).to_be_visible()
        expect(p).to_have_url(re.compile(r"#pocetak$"))
        assert p.evaluate("ZVANJE.racun.username") == "ana"
        assert p.evaluate("k=>localStorage.getItem(k)", key) is None
        assert p.evaluate("localStorage.getItem('drugi-program')") == "ostaje"
        assert files() == []

    # Sva tri korisnika dijele podrijetlo, ali imaju zasebne zapise i isprave.
    for user, person in [("", "Gost Proba"), ("ivan", "Ivan Proba"), ("ana", "Ana Proba")]:
        p.goto(base)
        create(person)
    key = p.evaluate("'racun:ana:'+ZVANJE.pohrana.kljuc(ZVANJE.predmet.id)")
    p.evaluate("localStorage.setItem('drugi-program','ostaje')")
    saved = p.evaluate("k=>localStorage.getItem(k)", key)
    assert "Ana Proba" in saved
    open_reset()
    server.check()
    cancel.click()
    expect(p.locator("#iznova")).not_to_be_visible()
    assert p.evaluate("k=>localStorage.getItem(k)", key) == saved
    assert files() == ["Ana Proba.txt"] and not deletes

    open_reset()
    delete.click()
    cleared()
    assert not deletes and version == "ab" * 16

    create("Nova Proba")
    saved = p.evaluate("k=>localStorage.getItem(k)", key)
    open_reset()
    server.check()
    # Drugi je uređaj upravo spremio noviju kopiju.
    version = "cd" * 16
    with p.expect_response(lambda r: r.url == base+"api/backup" and r.request.method == "DELETE") as response:
        delete.click()
    assert response.value.status == 409
    expect(p.locator("#iznova-poruka.iznova-greska")).to_contain_text("promijenila")
    expect(cancel).to_be_enabled()
    assert deletes == [("ana", "ab" * 16)] and version == "cd" * 16
    assert p.evaluate("k=>localStorage.getItem(k)", key) == saved
    assert files() == ["Nova Proba.txt"]
    cancel.click()

    open_reset()
    server.check()
    delete.click()
    cleared()
    assert deletes == [("ana", "ab" * 16), ("ana", "cd" * 16)] and version is None
    start.click()
    reset.click()
    expect(p.locator("#iznova-racun")).to_contain_text("nema spremljene kopije")
    expect(server).to_have_count(0)
    cancel.click()
    for user, person in [("", "Gost Proba"), ("ivan", "Ivan Proba")]:
        p.goto(base)
        expect(name).to_have_value(person)
        assert files() == [person + ".txt"]
    assert not errors, errors
    ctx.close()
    print("Ponovni početak · odvojeni računi i prilozi, odustajanje, lokalno brisanje i provjera inačice kopije · prošlo")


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
