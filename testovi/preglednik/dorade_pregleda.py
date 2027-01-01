"""Ime gumba uz rad, potvrđeni odlomci koji čekaju provjeru i označena mjesta u provjeri prije izvoza, na izmišljenom predmetu."""
from datetime import datetime, timezone
from pathlib import Path
import json
import re
import subprocess
from playwright.sync_api import sync_playwright, expect
from pocetak import zapocni

KORIJEN = Path(__file__).resolve().parents[2]
URL = (KORIJEN / "index.html").as_uri()
# Zastarjela potvrda oponaša odlomak koji je potvrđen, a zatim su se podaci rada promijenili.
SPREMI = """([fix, zastarjelo]) => {
  const key = ZVANJE.pohrana.kljuc(ZVANJE.predmet.id);
  const rec = JSON.parse(localStorage.getItem(key));
  rec.predmet = Object.assign({}, rec.predmet, fix, {id: rec.predmet.id, vlastiti: true});
  rec.predmet.postupak.datum_posljednjeg_izbora = "2022-11-15";
  const rad = rec.predmet.radovi[0];
  rad.prikaz = Object.assign({}, rad.prikaz, {obrazlozenje: "Izmišljeno obrazloženje kategorizacije rada."});
  if (zastarjelo) rad.tekst_rada = {obrazlozenje: {potvrda: "0000000000000000:1"}}; else delete rad.tekst_rada;
  localStorage.setItem(key, JSON.stringify(rec));
  return rad.oznaka;
}"""


def primjer():
    out = subprocess.run(["node", "-e", "console.log(JSON.stringify(require(process.argv[1])))", str(KORIJEN / "testovi" / "primjer.js")],
                         capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def run(browser, width, fix):
    p = browser.new_page(viewport={"width": width, "height": 850})
    p.set_default_timeout(8000)
    p.clock.set_fixed_time(datetime(2026, 12, 2, 10, tzinfo=timezone.utc))
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    q = p.locator
    p.goto(URL)
    zapocni(p, datum="15. 11. 2022.")

    def otvori(zastarjelo, adresa):
        oznaka = p.evaluate(SPREMI, [fix, zastarjelo])
        p.goto("about:blank")
        p.goto(URL + adresa)
        return oznaka

    # Čitač bibliografije ne učitava se pri otvaranju aplikacije, nego tek uz uvoz.
    assert p.evaluate("typeof ZVANJE.citatiRadnik") == "undefined"

    # Ime gumba čita se iz vidljivog teksta i nosi stanje odlomaka.
    oznaka = otvori(False, "#radovi")
    gumb = q('button.tr-otvori[data-o="%s"]' % oznaka)
    expect(gumb).to_be_visible()
    assert gumb.get_attribute("aria-label") is None
    expect(gumb).to_have_accessible_name(re.compile(r"^Kategorizacija i doprinos polju za rad %s · Spremljen tekst$" % re.escape(oznaka)))
    expect(q("#tr-upozorenja")).to_have_count(0)

    # Nakon promjene podataka rada gumb to kaže i čitaču zaslona.
    otvori(True, "#radovi")
    expect(q('button.tr-otvori[data-o="%s"]' % oznaka)).to_have_accessible_name(re.compile(r"Ponovite provjeru$"))

    # Zaslon izvješća navodi rad i odlomak prije izvoza i vodi do rada.
    p.goto(URL + "#izvjesce")
    upozorenje = q("#tr-upozorenja")
    expect(upozorenje).to_contain_text("Potvrđeni odlomci čekaju ponovnu provjeru")
    expect(upozorenje.locator("li")).to_have_count(1)
    expect(upozorenje.locator("li")).to_contain_text("Kategorizacija rada")
    assert upozorenje.locator("a").get_attribute("href") == "#radovi-" + oznaka
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "vodoravno pomicanje"

    # Interni nacrt s radnim listom ima žuto označena mjesta za dopunu.
    q("#opseg-izvjesca").select_option("opsirno")
    expect(q("#opseg-izvjesca")).to_have_value("opsirno")
    # Provjera prije izvoza ponavlja upozorenje i nabraja označena mjesta iz svježeg Worda.
    q('button[data-stol="izvoz"]').click()
    expect(q("#stol [role=alert]")).to_contain_text(oznaka + " · Kategorizacija rada čeka ponovnu potvrdu")
    mjesta = q("#pi-mjesta")
    expect(mjesta.locator("summary")).to_have_text(re.compile(r"^Označena mjesta u nacrtu · \d+$"))
    broj = int(re.search(r"\d+$", mjesta.locator("summary").inner_text()).group())
    mjesta.locator("summary").click()
    expect(mjesta.locator("li").first).to_contain_text("[")
    zbroj = 0
    for red in mjesta.locator("li").all_inner_texts():
        m = re.search(r" · (\d+) puta$", red)
        zbroj += int(m.group(1)) if m else 1
    assert zbroj == broj, (zbroj, broj)
    assert q("#stol").evaluate("d => d.scrollWidth <= d.clientWidth + 1")
    q("#st-zatvori").click()
    expect(q("#stol")).to_have_count(0)

    # Isti broj mjesta označen je žutom bojom u pregledu za ispis.
    q('[data-a="ispis-izvjesca"]').click()
    expect(q("#ispis-list")).to_be_visible()
    oznaceno = q("#ispis-list .ispis-dopuna").evaluate_all("els => els.filter(e => e.textContent.trim()).length")
    assert oznaceno == broj, (oznaceno, broj)
    q("#ispis-zatvori").click()
    assert not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            fix = primjer()
            for width in (390, 1280):
                run(browser, width, fix)
            print("Preglednik · ime gumba uz rad, potvrđeni odlomci na provjeri i označena mjesta prije izvoza · prošlo")
        finally:
            browser.close()
