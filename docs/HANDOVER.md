# Handover

The app's public entry point is the GitHub Pages URL in the README. It needs no runtime account, secret, backend process or database server. The source supports root and subpath static builds.

Install Node/npm, run `npm ci`, then the domain suite, production build and Chromium suite. Start the static preview with `npm start`. GitHub Actions uses the production subpath, verifies the same output and deploys it after successful checks. Configure repository Pages to use GitHub Actions before the first deployment. No custom domain or paid hosting is required by this release.

Source areas: `lib/domain.ts` owns data and arithmetic, `lib/storage.ts` owns IndexedDB transactions, `lib/pdf.ts` owns document generation, `app/studio.tsx` owns the working UI, and `scripts/build-offline.mjs` owns static CSP/offline packaging. The font provenance and licensing files belong with any redistributed build.

To adapt the product, first agree currencies/rounding, allowed document size, storage/backup responsibility, font coverage and deployment origin. Moving origins creates a separate browser workspace; export and restore data explicitly. Do not clear user IndexedDB or bypass expected-revision checks during an update.

Final snapshots are editor-level history, not signatures or a tamper-proof ledger. Adding accounts, sharing, cloud synchronization or payments changes the product's trust and deployment boundaries and needs its own design and acceptance scope.
