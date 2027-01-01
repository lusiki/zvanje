# Zvanje

**[Open Zvanje](https://lusiki.github.io/zvanje/)** · The app runs in Croatian.

**[Product direction and progress](https://lusiki.github.io/zvanje/direction/)** · [Decision history](DIRECTION.md#decisions-behind-the-releases) · [What to try next](DIRECTION.md#what-to-try-next)

Zvanje helps university staff in Croatia track publications, teaching, contributions and promotion dates. It checks supported procedures against the Act on Higher Education and Scientific Activity (NN 119/22 and 110/26) and the National University, Scientific and Artistic Criteria (NN 42/26).

**Build 2.37.0 · 1 January 2027.** On [Početak](https://lusiki.github.io/zvanje/#pocetak), choose your field and position if known. Enter the date of your last appointment to see the timeline. When both options apply, choose **Redovni kriteriji** or **Prijelazni kriteriji** next to **Postupak**. The choice carries through the case. Change it under **Početak → Postupak i kriteriji**. **Nastavi na unos** also works with the initial fields blank.

[Propisi](https://lusiki.github.io/zvanje/kriteriji/index.html#propisi) opens the national sources, amendments and annexes. The same links appear at the end of the requirements. Check any additional criteria with your institution.

* **Unesi ručno** lets you enter your name and institution. To import papers, paste your CroRIS person link or type the profile number. You can do this later.
* **Preuzmi s poveznice** looks for your details on a university page or another public profile. If the preview has no CroRIS link, paste it in the optional field. Check the suggestions and choose **Preuzmi označeno**.

[Pregled](https://lusiki.github.io/zvanje/#pregled) shows your paper count, recent titles, available points and time to the next date. Below them **Što je ostvareno** lists every requirement of the chosen procedure on one line with achieved against required, the reserve and the state. **Rezerva i rizik** names the papers a points threshold depends on. Counters under **Rokovi** show the window for starting the procedure, the evidence deadline and the transitional criteria. A case that already has papers opens on this screen, and steps in the menu carry a mark for their state. Select a title to edit it. Automatic scoring covers supported scientific and teaching posts in Economics (5.01). In other fields you can keep records and track dates. A dash means no calculation is available. If you need a committee draft later, open **Izvješće**. The committee verifies the evidence and conclusions.

**[Deploy with Node.js or Docker](SERVER.md)** to enable optional accounts, private backups and reviewed AI drafting. The downloaded app and GitHub Pages keep working without a backend, account or key. Use **Ispis i PDF** on **Izvješće** for the local print view. Choose Save as PDF in the browser. Pagination can differ from Word.

## Search, review and print tools

Open [index.html](index.html) for offline work. Use [Pokreni-Zvanje.cmd](Pokreni-Zvanje.cmd) on Windows or `npm run desktop` for the local web reader. Different browser origins have separate storage. Use a private ZIP to transfer a case between them.

| What you want to do | Where to start |
|---|---|
| Reuse an existing bibliography | **Radovi → Zotero · BibTeX · RIS**. Export CSL JSON from Zotero, or select a UTF-8 BibTeX or RIS file. Review possible duplicates and select up to 1,000 records in a file up to 2 MB. The new records need review before scoring. |
| Start from a Croatian journal article | **Radovi → DOI, poveznica ili datoteka**. Paste a [Hrčak](https://hrcak.srce.hr/interoperabilnost) article link or load a saved OAI-PMH XML record in `oai_dc` format. Check the suggested authors, publication type and dates. |
| Check for publication updates | **Provjeri obavijesti** sends the selected DOI to Crossref. Read the linked notices and check their source. Coverage can be incomplete. A notice leaves the paper and its score unchanged. |
| Find a record, decision or sentence | Select **Traži u predmetu** or press **Ctrl+K** or **⌘K**. Try a DOI, a criterion code or words with or without Croatian diacritics, in any grammatical case. Citation counts are included. A requirement opens at its line on Pregled and a course at its row. **Pretraži i tekst datoteka** adds readable evidence on this device. The index lasts until you close search. |
| Understand a score | **Pregled → Kako se računaju bodovi?** shows thresholds, available documented totals, deductions and the source of each requirement. Sort the paper list and try a different selection. The summary of a trial names every total that changed and any requirement that is no longer met. **Isprobaj zbroj bez pojedinog rada** opens the same window at the paper list. Closing the window discards the trial. This requires a supported assessment route. |
| Keep references accurate | **Umetni oznaku rada** links a report or evidence paragraph to a publication. The displayed number follows that paper into Word. Plain numbers you type stay as written. Check warnings after setting a paper aside or importing an older case. |
| Review wording before sharing | **Izvješće → Provjera prije izvoza** lists the places the draft still marks in yellow, read from a fresh Word file, and any approved paragraph that waits for a new check after its paper changed. **Zapamti za usporedbu** remembers the current wording until you switch cases or reload. Compare a revision against the source, read linked notes and use **U Wordu** to check for matching wording in the generated draft. A separate comparison is available before restoring a copy. |
| Check the print layout | **Izvješće → Ispis i PDF → Pregled A4** paginates locally. Follow a contents link or choose a section. Browser and Word page numbers can differ. The original print view remains available. |
| Prepare a separate academic portfolio | **Pregled → Akademski portfelj**. Start from an existing activity or add a result, evidence and its significance. Choose which entries to include in a separate Word file. Only selected public text, years, headings and the applicant’s name appear there. |

Search reads saved passages by default. Optional extraction handles PDF, DOCX, TXT and XML originals available to the evidence editor, up to 24 PDF pages and 80,000 characters per file, with an overall limit of four million extracted characters. For scans, save the relevant OCR passage first. Check the original if a result is missing.

**Keep ZIP and JSON backups private.** They include portfolio entries and internal discussion, including entries omitted from Word. Share only the intended export after checking its contents.

## Choose how to add papers

In **Radovi**, choose **Dodaj rad ručno** for one paper at a time. The editor saves each field when you leave it. Close the record to return to the list. Once you have a paper, open **Uvezi još radova** for all import sources. **Bodovi i pragovi** expands the group and career totals.

For a list, enter a CroRIS profile and choose **Dohvati radove**, or select papers on your [Google Scholar profile](https://scholar.google.com/intl/us/scholar/citations.html), export them as CSV and open **Google Scholar · CSV → Učitaj CSV**. The browser reads up to 1,000 records in a UTF-8 file of up to 2 MB. Select the records to keep. Check the author list, publication type and year in each draft. Duplicate checks include papers set aside.

For a single item from a publication, open **DOI, poveznica ili datoteka**. The calendar export remains available in **Pregled → Rokovi**.

## Organize your papers

In **Radovi → Moji radovi**, start with **Aktualni**. **U zbroju** shows the counted papers on supported scoring routes. **Za provjeru** narrows the list to pending imports. Search the current view by title, year, code or DOI. **Ranije vrednovani** keeps earlier awards in blue.

For an accidental entry, choose **Ukloni zapis** on its row or in **Uredi zapis**. Read the title before confirming removal from the case. Other records keep their attachments.

Choose **Izdvoji** for a paper outside this evaluation. You can also choose **Izdvoji iz vrednovanja** directly in the import review without answering scoring questions or changing the publication type. It remains saved with its attachments under **Izvan vrednovanja**. **Vrati na popis** restores it to its previous group. Untick **Ubroji** for a temporary comparison while keeping the paper on the active list.

Under **Uredi zapis → Podaci za obrazac rada i osobni doprinos**, review the suggestions and choose **Preuzmi označeno**. Existing fields are preserved. An abstract requires a separate selection. Write the personal contribution and analysis yourself. Guidance in empty fields stays out of the report.

Check **Skupina** first. For Economics journal articles, **Kako odrediti skupinu i kvartil?** links to [the regular criteria](https://narodne-novine.nn.hr/eli/sluzbeni/2026/42/506/pdf#page=15) or [the transitional criteria](https://narodne-novine.nn.hr/eli/sluzbeni/2026/42/506/pdf#page=49). Use the library record to check indexing. The list warns about a possible mismatch and leaves the classification to the reviewer. For the [additional transitional requirement](https://narodne-novine.nn.hr/eli/sluzbeni/2026/42/506/pdf#page=51), only journal articles count toward the WoSCC or Scopus minimum.

**Provjeri rad** opens the review of an imported draft. Ticking **Ubroji** on a draft opens that review with inclusion selected when possible. Confirm to apply the choice. **Uredi zapis** opens the publication record and attachments. A group selection on its own leaves a new paper outside the calculation. **Otvoreno** leaves classification unresolved. **Za potvrdu** allows a working calculation. Mark the classification **Dokumentirano** after checking the evidence. Period and scoring limits still apply.

Open **Prethodni izbor** to identify previously credited papers. Saving the list prevents a second award. The career total needs amounts for a1, a2 and a3. Follow **Provjeri bodove** or **Pregledaj prijenos** beside the total to review a list. Alternatively, choose **Unesi iznose iz odluke** and enter verified amounts, including confirmed zeros. Leave unknown amounts blank. The same credit enters the career total once.

## Follow the next step

Start at **Početak**. The bottom bar shows your position and names the next screen. Use **Nastavi** to move on, **Natrag** to return or the menu to jump to a section. You can leave gaps and fill them later. Finish or close an active review first. Continuing never confirms a claim or submits a document.

The order is **Početak → Radovi → Doprinosi → Nastava i opći uvjeti → Dopune → Pregled → Izvješće**. Use **Pregled** to find open requirements. At the final step, check the paper counts, then choose **Izradi izvješće u Wordu**. The draft identifies pending imports separately from previously assessed papers.

In **Radovi**, keep the report date separate from the effective appointment date. If an earlier scientific election applies, check both decisions. The end of the earlier credit period comes from the earlier assessment. Use a suggested date only if the evidence supports it. **Spremi izmjene** saves the work without moving points. Review any estimates and transfer only when the periods and assessed list agree. A missing value can remain open.

## From documents to a reviewed draft

1. Choose **Nastavi na unos**, import the profile or enter the name and institution, then check the field, position and procedure. Open **Izvješće → Učitaj isprave**. Choose a slot, then upload one or more files. Include a standalone CroRIS publication list, supporting library records in 8, teaching certificates in 11, surveys in 12 and paper PDFs in 16.
2. Select **Pregledaj sve isprave**. You can independently enable OCR and text drafting. Preliminary scoring is available for supported Economics cases. Review the file log, suggestions and score preview. On a new Economics case for promotion from docent to associate professor, attach both decisions in the appropriate slots (4 and 6). When two unambiguous meeting dates are found, check them against the effective election dates. A separate opt-in applies them to the live score preview and saves them on import. Select or clear rows before choosing **Uvezi odabrano**. Uncertain readings and discrepancies may be left unchecked.
3. **OCR** runs locally in the browser in Croatian and English. First use on Pages downloads [the recognition engine and models](sustav/ocr/README.md) from the app's origin (about 9 MB) and the bundled PDF reader as needed. A downloaded copy also runs offline. The reader needs WebAssembly SIMD, workers and DecompressionStream. The automatic review reads up to 12 pages per PDF, up to 24 for teaching and surveys with OCR, and the first three pages of scanned papers. The individual OCR button reads up to 24 pages. Split larger files and proofread names, decimal marks and dates. The text limit is 80,000 characters, with a separate 1 MB limit for MODS XML.
4. **Preliminary scoring** covers supported Economics routes. The reader matches records by bibliographic identifiers and metadata. It proposes a category only where sufficient evidence is present. For an indexed work without an applicable quartile the preview displays a lower estimate and leaves the quartile unset. Confirm dates, classification, field relevance, authorship, peer review and earlier credits. Without the prior election date the total spans the entire selected bibliography. A historical case predating the rules needs a separate review.
5. **Draft assessments** use local rules and short passages from matching abstracts. Source-language extracts, thematic interpretation and proposed scoring reasons stay identifiable. With no reliable abstract the draft states its limitations. The app does not infer a coauthor’s individual contribution or issue a committee decision. Review and edit the per-paper text under **Radovi**. User-written opinions take precedence over generated summary paragraphs.
6. Supported layouts include citation certificates, itemized course hours, semester evaluations and single-record MODS XML for thesis supervision. Working hours stay separate from teaching norms. Response rates stay separate from counts. Uploading or importing never marks an item as formally submitted. Check duplicates and keep the original files.

## Import publications from CroRIS

On **Početak**, type the previous election date as the app prints it, for example 15. 3. 2022., or use the calendar. Slashes and eight digits still work. Click **Primijeni i nastavi**. The saved date appears in **Radovi** next to **Promijeni datum**.

1. Open [Radovi](https://lusiki.github.io/zvanje/#radovi). Zvanje reuses the CroRIS profile from **Početak**. If it is missing, paste the person link or enter the profile number here.
2. Choose **Dohvati radove**. GitHub Pages uses the [Zvanje reader](https://zvanje-profili.luxxio.chatgpt.site/) automatically. Check the name and expand any title to inspect its source. Entries with an author role are preselected. Check other roles individually. Retry incomplete requests with **Pokušaj ponovno**.
3. Use **Dodaj u Radove** to save selected drafts. Existing records matching the CROSBI ID, DOI or normalized title and year are left alone. Review close matches if two works share a title.
4. If you have an earlier assessment, choose **Učitaj prethodno izvješće** when offered. Check the matches before saving. Choose **Nastavi bez izvješća** to go straight to the papers instead. You can add the report later under **Prethodni izbor**.
5. Choose **Provjeri rad** for the next draft. Review the publication details, authorship, peer review, indexing and previous evaluation. **Pokaži prvo polje** takes you to a missing answer. Choose **Spremi kao nacrt** to continue later. Drafts earn no points.
6. To include an eligible paper, choose **Skupina i kvartil**, tick **Ubroji u zbroj** and use **Potvrdi i spremi rad**. The calculation checks the period and restrictions across papers. Use **Izdvoji** in the list to set a paper aside.
7. Check the working count and use **Nastavi na doprinose** at the bottom of the screen. Continuing leaves the values and their status unchanged. You can check earlier points later. If the decision confirms the amounts, set **Stanje ranijih bodova** to **Dokumentirano** even if the numbers need no edits.

For a repeat import, expand **Uvezi još radova iz CroRIS-a**. For a missing paper choose **Dodaj rad ručno**.

The reader requests the person list and individual publication records from the [public CROSBI API](https://www.croris.hr/crosbi-api/swagger-ui/index.html) using numeric identifiers. The source may omit fields, include non-articles or contain outdated entries. It does not receive your case files. No API key or AI service is needed.

## Import a single paper

In **Radovi**, open **Uvezi još radova** if you already have papers, then expand **DOI, poveznica ili datoteka**. Paste a DOI, a public article URL or a PDF URL and click **Dohvati podatke**. A publisher may block direct access. In that case, enter the DOI or use a file.

**Učitaj rad** reads a PDF, DOCX, TXT or saved HTML file in your browser. The PDF reader looks at the first three pages and can recognize journal details in a running header or footer. Check **Izdanje i stranice** and the author order. Where an uploaded paper includes a DOI, you can choose **Dopuni iz Crossrefa** to request missing metadata using only the DOI. Check the acceptance and publication dates separately.

## Import a public profile

On GitHub Pages, open **Početak → Preuzmi s poveznice** and paste the public HTTPS address of a single person. This starts the lookup automatically. For a typed URL, choose **Dohvati podatke** or press Enter.

The [Zvanje profile reader](https://zvanje-profili.luxxio.chatgpt.site/) receives the public URL and returns suggested fields. A legacy CROSBI link may be checked through the official CroRIS resolver. Use only a public address without credentials or access tokens. The reader does not receive the case, attachments or pasted biography. Each service or source may limit access.

Review the suggested fields, open the CroRIS profile to verify the person, then choose **Preuzmi označeno**. An employer may differ from the institution conducting the election.

If the source blocks the lookup, paste the name, institution and CroRIS link if available. You can also choose **Zalijepi tekst profila** or paste the copied text straight into the address field. A formatted copy can retain links that plain text omits. The app saves only the fields you approve.

## Desktop app

To run Zvanje locally, download and extract [the app](https://github.com/lusiki/zvanje/archive/refs/heads/main.zip). Use Node.js 22.14 or newer. On Windows, double-click **Pokreni-Zvanje.cmd**. On macOS or Linux, run `npm run desktop` in the extracted folder. Open [local Zvanje](http://127.0.0.1:41763/) and keep the command window open while working. The local app has its own reader and separate browser storage. Use **Arhiva** to transfer a case between sites.

For hosting with accounts, see the [Node server instructions](SERVER.md#optional-public-profile-paper-and-contribution-links).

## Resume your work

The first visit starts empty. Existing personal cases reopen from browser storage. To restore a ZIP or JSON file on a new device, choose **Nastavi na unos** with the fields blank. Go to **Arhiva → Učitaj predmet iz arhive**. The [guide](https://lusiki.github.io/zvanje/#kako) is available at any time.

The criteria for each entered field are also published as plain pages under [kriteriji](https://lusiki.github.io/zvanje/kriteriji/). They are printed from the same rules file the app computes with.

### Document checklist and letters

Open [Dopune](https://lusiki.github.io/zvanje/#dopune) to check what to obtain, who issues it, when it applies and which legal or procedural source supports the entry. Search by document, office or criterion. The 39 entries include alternatives, institutional steps and recommended records. Confirm local requirements with your institution.

Choose **Sastavi dopis** or **Sastavi zahtjev**, review the recipient and edit the text. Copy it or download it in Word. The app does not send anything. Enter the request date after sending it. **Evidentiraj predaju** records selected files, the recipient, date and optional receipt reference. The list also accepts external submissions. Uploading files alone leaves the submission register empty. The dated list is available as Word and in the removable working section of the report.

Choose **Opširno izvješće s obrazloženjima** on [Izvješće](https://lusiki.github.io/zvanje/#izvjesce) for detailed analyses, evidence notes, earlier papers and committee assessments. Pagination depends on the entered material and word processor. Remove the working section and verify all decisions and signatures before official use. Original attachments travel separately in the ZIP.

### Review evidence and corrections

* **Dopune → 8** links to [NSK bibliometric services](https://nsk.hr/bibliometrijske-usluge/). The draft request includes the publication list for your review. **Izvješće → Učitaj isprave** accepts library records in slot 8. The Web of Science reader recognizes a year alone or a month abbreviation and year after `Published:` or `Published Date:`. Verify the original, dates, authors and classification before using the proposal.
* In the **CroRIS** import preview, **Nije moj rad** sets aside a mistaken attribution for the specific profile and publication. Save just these choices or include them when adding papers. To undo, expand **Označeno „Nije moj rad”**, choose **Vrati u izbor** and save. Use **Izdvoji** for your own paper outside this evaluation. The DOI panel also links to ORCID and OpenAlex for independent searches.
* Under **Doprinosi**, choose **Dodaj dokaz** for a project criterion. Enter the project number or public CroRIS project link and choose **Dohvati projekt**. Only the numeric project ID goes to the reader. Check the title, acronym and available dates. Saving retains a local record with its source. Verify personal appointments separately. If the reader is unavailable, open the public record and paste the text locally. Hosted lookup requires the [updated reader](SERVER.md).
* Under **Radovi → Uredi zapis → Podaci za obrazac rada i osobni doprinos**, expand **Pomoć za osobni doprinos · CRediT**. The 14 optional [CRediT roles](https://credit.niso.org/contributor-roles-defined/) give writing prompts in Croatian. Type your own description in **Osobni doprinos radu**. Choices stay in the private case. The questions, choices and author order never supply a statement on your behalf.

In **Izvješće → Formulacije i tumačenja**, open a source. Select a literal passage from one page in the working excerpt or use the entire excerpt. Choose **Prikaži u izvorniku**, check the highlighted quotation and use **Poveži s nacrtom**. If it repeats, choose the correct occurrence. Save the draft. Inclusion in Word still requires explicit review. The case keeps the original quotation and nearby text even when the working excerpt changes. The report adds the page label when available. Search covers up to 24 pages and 80,000 characters. For scans, run OCR first and compare the highlighted transcript with the displayed image. On text PDFs the shading on the page is approximate.

In **Izvješće → Pregled povjerenstva**, open **Odobreni odlomci uz izvore** to compare the text destined for Word with the original. Choose **Zatraži doradu odlomka** or start a request for the whole report, a specific paper, an item or a source. Make corrections in the original editor. Then choose **Zabilježi odgovor**. The reviewer can accept the response, request another correction or withdraw an open request with a reason. **Pregled** links to outstanding requests. These actions change no scores or formal decisions.

The discussion is a private working record. It records actions without authenticating a committee member or providing signatures. Use the latest ZIP to continue on another device. A restored copy replaces the case after the usual review. Separate copies do not synchronize. Both JSON and ZIP contain the discussion, including closed requests. The Word and print drafts omit it. Review archive contents before sharing through an authorized private channel.

### Draft a paper assessment

Under **Radovi**, choose **Kategorizacija i doprinos polju** below a title. The same section opens inside the paper editor. New and existing records get two suggestions in Croatian. Existing wording appears first. Choose **Usporedi s prijedlogom** to see a fresh suggestion and **Preuzmi prijedlog** to copy it into the editor.

**Kategorizacija rada** starts from the recorded publication type, venue and group. For Economics, the selected criteria guide the explanation for a journal, book, chapter or proceedings paper. Other fields require individual assessment. Check the source, database coverage, quartile and review status under **Što provjeriti**. Approving wording leaves the assigned group and points unchanged.

**Znanstveni doprinos rada polju** uses the title and abstract, falling back to the description when the abstract is empty. Local rules can quote a statement of contribution or a finding in its original language and suggest a connection to the field. Add an abstract for a more specific draft. Verify any claim of novelty against earlier research. Record the author’s own role separately. Preparing these suggestions runs in the browser without an AI service or a lookup.

Edit or clear either paragraph and leave the field to save the draft. Choose **Potvrdi za izvješće** for each paragraph you want in Word. A later edit keeps the previously approved wording in the report until you confirm the replacement or choose **Povuci iz izvješća**. If the source changes, the affected approval is withheld until you review it again. Drafts travel with the case backup.

### From documents to Word

[**Izvješće → Formulacije i tumačenja**](https://lusiki.github.io/zvanje/#izvjesce-formulacije) lists evidence files and saved excerpts across the case. Choose a report slot and **Zalijepi novi izvadak** to keep a passage as a text attachment. You can also use **Prijedlog za izvješće** beside a file or a confirmed excerpt. When you open the list, the app prepares local suggestions for earlier attachments too.

Check the working excerpt against the original. For a scan choose **Pročitaj sken (OCR)** or enter the passage yourself. Edit the excerpt and select **Predloži iz izvatka** to draft again. On GitHub Pages suggestions run in your browser. The local rules recognize selected patterns in Croatian, including project roles, teaching hours and reviews. For unfamiliar material they can offer a quotation and questions for review. They do not retrieve related calls or verify facts outside the excerpt.

Edit **Formulacija za izvješće** and **Tumačenje i što treba provjeriti** separately. **Spremi nacrt** keeps unfinished text with the source. To include both paragraphs with the source name in chapter 3, tick the review box and save. Editing clears the selection. Untick it and save to withdraw the paragraphs. The working excerpt stays in the case and ZIP. A confirmed quotation may still appear separately in its existing evidence record. Using this editor changes no scores, confirmations or submission statuses.

1. Choose **Nastavi na unos**. Enter your name and institution on **Početak**. The app uses a manual draft when automatic scoring is unavailable.
2. Open **Izvješće**, choose the type of evidence and use **Učitaj isprave**. PDF, DOCX, TXT and images are supported up to 25 MB per file. **Pročitaj tekst** offers a local transcript of selectable text, including up to 12 PDF pages. Check it before adding it to a report section. Scans without a text layer need manual entry. For bibliography metrics, teaching and evaluations you can paste rows from a table. Use the date of the source document to distinguish earlier records from current ones.
3. Enter papers, contributions, dates and conditions separately for scoring. Keep pending evidence open. File uploads never confirm a criterion. For other disciplines, use **Radovi**, **Doprinosi** and **Nastava i opći uvjeti**. The manual draft reuses these records.
4. Choose **Izradi izvješće u Wordu** for an editable draft. The calculated report has four sections, publication forms, 17 annexes and a working list. Manual mode provides four sections and an evidence list without scores.
5. Choose **Word i prilozi u ZIP-u** for the draft, case record and evidence. Restore via **Učitaj predmet iz arhive**. The archive is unencrypted and may contain personal data. Store it privately. Use a private browser profile on shared computers.

The app keeps files in IndexedDB and records in browser storage. Clearing site data can remove both. The optional DOI lookup sends the DOI to Crossref when requested. Never attach a real case or evidence to a public issue.

## Prepare a committee draft

For a scored case, open **Izvješće** and select **Izvješće za povjerenstvo**. This is the default for new cases. Earlier explicit choices stay in place. Check **Provjera obrazaca radova** for missing sources and text. To reuse a reviewed draft, use **Usporedi obrasce iz Worda**, check the publication and the candidate, then select the fields to transfer. This does not change points or evidence status. Check page numbers quoted in imported text.

Review the annex and visibility of each source before sharing. **Word i knjiga dokaza** downloads the committee draft and the indexed PDF together, with page ranges from that exact PDF. Word preview and print use the chosen Word content. Standalone Word can be used without compiling a book. **Word i prilozi u ZIP-u** is the private backup with original files, editable data and notes. Excluding a source from the book cannot redact text you already typed or copied. Check names, personal data and review confidentiality before sharing any draft.

## What to try

1. **Početak** offers a quick check and a full form for your details, current position, field, procedure and criteria.
2. **Radovi** accepts a DOI, a publication link, a document or pasted text. Review the title, ordered authors and count, publication, issue, type, dates, DOI and abstract. The source may omit some fields. Confirm publication status, peer review, indexing under the applicable criteria, your role and any previous evaluation. Check the category and quartile separately before counting the paper.
3. **Učitaj izvješće** under **Radovi → Prethodni izbor** reads a previous decision or report. The importer suggests a1, a2 and a3 from headings, citations and tables. Review the excerpts and correct any mistakes. Use **Označi sve razvrstane** or select individual papers. Choose **Na potvrdu**, review matches and confirm previously evaluated papers. **Spremi popis** saves the selected details and excerpts. The separate attachment option keeps a copy of the source file with the case in the browser and in a subsequent ZIP export. **Spremi i prenesi bodove** also transfers the amounts when available and selected.
   - Leave unreported points blank and save the matched categories. **Provjeri bodove** works for previously saved papers too. Under a supported route the app proposes individual amounts using the selected criteria, type of publication, author count and applicable quartile. For a1 articles with an unknown quartile it shows the lowest applicable estimate. You can supply a quartile, correct the inputs or change the points directly. Recorded awards stay intact.
   - **Spremi procjenu** saves the working amounts. **Spremi i prenesi procjenu** also applies them when the list is complete, the period matches and you select the transfer option. Existing official totals are protected. Estimates are labeled in the Word draft. Verify restrictions and the amounts against the earlier decision.
   - The previous-report reader handles PDF, DOCX, TXT, PNG and JPEG files up to 35 MB. It uses local OCR on scanned pages and imports the text automatically. **Preuzmi tekst (.txt)** saves a copy. For a PDF with both readable text and embedded scans, use **Ponovi OCR na stranicama sa slikama** if text is missing. Check OCR output, especially titles, groups and decimal marks. For longer reports, split the file at 160 PDF pages or 600,000 characters. Individual images have an 80,000-character limit.
4. **Doprinosi** and **Nastava i opći uvjeti** hold the teaching, professional and general conditions.
5. **Dopune** lists missing documents and drafts request letters.
6. **Pregled** shows every requirement with its reserve and state, outstanding items and the next date on the timeline. Enter the official start date when available to see the evidence deadline. The calendar export is optional.
7. **Izvješće** assembles the editable report and evidence.
8. **Kako radi** explains the app in Croatian.

## Evidence for A, B and C

Open [Doprinosi](https://lusiki.github.io/zvanje/#doprinosi) with a supported procedure. The full checklist is open. Search by name or code, filter by group, or select **Označeni** to see checked criteria.

1. Tick a criterion to include it in the working count, subject to the applicable rules. Clear the tick to leave it out while keeping the files.
2. Select **Dodaj dokaz** on that row. Choose one or more files, a public HTTPS link or pasted text. Private documents stay on the device. Use **Spremi priloge** to keep several files together, or save just the original while reviewing a single document. Writing a description is optional. Choose **Provjeri** beside a saved file to review it later.
3. For **A1**, check the proposed student, title, type, role and date of each defense. Correct the details or deselect an entry. Confirm the selected records and choose **Spremi dokaz i PDF**. The app summarizes the selected records and adds them to the supervision list. To add an omitted defense, select the same source again.
4. For other criteria, check the passage before making a PDF confirmation. Mark the whole criterion as met only after checking all requirements. **Sljedeći kriterij** moves to the next row. **Arhiva → Preuzmi cijeli predmet s prilozima** keeps the evidence and confirmations in a ZIP. A JSON copy stores only the data.

## Teaching and general requirements

Open [Nastava i opći uvjeti](https://lusiki.github.io/zvanje/#opci). Use **Prethodna** and **Sljedeća** to move between items. The menu jumps directly to a topic. For a document whose category is unclear use **Prepoznaj uvjete iz isprave**.

* In **Studentske ankete**, use **Dodaj anketu** or **Provjeri** beside a saved file. Compare the suggested course, semester and overall score with the source. If the result is unclear, leave the field blank. Use **Spremi prilog za kasnije** to keep an original without confirming a result. A new proof keeps its own result. Choose replacement only to change the earlier case summary.
* Compare the passage with the proposed values. Explicit **Norma-sati** and **Radni sati** are kept with the certificate and period that supplied them. Different certificates may overlap. The app leaves annual teaching loads and the share after appointment for separate verification. If a scan cannot be read, save the original or paste a passage.
* Check the doctoral, registry, lecture, evaluation, CroRIS or institution-specific details that apply to your procedure. You can also copy a confirmed researcher ID or CroRIS profile to **Početak**. Horizontal criteria have a separate **Ubroji** choice. A confirmed formal start date updates the deadline calculation.
* For supervised theses choose **Dodaj obranu iz isprave**. Check individual records in the preview and confirm the selected defenses together.
* Confirm the data, then use **Spremi dokaz i PDF** or **Spremi i odaberi drugi uvjet za isti izvor**. You can document another condition with the same source. Confirming a full requirement is a separate choice. Removing a proof keeps entered data. Remove a defense row itself to exclude it from the supervision list.

### Compare sources and calculate annual loads

In **Nastavna norma**, choose **Dodaj potvrde o nastavi**. If the files are already attached, start at **Izračunaj iz priloga**. Compare each proposal with the original, check any repeated courses and choose **Spremi odabrane sate**. You can save hours before confirming how many working hours make one annual load. Use **Norme u predmetu** for direct entry of a certified figure.

You can also start in **Izvješće**, choose item 11, attach the teaching tables and select **Pregledaj sve isprave**. Review the rows and follow the link to **Kolegiji i izračun normi**. You can also add a course manually under **Nastava i opći uvjeti**. Resolve differences by replacing a row, recording a separate delivery or setting the proposal aside. Leave a comparison open to decide later. The previous row and original files remain available.

Verify the number of working hours per annual load for the list. When an academic year includes the appointment date, check the actual hours after appointment. Missing data stay blank. Use **Pregledaj prijenos normi** to inspect and explicitly transfer proposed loads. Verify the teaching requirement separately. Language, location and contact hours can supply suggestions under regular criteria A12 and A13.

If contact hours exceed working hours on the same row, compare the units with the certificate. Document review also checks a readable number labelled OIB for length and check digit. This can flag a transcription mistake. It cannot verify a person's identity.

### Record reviews and employment

Under **Doprinosi**, open **Popis recenziranih radova** for regular B13 or transitional B6. Use a short local code per paper, omitting manuscript titles, editorial identifiers and author names. Link confirmations from the criterion or item 15. Several papers can share a letter. Edit the existing row for another round of the same review. Check the counts for papers, journals and confirmations independently.

Under **Početak → Radni odnos i raspored rada** enter the employment start, contract deadline and assignments by date, unit and percentage. Attach contracts under item 4. The start also appears there. The deadline appears on **Pregled** and in the calendar. Treat the current share as a proposal and apply it only if appropriate to the teaching calculation.

### Check what remains and restore an archive

Open **Arhiva → Prilozi u predmetu** to see where each file is used, when it was added and its SHA-256 fingerprint. The ZIP includes the inventory in `PROCITAJ.txt`. Linking identical content again reuses one original while keeping each label.

**Otvorene stavke** in **Dopune**, **Pregled** and **Izvješće** links each unresolved item to the relevant evidence or condition. The Word draft includes the same list. When files share a name, compare their contents and use the short fingerprints to tell them apart. Marking an item ready records the set of files reviewed. Changed evidence can reopen that check.

**Arhiva** checks original files and shows up to 20 recent changes in this browser. Download a complete ZIP to preserve a separate copy. Opening a ZIP or JSON file over existing work shows the changes, affected confirmations and missing files. Choose **Odustani** to leave the case untouched or **Vrati kopiju** to replace it. JSON relies on any original files still available in the browser.

## Start over

Choose **Počni iznova** beside the case name on any screen. You can download the current case as a ZIP before you confirm. **Izbriši i počni iznova** permanently clears this case, its local recovery copies and uploaded files from this browser. Other open tabs of the same workspace return to Početak.

Signed-in users can separately select deletion of their server backup. The default keeps it. Files on your computer, downloads, other browser profiles and other accounts are unaffected. For a blank case that keeps a recovery copy, use **Arhiva → Započni prazan predmet uz kopiju**.

## Your own case

Start on **Početak**. **Nastavi na unos** carries your answers into a new case. You can finish setting up the procedure later.

1. Enter your name, institution and optional CroRIS ID or profile URL. To import the bibliography, choose **Dohvati radove** in **Radovi**.
2. Select your current and target positions, field, employment, date of the last appointment, procedure and criteria. Save changes with **Primijeni i nastavi**.
3. On **Radovi**, import the previous report if available. Add new publications from a DOI, paper URL or local file. Review each record before saving it.
4. On **Doprinosi**, start with evidence or select a criterion manually. Describe each one and upload the confirmation as a PDF or a photo. On a phone or tablet a second button opens the camera, so a certificate can be photographed the day it arrives.
5. Enter teaching, general conditions and supervised theses on **Nastava i opći uvjeti**, with their documents.
6. Use **Dopune** to request missing documents if needed, then check **Pregled** for your papers, points and dates. Open **Izvješće** for a Word draft.

Local changes stay in your browser until you explicitly transfer them. **Preuzmi cijeli predmet s prilozima** saves one zip archive with the case and every upload. **Učitaj predmet iz arhive** opens it on another computer.

## How it works

Think of three drawers and one calculator.

| Piece | File | What it holds |
|---|---|---|
| Rules | `pravila/drustvene_ekonomija.js` | Every number from the Act and the Criteria with its article. Points per paper, thresholds for each post, caps, deadlines, contribution tables. |
| Case | `predmet/prazan.js` | Blank personal record. The original storage key keeps earlier records and attachments accessible. |
| Evidence | `sustav/datoteke.js`, `sustav/citanje.js` | Local uploads, text extraction, SHA-256 checks and portable archive. |
| Reports | `sustav/odbor.js`, `sustav/radni-list.js` | Calculated and manual drafts, pending items, form fields and confirmed transcripts. |
| Calculator | `sustav/motor.js` | Reads the rules and the case, scores the papers, applies the caps and checks every requirement of every route. It holds no legal numbers of its own. |
| Registry | `sustav/registar.js` | Picks the rules file for the field of the case and knows which fields are entered and who checked them. |
| Criteria pages | `alati/objasnjenje.js`, `kriteriji/` | Prints the criteria of every entered field as plain pages, from the rules file and the calculator. |
| Storage | `sustav/spremiste.js` | The one place through which the app reads and writes its records. Today it is the browser. |
| Web and paper imports | `sustav/veze.js`, `sustav/profil.js`, `sustav/uvoz.js`, `sustav/rad-uvoz.js` | Public profile suggestions, Crossref and publication metadata with author review. |
| Previous reports | `sustav/ranije-izvjesce.js` | Extracts proposed prior evaluations with source excerpts for review. |
| Settings | `sustav/postavke.js` | Addresses that depend on where the app is published. |

Every claim has one of three states. A blue circle means the document is in the file, a yellow triangle means a working assessment that waits for proof, and a red square means the proof is missing. Provisional claims can affect the working score. Check the evidence status separately.

The screens and the Word report read the same result, so the totals on the screen and in the report are always the same numbers. The quick check, the list of what is missing, the calendar file, the report preview and the criteria pages read that result too. None of them computes anything of its own.

## Adding a field

Consult the [committee instructions and example forms at AZVO](https://www.azvo.hr/strucna-i-radna-tijela/matini-odbori-2/upute-maticnih-odbora/) and check their date and applicability. Compare the draft with the relevant form. The [Narodne novine monitor](alati/propisi.md) checks public gazette metadata on Mondays and Thursdays at 05:47 UTC. See the [check results](https://github.com/lusiki/zvanje/actions/workflows/propisi.yml) in GitHub Actions. It can flag potential changes for a maintainer. Only reviewed and tested changes to the rules affect calculations.

1. Write a new rules file in `pravila`, in the shape of the existing one, with its own `polja` and `provjera`.
2. Add its line to `index.html` before `sustav/registar.js`, and to `pravila/popis.js`.
3. Mark the field as entered in the catalogue of areas, which lives in the first rules file.
4. Write a second, independent transcription of the regulation in `testovi`, so the numbers can be compared.
5. Run `node alati/objasnjenje.js` to print its criteria page.

The calculator, the screens and the report stay as they are. The checks fail if the catalogue, the page, the list for Node and the folder disagree, or if the criteria pages are out of date.

## Settings

`sustav/postavke.js` holds `obavijest_url`. Put there the address of a form where a visitor can leave an email address to be told when the rules for a field are entered. While it is empty, the link next to a field without rules leads to Issues in this repository. The app sends nothing to either address. The link opens only when the visitor presses it.

## Where your data goes

The browser processes documents and assembles the report locally. When you request a public link, the website receives a request for that URL. For paper lookups, the DOI may also go to Crossref. GitHub Pages automatically uses the external reader for public profiles and CroRIS lookups. Without a reader the browser can read only HTTPS pages that allow direct access. Use a final public URL without access tokens, or paste the relevant text, enter a DOI or upload the paper if the page blocks access. GitHub Pages has no accounts or server storage. [Server configuration](SERVER.md) describes the optional authenticated link reader.

On an [account-enabled server](SERVER.md), **Račun i kopija** lets you send a complete ZIP to the server, restore it elsewhere or delete the stored copy. **Pripremi odlomak uz AI**, when enabled, sends only the selected section, field, title and reviewed text through the server to OpenAI. Each action needs confirmation. Signing out leaves local files and records on the device. Use a private browser profile on shared devices.

## Run it on your own computer

Choose **Code** and then **Download ZIP** on this page, unpack the folder and double click `index.html`. No installation is needed and it works offline.

## Limits

* Only Economics is encoded. For another field the app says that the rules are not entered and gives no points.
* Two routes are verified on a real case, promotion from docent to izvanredni profesor and reappointment of a docent. Other levels are copied from the same tables and are labelled neprovjereno on screen and in the report.
* Where the regulation leaves room, the app applies a working interpretation and prints it next to the rule.
* The result is a draft that helps prepare the procedure. The expert committee and the competent bodies decide.
* Clearing browser data removes local files. Keep a separate private ZIP even if you have a server backup.
* The names and requirements in the list of special criteria are short summaries. The text of the regulation decides.
* Annual teaching loads use the working hours per load confirmed for the whole list. Check the basis with the institution before applying a proposed total.
* The quick check shows procedures for an employee or a first appointment. Set the exact position and employment on Početak.
* The app displays deadlines and offers an optional calendar file. It sends no email.
* Imports provide suggestions. A bibliographic record cannot establish the applicable category, quartile or verified evidence on its own.
* The report preview shows the beginning of the draft and its sections. The whole draft is still built in the browser.
* Nobody from the field has yet confirmed the rules. The app and the criteria pages say so.
* The app lists the legal options it does not compute, each with its article, next to the routes it found.

## Checks

Run `npm test` with Node.js 22.14 or newer for the calculator, report and server tests. They install nothing and call no external AI service. To run just the original local application checks use the command below.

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
| `32_formulacije.js`, `33_tumacenje_projekta.js` | Local suggestions, limitations of project evidence and reviewed wording in three Word formats. |
| `41_uvozi.js`, `42_stranice.js`, `43_uputnice.js`, `44_stol.js` | Bibliography and publication lookups, A4 contents, stable references, local search, archive comparisons, score explanations and portfolio validation. |
| `07_datoteke.js` | Tests the case archive and the rules for uploaded files. |
| `08_ulaz.js` | Tests that the quick check gives the same requirements as the full evaluation, that the list of what is missing is the evaluation and nothing else, the calendar file, the registry of rules, the DOI import and the storage contract. |
| `09_objasnjenje.js` | Fails when the criteria pages on disk differ from what the rules give now. |
| 10_razdoblja.js | Checks periods, scoring ceilings and previous totals. |
| 11_odbor.js | Reads calculated and manual Word files back and checks their structure and contents. |
| 12_razdoblja_ui.js | Exercises the previous-publications editor. |
| 13_evidencija.js | Checks sources, letter selection and submission history. |
| 14_opsirno.js | Checks the expanded report, evidence and manual drafts. |

`node testovi/pokreni.js --sve` adds independent scoring and browser tests. `neovisno/bodovanje.py` is a second scorer written from the regulation text and compared with the engine on random cases (Python with numpy and scipy). `preglednik/novi_pristupnik.py` walks the whole path of a new candidate in a real browser at desktop and phone width, with real uploads, the archive and its import into a fresh browser (Python with playwright). `preglednik/ulaz.py` walks the quick check, the calendar file, the criteria pages, the start of an own case from the quick check, the list of what is missing, the DOI lookup against an intercepted registry, the report preview and the camera button on a touch device. `preglednik/isprave.py` tests document reading, dated evidence, manual mode, Word and ZIP with generated files. `preglednik/predaja.py` tests the checklist, letters, submission records, extended report and restoration. `preglednik/unos.py` starts with a blank case and checks the local document review, selection, import and repeat detection at phone width. The workflow in `.github/workflows` runs all of it on every push.

See [PROVJERA.md](PROVJERA.md) for the verification notes. [DIRECTION.md](DIRECTION.md) records why the experience changed and how to assess the next proposal. [Update the record](AGENTS.md#keep-the-record-useful) when a change teaches us something worth keeping.

## Feedback

[Suggest an improvement](https://github.com/lusiki/zvanje/issues/new?template=improvement.md) or report a problem under **Issues**. The form asks where you got stuck, what the app could reuse and what you would want to decide yourself. Issues are public. Use fictional examples and keep personal information, screenshots and case files private.

## Ukratko na hrvatskom

Zvanje prikazuje vaše radove, doprinose, bodove i rokove za napredovanje. Odaberite **Nastavi na unos** i ako još nemate sve podatke. Automatsko bodovanje dostupno je za podržane postupke u ekonomiji. U svim poljima možete voditi evidenciju i po potrebi pripremiti nacrt izvješća. Stručnu ocjenu i odluku donose nadležna tijela.

Preuzeta inačica i GitHub Pages čuvaju predmet u pregledniku. Na Početku odaberite postupak i po želji preuzmite podatke s javnog profila. U Radovima možete dodavati radove ručno, preuzeti ih iz CroRIS-a, uvesti CSV iz Google Scholara ili učitati pojedini rad. Ranije izvješće služi za prepoznavanje već vrednovanih radova. Za karijerni zbroj zasebno provjerite ranije iznose po skupinama. Provjerite svaki prijedlog. Dohvat poveznice kontaktira javnu stranicu, a DOI se može poslati registru Crossref. Ako stranica ne dopušta dohvat, zalijepite tekst ili učitajte dokument. Pregled prikazuje rokove. Na [posebno postavljenom poslužitelju](SERVER.md) nakon prijave možete spremiti ZIP s ispravama ili poslati pregledani izvadak usluzi OpenAI za pojedini odlomak. Slanje izvatka i spremanje kopije odvojene su radnje. Odjava ne briše podatke s računala. Arhivu čuvajte privatno.

## Rights

Build 2.36.0 of 1 January 2027.

All rights reserved. The code is published for testing and no licence for reuse is granted at this stage.

Third party components are included under their own licences. The docx library and JSZip are available under the MIT licence, PDF.js under Apache 2.0, and the Inter, Jost and Newsreader typefaces are under the SIL Open Font Licence. The licence texts are in `sustav/`.

The local build includes [Citation.js](https://github.com/citation-js/citation-js) 0.9.2 with BibTeX and RIS support, [MiniSearch](https://github.com/lucaong/minisearch) 7.3.0, [jsdiff](https://github.com/kpdecker/jsdiff) 10.0.1 and [Paged.js](https://github.com/pagedjs/pagedjs) 0.5.0. See the [citation bundle notices](sustav/LICENCA-citati.txt), [MiniSearch MIT licence](sustav/LICENCA-minisearch-MIT.txt), [jsdiff BSD licence](sustav/LICENCA-diff-BSD.txt) and [Paged.js MIT licence](sustav/LICENCA-pagedjs-MIT.txt).

To reproduce the offline citation worker, run `npm ci --ignore-scripts` and `node izgradi.mjs` in [alati/citati](alati/citati/). The build disables network fetching. The other browser files come from the versions above. Use `dist/diff.min.js` and `dist/paged.min.js` directly. Minify MiniSearch’s `dist/umd/index.js` with esbuild 0.28.2 and `--minify`. The app needs no CDN.
