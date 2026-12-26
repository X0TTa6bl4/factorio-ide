import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../../../../../");
const stepPath = path.join(
  repo,
  ".cursor/tasks/0028-epic-_-catalog/0003-task-_-search/0200-search.md",
);

function shaFile(absPath) {
  return createHash("sha256").update(readFileSync(absPath)).digest("hex");
}

function collectFiles(rel) {
  const abs = path.join(repo, rel);
  const st = statSync(abs);
  if (st.isFile()) return [rel];
  const out = [];
  for (const entry of readdirSync(abs, { withFileTypes: true })) {
    if (entry.name === "__pycache__" || entry.name.endsWith(".pyc")) continue;
    const child = path.join(rel, entry.name);
    const childAbs = path.join(repo, child);
    if (entry.isDirectory()) out.push(...collectFiles(child));
    else if (statSync(childAbs).isFile()) out.push(child);
  }
  return out;
}

function parseFrontmatter(text) {
  const match = text.match(/^---\r?\n(.*?)\r?\n---\r?\n/s);
  const fields = {};
  for (const line of match[1].split("\n")) {
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    fields[line.slice(0, idx).trim()] = line.slice(idx + 1).trim().split(" #")[0].trim();
  }
  return { fields, body: text.slice(match[0].length), fm: text.slice(0, match[0].length) };
}

const text = readFileSync(stepPath, "utf8");
const { fields, body, fm } = parseFrontmatter(text);
const strippedFm = fm.replace(/^(status|updated):[^\n]*/gm, "");
const strippedBody = body.replace(/^(- |\| )\[[xX ]\]/gm, "$1[ ]");
const relStep = ".cursor/tasks/0028-epic-_-catalog/0003-task-_-search/0200-search.md";
const inputs = { [relStep]: `${strippedFm}${strippedBody}`, id: "0028/0003/0200" };
const lists = (fields.files || "").split(",").map((s) => s.trim());
for (const rel of lists) {
  for (const file of collectFiles(rel)) {
    inputs[file] = shaFile(path.join(repo, file));
  }
}
const jsRev = createHash("sha256")
  .update(JSON.stringify(Object.fromEntries(Object.keys(inputs).sort().map((k) => [k, inputs[k]]))))
  .digest("hex");

const pyRev = execSync(
  "python3 -B -c \"import sys; sys.path.insert(0, '.cursor/scripts'); from lib.tasks import load; from lib.context import revision; print(revision(load('0028/0003/0200')))\"",
  { cwd: repo, encoding: "utf8" },
).trim();

console.log("js", jsRev);
console.log("py", pyRev);
if (jsRev !== pyRev) {
  const pyDump = JSON.parse(
    execSync(
      `python3 -B "${path.join(repo, ".cursor/tasks/0028-epic-_-catalog/0003-task-_-search/media/0200/implementation/dump-py-inputs.py")}"`,
      { cwd: repo, encoding: "utf8" },
    ),
  );
  for (const key of new Set([...Object.keys(inputs), ...Object.keys(pyDump)]).keys()) {
    if (key === "id") continue;
    if (inputs[key] !== pyDump[key]) {
      console.log("diff", key, inputs[key]?.slice?.(0, 16), pyDump[key]?.slice?.(0, 16));
    }
  }
}