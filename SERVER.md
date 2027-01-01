# Running Zvanje on your own server

Publish this repository alone on a dedicated origin such as `https://zvanje.example`. Never publish an applicant's folder, a parent directory, or the private data directory. Replace the example hostname throughout. The Node application serves the web assets itself. Keep GitHub Pages as a separate, local-only edition.

| Deployment | Available features |
| --- | --- |
| Download, GitHub Pages, or Node with no data directory | Local evidence, OCR, Economics scoring, editable drafts, print/PDF and ZIP |
| Node with a private data directory | All local features and optional sign-in with one server backup per account |
| Accounts with AI explicitly enabled | An additional reviewed drafting tool in **Izvješće** |

## Quick local check

Use Node.js 22.14 or newer. No packages, build step, model or API key are needed.

```sh
node server/app.js
```

Open [the local app](http://127.0.0.1:3000). Use this exact host and port unless you change the public origin. Stop the process before enabling accounts.

## Enable accounts on a single Linux host

Run the following from the repository as a dedicated application user in Bash. Give that user a private persistent directory outside the checkout. Use a protected, encrypted volume for personal records. These commands create a test user with a password you enter at the prompt.

```bash
export ZVANJE_DATA_DIR="$HOME/.local/share/zvanje"
install -d -m 700 "$ZVANJE_DATA_DIR"
read -rsp 'Password for primjer: ' pw
printf '%s\n' "$pw" | node server/user.js add primjer
unset pw
node server/app.js
```

Names use lowercase ASCII letters, numbers, underscores and hyphens, beginning with a letter or number, at most 64 characters. Use a unique password of 15 to 256 characters. The CLI reads one line from standard input. Use `reset` instead of `add` to change a password and revoke previous sessions. Assign a unique account to each person. There is no public registration or password recovery service.

For deployment, set `ZVANJE_ORIGIN=https://zvanje.example` and run the process under a supervisor with the same data directory. Keep the default loopback listener behind the TLS proxy below. The origin must be exact, including any nonstandard port, without a path or trailing slash. The app expects the root of its own site. Plain HTTP is allowed for loopback development only.

## Docker alternative

Build from the public checkout. Configure the HTTPS reverse proxy before opening the site. The service runs as the image's unprivileged `node` user. The named volume must be writable by that user with directory permissions 0700. Keep it when replacing the container.

```bash
docker build -t zvanje:2.28.0 .
docker run -d --name zvanje --restart unless-stopped \
  --read-only --cap-drop=ALL --security-opt=no-new-privileges \
  -p 127.0.0.1:3000:3000 -v zvanje-data:/data \
  -e ZVANJE_DATA_DIR=/data -e ZVANJE_ORIGIN=https://zvanje.example \
  zvanje:2.28.0

read -rsp 'Password for primjer: ' pw
printf '%s\n' "$pw" | docker exec -i zvanje node server/user.js add primjer
unset pw
```

Use one replica with this volume. For Docker without accounts omit the data-directory variable and volume. To enable AI pass the extra environment variables below at runtime from the host's secret manager. Keep secrets out of image layers, Git, workflow files and frontend settings.

## HTTPS and reverse proxy

This example Caddy configuration forwards the original host and origin to Node. Keep port 3000 private. Point the domain at the proxy, terminate TLS there, and configure request limits for the expected audience. Do not cache HTML or API responses in a CDN. Disable request and response body logging, cookie logging and recording of user input. Do not rewrite unknown paths to index.html.

```caddyfile
zvanje.example {
    request_body {
        max_size 105MB
    }
    reverse_proxy 127.0.0.1:3000
}
```

Allow up to 100 MiB per backup, three minutes for a transfer, and more than a minute for a draft. The Node server checks the Host, browser Origin, a custom request header and the authenticated account. It sets an HttpOnly, SameSite=Strict cookie with Secure on HTTPS. Sessions expire after eight hours or on restart. The server limits password verification and archive concurrency. Set additional per-client request limits at the reverse proxy for a public installation.

## Optional public profile, paper and contribution links

For a single workstation, `npm run desktop` starts the app and link reader at `http://127.0.0.1:41763`. It ignores account and hosting settings. The reader accepts requests from its own origin and the exact GitHub Pages origin `https://lusiki.github.io` only on `/api/link` and `/api/crosbi`. The latter origin includes other projects under that GitHub account. Use it only on a trusted workstation and stop it when finished. Other browser origins cannot read through this service. Do not forward the desktop port or put it behind a reverse proxy. The [desktop app](README.md#desktop-app) has separate browser storage.

On a shared host use the normal server entry point below. It requires a signed-in account and same-origin requests. A university or personal site can provide the profile. A legacy CROSBI address is converted to the CroRIS resolver URL and, when available, the final person link. This second lookup counts against the same quotas. The person ID may differ from the bibliography ID. Check the identity before accepting the suggestion.

Set `ZVANJE_LINKS=on` on an account-enabled Node server and restart it. For Docker, pass `-e ZVANJE_LINKS=on` alongside `ZVANJE_DATA_DIR`. This feature needs no model and no API key. Without it, the Node app continues to support DOI, local document and pasted text imports. GitHub Pages uses the public reader for profiles and CroRIS. Other pages can block direct browser requests.

A signed-in user can request one public HTTPS page at a time through the same-origin `POST /api/link` handler. It accepts a URL only. The reader checks the host and DNS results for each hop, connects to a checked address and accepts up to three redirects. It accepts HTML, PDF or plain text up to 6 MiB within 12 seconds. The limits are 12 requests per minute and 150 per 24 hours per account, with four concurrent requests across the process. It passes no account cookie to the destination. The source sees the server’s request. Avoid URLs with private tokens. Keep outbound network access limited to public destinations and exclude request bodies from proxy logs.

These imports read public content. Sign-in pages, bot checks and content built entirely by JavaScript may prevent extraction. Use a DOI, local file or pasted text in that case.

For **Doprinosi** and **Nastava i opći uvjeti**, matching and PDF creation run in the browser. Confirmed records include the public address, a text copy of a page or the original document, the selected passage and the author's explanation. Both the source and the evidence PDF travel with the case ZIP, including when a user saves a backup to their account. Treat these backups as private.

### CroRIS publications and projects

The same reader setting enables `POST /api/crosbi`. For publications the client sends a numeric person ID in `osoba` and an optional publication ID in `publikacija`. The server calls the public CROSBI API and returns the person name and list or selected bibliographic fields. It omits contact details and other linked people’s records.

For project evidence, the same endpoint accepts a separate request with just one positive integer in `projekt`. The reader uses `https://www.croris.hr/projekti-api/projekt/{id}` and returns the matching ID, title, acronym and dates. The browser builds a link to the public project record. It sends no evidence files, names or URL parameters. If access fails, the user can paste a passage locally. A project record does not confirm the applicant’s role or the outcome of an application.

Both lookups use fixed routes on `www.croris.hr`, reject redirects and limit responses to 6 MiB and 18 seconds. No API token is needed.

Each import takes one request for the list and one per publication. Starts are spaced by at least 700 ms within a server process. If you run multiple processes behind a shared outbound address, coordinate the [CROSBI request limit](https://wiki.srce.hr/spaces/CRORIS/pages/149572593/CROSBI+API) across them. Users can retry failed records and inspect the results before saving drafts.

### Hrčak and DOI notices in the local build

The updated Node reader accepts a separate JSON body containing only a positive integer in `hrcak` at `POST /api/crosbi`. The Worker uses `POST /crosbi`. Both build a fixed [Hrčak OAI-PMH](https://hrcak.srce.hr/interoperabilnost) GetRecord request for the article’s `oai_dc` metadata. They reject redirects, unexpected content types and XML over 1 MiB. The browser checks the returned article identifier before proposing a record. A saved XML record can be opened locally without the reader.

The DOI notice check calls Crossref directly from the browser using the selected DOI. Publication data returned with a DOI lookup can also contain notices. The reader needs no new key. Local bibliography parsing, search, comparisons, score trials, portfolio export and pagination run in the browser. Serve the new script, stylesheet and licence files under `sustav/` together.

## Optional AI writing

Enable this only after the institution has approved the provider, data handling and budget. Supply all three runtime settings to the server process. A hosting secret manager can inject them. Leave `ZVANJE_AI` unset for local writing only.

| Setting | Value |
| --- | --- |
| `ZVANJE_AI` | `on` enables the writing service for signed-in accounts |
| `OPENAI_API_KEY` | A project credential managed by the operator |
| `OPENAI_MODEL` | A Responses API model compatible with [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) and the schema in `server/writer.js` |
| `ZVANJE_DAILY_DRAFTS` | Optional per-account request limit, default 60 per 24-hour window. A separate 10 per minute limit applies. |

The server also caps a draft at 2,400 output tokens, one concurrent request per account and six across the process. Quotas count attempts and reset on process restart. Set provider-side usage alerts and monitor actual costs separately. The app never asks a visitor for an API key.

1. Choose **Prijavi se** before starting a case. In **Izvješće**, choose **Pripremi odlomak uz AI**.
2. Select a section. Review the field, optional paper title and evidence excerpt of up to 12,000 characters. Remove names and confidential information. Send only material you are authorized to share.
3. After confirmation the app sends only those fields and the section identifier to its own backend. The backend supplies writing instructions and forwards the request to OpenAI. Files, credentials, the rest of the case and scoring logic stay out of the model input. The request uses `store: false`. Review [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data) separately for provider retention and abuse monitoring.
4. The app checks whether quoted evidence occurs in the submitted text. A person still checks the interpretation and factual accuracy. Edit the draft, confirm review and append it or explicitly replace earlier text. Unaccepted drafts do not enter the case.

The seven options cover a paper description, contribution to the field, methods, evidenced personal contribution, scientific synthesis, teaching synthesis and factual notes for the conclusion. Field guidance is in `server/fields.js`. It does not award points or establish eligibility. Economics remains the only automated scoring field. Expert assessment, decisions and signatures remain with the committee.

On an AI-enabled server, signed-in users can choose **Pripremi novi prijedlog uz AI** in the editor for an individual source. The `isprava` request sends the displayed field and reviewed excerpt with its section identifier. The server requires separate report wording and interpretation plus verbatim support. Users inspect the result before copying it into the editor. Including it in a report requires another explicit choice. With the service disabled the local editor and its rules remain available.

## How AI could suggest fields from a link

The current app uses import rules in the browser to suggest fields. The optional AI service drafts report paragraphs. Enabling both services still leaves form suggestions to the browser. AI-assisted extraction would need a separate step on the server.

For example, a professor pastes a public teaching record. The link reader retrieves the page or PDF. The professor reviews the relevant text and approves sharing it. The server would send just that text and a list of allowed fields for **Nastava i opći uvjeti** to the model. The same setup could use a different list for publication details or a university profile. The server operator would keep the API key in the server's secret settings and pay for requests.

The model would return each proposed value with a supporting quote. If the record says “120 sati nastave u akademskoj godini 2025./26.” the app could propose 120 hours and the academic year. It should leave the share of the annual teaching requirement blank unless the source supports it. The app should check each quote against the source, validate the values and show them beside the evidence. Only values the professor confirms should enter the case. If the page is inaccessible, the professor can upload the document or paste the text.

## Move or restore a case

Browser storage is separate for GitHub Pages, the new domain, and each signed-in workspace. Before switching, choose **Preuzmi cijeli predmet s prilozima** on the old site. On a fresh start, choose **Nastavi na unos** with the fields blank. After signing in on the new site, choose **Arhiva → Učitaj predmet iz arhive**. Check the files, dates and calculations.

**Račun i kopija → Spremi na poslužitelj** sends a complete ZIP including attachments only after confirmation. A newer save replaces the previous server copy. Check the displayed date first. The server rejects a change made against a version superseded while the dialog was open. **Otvori kopiju** restores into the current browser and **Izbriši kopiju** deletes only the server copy. There is no background synchronization. Local ZIPs may exceed the server limit. Keep an independent private backup.

**Počni iznova** permanently clears the current workspace in this browser, including its recovery copies and uploaded files. The optional ZIP contains the current case and its attachments. A signed-in user can also choose to delete the displayed server backup. If that backup has changed, the app asks the user to check it again before deleting local data. Other devices, downloaded files and the account itself remain intact.

A local profile is still accessible on the device after sign-out. Use a private browser window on shared machines and close every private window when finished. Local and server archives are unencrypted at the application level. Limit administrator access, define retention and test encrypted storage and recovery before accepting sensitive records.

## Operations and verification

- `ZVANJE_DATA_DIR` holds private credential records and one versioned ZIP per account. The server never extracts the ZIP. Stop the service before a consistent filesystem backup or restore. Restore the complete directory with the original permissions and verify it with a test account.
- Run a single Node process. Session state, throttles and write locks are in memory. Multiple workers or replicas require coordinated sessions, durable quotas and transactional backup storage.
- Check `GET /healthz` through the public origin. Run `npm test` locally. The HTTP and provider tests use temporary accounts and simulated responses.
- With Python Playwright and Chromium installed, run `python testovi/preglednik/posluzitelj.py`. This starts a disposable loopback server and exercises a fictional dossier, draft review, Word, restore on a fresh mobile profile, deletion, and OCR.
- On the target host, repeat a test with fictional material before real users sign in. Check that the signed-out app can work locally, backups survive a restart and accounts are separate. If AI is enabled, verify one approved excerpt with the configured model and inspect the resulting usage. No production credentials are needed in CI.


## Public profile and CroRIS worker

The GitHub Pages profile form uses the [Zvanje profile reader](https://zvanje-profili.luxxio.chatgpt.site/) automatically. Build its Worker entry point with `node alati/profil-worker.mjs path/to/worker/index.js`. It includes the same extraction function used by the local form. Deploy only the generated module in a Worker with public Internet access and no private network bindings, cookies, account credentials, file storage or case data. Rebuild whenever the shared extraction logic changes.

The worker accepts a single public HTTPS URL in a JSON POST to `/profil`. The browser origin is restricted to the project’s GitHub Pages origin. CORS is a browser control and does not authenticate callers. Use host-level rate limits when available. The worker checks redirects, limits input to 4 KiB and HTML to 6 MiB, and uses a 12-second request timeout. It returns the source URL and selected profile fields. A recognized legacy CROSBI link may be checked through the official resolver.

For publications and projects, `POST /crosbi` accepts the same numeric identifiers as the Node reader. It uses the shared CroRIS lookup, response limits and field selection described above. Requests are paced within each Worker isolate and each browser tab. Separate isolates can still encounter an upstream rate limit. GitHub Pages uses the hosted reader automatically. Rebuild and deploy the Worker with project support before enabling online project lookup on Pages. The desktop and account installations use their own endpoints when enabled.

For the next release, rebuild and publish the reader with Hrčak support alongside the Pages update. Updating the static files alone leaves the previous reader unable to handle online Hrčak requests. Test one public article and verify an existing CroRIS lookup after rollout.
