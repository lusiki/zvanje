"""
NEOVISNO BODOVANJE · drugi, odvojeno napisan izračun za polje ekonomija
------------------------------------------------------------------------------
Tablice i pravila prepisani su izravno iz teksta propisa (NN 42/26, čl. 30. i 31., Prilog I. čl. 17.,
18. i 38.), a ne iz datoteke pravila ni iz motora. Skripta čita slučajne predmete i ocjenu motora
(generiraj.js) i javlja svako neslaganje. Neslaganje znači grešku u motoru, grešku ovdje ili
mjesto na kojem propis dopušta dva čitanja.

Pokretanje: python3 testovi/neovisno/bodovanje.py slucajevi.json
"""
import itertools
import json
import math
import sys
from collections import Counter, defaultdict

import numpy as np
from scipy.optimize import linprog

EPS = 1e-6
SKUPINE = ("a1", "a2", "a3")

# Dva mjesta na kojima tekst čl. 30. st. 9. dopušta dva čitanja. Zadano je čitanje koje primjenjuje aplikacija,
# da se usporedbom traže samo prave razlike. Uz False se vidi koliko predmeta ovisi o tom čitanju.
ZBORNICI_U_KARIJERNOM = True     # trećina za zbornike vrijedi i u karijernom zbroju
ZBORNICI_PRVI_IZBOR = True       # pri prvom izboru trećina se računa od kumulativnog minimuma
if "--doslovno" in sys.argv:
    ZBORNICI_U_KARIJERNOM = False
    ZBORNICI_PRVI_IZBOR = False
    sys.argv.remove("--doslovno")

# ---- Redovni kriteriji, čl. 30. i 31. -------------------------------------------------------
REDOVNI_BODOVI = {"a1_Q1": 2.5, "a1_Q2": 2.0, "a1_Q3": 1.0, "a1_Q4": 1.0, "a1_poglavlje": 1.0, "a1_knjiga": 3.0,
                  "a2": 0.75, "a2_knjiga": 2.25, "a3": 0.5, "a3_knjiga": 1.5}          # tablica 14
TABLICA_15 = {1: ((3, 2, 1), None, 1), 2: ((7, 4, 3), (2, 1, 1), 2),
              3: ((12, 9, 4), (3, 2.5, 0.5), 4), 4: ((17, 14, 5), (3, 2.5, 0.5), 6)}   # kumulativno, nakon, glavni autor
TABLICA_16 = {1: ((5, 3, 2), (1, 0.5, 0.5)), 2: ((9.5, 6.5, 3.5), (1.5, 1.25, 0.25)),
              3: ((14.5, 11.5, 4.5), (1.5, 1.25, 0.25))}                                # reizbor


def udio_redovni(n):                      # čl. 30. st. 15.
    return 1.0 if n <= 4 else (0.5 if n <= 6 else 1.0 / n)


# ---- Prijelazni kriteriji, Prilog I. čl. 17. i 18. ---------------------------------------------
PRIJELAZNI_BODOVI = dict(REDOVNI_BODOVI, a1_Q1=2.0)                                     # čl. 17. st. 17.
PRIJELAZNI_NAKON = {1: (3, 2, 1), 2: (4, 2, 2), 3: (5, 5, 1), 4: (5, 5, 1)}             # čl. 17. st. 18.
EKONOMIJA_WOS = 2.0                                                                     # čl. 18. st. 2.
EKONOMIJA_SAMOSTALNI = {1: 1, 2: 2, 3: 2, 4: 2}                                         # čl. 18. st. 3.
HRVATSKI = 1                                                                            # čl. 17. st. 14.


def udio_prijelazni(n):                   # čl. 17. st. 12.
    return 1.0 if n <= 3 else (0.5 if n <= 5 else 1.0 / n)


def kategorija(rad):
    s = rad["skupina"]
    if not s:
        return None
    if rad["vrsta"] == "knjiga":
        return s + "_knjiga"
    if s == "a1":
        return "a1_poglavlje" if rad["vrsta"] == "poglavlje" else "a1_" + (rad["kvartil"] or "Q4")
    return s


def bodovi(rad, rezim):
    k = kategorija(rad)
    if k is None:
        return 0.0
    tablica, udio = (REDOVNI_BODOVI, udio_redovni) if rezim == "redovni" else (PRIJELAZNI_BODOVI, udio_prijelazni)
    return tablica[k] * udio(max(1, int(rad["broj_autora"])))


def prihvatljiv(rad):
    if not rad["ubrojen"] or not rad["skupina"]:
        return False
    if rad["recenziran"] is False or rad["ranije_bodovan"] is True:
        return False
    if rad["status_objave"] not in ("objavljen", "prihvacen"):
        return False
    if rad["vrsta"] == "knjiga" and rad["status_objave"] == "prihvacen":
        return False                      # knjiga mora biti objavljena, čl. 30. st. 10.
    return True


def izuzet_od_casopisa(rad):              # Q1 i Q2 nisu ograničeni, čl. 30. st. 12.
    return rad["skupina"] == "a1" and rad["vrsta"] == "clanak" and rad["kvartil"] in ("Q1", "Q2")


def izbori(radovi):
    """Sve dopuštene kombinacije: najviše jedan prihvaćeni rad i jedan rad po svesku."""
    prihvaceni = [r["oznaka"] for r in radovi if r["status_objave"] == "prihvacen"]
    svesci = defaultdict(list)
    for r in radovi:
        if (r["vrsta"] == "poglavlje" or r["zbornik"]) and r["svezak_kljuc"]:
            svesci[r["svezak_kljuc"]].append(r["oznaka"])
    opcije_p = [None] + prihvaceni if prihvaceni else [None]
    opcije_s = [v for v in svesci.values() if len(v) > 1]
    for p in opcije_p:
        for kombinacija in itertools.product(*opcije_s) if opcije_s else [()]:
            van = set(x for x in prihvaceni if x != p)
            for skup, odabran in zip(opcije_s, kombinacija):
                van |= set(x for x in skup if x != odabran)
            yield van


def program(radovi, rezim, pragovi_kapa, proceedings_kapa):
    """Zajednička ograničenja: isti časopis, urednička uloga, zbornici. Vraća (A, b)."""
    n = len(radovi)
    A, b = [], []
    po_casopisu = defaultdict(list)
    for i, r in enumerate(radovi):
        # čl. 30. st. 12. govori o istom znanstvenom časopisu: knjige, poglavlja i zbornici nisu obuhvaćeni.
        # Prilog I., čl. 17. st. 10. obuhvaća i isti skup u različitim godinama, dakle i radove u zbornicima.
        if r["vrsta"] != "clanak" or (r["zbornik"] and rezim == "redovni"):
            continue
        if not izuzet_od_casopisa(r):
            po_casopisu[(r["casopis_kljuc"], r["skupina"])].append(i)
    for (_, skupina), idx in po_casopisu.items():
        red = np.zeros(n)
        red[idx] = 1
        A.append(red)
        b.append(0.5 * pragovi_kapa[SKUPINE.index(skupina)])
    ur = [i for i, r in enumerate(radovi) if r["urednik"]]
    if ur:
        red = np.zeros(n)
        red[ur] = 1
        A.append(red)
        b.append(sum(pragovi_kapa) / 3.0)
    if proceedings_kapa is not None:
        zb = [i for i, r in enumerate(radovi) if r["zbornik"]]
        if zb:
            red = np.zeros(n)
            red[zb] = 1
            A.append(red)
            b.append(proceedings_kapa)
    return A, b


def rijesi(radovi, rezim, pragovi_kapa, proceedings_kapa, potrebno=None, polaziste=(0, 0, 0), wos=None, maksimiziraj=False):
    """Postoji li raspodjela priznatih bodova koja zadovoljava pragove uz prijenos viška naniže."""
    n = len(radovi)
    p = [bodovi(r, rezim) for r in radovi]
    A, b = program(radovi, rezim, pragovi_kapa, proceedings_kapa)
    if potrebno is not None:
        zbroj_p = 0.0
        for g in range(3):
            zbroj_p += potrebno[g] - polaziste[g]
            red = np.zeros(n)
            for i, r in enumerate(radovi):
                if SKUPINE.index(r["skupina"]) <= g:
                    red[i] = -1
            A.append(red)
            b.append(-zbroj_p)
    if wos is not None:
        red = np.zeros(n)
        for i, r in enumerate(radovi):
            if r["wos_scopus"] and r["vrsta"] == "clanak" and not r["zbornik"] and r["skupina"] == "a1":
                red[i] = -1
        A.append(red)
        b.append(-wos)
    if n == 0:
        moguce = all(x >= -EPS for x in b) if b else True      # bez radova: 0 mora biti dovoljno za svaki prag
        return moguce, 0.0
    c = -np.ones(n) if maksimiziraj else np.zeros(n)
    res = linprog(c, A_ub=np.array(A) if A else None, b_ub=np.array(b) + 1e-9 if b else None, bounds=[(0, x) for x in p], method="highs")
    if res.status != 0:
        return False, 0.0
    return True, float(-res.fun) if maksimiziraj else float(sum(res.x))


def ocijeni(slucaj, oznaka, put):
    """Vraća (ispunjivo, najveci_zbroj_nakon, opis_uvjeta)."""
    rezim, vrsta = put["rezim"], put["vrsta"]
    izbor = slucaj["izbor"]
    L = put["razina"]
    svi = [r for r in slucaj["radovi"] if prihvatljiv(r)]
    ranije = slucaj["raniji"]
    polaziste = (ranije["a1"], ranije["a2"], ranije["a3"])
    najbolje = (False, -1.0)
    for van in izbori(svi):
        nakon = [r for r in svi if r["oznaka"] not in van and (izbor is None or r["datum"] > izbor)]
        # Rad objavljen do posljednjeg izbora ulazi u karijerni zbroj samo ako je utvrđeno da ranije nije bodovan (čl. 30. st. 18.).
        kum = nakon + [r for r in svi if r["oznaka"] not in van and izbor is not None and r["datum"] <= izbor and r["ranije_bodovan"] is False]
        ok = True
        if rezim == "redovni":
            if vrsta == "reizbor":
                kumulativno, poslije = TABLICA_16[L]
                glavni = None
            else:
                kumulativno, poslije, glavni = TABLICA_15[L]
                if izbor is None:
                    poslije = None       # prvi izbor, nema razdoblja nakon prethodnog izbora
            zb_kapa = sum(poslije) / 3.0 if poslije else (sum(kumulativno) / 3.0 if ZBORNICI_PRVI_IZBOR else None)
            najveci = rijesi(nakon, rezim, kumulativno, zb_kapa, maksimiziraj=True)[1]
            if poslije:
                ok = ok and rijesi(nakon, rezim, kumulativno, zb_kapa, potrebno=poslije)[0]
            ok = ok and rijesi(kum, rezim, kumulativno, zb_kapa if ZBORNICI_U_KARIJERNOM else None, potrebno=kumulativno, polaziste=polaziste)[0]
            if glavni is not None:
                broj = ranije["glavni_autor"] + sum(1 for r in kum if (r["samostalni"] and r["broj_autora"] <= 1) or r["glavni_autor"])
                ok = ok and broj >= glavni
        else:
            if vrsta == "reizbor":
                puni = PRIJELAZNI_NAKON[L + 1]
                poslije = tuple(x * 0.5 for x in puni)
                wos, sam, hr = EKONOMIJA_WOS * 0.5, math.ceil(EKONOMIJA_SAMOSTALNI[L + 1] * 0.5), math.ceil(HRVATSKI * 0.5)
            else:
                puni = poslije = PRIJELAZNI_NAKON[L]
                wos, sam, hr = EKONOMIJA_WOS, EKONOMIJA_SAMOSTALNI[L], HRVATSKI
            # Pri preklapanju ograničenja veći zbroj može ostaviti premalo bodova iz časopisa.
            # Uspoređujemo najveći zbroj koji ujedno zadovoljava bodovne pragove.
            ok, najveci = rijesi(nakon, rezim, puni, None, potrebno=poslije, wos=wos, maksimiziraj=True)
            ok = ok and sum(1 for r in nakon if r["samostalni"] and r["broj_autora"] <= 1) >= sam
            ok = ok and sum(1 for r in nakon if r["hrvatski"]) >= hr
            if not ok:
                najveci = rijesi(nakon, rezim, puni, None, maksimiziraj=True)[1]
        if (ok, najveci) > najbolje:
            najbolje = (ok, najveci)
    return najbolje


def main():
    podaci = json.load(open(sys.argv[1], encoding="utf-8"))
    brojac = Counter()
    primjeri = defaultdict(list)
    for s in podaci["slucajevi"]:
        for oznaka, put in s["putovi"].items():
            brojac["putova"] += 1
            # 1. bodovi pojedinog rada
            for r in s["radovi"]:
                m = put["radovi"].get(r["oznaka"])
                if m is None:
                    continue
                moje = bodovi(r, put["rezim"]) if r["skupina"] else 0.0
                brojac["radova"] += 1
                if abs(moje - m["bodovi"]) > 0.0005 + 1e-9:      # motor prikazuje na tri decimale
                    brojac["razlika_bodova_rada"] += 1
                    primjeri["razlika_bodova_rada"].append((s["id"], oznaka, r["oznaka"], moje, m["bodovi"]))
            # 2. jesu li uvjeti o radovima ispunjivi
            moguce, najveci = ocijeni(s, oznaka, put)
            motor = all(u["stanje"] != "otvoreno" for u in put["uvjeti"])
            if moguce != motor:
                kljuc = "motor_strozi" if moguce else "motor_blazi"
                brojac[kljuc] += 1
                primjeri[kljuc].append((s["id"], oznaka, [(u["kljuc"], u["stanje"], u["potrebno_tekst"], u["ostvareno_tekst"]) for u in put["uvjeti"]]))
            # 3. najveći zbroj nakon izbora
            if put["radno"]["ukupno"] > najveci + 1e-3:
                brojac["motor_zbroj_veci"] += 1
                primjeri["motor_zbroj_veci"].append((s["id"], oznaka, put["radno"]["ukupno"], round(najveci, 3)))
            elif put["radno"]["ukupno"] < najveci - 1e-3:
                # Kad uvjeti nisu ispunjivi ni uz jedan izbor, motor bira izbor koji im je najbliži, a ne najveći zbroj.
                kljuc = "motor_zbroj_manji_uz_objasnjenje" if put["radno"]["razlog"] or put["radno"]["priblizno"] else ("motor_zbroj_manji_uvjeti_neispunjivi" if not moguce else "motor_zbroj_manji")
                brojac[kljuc] += 1
                primjeri[kljuc].append((s["id"], oznaka, put["radno"]["ukupno"], round(najveci, 3), put["radno"]["razlog"][:80]))
    print("sjeme", podaci["sjeme"], dict(brojac))
    for k, v in primjeri.items():
        if k in ("motor_zbroj_manji_uz_objasnjenje", "motor_zbroj_manji_uvjeti_neispunjivi") and "--sve" not in sys.argv:
            continue
        print("\n" + k + " (" + str(len(v)) + "), prvih 6:")
        for x in v[:6]:
            print("   ", json.dumps(x, ensure_ascii=False)[:700])
    losih = sum(v for k, v in brojac.items() if k not in ("putova", "radova", "motor_zbroj_manji_uz_objasnjenje", "motor_zbroj_manji_uvjeti_neispunjivi"))
    sys.exit(1 if losih else 0)


if __name__ == "__main__":
    main()
