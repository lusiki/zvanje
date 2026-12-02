# Check of 2 December 2026

Build 2.2 was tested as an applicant would use it and as a referee would read it. This file lists what was run, what was found and what build 2.3 changes. Every finding has a check in `testovi` that fails on build 2.2 and passes on build 2.3.

The regulation was read from the consolidated texts on zakon.hr on 2 December 2026 (Kriteriji NN 42/26, Zakon NN 119/22 and 110/26). The reading is a referee opinion. Nobody from the field has signed it off, so the items marked **decision** below are for the author to confirm or reverse.

## What was run

| Check | Size | Result on build 2.3 |
|---|---|---|
| Rules against a second transcription of the regulation | 115 comparisons | all agree |
| Route sweep | 115,200 combinations, 12,400 evaluated routes | no crash, only lawful routes open |
| Boundary cases | 155 cases | all as the regulation requires |
| Promised invariants | 13,501 checks on 1,500 random cases | all hold |
| Storage, merge and backups | 25 checks, 200 random merges | all pass |
| Word report | 32 reports for 7 cases | all valid, totals match the screens |
| Independent scorer | 4,800 random cases, 20,346 routes, 124,881 papers | no disagreement on any verdict or any paper |
| Browser walk through | 8 screens, desktop and phone, own case, report, reload | no console error, no outside request, no overflow |

## Findings in build 2.2

### Wrong results

1. **The same journal cap reduced books, chapters and proceedings papers.** Article 30(12) limits papers in the same scientific journal. The engine applied it to every paper with a publication name, so a single book was cut. A book a1 under the transitional criteria for izvanredni profesor counted 2 of its 3 points. A book a2 under the regular criteria counted 2 of 2.25. On 1,500 random cases this changed the points on 11 percent of routes and wrongly failed 43 routes. **Decision.** Build 2.3 limits the cap to journal articles. Under the transitional criteria it also covers papers from the same conference, as Prilog I article 17(10) says. The scope is data in the rules file (`vrste`, `zbornici`).
2. **Table 22 for trajni izbor lacked the minimum of one criterion from group C.** The rules file had C 0. The table prints min. 3, min. 3, min. 1. Build 2.3 sets C 1.
3. **A requirement could show as documented while relying on undocumented papers.** The counts of main author papers, sole author papers and papers in Croatian looked only at the authorship flag, so a paper still waiting for the library confirmation carried a documented requirement. This broke rule 2 of the engine header. **Decision.** Build 2.3 counts a paper as documented only when its classification, period and authorship are all documented. In the example case three requirements move from documented to awaiting confirmation.
4. **A requirement could show as met with a number below its threshold.** The working sum and the documented sum each choose their own recognised papers. A state mixed the two, so one screen could show documented next to 0.00 of 1 required, and two requirements could look met through choices that exclude each other. Build 2.3 shows a requirement as met only when the displayed choice meets it.

### Missing content

5. **The list of options the app does not compute was empty.** Build 2.3 lists eight, each with its article. Examples are the contract on the basis of an earlier titular election (Zakon 43(12)), time served at another institution (43(14)) and the exemption from the Croatian paper for candidates who worked abroad (Prilog I 17(15)).
6. **No warning for three date situations.** A procedure started before 29 April 2026 follows the earlier rules (Kriteriji 98(7)). A procedure started after the five years expired is late (Zakon 43(2)). An expired election with no start date needs attention. Build 2.3 warns in all three.
7. **The citation minimum for criterion H4 was not entered.** Article 8, table 1 gives 10 and 20 for economics. Build 2.3 enters both.
8. **Three working interpretations were applied without being printed.** They concern the basis of the editor cap, the proceedings cap at a first election and in the career sum, and counting each special criterion once. **Decision.** Build 2.3 keeps the readings and prints them on screen and in the report.

### Smaller points

9. The example case labelled reviews as transitional criterion B8. In Prilog II reviews are B6.
10. The editor cap text named editors only. The regulation also names members of editorial boards.
11. On screens narrower than 1400 pixels the third column of a route card dropped alone into a new row.
12. On the report screen the badge of a missing document stretched across its column.
13. On a phone the note above the papers table was cut off on the right.
14. Nobody could enter their own name or start from an empty case. Build 2.3 adds both on the Izvješće screen.

## What held up

The point tables, thresholds, author shares, deadlines and route logic matched the regulation on every one of 111 comparisons. The storage layer passed every check, including 200 random merges of two tabs. No combination of inputs crashed the engine. The Word report never contained a broken value.

## Open questions for the author

* **Proceedings cap.** Article 30(9) ties the third to the minimum after the previous election. The app also applies it at a first election and inside the career sum. A literal reading changes the verdict in about 0.2 percent of random routes.
* **Choice across periods.** The recognised accepted paper is chosen on the papers after the election and then kept for the career sum. With an accepted paper from before the election that was never scored, a better joint choice can exist. The case is unrealistic and was left as is.
* **Leap day.** An election on 29 February gives an expiry on 1 March five years later.
* **Contributions.** An emptied case cannot yet take special criteria, mentorships or missing documents from the screens. That needs a catalogue of the criteria in articles 43 to 45 and in Prilog II with their official names.
* **National Council.** Article 52 of NN 110/26 gives the Council nine months to supplement the Criteria, so the tables are likely to change by mid 2027.

## Not covered

Only economics is encoded, so correctness was tested for economics only. For other fields the checks confirm that the app declines and gives no points. Levels 3 and 4 were checked against the tables but never against a real case. The automation workflow first ran on GitHub with the commit of build 2.3, and all three jobs passed.

## Build 2.4, entry for a new candidate

Build 2.3 could only empty the example and take papers. Build 2.4 lets a person who opens the app for the first time enter a whole case.

**What was added**

* A first screen, Početak, with one button to start an own case, six steps with their status, the personal data and the case archive.
* Papers take an abstract and uploaded files next to title, journal, DOI and link. A paper that gets its group is counted at once as a claim awaiting confirmation.
* The full list of special criteria is in the rules, 41 under the regular criteria and 31 under the transitional ones. A criterion is added with one click, described, and backed by an uploaded PDF or photo.
* Supervised theses are entered with their dates, so criterion A1 is counted from them.
* General conditions, teaching and the earlier points take a value and an uploaded document.
* Uploaded files are kept in the browser. One zip archive holds the case and every upload, and it can be opened in another browser.
* The Word report uses the abstract as the description of a paper and lists the uploaded files as proofs when nothing else was written.

**How it was tested**

`testovi/preglednik/novi_pristupnik.py` walks the whole path in a real browser at desktop and phone width. It uploads real files, opens them, builds the report, downloads the archive, compares the files in it byte for byte, imports the archive into a browser with no data, and tries a wrong file type and a broken archive. `testovi/07_datoteke.js` tests the archive format on 200 random archives. Standard zip tools read the archive.

**Open points**

* **Catalogue wording.** The names and requirements of the 72 criteria are summaries written from the consolidated text. The numbering was cross checked against the example case. The author should read them against the regulation.
* **Files stay local.** A cleared browser loses the uploads. The archive is the only copy that travels.
* **New claims start as awaiting confirmation.** A ticked criterion and a classified paper count in the working sum, never in the documented one, until the state is changed by hand.
* **Not yet.** Horizontal criteria and the list of missing documents have no upload. Paper data cannot be fetched by DOI, because that would send data to another server.
