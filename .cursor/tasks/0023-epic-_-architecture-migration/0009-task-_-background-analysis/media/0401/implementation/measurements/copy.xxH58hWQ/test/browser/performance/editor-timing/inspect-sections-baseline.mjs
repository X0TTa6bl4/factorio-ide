/** Замер числа вызовов inspectSections на один «ввод» (синтетика 3 локальных + 1 глобальный × 30 Constant). */

import { performance } from "node:perf_hooks";
import {
  inspectSections,
  inspectSectionsCount,
  inspectSectionsWorkCount,
  resetInspectSectionsMemo,
  resetSectionBundleCache,
  sectionSourceKey,
} from "../../../../src/section-compile.js";
import { configurationCheckCount } from "../../../../src/config-check.js";

function constant(name, wire, value) {
  return `Constant(\n\tenabled: true,\n\tred_output: ${wire},\n\tsignals: [{ signal: Signal.Signals.signal_clock, constant: ${value} }]\n)`;
}

function manyConstants(prefix, count) {
  return Array.from({ length: count }, (_, index) => constant(`${prefix}_${index + 1}`, "red_1", index + 1)).join("\n\n");
}

function snapshot(activeScheme, activeId = "s1") {
  const schemes = {
    s1: activeId === "s1" ? activeScheme : manyConstants("a", 30),
    s2: activeId === "s2" ? activeScheme : manyConstants("b", 30),
    s3: activeId === "s3" ? activeScheme : manyConstants("c", 30),
    g1: activeId === "g1" ? activeScheme : manyConstants("g", 30),
  };
  return {
    active: activeId,
    scheme: activeScheme,
    tree: [
      { id: "s1", type: "section", name: "A", scheme: schemes.s1, children: [] },
      { id: "s2", type: "section", name: "B", scheme: schemes.s2, children: [] },
      { id: "s3", type: "section", name: "C", scheme: schemes.s3, children: [] },
      { id: "g1", type: "global-section", name: "Global", scheme: schemes.g1, children: [] },
    ],
  };
}

function simulateRenderPass(snap) {
  resetInspectSectionsMemo();
  const callsBefore = inspectSectionsCount();
  const workBefore = inspectSectionsWorkCount();
  const checksBefore = configurationCheckCount();
  const t0 = performance.now();
  for (let index = 0; index < 22; index += 1) {
    inspectSections(snap, {});
  }
  return {
    handlerMs: performance.now() - t0,
    inspectCalls: inspectSectionsCount() - callsBefore,
    inspectWork: inspectSectionsWorkCount() - workBefore,
    configurationChecks: configurationCheckCount() - checksBefore,
    revision: sectionSourceKey(snap),
  };
}

const base = manyConstants("a", 30);
const spaced = ` \n${base}`;
const snap = snapshot(base, "s1");
const afterSnap = snapshot(spaced, "s1");

resetSectionBundleCache();
const steady = simulateRenderPass(snap);
resetSectionBundleCache();
const afterEdit = simulateRenderPass(afterSnap);

console.log(JSON.stringify({
  fixture: "3 local + 1 global × 30 Constant",
  documentedBefore: { inspectCalls: 22, handlerMs: "104-123 (Chromium, до мемо)" },
  afterMemoAndSectionCache: steady,
  afterSpaceInsert: afterEdit,
}, null, 2));