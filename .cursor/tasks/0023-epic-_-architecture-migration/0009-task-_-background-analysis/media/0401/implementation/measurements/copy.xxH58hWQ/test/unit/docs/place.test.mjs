/** Место руководства: запись места и сброс при перезагрузке. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  docsPlaceDecision,
  docsPlaceKey,
  navigationKind,
  parseDocsPlace,
  serializeDocsPlace,
} from "../../../pages/docs/place.js";

const known = new Set(["start", "decider", "decider-fixed"]);

test("ключ места общий для редактора и руководства одного размещения", () => {
  assert.equal(docsPlaceKey("/"), "f-logic.docs-place.v1:/");
  assert.equal(docsPlaceKey("/index.html"), docsPlaceKey("/pages/docs/index.html"));
  assert.equal(docsPlaceKey("/pages/configure/"), docsPlaceKey("/pages/docs/"));
  assert.equal(docsPlaceKey("/factorio-ide/"), "f-logic.docs-place.v1:/factorio-ide");
  assert.equal(docsPlaceKey("/factorio-ide/pages/docs/index.html"), docsPlaceKey("/factorio-ide/"));
  assert.notEqual(docsPlaceKey("/"), docsPlaceKey("/factorio-ide/"));
});

test("запись места читается только в известной форме", () => {
  const raw = serializeDocsPlace({ target: "decider-fixed", scroll: 420.2, nav: 12.8 });
  assert.deepEqual(parseDocsPlace(raw), { target: "decider-fixed", scroll: 420, nav: 13 });
  assert.equal(parseDocsPlace(""), null);
  assert.equal(parseDocsPlace("{"), null);
  assert.equal(parseDocsPlace(JSON.stringify({ version: 2, target: "start", scroll: 0 })), null);
  assert.equal(parseDocsPlace(JSON.stringify({ version: 1, target: "../x", scroll: 0 })), null);
  assert.equal(parseDocsPlace(JSON.stringify({ version: 1, target: "start", scroll: -1 })), null);
  assert.deepEqual(parseDocsPlace(JSON.stringify({ version: 1, target: "start", scroll: 0 })), {
    target: "start",
    scroll: 0,
    nav: 0,
  });
});

test("перезагрузка стирает место, переход без якоря его возвращает", () => {
  const place = { target: "decider-fixed", scroll: 800, nav: 0 };
  const knownTarget = (target) => known.has(target);
  assert.deepEqual(docsPlaceDecision({ navigation: "reload", hash: "#decider-fixed", place, knownTarget }), { type: "clear" });
  assert.deepEqual(docsPlaceDecision({ navigation: "reload", hash: "", place, knownTarget }), { type: "clear" });
  assert.deepEqual(docsPlaceDecision({ navigation: "navigate", hash: "#start", place, knownTarget }), { type: "address" });
  assert.deepEqual(docsPlaceDecision({ navigation: "navigate", hash: "", place, knownTarget }), { type: "restore", place });
  assert.deepEqual(docsPlaceDecision({
    navigation: "navigate",
    hash: "",
    place: { target: "missing", scroll: 10, nav: 0 },
    knownTarget,
  }), { type: "fresh" });
  assert.deepEqual(docsPlaceDecision({ navigation: "navigate", hash: "", place: null, knownTarget }), { type: "fresh" });
  assert.equal(navigationKind({ getEntriesByType: () => [{ type: "reload" }] }), "reload");
  assert.equal(navigationKind({ getEntriesByType: () => [] }), "");
  assert.equal(navigationKind(null), "");
});
