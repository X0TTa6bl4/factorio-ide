import { cases } from "./trusted-variant-publication.mjs";
import { EXECUTION_PROFILE } from "./event-runtime-contract.mjs";
import { EW14_PROFILE } from "./program-ew14-custom-budget.mjs";

export function variantsFor(testId, modes, prefix) {
  const variants = [];
  const budget = ["EW-05", "EW-06", "EW-07", "EW-08"].includes(testId);
  for (const mode of modes) {
    for (const kind of cases[testId]) {
      for (const observed of budget ? [true, false] : [true]) {
        variants.push({ test: testId, testId, mode, kind, prefix, observed, profile: "production",
          executionProfile: testId === "EW-14" ? EW14_PROFILE : EXECUTION_PROFILE });
      }
    }
  }
  return variants;
}
