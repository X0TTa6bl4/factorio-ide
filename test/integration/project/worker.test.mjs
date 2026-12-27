import assert from "node:assert/strict";
import test from "node:test";
import { runBrowser } from "../../fixtures/workers/browser.mjs";
import {
  assertPw00Observation,
  PT01_TEXT_SEQUENCE,
} from "../../fixtures/project/pw00-expectations.mjs";
import { verifyPublicSignatures } from "../../fixtures/project/pw00-signatures.mjs";

const modes = ["atomic", "cooperative"];

const catalogBase = [
  "/data/signal-catalog/2.1.24/base.json",
  "/data/signal-catalog/2.1.24/base-qualities.json",
];

const catalogSpaceAge = [
  "/data/signal-catalog/2.1.24/space-age.json",
  "/data/signal-catalog/2.1.24/space-age-qualities.json",
];

const projectExtras = [
  "/src/project/index.js",
  "/src/project/document.js",
  "/src/project/tree.js",
  "/src/catalog/index.js",
  "/src/catalog/profile.js",
  "/src/catalog/channels.js",
];

const files = (...names) => names.map((name) => "/test/fixtures/project/" + name + ".mjs");
const commonExtras = [
  ...catalogBase, ...projectExtras,
  ...files("pw-harness", "pw-bootstrap-tools", "pw-delivery", "pw-product-expectations",
    "pw-w7", "pw-w-background-runner", "pw-w-background", "pw-catalog-open",
    "pw-catalog-meta", "pw-catalog-observe", "pw00-pt01"),
];
const pw00Extras = [
  ...commonExtras,
  ...files("pw00-page", "pw00-test-role", "pw00-mirror-worker",
    "pw00-background-worker", "pw00-catalog", "pw00-negative"),
];
const productExtras = [
  ...commonExtras, ...catalogSpaceAge, "/src/application/project-worker.js",
  ...files("pw-project-entry-shell", "pw-product-mirror-worker", "pw-route", "pw-async-wait",
    "pw-scenarios", "pw-scenarios-c2", "pw-scenarios-c3", "pw-scenarios-shared",
    "pw-mirror-harness", "pw-tree-browser", "pw-catalog-profiles", "pw-pt12-delivery",
    "pw-bootstrap-live"),
];

test("PW-00", async (t) => {
  await verifyPublicSignatures(t);
  assert.deepEqual(PT01_TEXT_SEQUENCE.at(-1), "AB");
  t.diagnostic("PT-01: независимое ожидание AB после семи правок");

  const variants = modes.map((mode) => ({
    mode,
    profile: "production",
    prefix: "/factorio-ide",
    extras: pw00Extras,
    name: mode,
  }));

  await runBrowser(t, variants, async (page, variant) => {
    const actual = await page.evaluate(async ({ mode, prefix }) => {
      const { runPw00 } = await import("../project/pw00-page.mjs");
      return runPw00({ mode, prefix });
    }, { mode: variant.mode, prefix: variant.prefix });
    assertPw00Observation(actual, variant.mode);
    return actual;
  });
});


// Отдельный контекст для каждой пробы. runBrowser собирает ошибки всех
// вариантов, включая недоступный до 0200 рабочий вход.
function cases(t, name, variants = ["main"]) {
  const runs = variants.flatMap((variant) => modes.map((mode) => ({
    mode, profile: "production", prefix: "/factorio-ide", extras: productExtras, name: variant,
  })));
  return runBrowser(t, runs, async (page, variant) => {
    const actual = await page.evaluate(async ({ mode, prefix, name, variant }) => {
      const { run } = await import("../project/pw-scenarios.mjs");
      return run(mode, prefix, name, variant);
    }, { mode: variant.mode, prefix: variant.prefix, name, variant: variant.name });
    assert.equal(actual.mode, variant.mode);
    assert.ok(actual.evidence);
    return actual;
  });
}

test("PW-01", (t) => cases(t, "PW-01", ["create", "space-age"]));
test("PW-02", (t) => cases(t, "PW-02", ["candidate", "missing", "profile"]));
test("PW-03", (t) => cases(t, "PW-03"));
test("PW-04", (t) => cases(t, "PW-04"));
test("PW-05", (t) => cases(t, "PW-05"));
test("PW-06", (t) => cases(t, "PW-06", ["PT-06", "same-header", "new-request"]));
test("PW-07", (t) => cases(t, "PW-07", ["client", "raw"]));
test("PW-08", (t) => cases(t, "PW-08"));
test("PW-09", (t) => cases(t, "PW-09", [9, 10, 11, 12]));
test("PW-10", (t) => cases(t, "PW-10"));
test("PW-11", (t) => cases(t, "PW-11", ["stale", "lost-reply", "Editor", "Analysis"]));
test("PW-12", (t) => cases(t, "PW-12"));
test("PW-13", (t) => cases(t, "PW-13", ["fault", "intact"]));
