# Unified framework acceptance

| Requirement | Verification |
| --- | --- |
| 1. Counts | Automated registry assertions cover the 21 short-path fields, 63 full fields, and six markers. |
| 2. Exact core IDs | Tests compare the ordered IDs for all seven movements across the three domains. |
| 3. Expansion IDs | Tests compare all 147 expansion IDs and group suffixes in order. The database allowlist is checked against the registry. |
| 4. Single record | PostgreSQL tests cover one owner row, authenticated and anonymous access, same-record saves, and stale revisions. Course uses its existing separate worksheet store. |
| 5. Toggle retains answers | Browser DOM tests cover writing, switching, saving, and reopening the framework. |
| 6. Core edits propagate | Browser DOM tests exercise a core edit and read-only expansion rendering before saving. |
| 7. No duplicate collection | Repeated prompts resolve to source IDs. Automated tests check that these IDs cannot be written and that the three partner groups preserve their inputs and references. |
| 8. Retired bonuses | Old cards, catalog entries, and the download are gone. On the configured project, three retired documents and their exclusive attachment were removed after verifying the encrypted export. Paid enrollment and the 49 active documents were retained. |
| 9. Saved links | Hash redirects are exercised in the DOM tests. HTTP smoke testing covers the three legacy path redirects. |
| 10. Public wording | DOM tests scan the free dashboard, framework, domain pages, roadmap, and expansions for prohibited copy and em dashes. |
| 11. Roadmap | Tests cover the core-completion gate, first-line quotes, and gaps. |
| 12. No ratings or verdicts | Free UI tests scan for rating inputs and the previous condition labels. The legacy personal API omits historical condition values and rejects new ratings. |

## Course continuity

Tests cover saved worksheet IDs, learner access, owner separation, shared course media, and enrollment retention. The reader and worksheet entry points now live in Course. The guest HTTP checks receive 401 on the catalog and retained lessons and 404 for retired materials. Chromium verification covered the dashboard and workbook at 390px and 1440px. A manual purchase and sign-in with a real enrolled customer account is outside the automated suite.
