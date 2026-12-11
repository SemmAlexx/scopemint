import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname } from "node:path";
const root = resolve("out"),
  base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, "http://127.0.0.1:8831").pathname;
    if (base && !pathname.startsWith(base + "/")) {
      res.writeHead(404);
      res.end();
      return;
    }
    let path = resolve(
      root,
      "." + decodeURIComponent(pathname.slice(base.length)),
    );
    if (path !== root && !path.startsWith(root + "/")) throw Error();
    if ((await stat(path)).isDirectory()) path = resolve(path, "index.html");
    const content = await readFile(path);
    res.writeHead(200, {
      "Content-Type":
        {
          ".html": "text/html; charset=utf-8",
          ".js": "text/javascript",
          ".css": "text/css",
          ".json": "application/json",
          ".webmanifest": "application/manifest+json",
          ".svg": "image/svg+xml",
          ".ttf": "font/ttf",
          ".png": "image/png",
        }[extname(path)] ?? "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});
server.listen(8831, "127.0.0.1", () =>
  console.log("ScopeMint at http://127.0.0.1:8831" + base + "/"),
);
process.on("SIGTERM", () => server.close(() => process.exit(0)));
