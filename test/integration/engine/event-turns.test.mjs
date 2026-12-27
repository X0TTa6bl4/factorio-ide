import assert from "node:assert/strict";
import test from "node:test";
import { randomUnit } from "../../../src/engine/random.js";
import { runEventCase, runEw01Control } from "../../fixtures/engine-events/scenarios.mjs";
import {
  controlAllPrepared,
  rejectFalseEv01Pass,
  rejectEmptyDeliveryAtT5,
} from "../../fixtures/engine-events/turns-sensitivity.mjs";
import { EV12_VARIANTS } from "../../fixtures/engine-events/turns-programs.mjs";
import { assertPositiveOutcome, expectedRandomInputs } from "../../fixtures/engine-events/turns-expectations.mjs";

test("EV-00", async (t) => {
  rejectFalseEv01Pass();
  rejectEmptyDeliveryAtT5();
  controlAllPrepared();

  for (const route of ["direct", "worker"]) {
    for (const mode of ["atomic", "cooperative"]) {
      await runEventCase(t, { scenario: "e02", route, mode }, async (client, variant) => {
        const { e02 } = await client.runE02();
        const label = [variant.route, variant.mode].join("/");
        if (JSON.stringify(e02) !== JSON.stringify([1, 10, 20, 5])) {
          throw new Error(label + " E02 " + JSON.stringify(e02));
        }
        return e02;
      });
    }
  }

  await runEw01Control(t);
});

async function positiveCase(t, scenario, variants = ["default"]) {
  await runEventCase(t, { scenario, variants }, async (client, setup) => {
    await client.open();
    const { outcome } = await client.runCase(setup.testName, setup.variant);
    assertPositiveOutcome(setup.testName, setup.variant, outcome);
  });
}

test("EV-01", async (t) => {
  await positiveCase(t, "ev01");
});

test("EV-02", async (t) => {
  await positiveCase(t, "ev02", ["default", "abstract", "super-plus"]);
});

test("EV-03", async (t) => {
  await positiveCase(t, "ev03", ["default", "reverse", "forbidden-peer-write"]);
});

test("EV-04", async (t) => {
  await positiveCase(t, "ev04");
});

test("EV-05", async (t) => {
  await positiveCase(t, "ev05");
});

test("EV-06", async (t) => {
  await positiveCase(t, "ev06", ["default", "clear-signal"]);
});

test("EV-07", async (t) => {
  await positiveCase(t, "ev07");
});

test("EV-08", async (t) => {
  await positiveCase(t, "ev08");
});

test("EV-09", async (t) => {
  await positiveCase(t, "ev09", ["default", "nested-seq", "forbidden-address"]);
});

test("EV-10", async (t) => {
  await positiveCase(t, "ev10");
});

test("EV-11", async (t) => {
  await positiveCase(t, "ev11", ["default", "mutate-read"]);
});

test("EV-12", async (t) => {
  await positiveCase(t, "ev12", EV12_VARIANTS);
});

test("EV-13", async (t) => {
  await positiveCase(t, "ev13");
});

async function controlRandomPort(t, route) {
  const byMode = new Map();
  await runEventCase(t, {
    scenario: "ev14", route, nestedControl: route === "worker", variants: ["default", "swapped"],
  },
    async (client, { mode, variant }) => {
      const actual = await client.runRandomPortControl();
      assert.deepEqual(actual.order, variant === "default" ? ["ra", "rb"] : ["rb", "ra"]);
      assert.deepEqual(actual.randomInputs, expectedRandomInputs(actual.seed, actual.order));
      for (const deviceId of actual.order) {
        const random = (phase, tick, index) => randomUnit({ seed: actual.seed, phase, tick, deviceId, index });
        const initial = [random("constructor", 0, 0), random("constructor", 0, 1)];
        const first = [...initial, random("step", 0, 0), random("step", 0, 1)];
        const full = -2147483648 + Math.floor(random("step", 1, 2) * 4294967296);
        assert.deepEqual(actual.constructor[deviceId], initial);
        assert.deepEqual(actual.first[deviceId], first);
        assert.deepEqual(actual.second[deviceId], [...first, -2147483648, 2147483647, full]);
      }
      const evidence = { seed: actual.seed, constructor: actual.constructor, first: actual.first };
      if (variant === "default") byMode.set(mode, evidence);
      else assert.deepEqual(evidence, byMode.get(mode), "перестановка участников");
    });
}

test("EV-14", async (t) => {
  const failures = [];
  for (const exercise of [
    () => controlRandomPort(t, "direct"),
    () => controlRandomPort(t, "worker"),
    () => positiveCase(t, "ev14",
      ["default", "invalid-min-max-swap", "invalid-min-under", "invalid-max-over", "invalid-random-float-arg"]),
  ]) {
    try {
      await exercise();
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) throw new Error(failures.map(({ message }) => message).join("\n"));
});
