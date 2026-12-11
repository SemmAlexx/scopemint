# ScopeMint 1.0 acceptance record

Verified on 11 December 2026 with Node.js 26.7.0, npm 11.19.0, Next.js 16.5.1, React 19.3.1, TypeScript 5.9.3 and Playwright 1.64.1.

## Completed release scope

| User outcome                                   | Verification                                                                                               |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Create a real estimate from an empty workspace | Business/client entry, line items, exact amounts, draft persistence and finalization in Chromium           |
| Download a usable PDF                          | Actual browser download; Node PDF generation; embedded text extraction and rendered A4 inspection          |
| Keep earlier final versions after revising     | Two versions retain different amounts; original PDF keeps its original business name after profile changes |
| Use saved work offline                         | Network disabled, full page reload, IndexedDB recovery and PDF download succeed                            |
| Recover from a backup                          | Archive, permanent deletion, validated restore, final-history recovery and continued estimate numbering    |
| Refuse invalid backup data                     | Malformed JSON and altered final totals never reach a replacement confirmation or mutate saved work        |
| Avoid silent overwrites                        | Two tabs race an expected workspace revision; stale save is refused while fields remain available          |
| Handle storage problems honestly               | Simulated quota failure preserves saved data and unsaved fields; unavailable IndexedDB blocks the editor   |
| Work on narrow screens                         | Actual styles applied at 1440, 768, 390 and 320 pixels without document overflow                           |

## Checks and observed values

- **19 domain/PDF checks pass.** Cover decimal syntax, half-up line/discount/tax rounding, currencies, bounds, final snapshots, revisions, portable schema, corruption, dates, actual PDFs and unsupported glyphs.
- **21 Chromium scenarios pass.** Cover the complete real workflow, offline use, storage, backup, concurrency, privacy requests, accessible dialog focus and four viewport sizes.
- Production static build and TypeScript checking pass. The full npm advisory audit reports zero known vulnerabilities at the check; this is a point-in-time result.
- The synthetic two-line example reconciles: 24,000 + 68,000 = 92,000 minor units; discount 9,200; tax 16,560; final **99,360 = USD 993.60**. The revision totals **105,840 = USD 1,058.40**.
- An actual one-page sample PDF and a four-page long-content/Cyrillic PDF were generated, extracted and rendered. All pages were visually inspected. These test documents are synthetic.

`workflow-evidence.json` records the browser's version/PDF assertions. `offline-evidence.json` records the actual network-offline scenario. Screenshots and `walkthrough.webm` show the working application. There is no manufactured customer testimonial, account or business result.

GitHub Actions repeats the domain suite, build and browser suite using `/scopemint`, then publishes the verified static artifact. Its badge and run history show the actual result. Public live-site smoke checks are recorded separately in the publication manifest; a build alone is not treated as evidence that a website is live.

## Limits of the evidence

Chromium tests are not a universal browser/device certification. Offline operation requires a successful first cache installation. PDF coverage is limited to bundled-font glyphs. No cloud sync, customer acceptance, accounting correctness, tax compliance, load benchmark or independent security audit is claimed. ScopeMint 1.0 is a delivered local-first estimate workflow, with its stated storage and document limits.
