import { buildProgramV1, buildEventsModuleSource, chargeMainEntry, loopWithCharges } from "./native-program-v1.mjs";
import { assertProgramV1NativeShape } from "./native-program-v1.mjs";

const DOC = "// ew05 empty main loop\n";

function nativeCode(iterations) {
  return buildEventsModuleSource([
    {
      entry: "LoopProbe",
      deviceId: "loop",
      initBody: ["ctx.charge();"],
      mainBody: [
        ...chargeMainEntry(),
        `const limit = ${iterations};`,
        ...loopWithCharges({ limitVar: "limit" }),
      ],
    },
  ]);
}

export const nativeCodesEw05 = [99_998, 99_999, 100_000].map((n) => nativeCode(n));

export function buildEw05LoopProgram(iterations) {
  const code = nativeCode(iterations);
  assertProgramV1NativeShape(code, "ew05");
  return buildProgramV1({
    code,
    documentText: DOC + `LoopProbe main loop ${iterations}`,
    documentFrom: 0,
    entries: [{
      entry: "LoopProbe",
      deviceId: "loop",
      sectionId: "s",
      publicFields: [],
      networks: [],
      peers: [],
    }],
  });
}