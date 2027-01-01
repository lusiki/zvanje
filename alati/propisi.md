# Review possible changes to Zvanje’s rules

[Propisi u Narodnim novinama](../.github/workflows/propisi.yml) runs in GitHub Actions on Mondays and Thursdays at 05:47 UTC once the workflow is on the default branch and Actions is enabled. Use **Run workflow** to check sooner. The job summary lists possible changes and links directly to the official acts. The job has read-only repository access. It never opens issues or changes the application.

Run `node alati/propisi.js` from the repository root for a fresh local check. It uses only public metadata from the [Narodne novine API](https://narodne-novine.nn.hr/nn_api_hr.aspx). It sends issue and act numbers with the section and metadata format. No case files or accounts are involved. A first pass may take several minutes. Use `node testovi/39_propisi.js` to test without a network.

## Read the result

- **0** means there are no new alerts. A citation, legal basis or related link alone appears separately under **Ostala pozivanja na praćene propise**. A relevant title or a direct link such as an amendment still triggers review.
- **2** means at least one match needs human review. The job deliberately fails so it remains visible.
- **1** means coverage is incomplete. Check the error and the [official gazette](https://narodne-novine.nn.hr/), then run again. A result can contain both errors and matches. An outage, missing expected act or data older than 14 days requires attention.

## Review a match

1. Open the linked text. Check the parts that apply, the date of entry into force and any transitional provisions. Compare them with [Zvanje’s source links](../sustav/propisi.js) and the [rules](../pravila/).
2. If the act belongs in the monitored sources, add its identifier to `praceni` in [propisi.json](propisi.json). Add its link to the app and check any effects on calculations, dates and reports separately. Update the independent tests before changing a rule.
3. For an unrelated result, enter its identifier as a key under `pregledani` with a brief reason as the value. For example, `"2099/12/123": "Fictional example concerning a different procedure"`. Keep personal data out of this record.
4. Review the change through the usual repository process. Run the offline test and the live check again. Cached results never count as a review.

## Scope and limits

The default start is NN 110/2026 inclusive, the issue of the most recent legislative amendment linked in the app when monitoring began. The monitor asks for every available year and official issue from that point, then the acts in each issue. It matches Croatian titles and references in ELI metadata to the acts listed in `praceni`. New identifiers remain visible until someone reviews them. It does not interpret articles, decide eligibility, detect every change to an existing text or cover university-specific requirements. Metadata can lag publication. Check the original sources before relying on a rule.

GitHub Actions caches public metadata between successful runs. The year, issue and act lists are always fetched again, including earlier issues in the monitored range. Acts published during the last seven days are retrieved anew. Older records expire after 30 days. To reuse a local cache, pass `--cache` followed by a dedicated file path outside the repository. The command overwrites that file after a complete check. Omit the option for a fresh scan. Calls are sequential and spaced at least 360 milliseconds apart. Avoid running multiple checks in parallel.
