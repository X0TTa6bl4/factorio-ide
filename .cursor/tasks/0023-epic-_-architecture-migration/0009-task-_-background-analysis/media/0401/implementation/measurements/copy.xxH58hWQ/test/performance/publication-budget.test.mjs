/** PUB-08: бюджет дельты публикации на 1000 сетях. */

import assert from "node:assert/strict";
import test from "node:test";
import { compileProjectSections, createSectionRun } from "../../src/section-compile.js";
import { createConfigurationEditor } from "../../src/config-editor.js";
import {
  publicationHistoryCaptureBudget,
  publicationPulseContributionDelta,
  publicationThousandNetworkDelta,
} from "../../src/modules/publications/application/publication-delta.mjs";
import { readPublicationMetrics, resetPublicationMetrics } from "../../src/modules/publications/application/publication-metrics.mjs";
import {
  channelQueryFromPublication,
  channelRowConstant,
  controlDoubleReadBudget,
  expectedBudgetSingleChannelStep,
  fullPublicationChannelOracle,
  launchConfigEditorScenario,
  networkKeyForName,
} from "../fixtures/publications/delta-oracle.mjs";
import {
  pub08EqualSumBaseline,
  pub08EqualSumVariant,
  pub08PulseSnapshot,
  pub08ThousandConfigText,
  pub08ThousandSnapshot,
} from "../fixtures/publications/scenarios.mjs";

const SCALE_SEED = 41;

test("PUB-08.01 — 1000 сетей: один канал, оба пути запуска, back и эталон вне измерения", { timeout: 240_000 }, async () => {
  const baseline = pub08ThousandSnapshot(1);
  const changed = pub08ThousandSnapshot(7);
  const compiled = compileProjectSections(baseline, { seed: SCALE_SEED });
  assert.equal(compiled.ok, true);

  const run = createSectionRun({ seed: SCALE_SEED });
  await run.launch(baseline);
  await run.step();
  const fullBefore = fullPublicationChannelOracle(
    run,
    run.publication,
    compiled,
    null,
    "green_1000",
  );
  assert.equal(fullBefore.total, 1);

  const relaunched = await run.launch(changed);
  assert.equal(relaunched.applied, true);
  resetPublicationMetrics(run.simulation);
  await run.step();
  const afterStep = run.publication;
  const compiledChanged = compileProjectSections(changed, { seed: SCALE_SEED });
  const fullAfter = fullPublicationChannelOracle(run, afterStep, compiledChanged, null, "green_1000");
  assert.equal(fullAfter.total, 7);
  const dirtyKey = networkKeyForName(compiled, "green_1000");
  assert.ok(dirtyKey);

  const query = channelQueryFromPublication(afterStep, "green_1000");
  const subA = run.contributors(query);
  const subB = run.contributors(query);
  assert.equal(subA.total, subB.total);

  await run.back();
  assert.equal(run.simulation.tick, 0);

  const config = await launchConfigEditorScenario(pub08ThousandConfigText(1));
  const configRow = channelRowConstant(config.publication, "green_1000");
  assert.equal(configRow.row?.constant, 1);
  const configEditor = createConfigurationEditor({ text: pub08ThousandConfigText(7) });
  await configEditor.launch();
  await configEditor.step();
  const configAfter = channelRowConstant(configEditor.publication(), "green_1000");
  assert.equal(configAfter.row?.constant, 7);

  publicationThousandNetworkDelta({
    section: {
      launchPath: "section-run",
      run,
      simulation: run.simulation,
      publication: afterStep,
      fullBefore,
      fullAfter,
      dirtyKey,
      subscribers: [subA, subB],
    },
    config: {
      launchPath: "config-editor",
      before: config,
      after: { publication: configEditor.publication(), editor: configEditor },
    },
    expected: expectedBudgetSingleChannelStep(1),
  });
});

test("PUB-08.02 — historyCaptures и лимит чтений; контроль двойного чтения нарушает бюджет", { timeout: 240_000 }, async () => {
  const snapshot = pub08ThousandSnapshot(1);
  const run = createSectionRun({ seed: 42 });
  await run.launch(snapshot);
  resetPublicationMetrics(run.simulation);
  await run.step();
  const publication = run.publication;
  const expected = expectedBudgetSingleChannelStep(1);

  const control = controlDoubleReadBudget(run, publication, "green_1000");
  assert.ok(control.publicationReads > expected.publicationReads, "контроль двойного чтения тяжелее бюджета");

  await run.back();
  assert.equal(run.simulation.tick, 0);

  publicationHistoryCaptureBudget({
    run,
    simulation: run.simulation,
    publication,
    expected,
    metrics: readPublicationMetrics(run.simulation),
    control,
  });
});

test("PUB-08.03 — +2/−2 при нуле и импульс на своём тике", async () => {
  const baseline = pub08EqualSumBaseline();
  const variant = pub08EqualSumVariant(baseline);
  const compiledBase = compileProjectSections(baseline, { seed: 7 });
  const compiledVariant = compileProjectSections(variant, { seed: 7 });
  assert.equal(compiledBase.ok, true);
  assert.equal(compiledVariant.ok, true);

  const run = createSectionRun({ seed: 7 });
  await run.launch(baseline);
  await run.step();
  const zeroOracle = fullPublicationChannelOracle(run, run.publication, compiledBase, null, "green_1");
  assert.equal(zeroOracle.total, 0);
  assert.equal(zeroOracle.contributionCount, 2);

  await run.launch(variant);
  await run.step();
  const variantOracle = fullPublicationChannelOracle(run, run.publication, compiledVariant, null, "green_1");
  assert.equal(variantOracle.total, 0);
  assert.notDeepEqual(variantOracle.contributionValues, zeroOracle.contributionValues);

  const pulseRun = createSectionRun({ seed: 1 });
  const pulseSnap = pub08PulseSnapshot();
  const pulseCompiled = compileProjectSections(pulseSnap, { seed: 1 });
  await pulseRun.launch(pulseSnap);
  const pulseQuery = channelQueryFromPublication(pulseRun.publication, "green_1");
  const tick0 = pulseRun.contributors(pulseQuery);
  assert.equal(tick0.total, 5);
  await pulseRun.step();
  const tick1 = pulseRun.contributors(pulseQuery);
  assert.equal(tick1.total, 2);

  publicationPulseContributionDelta({
    zeroOracle,
    variantOracle,
    pulse: { tick0, tick1, query: pulseQuery, compiled: pulseCompiled },
  });
});