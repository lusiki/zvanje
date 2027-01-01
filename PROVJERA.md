# Checks through 1 January 2027

## Build 2.37.0 · Committee draft, evidence and progress

The [Word checks](testovi/49_odbor.js) generate scored and manual drafts. They compare the published fields with the selected scope, source ranges, survey rows and the criteria matrix. For a manual trial, attach one PDF to two records and mark a third attachment as private. Compare the paired Word and PDF with the original source, then restore the private archive. Both links should lead to one numbered source and the private file must be recoverable only from the archive. Repeat after changing a publication date or excluding a counted paper. The progress board, the required totals and the draft must follow the same assessment.

## Build 2.36.0 · Requirements board, counters, teaching import and repairs to the review tools

The [board checks](testovi/45_ploca.js) cover one row per requirement, the reserve, a recount without each counted paper and the states of the start window and the evidence deadline on fixed dates. The [browser walk](testovi/preglednik/ploca.py) runs at 390 and 1280 CSS pixels with a fixed clock. It compares the rows with the segments and the legend, opens the trial from the board, reads the summary of a trial, follows a search result to a requirement line, presses Escape in a filled search field and reads the menu links by their spoken names. It then checks the counters in five states and the offered start date. Neither width scrolled sideways.

The [teaching checks](testovi/nastava.js) cover an academic year that ended before an election in the same calendar year. The [table checks](testovi/16_tablice.js) cover a stain before a year heading and before a course name. The [report checks](testovi/06_izvjesce.js) cover the form of address in the short report.

The [repair checks](testovi/46_dorade_pregleda.js) cover case endings in search, citation counts, the summary of a trial for each counted paper of the fictional case, approved paragraphs withheld from Word, the count of marked places and the style rule of the A4 view. The [browser walk](testovi/preglednik/dorade_pregleda.py) reads the spoken name of the button under a paper before and after its record changes and follows the warning from the report screen. It compares the list in the check before export with the yellow marks in the print view and confirms that the bibliography reader is absent until an import.

The A4 view had stopped after about a third of a longer private draft in both report lengths, and the comparison of paged text with the draft rejected the result. With gaps above blocks the same draft laid out in full at 54 and 66 pages, and again in 45 copies shifted by one line each. The fictional fixture does not reproduce the stop, so the repository checks the style rule. The [A4 check](testovi/preglednik/stranice.py) passed unchanged.

A review with a complete private case found no page error and no request to another address at 1440 and 390 CSS pixels. [axe-core](https://github.com/dequelabs/axe-core) 4.14.1 reported no violations on nine screens at both widths, in the four windows of the work surface and in an open paper panel. The first load took 2.40 MB in 100 requests, against 2.55 MB in 98 before the bibliography reader moved to the import. An import of 21 private documents stored 45 of 46 teaching rows and left one repeated course for comparison. The previous build stored 43.

Local verification passed 51 application checks and 21 server tests with `npm test`, all 49 browser scripts and the [independent scoring comparison](testovi/neovisno/bodovanje.py) of 1,500 fictional cases with seed 260102, covering 6,411 routes and 39,434 papers. These totals include the checks described in the next section. The direction page was regenerated and `node testovi/08_ulaz.js` passed.

## Build 2.36.0 · Publication records, review, print and portfolio

The [bibliography tests](testovi/41_uvozi.js) read the bundled Citation.js worker. The [browser checks](testovi/preglednik/uvozi.py) cover duplicate review, malformed files, local XML, a simulated Hrčak lookup and Crossref notices. Changing the DOI hides an earlier result. Neither an import nor a notice awarded points. The [Worker tests](testovi/28_profil_worker.mjs) also check the generated module. A separate local check parsed public responses from Hrčak and Crossref and recognised a correction and a retraction. No case data was sent. The hosted reader has not been updated in this build.

The [reference checks](testovi/43_uputnice.js) read bookmarks and internal links in five Word drafts before and after a reorder. They also cover missing and ambiguous targets and a paper set aside. The [A4 check](testovi/preglednik/stranice.py) follows links, reads back a Chromium PDF, verifies page numbers and checks that a broken internal link returns the user to the original print view. A separate run against the local Node server loaded a bibliography, searched the case and displayed 26 pages under the server’s content security policy.

The [review checks](testovi/44_stol.js) cover Croatian search, deductions, numeric sorting, stale confirmations, deleted drafts and a changed reference with an unchanged label. The [browser test](testovi/preglednik/stol.py) follows a passage through a correction, the generated Word file and an older archive. It verifies the trial leaves the saved papers untouched, restores a portfolio from ZIP and checks private text and attachment names stay out of the selected portfolio export. The committee draft contains no portfolio text. The layouts were checked at 340, 375 and 1,250 pixels. The [two-tab test](testovi/preglednik/kartice.py) verifies a stale save preserves the text for copying.

Local verification passed 49 application checks and 21 server tests with `npm test`, all 47 browser scripts and the [independent scoring comparison](testovi/neovisno/bodovanje.py) of 1,500 fictional cases with seed 260102, covering 6,411 routes and 39,434 papers. The direction page was regenerated and `node testovi/08_ulaz.js` passed. These checks cover browser printing and Word document contents. They do not measure pagination in Microsoft Word.

## Build 2.35.0 · Evidence, authorship, committee review and rule monitoring

The [library checks](testovi/15_boduj.js) include month and year, year alone, conflicting years and early access. The [phone check](testovi/preglednik/procjena.py) follows a fictional match through review and Word export. [Authorship](testovi/preglednik/autor.py) checks reversible exclusions for a specific CroRIS profile and publication. The [contribution check](testovi/preglednik/obrazac_rada.py) covers role selection, reopening and exclusion of prompts from Word.

The [project check](testovi/preglednik/projekt.py) used simulated public records to verify the outgoing project ID, manual fallback, source retention and offline ZIP restore. The personal role stayed empty and credit stayed unchecked. The [server](server/test/crosbi.test.js) and [Worker](testovi/28_profil_worker.mjs) cover the reader separately. The public project response format was also checked against CroRIS.

The [source viewer](testovi/preglednik/izvornik.py) reopened a saved passage on a second device layout, distinguished repeated quotations, flagged a source mismatch and displayed a highlighted OCR transcript alongside a scan. The [committee check](testovi/preglednik/dorade.py) carried a request from a desktop browser to a 340 CSS pixel viewport by ZIP. It covered a failed save, responses, further corrections, acceptance, reopening, withdrawal and cancelling an older restore. The discussion stayed in the private case and out of Word. [State checks](testovi/36_dorade.js) cover unchanged assessment results, duplicate references and read-only history when the assessment route is unavailable.

The [monitor](alati/propisi.md) checked public metadata for 692 acts in 44 issues of Narodne novine, from 110 to 153 of 2026. One contextual citation was listed separately. No potential amendment was flagged. [Offline tests](testovi/39_propisi.js) also simulate amendments and incomplete responses. The check cannot establish that all applicable rules are current.

The local runs passed 45 application checks and 21 server tests with `npm test`, all 43 browser scripts and an [independent comparison](testovi/neovisno/bodovanje.py) of 1,500 fictional cases with seed 260101, covering 6,345 routes and 39,753 papers. The browser scripts were rerun in batches after fixing the order of the library links and separating CRediT roles from publication flags. The direction page was regenerated and `node testovi/08_ulaz.js` passed. See [GitHub Actions](https://github.com/lusiki/zvanje/actions) for the separate hosted runs.

## Build 2.35.0 · Paper assessment drafts

[Fictional publications](testovi/34_prijedlog_rada.js) cover both Economics criteria, other fields, conflicting indexing data, chapters, conference papers, title-only records, explicit contributions in Croatian and English, negative findings and unsupported claims. [Review and Word](testovi/35_tekst_rada.js) checks separate approvals, restored drafts, changes to sources, unchanged points, withdrawal and the contents of the Word files for regular, expanded, short and manual reports.

In the browser, a fictional paper was checked at desktop width and 375 CSS pixels. The two suggestions were available from its title. An edited paragraph survived reopening. Changing Q2 to Q3 flagged the classification and preserved the approved contribution. After a new classification approval, changing the abstract flagged just the contribution. The comparison showed the saved text alongside the new statement of contribution and finding. No external writing service was used.

The 40 application checks and 20 server tests passed with `npm test`. The direction page was regenerated and `node testovi/08_ulaz.js` passed. The [browser regression](testovi/preglednik/obrazac_rada.py) was extended and syntax checked. The interactive checks above were run separately.

## Build 2.34.0 · Individual evidence drafts

The [attachment check](testovi/preglednik/isprave.py) opens the proposal beside an uploaded Word file, checks the excerpt and both draft fields, and verifies that inclusion starts unchecked. The first run after release exposed a positional selector that opened the new source panel when the test needed the report table. The check now selects the table by its label.

[Local drafts](testovi/32_formulacije.js) checks teaching units, survey scores, reviewer invitations, private identifiers, incomplete pairs, duplicate attachments, earlier records without IDs, set-aside papers and alternate criteria. It reads all three Word formats to verify that the reviewed paragraph, source label and interpretation appear once and the private working excerpt stays out of that section. [Project checks](testovi/33_tumacenje_projekta.js) cover appointments, project descriptions, possible negation, short duration and funding conditions. [Writer tests](server/test/writer.test.js) check the optional response against the excerpt. The application suite and 20 server tests passed with `npm test`. The direction page was regenerated and `node testovi/08_ulaz.js` passed.

Manual browser checks used fictional data at desktop width and 375 and 390 CSS pixels. A pasted project appointment and two uploaded files produced separate proposals. A corrected draft survived a reload, stayed out of print before approval and appeared after approval. The ZIP contained three originals and only the selected paragraph pair in Word. A separate local origin restored the edits, excerpt and approval. Saving a project source under B11 left the credit checkbox clear. A local mock verified consent reset on edits, source review and transfer into the editor with report inclusion unchecked. No live model or external evaluation service was used.

## Build 2.33.0 · One scale, one field and one date notation

[Static checks](testovi/izgled.js) read every screen stylesheet and template. They accept only the seven sizes and four weights of the scale, one pale blue and status marks drawn from the logo colours. They reject a browser date control without a typed field and a decimal in a number field. [Layout checks](testovi/preglednik/izgled.py) measure computed sizes and weights, underlined fields and button heights on the opening page, entry, papers, overview and contributions at five widths.

[Deadline checks](testovi/preglednik/napredovanje.py) type a date with slashes and with full stops, reject 31. 2. and confirm that the saved date stays unchanged. The other browser checks now expect dates such as 15. 3. 2022. and decimals such as 1,5 in fields. [Step navigation](testovi/preglednik/koraci_uvjeta.py) waits for its screen before reading the list of items. These checks use fictional data. They do not measure usability, and no check covers typing on a phone keypad.

A review before merging found two faults in this build and both are fixed. A broken typed date showed a message but still let a form save the earlier value. The list of earlier papers refused to save an estimated third of a point. [Earlier paper checks](testovi/preglednik/ranije.py), [hand over checks](testovi/preglednik/predaja.py) and [paper import checks](testovi/preglednik/rad_uvoz.py) cover both.

## Build 2.32.0 · Publication decisions and teaching evidence

[Paper review](testovi/preglednik/izdvajanje.py) exercises removal and cancellation, exclusion from the review and guide, storage failure, saved edits and a return to the same draft. [CroRIS](testovi/preglednik/crosbi.py), [CSV](testovi/preglednik/scholar.py), [single-paper imports](testovi/preglednik/rad_uvoz.py) and [score navigation](testovi/preglednik/sljedeci.py) cover reopening tools on a populated list.

[Navigation](testovi/preglednik/koraci_uvjeta.py) checks item order, both ends of the sequence, keyboard navigation, multiline summaries and the option to leave an assessment open. [Tables](testovi/16_tablice.js) exercise dated certificates, names, repeated rows and reconciliation to yearly totals. [Teaching](testovi/preglednik/nastava.py) checks calculation from stored attachments, explicit transfer and recovery. [Evidence](testovi/preglednik/opci_dokaz.py) covers incomplete reviews, multiple survey results, retaining an earlier summary, Word and the ZIP. These checks use fictional data.

## Build 2.31.0 · Corrections, shared evidence and recovery

[Review checks](testovi/recenzije.js) isolate journal articles from books, programmes and projects under both routes. [Browser checks](testovi/preglednik/recenzije.py) cover anonymous paper codes, repeated records, links to originals, dates, Word and archive recovery.

[Teaching checks](testovi/nastava.js) cover repeat imports, competing rows and periods, annual loads and contact hours. [Browser checks](testovi/preglednik/nastava.py) import a correction, keep the earlier confirmed amount, check the conversion and the split around appointment, transfer a proposal, then inspect Word and restore the ZIP.

[Employment and open items](testovi/predmet.js) check dates, simultaneous assignments, changed evidence and the distinction between receipt and assessment. [The browser case](testovi/preglednik/predmet.py) checks matching open lists across three screens, two same-named originals, explicit transfer of the share, both Word drafts and a restored ZIP.

[Recovery checks](testovi/preglednik/povijest.py) exercise the local history, a missing original, cancellation before replacement, a second tab, a failed save and a complete copy. These automated checks use fictional records on desktop and phone layouts. They do not measure usability or establish an institution’s conversion factor.

[Document checks](testovi/21_opci_analiza.js) exercise labelled OIBs, a short number, a wrong check digit and unlabelled text. The check follows [the OIB regulation](https://narodne-novine.nn.hr/clanci/sluzbeni/2009_01_1_6.html). The warning excludes the number. [Attachment checks](testovi/preglednik/novi_pristupnik.py) verify that two references retain their names while sharing one original. The employment test compares SHA-256 values in Arhiva and the ZIP inventory with the extracted bytes.

## Build 2.30.0 · Contributions and teaching evidence

[Contribution tests](testovi/preglednik/dokaz_kriterija.py) check the visible list, a fixed criterion, optional descriptions, confirmation, local save errors and archive restoration. [Batch evidence](testovi/preglednik/vise_dokaza.py) covers the next criterion, repeated files, saving without a new claim and two certificates with an overlapping period.

[Defense extraction](testovi/30_mentorstva.js) and [browser checks](testovi/preglednik/mentorstva.py) cover multiple pages, roles, dates, selection, correction, omitted and duplicate entries, Word and the shared original in the ZIP. [A1 eligibility](testovi/03_granice.js) checks which thesis types count under each route. [Teaching data](testovi/satnica.js) checks explicit totals, units, years and ambiguity. [OCR](testovi/preglednik/ocr.py) checks local reading of faint and mixed documents.

## Build 2.29.0 · Publication review and career total

[Entry](testovi/preglednik/ulaz.py) checks that the landing page shows deadlines and Pregled exports the calendar. [Manual entry](testovi/preglednik/novi_pristupnik.py) adds two papers, checks explicit inclusion and follows them into the archive. [CSV](testovi/29_scholar.js) and [browser checks](testovi/preglednik/scholar.py) use fictional Google Scholar exports, including malformed records, duplicate titles, a cancelled preview and a saved review without a network request. [CroRIS](testovi/preglednik/crosbi.py) uses simulated responses.

[Previous reports](testovi/preglednik/ranije.py) cover selection, correction, optional source storage and the difference between saving a list and transferring points. [Navigation](testovi/preglednik/sljedeci.py) covers missing earlier amounts, a provisional transfer, reopening and checking the Word draft on desktop and phone.

[Boundary checks](testovi/03_granice.js) distinguish eligible journal articles from proceedings for the additional transitional Economics requirement. The [independent calculation](testovi/neovisno/bodovanje.py) compares the maximum consistent with the journal minimum when the thresholds are feasible. [Criteria checks](testovi/preglednik/putovi.py) cover separate database choices for regular and transitional routes. The [Word draft](testovi/11_odbor.js) names the selected index and preserves an unknown answer.

## Build 2.28.0 · Criteria, sources and simpler entry

[Initial setup](testovi/preglednik/ulaz.py) and [procedure changes](testovi/preglednik/putovi.py) check the available criteria, persistence across steps and the fallback when the selected procedure changes. The [generated pages](testovi/09_objasnjenje.js) share the official links with the app. The national criteria PDF links point to Article 98 and Annexes I–IV.

[Profile checks](testovi/preglednik/profil.py) use fictional public profiles, including a blocked page, pasted text and a missing CroRIS link. [Bibliography checks](testovi/preglednik/crosbi.py) exercise simulated lookups and recovery. [Individual papers](testovi/preglednik/rad_uvoz.py) and [archive transfer](testovi/preglednik/isprave.py) cover the separate entry and recovery actions. These tests use controlled responses. They do not measure availability of external websites.

## Build 2.27.0 · From profile to draft in seven steps

[Navigation checks](testovi/preglednik/sljedeci.py) exercise the numbered route with fictional cases on desktop and phone, including continuing with provisional earlier points, returning to a saved paper and reaching a Word draft. [Manual entry](testovi/preglednik/rucni_unos.py) checks that switching topics retains entries and attachments without automatic scoring.

[Contribution checks](testovi/preglednik/dokaz_kriterija.py) cover starting with evidence and choosing a criterion manually. [Teaching checks](testovi/preglednik/opci_dokaz.py) exercise topic selection, a single mentoring editor, evidence and archive recovery. [Submission checks](testovi/preglednik/predaja.py) cover selecting a document, editing a request and recording a delivery. [Layout checks](testovi/preglednik/izgled.py) cover narrow and wide screens.

## Build 2.26.0 · Continuing from the paper list

[Guide checks](testovi/preglednik/sljedeci.py) at 1280 and 390 pixels compare a fictional report with CroRIS drafts, transfer an estimate, set a paper aside and include another in the working total. They check all three routes to contributions, including after reload, and compare the stored case before and after navigation. A separate path skips the report, saves an incomplete paper, resumes review and checks the exported draft.

The same case checks that explicitly marking an unchanged total as documented clears the estimate prompt. [Prior report checks](testovi/preglednik/ranije.py) verify that the next action survives saving the attachment. [Individual entry checks](testovi/preglednik/rad_uvoz.py) cover the optional form and preservation of unfinished input. [CroRIS checks](testovi/preglednik/crosbi.py) exercise review, repeat imports and duplicates.

## Build 2.25.0 · profile entry and CroRIS

[Profile checks](testovi/preglednik/profil.py) use fictional public pages with and without a CroRIS link. They cover switching methods, protecting a manual edit, invalid links, adding the missing link in the preview, reloading and reaching the publication import without sending a request. [Layout checks](testovi/preglednik/izgled.py) cover both forms at five widths. [Archive checks](testovi/preglednik/isprave.py) start with a blank opening form and restore from Arhiva predmeta.

[Worker checks](testovi/28_profil_worker.mjs) exercise the generated service with simulated upstream responses. [Browser checks](testovi/preglednik/crosbi.py) exercise the public and local routes, a connection failure, a deliberate retry, restricted payloads, duplicate detection and draft review on desktop and phone. A separate live check verified the allowed origin, profile lookup, list retrieval and a matching publication ID and title. No live records are included in fixtures.

## Build 2.24.1 · paper counts in the overview

[Paper views](testovi/preglednik/popis.py) check that the earlier and excluded counts each have their own labelled line on desktop and phone.

## Build 2.24.0 · typography, layout and navigation

[Layout checks](testovi/preglednik/izgled.py) exercise the landing page, profile form, paper list, overview and contributions at 360, 390, 768, 1024 and 1440 pixels. They check font loading, the print view, keyboard focus, URL selection, a long fictional title and whether the controls fit. A separate local pass through all eight sections checked for horizontal page overflow at 21 widths between 320 and 1600 pixels. The two contribution actions now stay together on tablets.

For a visual check, compare the order of the three symbols and labels on entry and in the overview. Check alignment of the figures, the links below them and the stacked layout on a phone. [Paper views](testovi/preglednik/popis.py) use a longer list with a prior award and a paper set aside.

## Build 2.23.1 · dedicated reader for public profile URLs

[Browser checks](testovi/preglednik/profil.py) cover one URL per request, a suppressed referrer, omitted credentials, dismissal, existing values, unknown fields, fallback and switching off remote lookup. [Worker checks](testovi/28_profil_worker.mjs) verify URL and redirect restrictions, allowed origins and the response fields. The [fictional public profile](testovi/preglednik/profil-primjer.html) is available for a live paste test. Confirm that the name, title, institution, department and position appear for review without being saved. The public reader also returned profile suggestions for a university staff page and a personal biography when called from the GitHub Pages origin.

## Build 2.23.0 · review a publication record in stages

[Paper views](testovi/preglednik/popis.py) exercise a fictional 34-paper list on desktop and phone, with and without automatic scoring. Search, pending drafts, blue earlier awards, exclusion, reload, overview links and restoration are checked. [Model and exports](testovi/27_izvan_vrednovanja.js) compare a case containing excluded papers with an active-only baseline, including the report, attachments and backups.

[Previous decisions](testovi/preglednik/ranije.py) cover partial entries, correction, inferred values and explicit transfer. [Form checks](testovi/26_obrazac_rada.js) and [browser checks](testovi/preglednik/obrazac_rada.py) check imported metadata, edited fields, opt-in abstracts, private prompts and Word output. [Reader checks](testovi/28_profil_worker.mjs) cover origin, redirect, response size and field restrictions. [Profile import](testovi/preglednik/profil.py) checks URL paste, manual controls, conflicts and fallback with synthetic responses.

## Build 2.22.1 · copy a profile when a link is blocked

[Browser checks](testovi/preglednik/profil.py) use fictional pages on phone and desktop. They cover a blocked link, opening the source separately, both paste targets, a CroRIS link present only in formatted content, editing the text, saving selected fields, reopening the case and retrying through the local reader. The test checks that pasted markup stays inactive and no request or storage change occurs on paste. [Parser checks](testovi/24_profil.js) cover first-person biographies, conflicting names, past jobs and hypothetical roles.

## Build 2.22.0 · personal records and promotion dates

[First visit](testovi/preglednik/napredovanje.py) opens fresh links on phone and desktop, adds a publication before field selection, selects Law, checks a one-day countdown and reloads a personal case carrying the previous template fingerprint. [Manual input](testovi/preglednik/rucni_unos.py) follows contributions, teaching and a file through reload, correction and optional Word export. [Scoring](testovi/preglednik/novi_pristupnik.py) checks the paper titles and separate working and career totals for a fictional Economics case.

[Dates and storage](testovi/08_ulaz.js) cover the empty template, calendar reminders and permanent appointments. A future start date leaves any earlier opening visible. The first-visit test checks access to an unreadable saved record. Manual notes remain accessible after a switch to supported criteria. [CroRIS](testovi/preglednik/crosbi.py) checks that the overview link to all papers clears the review filter.

These are automated checks with synthetic data. They do not measure usability or extend the set of fields with scoring rules.

## Build 2.21.0 · from a profile link to a partial Word draft

The guided walkthrough uses a fictional university page and CroRIS records on desktop and phone. It follows suggested actions, defers the previous report, saves an unfinished review, opens a different paper, confirms a contribution and teaching evidence, and reaches the Word download through the case overview. It reads the resulting document and checks that pending papers count for zero, the teaching data and identity are present, and the saved review can be resumed. Separate checks cover blocked links, local HTML, duplicate records, retrying a failed lookup, entering day-first dates and confirming an earlier period.

The automated checks exercise the workflow and the generated document. They do not measure how easily a professor can complete it without assistance.

## Build 2.20.0 · next steps throughout the case

Fictional cases cover the first visit, profile and manual entry, uncommitted choices, the election date, the active procedure and focused navigation across sections. The earlier assessment test separates the report date from two decisions. It checks deferred credit, reloading, duplicate handling, incomplete scores, unknown quartiles and explicit transfer. The suggested action alone cannot confirm evidence, change the procedure or award points.

The guidance uses the current case and evaluation. Browser checks exercise desktop and phone layouts. They verify the destination of a shortcut and the state it preserves. A first-time usability trial with people is a separate step.

## Build 2.19.0 · point estimates and CroRIS review

Tests cover prior articles, books and chapters under both sets of criteria, different author shares, missing quartiles, corrections, preserving recorded amounts and explicit career transfer. Desktop and mobile tests check that incomplete reviews identify the missing fields in Croatian, keep drafts through reload, and count only confirmed papers. Word exports identify working estimates.

## Build 2.18.0 · previous reports with grouped lists and scanned pages

Synthetic reports cover category headings, wrapped citations, OCR punctuation, tables with and without points and unrelated mentions outside the list. Browser checks cover bulk selection, editing a group, highlighting a missing group, matching CroRIS, saving without points and reopening the case. Missing points stay distinct from zero and prevent an incomplete sum from being transferred. Additional tests read image-only and mixed PDFs, repeat OCR, download the text, import it again and verify that no document is sent away.

## Build 2.17.0 · previous election and paper scoring

The browser tests enter the election date one character at a time, apply the change and reopen the case. They cover invalid dates, selecting a group on a pending CroRIS draft, cancelling or completing the review, explicit inclusion and exclusion, and preserving those choices after a reload. Previous-report fixtures include a wrapped title, missing scores and ambiguous matches. Prior credit requires explicit confirmation.

## Build 2.16.1 · paper links and uploaded PDFs

Fictional articles cover a journal footer before the title, a subtitle on several lines, author footnotes, an acceptance date distinct from the issue year, and a wrapped abstract. Browser checks cover the shared reader choice, the article and PDF links, a local PDF upload without external requests and a separate DOI lookup.

## Build 2.16.0 · CroRIS publications

Fictional CROSBI responses cover profile matching, bibliographic metadata, selected roles, cancellation, retry, duplicate detection and individual confirmation. A draft cannot earn points while awaiting review. Server tests check allowed inputs, response filtering, size limits and reader access. No personal publication records are used as fixtures.

## Build 2.15.0 · profile links

Fictional university and personal profiles cover direct CroRIS URLs, legacy CROSBI redirects with a different person ID, and ambiguous profile links. The browser test checks that requesting suggestions sends only the source URL and the official resolver URL. The desktop server tests cover loopback scope, allowed origins and separation from accounts and backups.

## Build 2.14.1 · pasted staff profiles

Fictional Croatian profiles cover long biographies, university navigation, contact cards, departments, postal addresses and project leaders. Browser checks cover pasting after a failed link, confirming selected values, preserving existing fields and keeping the source text out of storage.

## Build 2.14.0 · starting over

Isolated browser tests exercise cancellation, export before deletion, recovery copies, stored files, returning to Početak across tabs and account isolation. Server backup deletion requires a separate choice and a matching version. Storage tests use synthetic case keys.

## Build 2.13.0 · teaching and general requirements

Tests use synthetic documents and profiles for annual teaching loads, working time, general requirements, horizontal criteria, the formal start date and thesis defenses. They check extracted values, author confirmation, reuse of sources, incomplete copies, recovery of attachments, and the evidence records in PDF and Word. Matching is local and depends on the text and layout of each source.

## Build 2.12.0 · evidence for contributions

Synthetic examples cover all 41 regular and 31 transitional criteria. The browser test follows a webpage, a linked and uploaded PDF, manually entered text and an existing attachment through review, confirmation, Word export and ZIP restore. It checks that an editorial heading does not override the named reviewer's role. Further checks cover unconfirmed changes, duplicate sources, an unavailable link, phone layout, deletion, Croatian characters and working PDF links. These examples verify software behavior. An author and the committee must still evaluate the evidence.

## Build 2.11.0 · setup, deadlines and reviewed imports

The desktop and phone tests cover procedure selection on Početak, the deadline timeline and optional calendar export. Public profile and publication page fixtures verify editable suggestions, deliberate confirmation, duplicate detection, blocked page recovery and isolation from embedded content. Local prior-report tests cover PDF, Word, text and scanned input, accepted titles and points, existing totals, and reopening a saved case. Recognition depends on document layout and text quality. Server checks cover account permissions, URL and destination checks, redirect validation and transfer limits.

## Build 2.10.4 · Putovi and CroRIS

The desktop and mobile checks cover typing and discarding a profile, applying an institution and a CroRIS ID or URL without an appointment date, and reopening the saved case. They check that the profile does not import papers or mark evidence as verified. They also cover reappointment under transitional criteria, a manual draft in Law and opening the field comparison on demand.

## Build 2.10.3 · example on the opening screen

The first visit opens **Početak** with the fictional Ana Primjer case and the four-step guide available under **Kako početi**. Checks cover browsing the example, starting a separate case, keeping quick-check answers and reopening saved work in the same browser.

## Build 2.10.2 · from first use to export

Browser checks follow fictional cases through document review and Word export. They cover broad subject areas with a custom field, a manual Law case, Economics with a previous appointment date, repeated imports, editing a draft and restoring a saved copy. A three-tab test checks that a stale welcome screen cannot replace a newer case.

## Build 2.10.1 · first-use guide

The opening guide expands in place. Browser checks cover keyboard use, mobile layout, quick-check answers, the manual draft, links to the live case and the separation between local and server features.

## Build 2.10.0 · optional server

The Node server tests check private storage, account provisioning and revocation, conflict detection, static-only operation, origin checks, user isolation, draft limits, source validation and simulated provider failures. The browser tests use fictional records and a local stand-in for the model. They exercise explicit consent, editing and review, Word output, a second user, restoration in a fresh mobile profile, deletion, and OCR through the server.

The Docker check builds a read-only container and creates an ephemeral account. No check uses a real provider credential or claims to assess model quality. See [server setup](SERVER.md) for deployment checks.

## Build 2.9.1 · OCR, estimated scores and draft assessments

The mobile browser test checks optional confirmation of two election dates from decisions, toggles the scoring period and checks both dates in the exported case.

Synthetic browser tests exercise actual image and mixed-PDF recognition, worker restart, category proposals, a conflicting publication year, a matching abstract, Word generation and phone-width layout. Rule tests cover bibliographic matching and extraction from signed course tables and survey layouts. OCR can misread names, dates, marks and decimal points. A provisional estimate is not a verified award.

## Build 2.8 · reviewed document import

The browser test starts with an empty case and synthetic documents. It checks suggestions, duplicate handling, mismatched identities, retained evidence, unscored records and the expanded Word export. Document extraction is layout-dependent. These tests do not certify legal eligibility, validate originals or measure accuracy across institutions.

## Build 2.7 · inquiries, submission register and detailed Word export

Every checklist entry has a purpose, suggested issuer, scope and an official source. Requests stay editable. An upload or a drafted letter does not create a submission. Browser tests cover a dated submission with a receipt, Word exports and a fresh browser restoring the ZIP. Both variants of the report include the working register. Only the expanded draft includes the additional analyses. Page count depends on the material supplied. No real cases are included in these tests.


## Build 2.6 · reports and evidence

This build starts blank and offers the example on demand. Synthetic regressions exercise the four-part Word draft, the 17 annexes, individual contribution statements, earlier decisions, provisional evidence and the unscored manual draft. The browser test uses generated files and a fresh profile to check the archive.

A scientific scoring boundary must correspond to the listed decisions. If an earlier subtotal belongs to a different decision, the calculator excludes that subtotal. A lower requested score can cap an individual paper. Transcripts require a user check and do not establish authorship, eligibility or the validity of evidence. Historical scoring comparisons cannot establish which procedure applied on an earlier date.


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

## Build 2.5, the front door

Build 2.4 asked a visitor to start a case before it showed anything about them. Build 2.5 answers first and asks for data second. It also prepares the ground for more fields and for accounts, without adding a server.

**What was added**

* A quick check on Početak. Present post, field and date of the last election give the requirements for the next post under both sets of criteria, the earliest start date and the expiry of the election. It is computed by the calculator on an empty case. One button starts an own case with those answers.
* An own case now opens on Pregled, which lists what the selected route still lacks, requirement by requirement, each with a link to the screen where it is solved.
* The deadlines can be saved as a calendar file (iCalendar) with reminders. Only dates still to come are included.
* Criteria pages under `kriteriji`, printed by `alati/objasnjenje.js` from the rules file and the calculator. One page per entered field and one list of all fields. They carry no scripts.
* A registry of rules (`sustav/registar.js`). A rules file says which fields it covers and who checked it. The screens pick the rules by the field of the case. Putovi shows who checked the rules.
* A link next to every field without rules, for visitors who want to be told when it is entered. The address of the form is a setting. While it is empty the link leads to Issues.
* A web manifest and icons, so the page can be pinned to a phone home screen. On a touch device every upload has a second button that opens the camera.
* A preview of the draft report on Izvješće, with the table of case data and the list of sections. It is built by the same code that builds the Word file.
* A DOI lookup next to a paper, against the public registry Crossref. It fills in title, authors, journal, date, issue, type, abstract and language.
* One storage interface (`sustav/spremiste.js`). The screens no longer call the browser storage directly.

**How it was tested**

| Check | Size | Result |
|---|---|---|
| `08_ulaz.js` | 30 checks, over 1,000 quick check combinations, over 400 routes of 125 cases | all pass |
| `09_objasnjenje.js` | 7 checks | pages on disk equal the output of the tool |
| `06_izvjesce.js` | one more check, and the preview is compared with every one of the 32 reports | all pass |
| `preglednik/ulaz.py` | 108 expectations at desktop and phone width and on a touch device | all pass |
| `preglednik/novi_pristupnik.py` | unchanged | all pass |

The registry Crossref is never called in the checks. The browser check intercepts the request, answers it from a record in the test file, and verifies that the request carried the DOI only, without cookies and without the address of the page.

**Found while building**

1. A DOI such as `10.1000/../../x` produced a request for another path on the registry host, because a browser reads a part made of dots as a parent folder even when it is encoded. Such text is no longer accepted as a DOI and no request is sent.
2. An abstract that began with the word Sažetak or Abstract lost its first word. Only the title element of the registry record is removed now.
3. A tag inside an author name survived into the list of authors, and an abstract that was not text was printed as an object. Both are cleaned.
4. **The independent scorer disagrees with the calculator on two random cases, and build 2.4 does too.** The workflow seeds the case generator with its run number. Runs 4 and 5 were the first to use seeds 4 and 5, and the job fails on both. Build 2.4 gives the same output for the same seeds, line for line, so the cause is not in this build. In case s236 of seed 4 (reappointment of a docent) and case s327 of seed 5 (election to izvanredni profesor) the calculator shows the cumulative requirement as open, while an allowed choice exists that meets every requirement with the same or a slightly smaller sum after the election. In the first case the choice is which accepted paper is recognised, and the editor cap decides. In the second it is which paper from the same volume is recognised, and the proceedings cap decides. Both follow from the open question Choice across periods above. That note says the case needs an accepted paper from before the election. These cases show that an older paper that was never scored is enough, when it shares a cap with the recognised paper. The calculator errs on the strict side, so it never shows a requirement as met when it is not. **Decision.** Either the choice is made jointly for both periods, or the reading is kept and the scorer is told about it. Until then the job fails on some run numbers. To reproduce, run `node testovi/neovisno/generiraj.js 1500 4 --u s.json` and then `python3 testovi/neovisno/bodovanje.py s.json`.

**Decisions for the author**

* **Something now leaves the browser.** The README promised that nothing is sent. The DOI lookup breaks that promise by design, on the press of one button, for one DOI. If the promise matters more, remove the button in `uredjivacRada` and the lookup is gone.
* **Assumptions of the quick check.** A first election is treated as a public competition, and every other post as an employee asking for the next post. Reappointment and competition for higher posts are shown only after the case is started.
* **Reminder offsets.** The calendar reminds 90 days before the expiry of the election, 14 days before the earliest start date, 3 days before the deadline for proofs and 180 days before the end of the transitional criteria. These are choices, not rules.
* **Wording of the criteria pages.** The numbers and the criteria come from the rules file. The sentences around them, such as the lines under Što se uopće boduje, are summaries written in the tool and should be read against the regulation.
* **Who checked the rules.** The rules file says author of the app and that no expert from the field has confirmed it. Put a name and a date into `provjera.strucnjak_polja` when someone does.
* **Form address.** `obavijest_url` in `sustav/postavke.js` is empty.

**Not yet**

* **Accounts and a server.** Nothing is kept outside the browser. The storage interface is synchronous, so a server version would work as local storage that syncs in the background. The record envelope already carries the sequence number and the three way merge that this needs.
* **Paid report.** The preview shows what a visitor would see before paying, but the whole draft is still built in the browser and the code is public. A real paywall needs the report built on a server.
* **CroRIS.** Not connected. The terms of access to its interfaces were not clear from the public documentation, and a browser cannot keep a secret key.
* **Email reminders.** They need a server. The calendar file stands in for them.
* **Other fields.** Still economics only. The steps for a new field are in the README.
* **Own domain.** The page is still served from GitHub Pages.
