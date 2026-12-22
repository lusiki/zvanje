"""Čitanje poveznica u pregledniku i preko poslužitelja s izmišljenim izvorima."""
from pathlib import Path
from playwright.sync_api import sync_playwright


def run(browser):
    root = Path(__file__).resolve().parents[2]
    base = "https://app.example.org/"
    profile = "https://faculty.example.org/ana"
    fixture = """<!doctype html><html><head><title>Ana &amp; Ivan</title>
        <meta name="Citation_Author" content="Ana Proba"><meta name="citation_author" content="Ivan Primjer">
        <meta name="citation_doi" content="https://doi.org/10.4321/primjer">
        <script type="application/ld+json">{"@graph":[{"@type":"ProfilePage",
          "mainEntity":{"@type":"Person","name":"Ana Proba","worksFor":{"name":"Sveučilište Primjer"}}}]}</script>
        <script>window.poziv=true</script><script src="https://other.example.org/script.js"></script>
        <style>@import "https://other.example.org/stil.css";</style></head>
        <body><form><main><h1>Ana Proba</h1><p itemprop="jobTitle">Docentica</p><a href="/profil">Profil</a>
        <a href="javascript:void(0)">nevažeće</a></main></form>
        <img src="https://other.example.org/pixel"><iframe src="https://other.example.org/"></iframe>
        </body></html>"""
    ctx = browser.new_context()
    ctx.add_cookies([{"name": "local", "value": "skip", "url": profile}])
    page = ctx.new_page()
    page.set_content("<p>Testni rad</p><p>DOI: 10.4321/primjer</p>")
    pdf = page.pdf()
    attempts, bad = [], []

    def fixture_route(route):
        req = route.request
        if req.url == base:
            route.fulfill(content_type="text/html", body='<html><head><script>window.ZVANJE={}</script>'
                          '<script src="/sustav/citanje.js"></script>'
                          '<script src="/sustav/veze.js"></script></head><body></body></html>')
        elif req.url == base + "api/link":
            attempts.append((req.method, req.post_data_json, req.headers.get("x-zvanje-user")))
            route.fulfill(content_type="application/octet-stream", headers={
                "X-Zvanje-URL": profile, "X-Zvanje-Type": "text/html; charset=utf-8"
            }, body=fixture)
        elif req.url.startswith(base + "sustav/"):
            route.fulfill(path=root / req.url[len(base):])
        elif req.url in (profile, profile + ".pdf", profile + ".txt"):
            attempts.append((req.method, req.all_headers().get("cookie"), req.headers.get("referer")))
            content, kind = (pdf, "application/pdf") if req.url.endswith(".pdf") else (fixture, "text/html")
            if req.url.endswith(".txt"):
                content, kind = "Ana Proba\nDocentica", "text/plain"
            route.fulfill(content_type=kind, headers={"Access-Control-Allow-Origin": "*"}, body=content)
        elif req.url == profile + "/blocked":
            route.abort()
        else:
            bad.append(req.url)
            route.abort()

    ctx.route("**/*", fixture_route)
    page.goto(base)
    assert not attempts
    page.evaluate("""() => window.parseTest = async input => {
      const v=window.ZVANJE.veze;
      const item=await v.dohvati(input);
      const data=v.procitaj(item.html,item.url);
      return [data.url,data.title,data.h1,data.doi,data.meta("citation_author"),data.meta("jobTitle"),
              data.jsonld.find(x=>x["@type"]==="Person")?.worksFor?.name,data.links,data.text];
    }""")
    info = page.evaluate("url => parseTest(url)", profile + "#bio")
    assert info[:8] == [profile, "Ana & Ivan", "Ana Proba", "10.4321/primjer",
                        ["Ana Proba", "Ivan Primjer"], ["Docentica"], "Sveučilište Primjer",
                        [{"href": "https://faculty.example.org/profil", "text": "Profil"}]], info
    assert "Ana Proba\nDocentica\nProfil" in info[8]
    assert not page.evaluate("() => window.poziv || document.querySelector('img,iframe,main')")
    assert attempts == [("GET", None, None)]
    assert page.evaluate("url => parseTest(url)", profile + ".pdf")[3] == "10.4321/primjer"
    assert page.evaluate("url => parseTest(url)", profile + ".txt")[8] == "Ana Proba\nDocentica"
    assert page.evaluate("() => ZVANJE.veze.procitaj('Ana\\nDocentica').text") == "Ana\nDocentica"
    for url in (profile + "/blocked", "http://example.org/", "file:///tmp/x", "https://localhost"):
        assert page.evaluate("""async url=>{try {await ZVANJE.veze.dohvati(url);return false;}
                catch(e){return /HTTPS|tekst/.test(e.message);}}""", url)
    page.evaluate("""() => Object.assign(document.documentElement.dataset, {veze:"true",racun:"ana"})""")
    assert page.evaluate("url => parseTest(url)", profile) == info
    assert attempts[1:] == [("GET", None, None), ("GET", None, None), ("POST", {"url": profile}, "ana")], attempts
    assert not bad, bad
    ctx.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            run(browser)
            print("Preglednik · javne poveznice, izolacija sadržaja, PDF i ručni unos · prošlo")
        finally:
            browser.close()
