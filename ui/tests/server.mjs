import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const uiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = path.resolve(uiRoot, "..");
const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".json": "application/json",
  ".md": "text/plain",
};

const srcRoot = path.join(workspaceRoot, "src");

const routeTable = [
  { prefix: "/factorio-ide/ui/", base: uiRoot },
  { prefix: "/ui/", base: uiRoot },
  { prefix: "/factorio-ide/src/", base: srcRoot },
  { prefix: "/src/", base: srcRoot },
  { prefix: "/factorio-ide/pages/", base: path.join(workspaceRoot, "pages") },
  { prefix: "/pages/", base: path.join(workspaceRoot, "pages") },
];

export function startServer({ host = "127.0.0.1", port = 0 } = {}) {
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const route = routeTable.find((entry) => url.pathname.startsWith(entry.prefix));
    if (!route) { response.writeHead(404).end("Not found"); return; }
    let relative;
    try { relative = decodeURIComponent(url.pathname.slice(route.prefix.length)); }
    catch { response.writeHead(400).end("Invalid URL"); return; }
    if (!relative || relative.endsWith("/")) relative += "index.html";
    const file = path.resolve(route.base, relative);
    if (!file.startsWith(route.base + path.sep)) { response.writeHead(403).end("Forbidden"); return; }
    try {
      const content = await readFile(file);
      response.writeHead(200, { "Content-Type": `${types[path.extname(file)] ?? "application/octet-stream"}; charset=utf-8`, "Cache-Control": "no-store" });
      response.end(content);
    } catch { response.writeHead(404).end("Not found"); }
  });
  return new Promise(resolve => {
    server.listen(port, host, () => resolve(server));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await startServer({ host: "0.0.0.0", port: Number(process.env.PORT ?? 4173) });
  console.log(`UI: http://localhost:${server.address().port}/factorio-ide/ui/`);
}
