# Third-party notices

ScopeMint application logic, UI, tests and synthetic media are original work. Application source uses MIT. Frameworks, libraries and fonts retain their own licenses.

| Component                | Version                | License                   | Use                                 |
| ------------------------ | ---------------------- | ------------------------- | ----------------------------------- |
| Next.js                  | 16.5.1                 | MIT                       | App Router and static export        |
| React / React DOM        | 19.3.1                 | MIT                       | Editor UI                           |
| idb                      | 8.0.4                  | ISC                       | Actual IndexedDB transactions       |
| Zod                      | 4.6.7                  | MIT                       | Runtime data validation             |
| pdf-lib                  | 1.17.1                 | MIT                       | Actual PDF documents                |
| @pdf-lib/fontkit         | 1.1.1                  | MIT                       | Embedded Unicode font support       |
| Noto Sans Regular / Bold | Pinned upstream commit | SIL Open Font License 1.1 | Original embedded PDF fonts         |
| TypeScript               | 5.9.3                  | Apache-2.0                | Type checking                       |
| tsx                      | 4.23.15                | MIT                       | Domain/PDF test execution           |
| Playwright               | 1.64.1                 | Apache-2.0                | Browser checks and actual recording |

See [the 112-entry locked package inventory](docs/DEPENDENCY_LICENSES.json) and [runtime notices](public/licenses.txt). Optional Next.js build/server dependencies include Sharp/libvips under Apache/LGPL terms. Their native binaries are not included in the static browser distribution or source archive; no native-library redistribution is claimed. No node_modules or native SDK is vendored.

The font files are original upstream binaries with hashes and immutable source URLs in [FONT_PROVENANCE.json](docs/FONT_PROVENANCE.json). The [SIL OFL text](public/fonts/OFL.txt) travels with the fonts in the source and deployed app. No font modifications are made.

[caniuse-lite](https://github.com/browserslist/caniuse-lite), based on [Can I Use](https://caniuse.com/) data, is a CC-BY-4.0 build dependency. The app does not redistribute a modified browser-support database. Installed package licenses/notices remain with their packages; the deployed notice file includes installed runtime notices.

Primary upstreams: [Next.js](https://github.com/vercel/next.js), [React](https://github.com/facebook/react), [idb](https://github.com/jakearchibald/idb), [Zod](https://github.com/colinhacks/zod), [pdf-lib](https://github.com/Hopding/pdf-lib), [fontkit](https://github.com/Hopding/fontkit), [Noto fonts](https://github.com/notofonts/noto-fonts), [Playwright](https://github.com/microsoft/playwright).

The UI uses system fonts, original CSS and an original code-drawn geometric icon. Screenshot/PDF/video subjects are synthetic. No customer logos, testimonials, paid assets or stock media are included.
