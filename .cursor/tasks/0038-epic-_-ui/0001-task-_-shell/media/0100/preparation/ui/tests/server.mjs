import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const uiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcUiRoot = path.resolve(uiRoot, "..", "src", "ui");

const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".json": "application/json",
  ".md": "text/plain",
};

const routeTable = [
  { prefix: "/factorio-ide/ui/", base: uiRoot },
  { prefix: "/ui/", base: uiRoot },
  { prefix: "/factorio-ide/src/ui/", base: srcUiRoot },
  { prefix: "/src/ui/", base: srcUiRoot },
];

function resolveUnderBase(base, relative) {
  const file = path.resolve(base, relative);
  if (!file.startsWith(base + path.sep) && file !== base) return null;
  return file;
}

export function startServer({ host = "127.0.0.1", port = 0 } = {}) {
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const route = routeTable.find((entry) => url.pathname.startsWith(entry.prefix));
    if (!route) {
      response.writeHead(404).end("Not found");
      return;
    }
    let relative;
    try {
      relative = decodeURIComponent(url.pathname.slice(route.prefix.length));
    } catch {
      response.writeHead(400).end("Invalid URL");
      return;
    }
    if (!relative || relative.endsWith("/")) relative += "index.html";
    if (route.base === uiRoot) {
      const topSegment = relative.split("/").filter(Boolean)[0];
      if (topSegment === "tests") {
        response.writeHead(403).end("Forbidden");
        return;
      }
    }
    const file = resolveUnderBase(route.base, relative);
    if (!file) {
      response.writeHead(403).end("Forbidden");
      return;
    }
    try {
      const content = await readFile(file);
      response.writeHead(200, {
        "Content-Type": `${types[path.extname(file)] ?? "application/octet-stream"}; charset=utf-8`,
        "Cache-Control": "no-store",
      });
      response.end(content);
    } catch {
      response.writeHead(404).end("Not found");
    }
  });
  return new Promise((resolve) => {
    server.listen(port, host, () => resolve(server));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await startServer({ host: "0.0.0.0", port: Number(process.env.PORT ?? 4173) });
  console.log(`UI: http://localhost:${server.address().port}/factorio-ide/ui/`);
}