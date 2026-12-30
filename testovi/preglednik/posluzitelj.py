"""Browser and real HTTP server. Only the model response is simulated."""
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni
from isprave import upload, enter, download, word_text
import ocr

root = Path(__file__).resolve().parents[2]
fixture = """
const {buildServer}=require('./server/app');
const {createAccounts}=require('./server/accounts');
const [dir,port]=process.argv.slice(1);
const accounts=createAccounts({dataDir:dir});
const writer=async input=>({text:"Probni odgovor.",sources:[input.evidence]});
const origin='http://127.0.0.1:'+port;
process.stdin.once("data", async bytes=>{
  const password=bytes.toString().trim();
  for(const name of ["ana","ivan"]) await accounts.provision(name,password);
  buildServer({origin,accounts,writer}).listen(Number(port),"127.0.0.1",()=>console.log(origin));
});
"""


def run(browser, url, password):
    errors, requests, drafts = [], [], []

    def tab(width):
        page = browser.new_page(viewport={"width": width, "height": 865}, accept_downloads=True)
        page.set_default_timeout(7000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda d: d.accept())

        def observe(r):
            if r.url.endswith("/api/draft"):
                drafts.append(r.post_data_json)
            if not r.url.startswith((url, "blob:", "data:")):
                errors.append(r.url)
            if "/api/" in r.url:
                requests.append((r.method, r.url.split("/api/")[1]))

        page.on("request", observe)
        page.goto(url)
        return page

    def login(p, name):
        p.locator("[data-racun-otvori]").click()
        p.locator("#racun input[name=username]").fill(name)
        p.locator("#racun input[name=password]").fill(password)
        p.locator("#racun [type=submit]").click()
        expect(p.locator("html")).to_have_attribute("data-racun", name)
        expect(p.locator("[data-racun-otvori]")).to_contain_text("Račun")

    first = tab(1280)
    expect(first.locator("[data-racun-otvori]")).to_contain_text("Prijavi se")
    expect(first.locator(".ulaz-dno")).to_contain_text("prijavite se prije unosa")
    first.locator('a[href="#kako"]').first.click()
    expect(first.locator("main")).to_contain_text("Račun i kopija")
    expect(first.locator("main")).not_to_contain_text("Pripremi odlomak uz AI")
    first.get_by_role("link", name="Natrag na početak").click()
    assert not requests
    login(first, "ana")
    first.locator('nav [href="#kako"]').click()
    expect(first.locator("main")).to_contain_text("Pripremi odlomak uz AI")
    first.get_by_role("link", name="Natrag na početak").click()
    zapocni(first)
    enter(first, 'input[data-a="pristupnik"][data-k="ime"]', "Fiktivna Osoba")
    expect(first.locator("h1")).to_have_text("Fiktivna Osoba")
    first.locator('nav [href="#izvjesce"]').click()
    upload(first, "prilog.txt", "text/plain", b"private synthetic attachment")
    first.locator("[data-pisanje-otvori]").click()
    first.locator("#ai-section").select_option("misljenje2")
    first.locator("#ai-field").fill("Ekonomija")
    first.locator("#ai-evidence").fill("Dokumentirana tvrdnja.")
    assert requests == [("POST", "login")]
    first.locator("#ai-consent").check()
    first.locator("#ai-send").click()
    expect(first.locator("#ai-draft")).to_have_value("Probni odgovor.")
    assert drafts == [dict(field="Ekonomija", section="misljenje2", title="", evidence="Dokumentirana tvrdnja.")]
    first.locator("#ai-draft").fill("Pregledan i odobren tekst.")
    first.locator("#ai-reviewed").check()
    first.locator("#ai-accept").click()
    expect(first.locator("#ai-pisanje")).to_have_count(0)
    assert "Pregledan i odobren tekst." in word_text(download(first, "izradi-izvjesce"))
    first.locator('[data-a="ispis-izvjesca"]').click()
    expect(first.locator("#ispis-list")).to_contain_text("Pregledan i odobren tekst.")
    first.locator("#ispis-zatvori").click()
    first.locator("[data-racun-otvori]").click()
    first.locator("#kopija-spremi").click()
    expect(first.locator("#racun [role=status]")).to_contain_text("Kopija je spremljena")
    first.locator("#racun-odjava").click()
    expect(first.locator("html")).to_have_attribute("data-racun", "")
    expect(first.locator("body")).not_to_contain_text("Fiktivna Osoba")
    login(first, "ivan")
    expect(first.locator("body")).not_to_contain_text("Fiktivna Osoba")
    first.locator("[data-racun-otvori]").click()
    expect(first.locator("#kopija-stanje")).to_contain_text("još nema kopije")
    first.close()

    mobile = tab(380)
    login(mobile, "ana")
    mobile.locator("[data-racun-otvori]").click()
    mobile.locator("#kopija-vrati").click()
    expect(mobile.locator("h1")).to_have_text("Fiktivna Osoba")
    enter(mobile, 'input[data-a="pristupnik"][data-k="ime"]', "Druga Proba")
    # Ovdje račun još nije potvrdio otvaranje upravo ove poslužiteljske inačice.
    version_key = "racun:ana:zadnja-kopija"
    mobile.evaluate("k => localStorage.removeItem(k)", version_key)
    before = mobile.evaluate("JSON.stringify(localStorage)")
    mobile.locator("[data-racun-otvori]").click()
    mobile.locator("#kopija-vrati").click()
    expect(mobile.locator("#pv-usporedba")).to_contain_text("Poslužitelj")
    expect(mobile.locator("#pv-usporedba")).to_contain_text("Druga Proba")
    mobile.locator("#pv-odustani").click()
    expect(mobile.locator("#racun [role=status]")).to_contain_text("nije promijenjen")
    assert mobile.evaluate("JSON.stringify(localStorage)") == before
    mobile.locator("#kopija-vrati").click()
    mobile.locator("#pv-primijeni").click()
    expect(mobile.locator("#racun")).to_have_count(0)
    assert mobile.evaluate("k => localStorage.getItem(k)", version_key)
    expect(mobile.locator("h1")).to_have_text("Fiktivna Osoba")
    mobile.locator('nav [href="#izvjesce"]').click()
    expect(mobile.locator("#radni-list")).to_contain_text("prilog.txt")
    assert "Pregledan i odobren tekst." in word_text(download(mobile, "izradi-izvjesce"))
    mobile.locator("[data-racun-otvori]").click()
    mobile.locator("#kopija-brisi").click()
    expect(mobile.locator("#kopija-stanje")).to_contain_text("još nema kopije")
    assert not errors, errors
    mobile.close()
    print("Server · login, opt-in, reviewed draft, Word, private backup, mobile restore and removal passed")


if __name__ == "__main__":
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    with tempfile.TemporaryDirectory() as data_dir, sync_playwright() as pw:
        server = subprocess.Popen(["node", "-e", fixture, data_dir, str(port)], cwd=root,
                                  stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        try:
            secret = secrets.token_urlsafe(24)
            server.stdin.write(secret + "\n")
            server.stdin.close()
            url = server.stdout.readline().strip() + "/"
            assert url == f"http://127.0.0.1:{port}/"
            try:
                browser = pw.chromium.launch(channel="chrome", headless=True)
            except Exception:
                browser = pw.chromium.launch(headless=True)
            try:
                run(browser, url, secret)
                ocr.run(browser, url + "index.html")
            finally:
                browser.close()
        finally:
            server.terminate()
            server.wait(timeout=10)
