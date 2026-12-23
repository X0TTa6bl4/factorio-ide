/** Профиль 0004: повторные шаги не разбирают текст, границы совпадают с runtime. */

import assert from "node:assert/strict";
import test from "node:test";
import { REVISION_PROFILE, environment, measureRevision } from "./revision-profile.mjs";

test("профиль 200 и 1000 блоков не проверяет текст на повторных шагах", { timeout: 180_000 }, async () => {
  const rows = [];
  for (const size of REVISION_PROFILE.sizes) {
    const row = await measureRevision(size);
    assert.equal(row.checks.launch, 0);
    assert.equal(row.checks.firstStep, 0);
    assert.equal(row.checks.laterSteps, 0);
    assert.equal(row.equivalent, true);
    assert.equal(row.parameters.warmup, 5);
    assert.equal(row.parameters.repetitions, 17);
    rows.push(row);
  }
  console.log(JSON.stringify({ phase: "after", env: environment(), rows }));
});
