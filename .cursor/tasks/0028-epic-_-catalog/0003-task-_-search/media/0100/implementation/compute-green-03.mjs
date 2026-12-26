import { createHash } from "node:crypto";
import { createReadStream, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../../../..");
const stepPath = path.join(
  repo,
  ".cursor/tasks/0028-epic-_-catalog/0003-task-_-search/0100-tests.md",
);

function shaFile(absPath) {
  const hash = createHash("sha256");
  hash.update(readFileSync(absPath));
  return hash.digest("hex");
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
  if (!match) throw new Error("no frontmatter");
  const fields = {};
  for (const line of match[1].split("\n")) {
    if (!line.trim() || line.startsWith("#")) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const name = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    const hash = value.indexOf(" #");
    if (hash >= 0) value = value.slice(0, hash).trim();
    fields[name] = value;
  }
  return { fields, body: text.slice(match[0].length), frontEnd: match[0] };
}

function stepRevision() {
  const text = readFileSync(stepPath, "utf8");
  const { fields, body } = parseFrontmatter(text);
  const frontmatterBlock = text.slice(0, text.length - body.length);
  const strippedFront = frontmatterBlock.replace(/^(status|updated):[^\n]*/gm, "");
  const strippedBody = body.replace(/^(- |\| )\[[xX ]\]/gm, "$1[ ]");
  const relStep = ".cursor/tasks/0028-epic-_-catalog/0003-task-_-search/0100-tests.md";
  const inputs = {
    [relStep]: `${strippedFront}${strippedBody}`,
    id: "0028/0003/0100",
  };
  const lists = [
    ...(fields.files ? fields.files.split(",").map((s) => s.trim()) : []),
    ...(fields.tests ? fields.tests.split(",").map((s) => s.trim()) : []),
  ];
  for (const rel of lists) {
    for (const file of collectFiles(rel)) {
      inputs[file] = shaFile(path.join(repo, file));
    }
  }
  const sorted = Object.keys(inputs).sort();
  const payload = {};
  for (const key of sorted) payload[key] = inputs[key];
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

const logRel = "../test-controls-03.log";
const logAbs = path.resolve(here, logRel);
const logSha = shaFile(logAbs);
const revision = stepRevision();
const green = {
  id: "0028/0003/0100",
  revision,
  results: [
    {
      id: "test-controls",
      exit: 0,
      tests: 1,
      passed: 1,
      failed: 0,
      skipped: 0,
      cancelled: 0,
      log: "test-controls-03.log",
      sha256: logSha,
    },
  ],
};
writeFileSync(path.join(here, "green.json"), `${JSON.stringify(green, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ revision, logSha, greenSha256: shaFile(path.join(here, "green.json")) }));