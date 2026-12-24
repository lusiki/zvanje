# From data entry to guided review

Reviewed through build 2.19.0 · 23 December 2026

**A professor should supply each piece of evidence once.** Zvanje should carry it through the case, show what it supports and ask for the next decision that needs human judgment. A committee member should be able to trace a statement in the draft back to its source.

## What should get easier

### Bring the evidence

Start with a profile, a link, a file or a previous report. Reuse what is already in the case. If a site blocks access, keep a local or manual way forward.

### Check the proposal

Show the source beside each suggested value. Label what was read, what a rule calculated and what remains unknown. Let the professor correct or defer an answer.

### Make a decision

Give one useful next action in Croatian. Explain its effect where the decision happens. Keep detailed rules available on demand. Saving a draft must be safe.

### Explain the result

Carry the same values and qualifications into the overview, the draft and the archive. Keep the report editable. The committee owns the assessment.

## What to try next

### Show when earlier points can enter the career total

**Observed in Radovi.** A professor can see matched papers and a point estimate, yet the career total still says “Nedostaju raniji bodovi”. A second form asks for a date without explaining which decision supplies it. The professor has to work out whether to save, transfer or wait.

**Proposed change.** Put one next action beside the missing total. Distinguish the report date, appointment date, scientific election date and the end of the period covered by earlier credit. Show the source and consequence of each choice. Let the professor save now and revisit the transfer later.

**How we will know.** Give a first-time user a fictional case with two decisions, a report dated before the appointment, one duplicate and a paper with no quartile. On a phone and a desktop, can they find the missing evidence, save, return and explain which total will change without coaching? Verify that deferring leaves the official total intact and that confirming never counts a paper twice.

### Questions to revisit

Can someone pick up a saved case and immediately see what is blocking progress? Can a reviewer follow a score or paragraph back to the exact passage and any correction? Test these questions before adding more fields or another screen.

## Decisions behind the releases

### 2.19.0 · Let people finish a review in stages

A generic dropdown error stopped an entire review. A category without awarded points forced manual arithmetic. Pending papers now have a filter, named missing answers and drafts. Earlier papers have editable estimates and a separate transfer step.

**Keep** the quartile blank when the source omits it. Show the assumption behind a lower estimate. A calculation under the selected rules cannot establish a historical award.

[Review and scoring tests](testovi/18_ranije.js) · [Draft recovery](testovi/preglednik/crosbi.py)

### 2.17–2.18 · Read the structure of earlier reports

Categories often appear once above a group of papers. Some reports are scans. The reader now uses headings and OCR, matches prior work to the bibliography and accepts a missing point value.

**Keep** the source excerpt and an opportunity to correct the match. Missing points and zero points have different meanings. [Previous report tests](testovi/preglednik/ranije.py)

### 2.14.1–2.16.1 · Follow a profile to a list of papers

Copying a biography and finding every publication defeated the point of an import. A public profile can lead to CroRIS, then to selected publication drafts. DOI, article and PDF imports can fill gaps.

**Keep** a fallback for blocked pages and duplicates. A selected record still needs review. Some sites need the local or server reader. [Profiles](testovi/preglednik/profil.py) · [Article imports](testovi/preglednik/rad_uvoz.py)

### 2.14.0 · Give people a way back

Trying an example or exploring a procedure is risky if users cannot undo a start. The reset flow offers a backup and a deliberate choice about deletion.

**Keep** examples, personal cases and server copies distinct. Test cancellation and recovery alongside deletion. [Reset checks](testovi/preglednik/iznova.py)

### 2.12–2.13 · Reuse the same evidence review across sections

A checkbox alone left reviewers asking what supported it. Contributions, teaching and general requirements now accept sources, propose a match and keep a reviewable record with the professor’s explanation.

**Keep** a passage supporting one activity separate from a conclusion that an entire requirement is met. [Contributions](testovi/preglednik/dokaz_kriterija.py) · [Teaching](testovi/preglednik/opci_dokaz.py)

### 2.10.1–2.11 · Start with the professor’s task

A catalogue of procedures, field comparisons and calendar downloads made it hard to start. The example and short guide explain the flow. Početak brings setup and procedure choice together. Pregled shows deadlines directly.

**Keep** the immediate choice visible and let people open the detail when needed. A visitor exploring an example must be able to return to their own case. [First visit](testovi/preglednik/prvi_predmet.py) · [Procedure selection](testovi/preglednik/putovi.py)

### 2.10.0 · Keep hosting and AI optional

Sharing the app raised questions about private files and who writes the report. The Node and Docker setup supports accounts, backups and optional drafting from a reviewed excerpt. Local drafting still works without an AI key.

**Keep** control over what leaves the device. Rules calculate points. AI may suggest prose. The professor reviews the text. [Server design](SERVER.md) · [Drafting checks](testovi/preglednik/pisanje.py)

### 2.6–2.9.1 · Carry evidence through to the report

A score alone left the professor assembling the case by hand. Document review, OCR, requests, submission records, editable Word reports and a portable archive connect the work from intake to handoff.

**Keep** uploaded, reviewed and submitted as distinct actions. Check that the restored case still explains the exported draft. [Archive checks](testovi/preglednik/isprave.py) · [Submission checks](testovi/preglednik/predaja.py)

### 2.2–2.5 · Build a calculation people can check

The first demonstration exposed problems with scoring limits and claims shown as documented too early. Independent checks, a separate rules file, candidate entry and field selection made the calculator usable beyond the example.

**Keep** one calculation for every view. Automated scoring currently covers Economics. Other fields can prepare a manual draft while their rules await independent checks. [Rules](testovi/01_pravila.js) · [Scoring boundaries](testovi/03_granice.js)

## How to choose the next improvement

**Before building**, name the step where a professor hesitated or repeated work. Identify what the app already knows, what it can safely suggest and which decision belongs to the person.

**When choosing between ideas**, prefer the change that removes the most repeated work or uncertainty while preserving the source, the ability to correct mistakes and control over private data. For example, a missing quartile calls for an explanation and a way to confirm it. Silently filling in Q4 would conceal uncertainty.

**During a trial**, run the same fictional case before and after the change. Count facts typed twice, interruptions that need outside help and claims the reviewer cannot trace. Record whether the professor could stop and resume. The page collects no usage data.

**After testing**, record what changed, why, the safeguard to keep and a link to the check. Distinguish observed behavior from a proposal. If a later decision reverses an earlier one, preserve both and explain what was learned.

[Verification notes](PROVJERA.md) · [How to update this record](AGENTS.md) · [Application guide](README.md)
