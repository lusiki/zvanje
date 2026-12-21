"""Pregled i primjena nacrta s izmišljenim podacima, bez mreže i API ključa."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def run(browser):
    page = browser.new_page(viewport={"width": 360, "height": 780})
    page.on("dialog", lambda dialog: dialog.accept())
    page.goto((Path(__file__).resolve().parents[2] / "index.html").as_uri())
    page.evaluate("""() => {
      window.caseData = {
        pristupnik:{ime:"Privatno"}, odbor:{nastava:"12 sati"},
        radovi:[{oznaka:"N1", naslov:"Rad", sazetak:"Izvadak", ubrojen:true,
          prikaz:{opis:"Ranije", doprinos_polju:"Nalazi"}}]
      };
      window.calls = [];
      window.launch = (manual=false) => ZVANJE.pisanje.open({
        predmet:caseData, get:()=>caseData, field:manual?"Pravo":"Ekonomija", manual,
        apply(fn) {
          const next = structuredClone(caseData);
          fn(next);
          caseData = next;
          return true;
        },
        async request(body) {
          calls.push(body);
          return {text:"Prijedlog", sources:[body.evidence]};
        }
      });
      launch();
    }""")

    def el(name):
        return page.locator("#ai-" + name)

    def send():
        el("consent").check()
        el("send").click()
        expect(el("draft")).to_have_value("Prijedlog")
        expect(el("accept")).to_be_disabled()
        assert el("pisanje").evaluate("e => e.scrollWidth <= e.clientWidth")

    def save():
        el("reviewed").check()
        el("accept").click()
        expect(el("pisanje")).to_have_count(0)

    el("consent").check()
    el("evidence").fill("Tekst <img src=x>")
    expect(el("send")).to_be_disabled()
    send()
    assert page.evaluate("calls") == [dict(section="opis", field="Ekonomija", title="Rad", evidence="Tekst <img src=x>")]
    expect(el("sources").locator("img")).to_have_count(0)
    el("replace").check()
    el("reviewed").check()
    el("draft").fill("Uređeno")
    expect(el("accept")).to_be_disabled()
    assert page.evaluate("caseData.radovi[0].prikaz.opis") == "Ranije"
    save()

    for section in ["metoda", "doprinos_polju", "doprinos_pristupnika", "misljenje2", "misljenje3", "zakljucak"]:
        page.evaluate("launch()")
        el("section").select_option(section)
        if section == "doprinos_pristupnika":
            expect(el("evidence")).to_have_value("")
            el("evidence").fill("Izjava autora")
        send()
        save()
    assert page.evaluate("caseData.radovi[0].prikaz.opis") == "Uređeno\n\nPrijedlog"
    assert page.evaluate("caseData.odbor.zakljucak") == "Prijedlog"

    page.evaluate("launch()")
    send()
    page.evaluate("caseData.radovi[0].prikaz.opis = 'Promjena'")
    el("reviewed").check()
    el("accept").click()
    expect(el("status")).to_contain_text("Predmet se promijenio")
    assert page.evaluate("caseData.radovi[0].prikaz.opis") == "Promjena"
    el("close").click()
    expect(el("pisanje")).to_have_count(0)

    page.evaluate("caseData = {radovi:[]}; launch(true)")
    el("evidence").fill("Izvadak iz rada")
    send()
    save()
    assert page.evaluate("caseData.odbor.radovi") == "Prijedlog"
    assert page.evaluate("calls.at(-1).field") == "Pravo"
    page.close()
    print("Preglednik · privola, provjera AI odlomka i ručni nacrt · prošlo")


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
