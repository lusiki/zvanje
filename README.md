# Zvanje

A browser app that checks a promotion case at a Croatian university against the Act on Higher Education and Scientific Activity (NN 119/22 and 110/26) and the National University, Scientific and Artistic Criteria (NN 42/26), and drafts the report of the expert committee as a Word file.

**Status.** Testing phase. Rules are encoded for scientific and teaching posts in Economics (field 5.01) only.

## Try it

### **[Open the test version](https://lusiki.github.io/zvanje/)**

The same app is also available as a [Claude artifact](https://claude.ai/artifact/WFncdtFKyxzaCk2Z97XP1C).

The test version opens an invented candidate, doc. dr. sc. Ana Primjer, who applies for promotion from docent to izvanredni profesor. No data refers to a real person. The interface is in Croatian.

What to try

1. **Pregled** shows the routes the Act opens for the case, the deadlines and what each route still needs.
2. **Putovi** holds the five answers that decide the route. Change them and the routes change with them.
3. **Radovi** lets you tick papers, change their category, edit their details and add a paper. It shows how author shares and caps reduce the points.
4. **Doprinosi** and **Nastava i opći uvjeti** hold the teaching, professional and general conditions.
5. **Dopune** lists the documents still missing and drafts the request letters.
6. **Izvješće** builds the Word draft of the committee report for the selected route.
7. **Kako radi** explains the app in Croatian.

## Your own case

The app opens on **Početak**. Choose **Započni svoj predmet** and follow the six steps.

1. Enter your name and institution.
2. Answer the five questions on **Putovi** and enter the date of your last election.
3. Add your papers on **Radovi**. Each paper takes its title, journal, abstract, a link and the uploaded paper. Pick the group and quartile and the points appear at once.
4. Tick your special criteria on **Doprinosi**, from the full list of the regulation. Describe each one and upload the confirmation as a PDF or a photo.
5. Enter teaching, general conditions and supervised theses on **Nastava i opći uvjeti**, with their documents.
6. Build the Word draft on **Izvješće**.

Everything you type and upload stays in your browser. **Preuzmi cijeli predmet s prilozima** saves one zip archive with the case and every upload. **Učitaj predmet iz arhive** opens it on another computer. The invented case comes back with **Vrati izvorni predmet**.

## How it works

Think of three drawers and one calculator.

| Piece | File | What it holds |
|---|---|---|
| Rules | `pravila/drustvene_ekonomija.js` | Every number from the Act and the Criteria with its article. Points per paper, thresholds for each post, caps, deadlines, contribution tables. |
| Case | `predmet/primjer.js` | Everything about one candidate. Each paper, contribution and general condition is a claim with a state and a pointer to its proof. |
| Proofs | a folder next to the app | The documents themselves. The case only points to them. The test version has none. |
| Calculator | `sustav/motor.js` | Reads the rules and the case, scores the papers, applies the caps and checks every requirement of every route. It holds no legal numbers of its own. |

Every claim has one of three states. A blue circle means the document is in the file, a yellow triangle means a working assessment that waits for proof, and a red square means the proof is missing. A claim without proof never counts, and a requirement is shown as documented only when documented claims alone meet it.

The screens and the Word report read the same result, so the totals on the screen and in the report are always the same numbers.

## Where your data goes

Nowhere. Everything runs in your browser and nothing is sent to any server. Your edits are kept in this browser on this computer only, and the Word file is created on your computer. To keep or move your edits, use **Preuzmi sigurnosnu kopiju** on the Izvješće screen and load the file back with **Učitaj sigurnosnu kopiju**.

## Run it on your own computer

Choose **Code** and then **Download ZIP** on this page, unpack the folder and double click `index.html`. No installation is needed and it works offline.

## Limits

* Only Economics is encoded. For another field the app says that the rules are not entered and gives no points.
* Two routes are verified on a real case, promotion from docent to izvanredni profesor and reappointment of a docent. Other levels are copied from the same tables and are labelled neprovjereno on screen and in the report.
* Where the regulation leaves room, the app applies a working interpretation and prints it next to the rule.
* The result is a draft that helps prepare the procedure. The expert committee and the competent bodies decide.
* Uploaded files live in the browser where they were added. Clearing the browser data removes them, so keep the archive file. There are no accounts and no server.
* The names and requirements in the list of special criteria are short summaries. The text of the regulation decides.
* Horizontal criteria and the list of missing documents have no upload yet.
* The app lists the legal options it does not compute, each with its article, next to the routes it found.

## Checks

The folder `testovi` holds the checks. They need Node only and install nothing.

```
node testovi/pokreni.js
```

| Check | What it does |
|---|---|
| `01_pravila.js` | Compares every number in the rules file with a second, independent transcription of the regulation (`propis.js`). |
| `02_putovi.js` | Runs 115,200 combinations of posts, employment, competition, field and dates. Nothing may crash and only lawful routes may open. |
| `03_granice.js` | Builds a case just below, exactly at and just above every threshold and cap. |
| `04_svojstva.js` | Tests the promises in the engine header on random cases, such as paper order never mattering. |
| `05_pohrana.js` | Tests the merge of two tabs, damaged records and backups. |
| `06_izvjesce.js` | Builds the Word report for every route of seven cases and reads it back. |
| `07_datoteke.js` | Tests the case archive and the rules for uploaded files. |

`node testovi/pokreni.js --sve` adds two more. `neovisno/bodovanje.py` is a second scorer written from the regulation text and compared with the engine on random cases (Python with numpy and scipy). `preglednik/novi_pristupnik.py` walks the whole path of a new candidate in a real browser at desktop and phone width, with real uploads, the archive and its import into a fresh browser (Python with playwright). The workflow in `.github/workflows` runs all of it on every push.

The findings of the check of 2 December 2026 and the notes on build 2.4 are in [PROVJERA.md](PROVJERA.md).

## Feedback

Please report anything that looks wrong, unclear or missing under **Issues** in this repository. A short description of the screen, the route and what you expected is enough.

## Ukratko na hrvatskom

Zvanje je aplikacija u pregledniku koja predmet izbora na znanstveno-nastavno radno mjesto provjerava prema Zakonu o visokom obrazovanju i znanstvenoj djelatnosti i Nacionalnim kriterijima (NN 42/26) te izrađuje nacrt izvješća stručnog povjerenstva u Wordu. Probna inačica otvara izmišljeni predmet. Sve se računa u pregledniku, ništa se ne šalje, a izmjene ostaju samo u vašem pregledniku. Pravila su zasad unesena samo za polje ekonomija. Rezultat je nacrt, a odluku donose nadležna tijela. Primjedbe su dobrodošle pod Issues.

## Author and rights

Luka Šikić. Build 2.4 of 2 December 2026.

All rights reserved. The code is published for testing and no licence for reuse is granted at this stage.

Third party components are included under their own licences. The docx library is under the MIT licence, and the Jost and Newsreader typefaces are under the SIL Open Font Licence. The licence texts are in `sustav/`.
