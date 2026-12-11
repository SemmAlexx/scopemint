import { readFile, readdir, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
const rows = [],
  notices = [
    "ScopeMint 1.0 · third-party notices\n\nThis file lists installed runtime package notices. Optional native build/server packages are not shipped in the static web application. Noto Sans font licensing is in fonts/OFL.txt.\n",
  ];
for (const [p, d] of Object.entries(lock.packages)) {
  if (!p) continue;
  let pkg;
  try {
    pkg = JSON.parse(await readFile(p + "/package.json", "utf8"));
  } catch {
    pkg = d;
  }
  const name = pkg.name ?? p.split("node_modules/").at(-1),
    license = pkg.license ?? d.license ?? "UNDECLARED";
  rows.push({ name, version: pkg.version, license });
  if (!d.dev) {
    let files = [];
    try {
      files = (await readdir(p)).filter((f) =>
        /^(license|licence|copying|notice)(\.|$)/i.test(f),
      );
    } catch {}
    for (const file of files) {
      try {
        const text = await readFile(join(p, file), "utf8");
        notices.push(
          "\n" +
            name +
            "@" +
            pkg.version +
            " — " +
            file +
            "\n" +
            "=".repeat(65) +
            "\n" +
            text +
            "\n",
        );
      } catch {}
    }
  }
}
if (rows.some((r) => r.license === "UNDECLARED"))
  throw Error("Undeclared dependency license.");
await writeFile(
  "docs/DEPENDENCY_LICENSES.json",
  JSON.stringify(
    {
      checked: "2026-12-11",
      source:
        "package-lock.json and installed package license metadata, including optional platform entries",
      packages: rows,
    },
    null,
    2,
  ) + "\n",
);
await writeFile(
  "public/licenses.txt",
  notices.join("\n").replace(/\r\n/g, "\n").split("\n").map(line=>line.trimEnd()).join("\n").trimEnd()+"\n",
);
console.log(
  "Recorded " + rows.length + " locked package licenses and runtime notices.",
);
