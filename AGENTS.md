# Improving Zvanje

Read [DIRECTION.md](DIRECTION.md) before planning product changes. It records why the app works this way, the next problem to test and decisions we have already made. A proposed experiment is an idea to test, not permission to change a case or begin unrelated work.

## When changing the experience

- Start with the step that caused difficulty. Identify what the app can reuse and what the professor needs to judge. Keep the source, uncertainty and next action visible at that step.
- Check the path from evidence to report. Can someone correct a suggestion, save incomplete work, reopen it and see the same explanation in the exported draft? Protect existing confirmed data. Include a phone layout when checking the interface.
- Use fictional cases in the repository. Describe the problem in general terms. Keep real files, quotes, screenshots, names, identifiers, private links, credentials and case details out of documentation, tests, issues and commits.

## Keep the record useful

The [feedback form](.github/ISSUE_TEMPLATE/improvement.md) captures the problem before a solution is chosen. For a meaningful change, add an entry at the top of **Decisions behind the releases** in DIRECTION.md. Closely related fixes can share an entry. Use the existing Markdown format.

~~~md
### Version · What became easier

Where did the professor get stuck? What changed and why?

**Keep** the important safeguard or remaining limitation. [Check](testovi/example.js)
~~~

Link the actual test or **PROVJERA.md**. Keep the technical test results there. When feedback reveals a new problem, update **What to try next** with the observation, proposal and a test someone can perform. Move a proposal into history only after delivery. If a decision changes, explain what superseded it. Avoid claiming a usability improvement was measured unless it was.

At release time, review the direction against the new build and date. A maintenance release can update the review line alone. The standard test run warns if the release is newer than the review. Run `node alati/smjer.js` after editing DIRECTION.md, include the updated `direction/index.html` and check with `node testovi/08_ulaz.js`. The reading view uses four sections in order, level-three headings for entries, simple paragraphs, bold text and repository-relative file links. Open it at [Product direction](https://lusiki.github.io/zvanje/direction/).

The app guide is in [README.md](README.md), hosting in [SERVER.md](SERVER.md), and verification in [PROVJERA.md](PROVJERA.md). Run the checks relevant to the change, following the README.
