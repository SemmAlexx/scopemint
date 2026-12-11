# Architecture

```mermaid
flowchart LR
  UI[Next.js / React editor] --> Rules[Zod validation + minor-unit calculation]
  Rules --> Store[(IndexedDB workspace)]
  Store --> PDF[Versioned snapshot + embedded-font PDF]
  Store --> Backup[Portable JSON backup]
  Backup --> Check[Strict validation + financial reconciliation]
  Check --> Replace[Expected-revision replacement transaction]
  Replace --> Store
  Cache[Service worker static cache] --> UI
  Cache --> PDF
```

The public artifact is a static Next.js export. There are no Server Actions, client-data API routes or authentication placeholders. React manages the editor; Zod validates portable and persisted data; `idb` wraps actual IndexedDB transactions. All declared currencies use two decimal places.

The workspace is stored as one record with an integer revision. Every write opens a read/write transaction, reads its current revision, checks the expected value, validates the proposed state, writes it and awaits commit. A competing tab cannot overwrite a newer revision. BroadcastChannel announces changes for the UI, but transaction checks enforce correctness even when no broadcast arrives.

Drafts can be incomplete. Finalization builds a candidate snapshot, verifies required fields, calculates its totals and generates the actual PDF before committing the final state. Earlier final versions keep their own business profile and draft data. The editor provides revisions rather than rewriting final snapshots. Owner-controlled backup files remain editable and are not signatures.

A build script adds CSP hashes for Next.js inline hydration scripts and precaches static HTML, scripts, styles, fonts and icons. Cache names include the app/base path and build hash, and activation deletes only this app's old static caches. It never caches estimate payloads or deletes IndexedDB records. App updates wait for the user's explicit reload choice. The same artifact is tested at the production subpath before deployment.

PDF generation uses original, pinned Noto Sans fonts with `pdf-lib`/fontkit. Table rows and notes paginate on A4 pages with repeated continuation headers and page numbers. Font coverage is checked before finalization; arbitrary Unicode/font shaping support is not claimed. JSON restore validates format, structure, ID/number consistency, final history and recomputed totals before replacing data in one transaction.
