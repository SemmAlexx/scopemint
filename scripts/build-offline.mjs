import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map((e) =>
        e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
      ),
    )
  ).flat();
}
const all = (await files("out")).filter(
  (p) => !p.endsWith(".map") && !p.endsWith("sw.js"),
);
for (const file of all.filter((f) => f.endsWith(".html"))) {
  let text = await readFile(file, "utf8");
  const hashes = [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
    .filter((m) => !/^<script\b[^>]*\bsrc=/.test(m[0]) && m[1])
    .map(
      (m) =>
        "'sha256-" + createHash("sha256").update(m[1]).digest("base64") + "'",
    );
  const csp =
    "default-src 'self'; script-src 'self' " +
    hashes.join(" ") +
    "; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
  text = text.replace(
    "<head>",
    '<head><meta http-equiv="Content-Security-Policy" content="' + csp + '">',
  );
  await writeFile(file, text);
}
const version = createHash("sha256");
for (const f of all) version.update(await readFile(f));
const hash = version.digest("hex").slice(0, 16);
const prefix = "scopemint:" + base + ":",
  cache = prefix + hash;
const paths = all
  .map((f) => base + "/" + f.slice(4))
  .filter((p) => !p.endsWith("404.html"));
paths.push(base + "/");
const manifest = {
  id: base + "/",
  name: "ScopeMint — Estimate Studio",
  short_name: "ScopeMint",
  description: "Clear estimates and versioned PDFs, on your device.",
  start_url: base + "/",
  scope: base + "/",
  display: "standalone",
  background_color: "#f3f6f7",
  theme_color: "#142b38",
  icons: [
    {
      src: base + "/icon-192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "any",
    },
    {
      src: base + "/icon-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    },
    {
      src: base + "/icon.svg",
      sizes: "any",
      type: "image/svg+xml",
      purpose: "any",
    },
  ],
};
await writeFile("out/manifest.webmanifest", JSON.stringify(manifest));
paths.push(base + "/manifest.webmanifest");
const sw = `const CACHE=${JSON.stringify(cache)},PREFIX=${JSON.stringify(prefix)},FILES=${JSON.stringify([...new Set(paths)])};self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));self.addEventListener('activate',e=>e.waitUntil(Promise.all([caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))),self.clients.claim()])));self.addEventListener('message',e=>{if(e.data==='ACTIVATE_UPDATE')self.skipWaiting()});self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;e.respondWith(caches.open(CACHE).then(async c=>{const u=new URL(e.request.url);const key=u.pathname===${JSON.stringify(base + "/")}?${JSON.stringify(base + "/index.html")}:u.pathname;const found=await c.match(key);if(found)return found;return fetch(e.request)}))});`;
await writeFile("out/sw.js", sw);
await writeFile("out/.nojekyll", "");
await writeFile(
  ".artifacts/offline-build.json",
  JSON.stringify(
    { version: hash, basePath: base, precacheFiles: new Set(paths).size },
    null,
    2,
  ) + "\n",
);
console.log(
  "Prepared static CSP and offline cache: " + new Set(paths).size + " paths.",
);
