import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../..");
const paths = JSON.parse(
  readFileSync(path.join(repo, "data/signal-catalog/2.1.24/space-age-paths.json"), "utf8"),
);
const keys = new Set();
let dup = 0;
for (const entry of Object.values(paths.paths)) {
  if (entry.channel !== true) continue;
  const key = `${entry.gameType}/${entry.gameName}`;
  if (keys.has(key)) dup += 1;
  keys.add(key);
}
console.log("channel true rows", [...Object.values(paths.paths)].filter((e) => e.channel === true).length);
console.log("unique keys", keys.size);
console.log("has quality/normal", keys.has("quality/normal"));
console.log("dup collisions", dup);