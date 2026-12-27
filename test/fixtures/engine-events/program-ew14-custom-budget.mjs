import { buildProgramV1, buildEventsModuleSource, loopWithCharges, assertProgramV1NativeShape } from "./native-program-v1.mjs";

export const EW14_PROFILE = Object.freeze({
  constructorBudget: 2,
  stepBudget: 3,
  timeoutMs: 1000,
});

export function buildEw14BudgetProgram({ constructorLoops = 1, mainLoops = 2 } = {}) {
  const code = buildEventsModuleSource([
    {
      entry: "BudgetProbe",
      deviceId: "budget",
      initBody: [
        "ctx.charge();",
        ...loopWithCharges({ limitVar: String(constructorLoops) }),
      ],
      mainBody: [
        "ctx.charge();",
        ...loopWithCharges({ limitVar: String(mainLoops) }),
      ],
    },
  ]);
  assertProgramV1NativeShape(code, "ew14");
  return buildProgramV1({
    code,
    documentText: `// ew14 budget c=${constructorLoops} m=${mainLoops}`,
    documentFrom: 0,
    entries: [{
      entry: "BudgetProbe",
      deviceId: "budget",
      sectionId: "s",
      publicFields: [],
      networks: [],
      peers: [],
    }],
  });
}