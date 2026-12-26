import { openProfile } from "../../../../../src/catalog/profile.js";
import { channels } from "../../../../../src/catalog/channels.js";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../../");
const opened = await openProfile("base", (rel) =>
  import(new URL(rel, repoRoot + "/").href),
);
if (!opened.ok) throw new Error(`openProfile failed: ${opened.error?.code}`);
const api = channels(opened.value);
const extra = api.validateSignal({
  type: "item",
  name: "iron-plate",
  quality: "normal",
  extra: true,
});
const withExpect = api.validateSignal({
  type: "item",
  name: "iron-plate",
  quality: "normal",
  expect: "ok",
});
console.log(JSON.stringify({ extra, withExpect }, null, 2));