/** Независимый перечень обычных тестов после очистки этапа 9. Не читает реестр раннера. */

export const EXPECTED_UNIT_TESTS = [
  "test/unit/architecture.test.mjs",
  "test/unit/coverage-sample.test.mjs",
  "test/unit/editor/editor-line-viewport.test.mjs",
  "test/unit/editor/visible-viewport.test.mjs",
  "test/unit/runner-execution.test.mjs",
  "test/unit/runner-selection.test.mjs",
  "test/unit/server.test.mjs",
  "test/unit/signal-catalog/chooser-review.test.mjs",
  "test/unit/signal-catalog/contract.test.mjs",
  "test/unit/signal-catalog/errors.test.mjs",
  "test/unit/signal-catalog/format.test.mjs",
  "test/unit/signal-catalog/runtime-evidence.test.mjs",
  "test/unit/signal-catalog/snapshot.test.mjs",
  "test/unit/smoke.test.mjs",
  "test/unit/test-plan.test.mjs",
  "test/unit/test-select.test.mjs",
];

export const EXPECTED_MODULE_TESTS = [
  "test/module/analyzer/assistance.test.mjs",
  "test/module/catalog/channels.test.mjs",
  "test/module/catalog/profile.test.mjs",
  "test/module/engine/circuit.test.mjs",
  "test/module/engine/event-program.test.mjs",
  "test/module/engine/networks.test.mjs",
  "test/module/project/document.test.mjs",
  "test/module/project/text.test.mjs",
];

export const EXPECTED_CONTRACT_TESTS = [
  "test/contract/analyzer/configuration.test.mjs",
  "test/contract/analyzer/program.test.mjs",
  "test/contract/analyzer/topology.test.mjs",
  "test/contract/catalog/search.test.mjs",
  "test/contract/engine/arithmetic.test.mjs",
  "test/contract/engine/constant.test.mjs",
  "test/contract/engine/decider.test.mjs",
  "test/contract/engine/random-time.test.mjs",
  "test/contract/engine/selector.test.mjs",
  "test/contract/engine/simulation.test.mjs",
  "test/contract/project/tree.test.mjs",
  "test/contract/workers/protocol.test.mjs",
];

export const EXPECTED_INTEGRATION_TESTS = [
  "test/integration/engine/event-faults.test.mjs",
  "test/integration/engine/event-runtime.test.mjs",
  "test/integration/engine/event-turns.test.mjs",
  "test/integration/project/worker.test.mjs",
  "test/integration/runner-acceptance.test.mjs",
  "test/integration/runner-browser.test.mjs",
  "test/integration/runner-cli.test.mjs",
  "test/integration/workers/cancellation.test.mjs",
  "test/integration/workers/event-port.test.mjs",
  "test/integration/workers/lifecycle.test.mjs",
  "test/integration/workers/simulation.test.mjs",
];

export const EXPECTED_BROWSER_TESTS = [
  "test/browser/smoke.test.mjs",
];

export const EXPECTED_CLEANED_SUITE = [
  ...EXPECTED_UNIT_TESTS,
  ...EXPECTED_MODULE_TESTS,
  ...EXPECTED_CONTRACT_TESTS,
  ...EXPECTED_INTEGRATION_TESTS,
  ...EXPECTED_BROWSER_TESTS,
].sort((a, b) => a.localeCompare(b, "en"));
