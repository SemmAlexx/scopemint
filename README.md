# ScopeMint 1.0

**Clear estimates, ready to share.** A complete local-first tool for creating estimates, saving final versions and downloading client-ready PDF documents.

[Open the app](https://semmalexx.github.io/scopemint/) · [Walkthrough](docs/walkthrough.webm) · [User guide](docs/USER_GUIDE.md) · [Verified release scope](docs/ACCEPTANCE.md)

[![Verify and publish ScopeMint](https://github.com/SemmAlexx/scopemint/actions/workflows/release.yml/badge.svg)](https://github.com/SemmAlexx/scopemint/actions/workflows/release.yml)

![Actual ScopeMint editor with a synthetic estimate and its exact discounted, taxed total](docs/preview.png)

## The complete workflow

1. Save your business details. Create an estimate with client information, currency, quantities and unit prices.
2. Inspect line amounts, discount, tax and the total. Save an incomplete draft when needed.
3. Finalize: the app validates required fields and PDF text, prepares the document, then saves a read-only final version and downloads the PDF.
4. Create a revision when the scope changes. Older versions keep their own scope, business details and calculations.
5. Archive or restore estimates. Download a portable backup and restore it through a validated, explicit replacement flow.

There is no account, setup wizard or runtime API key. The public app starts with an empty workspace. **Explore a sample** creates clearly marked synthetic data without replacing your business profile. The sample's PDFs are labeled as samples.

## Delivered in 1.0

- Next.js App Router static export and TypeScript, deployed as a public browser application.
- IndexedDB persistence with transaction-level expected-revision checks. Competing tabs cannot silently overwrite a newer workspace. Unsent fields remain available after a refused save.
- Integer/BigInt minor-unit arithmetic. Quantity has up to three decimal places; unit price has two. Each line rounds half up, then invoice discount and tax are rounded separately. Tax is an author-entered percentage after discount; no tax rules or currency conversion are inferred.
- Actual selectable-text PDF documents using embedded, licensed Noto Sans fonts. Long content paginates; unsupported glyphs are refused before a final version is committed. Includes Latin, Greek and Cyrillic text supported by the bundled font.
- Read-only final snapshots, numbered revisions and original business details retained with each version. These are local application records, not cryptographic signatures or proof of client acceptance.
- Service-worker precaching and an installable PWA manifest. After the first successful online load, estimates can be reopened and PDFs generated without a network connection.
- Versioned JSON backups with strict schema, identity, sequence and financial-consistency checks. Invalid data is refused before a replacement transaction begins.
- Accessible labeled controls, keyboard-cancellable dialogs, preserved focus, guarded unsaved navigation, visible errors and responsive screens.

All buttons perform their stated operation. Finalizing does not send email or record client acceptance. You download the PDF and share it yourself.

## Use it

Open **https://semmalexx.github.io/scopemint/** and select **Explore a sample** or **Create estimate**. See the [short user guide](docs/USER_GUIDE.md).

Your workspace is stored in this browser profile and origin. It does not sync between devices, browsers or different hosting URLs. Browser data can be removed or evicted; keep regular JSON backups. Backups and PDFs are unencrypted files under your control. The app has no analytics or client-data upload API; loading the website requests its static files from the hosting provider.

## Run and build

Requirements: Node.js 26.7+ and npm 11+.

```sh
npm ci
npm run build
npm start
```

Open `http://127.0.0.1:8831/`. For a subpath deployment:

```sh
NEXT_PUBLIC_BASE_PATH=/scopemint npm run build
NEXT_PUBLIC_BASE_PATH=/scopemint npm start
```

The build disables Next.js build telemetry, emits the static `out/` directory, adds hash-based CSP for generated inline scripts, and creates the offline cache manifest. No backend service, database installation, paid account or runtime secret is required.

`npm run dev` is available for development; final browser acceptance uses the production static export.

## Verify

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm audit --audit-level=low
```

Local verification includes **19 domain/PDF checks and 21 Chromium scenarios**, with real IndexedDB, downloaded PDFs, malformed/tampered backups, competing tabs, a simulated storage failure and an actual offline reload/PDF flow. Production-path checks also run with `/scopemint` before GitHub Pages deployment. [Acceptance details and actual evidence](docs/ACCEPTANCE.md).

GitHub Actions restores the lockfile, runs checks, builds the subpath artifact, tests that same artifact and uploads it for Pages deployment. Publishing occurs only after the verification job succeeds. Application source and release history remain inspectable.

## Product boundaries

Version 1.0 is a finished tool for one browser workspace. It has no multi-user accounts, cloud sync, email sending, payment collection, e-signature or client acceptance tracking. These are not presented as active features.

Limits: 50 stored estimates including archives, 20 lines per estimate, 10 final versions per estimate, 4 MiB portable workspaces, and 20 PDF pages. Subtotal and total are limited to 100,000,000.00. Supported currencies are USD, EUR, GBP and UAH, each with two decimal places. This is estimate preparation, not accounting, legal or tax-compliance software.

This is an original, self-initiated portfolio product. Screenshots, tests and the walkthrough use synthetic business/client details. No paid customer implementation, customer revenue or production customer usage is claimed.

## License and handover

Application source: [MIT](LICENSE). Dependencies and Noto Sans retain their own licenses; see [third-party notices](THIRD_PARTY_NOTICES.md), [locked license inventory](docs/DEPENDENCY_LICENSES.json) and [font provenance](docs/FONT_PROVENANCE.json).

[Architecture](docs/ARCHITECTURE.md) · [Security/privacy](SECURITY.md) · [Handover](docs/HANDOVER.md) · [Changelog](CHANGELOG.md).
