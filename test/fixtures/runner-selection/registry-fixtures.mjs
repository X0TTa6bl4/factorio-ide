/** Временные реестры для RUN-01/RUN-02 без затрагивания discovery проекта. */

export const U = "test/fixtures/runner-selection/unit-u.test.mjs";
export const M = "test/fixtures/runner-selection/module-m.test.mjs";
export const C = "test/fixtures/runner-selection/contract-c.test.mjs";
export const S = "test/fixtures/runner-selection/smoke-s.test.mjs";
export const P = "test/fixtures/runner-selection/profile-p.test.mjs";

export const PRODUCER = "test/fixtures/runner-selection/producer.test.mjs";
export const PRODUCER_CONTRACT = "test/fixtures/runner-selection/producer-contract.test.mjs";
export const CONSUMER_A = "test/fixtures/runner-selection/consumer-a.test.mjs";
export const CONSUMER_B = "test/fixtures/runner-selection/consumer-b.test.mjs";
export const STRANGER = "test/fixtures/runner-selection/stranger.test.mjs";

export const PRODUCER_SRC = "test/fixtures/runner-selection/producer.mjs";
export const SHARED_DEP = "test/fixtures/runner-selection/shared.mjs";
export const ABSENT_CHANGED = "test/fixtures/runner-selection/absent.js";

export const UNREGISTERED_TEST = "test/fixtures/runner-selection/unregistered.test.mjs";

export function registryFiveEntries() {
  return [
    { path: U, level: "unit", areas: ["runner-alpha"], executionProfile: "default" },
    { path: M, level: "module", areas: ["runner-alpha"], executionProfile: "default" },
    { path: C, level: "contract", areas: ["runner-alpha"], executionProfile: "browser" },
    { path: S, level: "performance", areas: ["runner-alpha"], executionProfile: "performance-smoke" },
    { path: P, level: "integration", areas: ["runner-alpha"], executionProfile: "isolated" },
  ];
}

export function registryWithSecondArea() {
  return [
    ...registryFiveEntries(),
    {
      path: "test/fixtures/runner-selection/area-beta.test.mjs",
      level: "module",
      areas: ["runner-beta"],
      executionProfile: "default",
    },
  ];
}

export function changedDependencyMap() {
  return {
    [PRODUCER_SRC]: {
      producer: PRODUCER,
      contracts: [PRODUCER_CONTRACT],
      consumers: [CONSUMER_A, CONSUMER_B],
    },
    [SHARED_DEP]: {
      producer: PRODUCER,
      contracts: [PRODUCER_CONTRACT],
      consumers: [CONSUMER_A, CONSUMER_B],
    },
  };
}

export function changedRegistryEntries() {
  return [
    { path: PRODUCER, level: "module", areas: ["runner-deps"], executionProfile: "default" },
    { path: PRODUCER_CONTRACT, level: "contract", areas: ["runner-deps"], executionProfile: "default" },
    { path: CONSUMER_A, level: "module", areas: ["runner-deps"], executionProfile: "default" },
    { path: CONSUMER_B, level: "module", areas: ["runner-deps"], executionProfile: "default" },
    { path: STRANGER, level: "unit", areas: ["runner-deps"], executionProfile: "default" },
  ];
}

/** Лексикографический порядок путей — эталон детерминированного полного набора. */
export function sortedPaths(paths) {
  return [...paths].sort((a, b) => a.localeCompare(b, "en"));
}