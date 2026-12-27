import {
  buildProgramV1,
  buildEventsModuleSource,
  chargeMainEntry,
  loopWithCharges,
} from "./native-program-v1.mjs";
import { assertProgramV1NativeShape } from "./native-program-v1.mjs";

const DOC = "// ew06 single method loop\n";

function nativeCode(iterations) {
  return [
    `function spinOnce(ctx, limit) {`,
    "  ctx.charge();",
    ...loopWithCharges({ limitVar: "limit" }),
    "}",
    buildEventsModuleSource([
      {
        entry: "MethodLoop",
        deviceId: "method",
        initBody: ["ctx.charge();"],
        mainBody: [
          ...chargeMainEntry(),
          `spinOnce(ctx, ${iterations});`,
        ],
      },
    ]),
  ].join("\n");
}

export const nativeCodesEw06 = [99_997, 99_998, 99_999].map((n) => nativeCode(n));

export function buildEw06MethodLoopProgram(iterations) {
  const code = nativeCode(iterations);
  assertProgramV1NativeShape(code, "ew06");
  return buildProgramV1({
    code,
    documentText: DOC + `MethodLoop spin ${iterations}`,
    documentFrom: 0,
    entries: [{
      entry: "MethodLoop",
      deviceId: "method",
      sectionId: "s",
      publicFields: [],
      networks: [],
      peers: [],
    }],
  });
}