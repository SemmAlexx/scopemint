# Security and privacy

ScopeMint is a local-first browser application. It does not implement an account system, client-data server API, payment processing or external integration. Estimates are stored in IndexedDB in the current browser profile and origin. This is a privacy boundary, not an encryption or tenant-isolation claim.

## Data and writes

Saved data, imported backups and proposed changes are validated with strict Zod objects, bounded strings/arrays, calendar/identity/sequence checks and recalculated final totals. Data is rendered as text through React; no user HTML is injected. PDF export checks font coverage. Public static code contains no credentials or default private data.

Each mutation uses an IndexedDB read/write transaction and expected workspace revision. A failed or stale write preserves the prior saved workspace. JSON restore validates before replacement and requires explicit UI confirmation; it does not merge records. Final versions are read-only through the editor, while user-owned backup files can still be edited. This is not a signed audit ledger or e-signature system.

Backups and generated PDFs are unencrypted downloads and may contain client data. Browser data can be evicted, cleared or lost with a device/profile. Persistent-storage permission is optional and not a backup guarantee. The app does not promise recovery without an exported backup.

## Origin and hosting

Anyone with access to the browser profile can read its workspace. Other scripts under the same web origin share that browser security boundary. GitHub Pages project sites for an owner share an origin; use a dedicated trusted origin when adapting the app for sensitive real-business data. A different origin, including a separate preview host, has a separate workspace.

The app makes static same-origin resource requests and has no analytics or estimate-upload API. The hosting provider still receives ordinary page/asset requests. Browser extensions, a compromised device or malicious same-origin code are outside the app's protection.

## Static output and offline cache

Build-time CSP hashes authorize generated Next.js inline hydration scripts; other script sources are restricted to self. Inline styles are permitted for framework/UI styling. The meta policy cannot provide all HTTP-header controls, and no frame-ancestor header is claimed on GitHub Pages. The static build contains no runtime secret.

Service-worker cache names are app/base-path scoped. Only static application files are precached. Activation removes only prior caches with that prefix; it does not erase user records. An app update waits for an explicit user action. Browser offline support requires the first cache installation to complete successfully. Future data-schema changes need migrations rather than implicit resets.

Dependency audits are advisory snapshots, not security certification. Describe suspected issues with synthetic data in a repository issue; never attach client records, backups or private browser data to public issues.
