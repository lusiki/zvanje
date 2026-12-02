"""Ispisuje jedan slučaj i ocjenu motora, za ručni pregled neslaganja. python3 pogledaj.py slucajevi.json <id> <put>"""
import json, sys
sys.path.insert(0, __import__("os").path.dirname(__file__))
import bodovanje as B
d = json.load(open(sys.argv[1], encoding="utf-8"))
s = [x for x in d["slucajevi"] if x["id"] == sys.argv[2]][0]
put = s["putovi"][sys.argv[3]]
print(s["sadasnje"], "->", s["ciljno"], "| izbor", s["izbor"], "| raniji", s["raniji"], "| razina", put["razina"], put["rezim"], put["vrsta"])
for u in put["uvjeti"]:
    print("  uvjet", u["kljuc"], u["stanje"], "| treba", u["potrebno_tekst"], "| ima", u["ostvareno_tekst"])
print("  motor radno", put["radno"]["a1"], put["radno"]["a2"], put["radno"]["a3"], put["radno"]["ukupno"], "| kumulativno", put["kumulativno"])
for r in s["radovi"]:
    m = put["radovi"][r["oznaka"]]
    oznake = "".join([("S" if r["samostalni"] else ""), ("G" if r["glavni_autor"] else ""), ("H" if r["hrvatski"] else ""), ("U" if r["urednik"] else ""), ("W" if r["wos_scopus"] else ""), ("Z" if r["zbornik"] else "")])
    print("  %-4s %-2s %-9s %-4s n=%d %-3s sv=%-4s %-9s %s %-6s | moje %.3f prihv=%s | motor b=%s pr=%s prK=%s ulazi=%s/%s %s %s" % (
        r["oznaka"], r["skupina"], r["vrsta"], r["kvartil"], r["broj_autora"], r["casopis_kljuc"], r["svezak_kljuc"], r["status_objave"], r["datum"], oznake,
        B.bodovi(r, put["rezim"]) if r["skupina"] else 0, "da" if B.prihvatljiv(r) else ("NE" + ("" if r["ubrojen"] else "-nije ubrojen") + ("-nerec" if r["recenziran"] is False else "") + ("-ranije" if r["ranije_bodovan"] else "")),
        m["bodovi"], m["priznato"], m["priznato_kumulativno"], m["ulazi"], m["ulazi_kumulativno"], m["iskljuceno"] or "", m["razdoblje"]))
print("  neovisno:", B.ocijeni(s, sys.argv[3], put))
