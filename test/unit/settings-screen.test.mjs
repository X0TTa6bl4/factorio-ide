import assert from "node:assert/strict";
import test from "node:test";
import { parseSettingsHash, settingsHash } from "../../pages/settings-screen.js";

test("parseSettingsHash и settingsHash согласованы", () => {
  assert.deepEqual(parseSettingsHash("#settings"), { open: true, section: "editor" });
  assert.deepEqual(parseSettingsHash("#settings/cloud"), { open: true, section: "cloud" });
  assert.deepEqual(parseSettingsHash(""), { open: false, section: "editor" });
  assert.equal(settingsHash("editor"), "#settings");
  assert.equal(settingsHash("cloud"), "#settings/cloud");
});