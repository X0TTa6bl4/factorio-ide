import {
  buildProgramV1,
  buildEventsModuleSource,
  loopWithCharges,
  assertProgramV1NativeShape,
} from "./native-program-v1.mjs";

function ctorLoopCode(iterations) {
  const code = buildEventsModuleSource([
    {
      entry: "CtorLoop",
      deviceId: "ctor",
      initBody: [
        "ctx.charge();",
        ...loopWithCharges({ limitVar: String(iterations) }),
      ],
      mainBody: ["ctx.charge();"],
    },
  ]);
  assertProgramV1NativeShape(code, "ew08-ctor");
  return code;
}

export function buildEw08ConstructorLoopProgram(iterations) {
  const code = ctorLoopCode(iterations);
  return buildProgramV1({
    code,
    documentText: `// ew08 constructor loop ${iterations}`,
    documentFrom: 0,
    entries: [{
      entry: "CtorLoop",
      deviceId: "ctor",
      sectionId: "s",
      publicFields: [],
      networks: [],
      peers: [],
    }],
  });
}

export function buildEw08DualInstanceProgram(iterations) {
  const loop = (device) => loopWithCharges({ limitVar: String(iterations), body: "paidLoop" + device });
  const code = buildEventsModuleSource([
    {
      entry: "DualA",
      deviceId: "dual-a",
      initBody: ["ctx.charge();", ...loop("A")],
      mainBody: ["ctx.charge();", ...loop("A")],
    },
    {
      entry: "DualB",
      deviceId: "dual-b",
      initBody: ["ctx.charge();", ...loop("B")],
      mainBody: ["ctx.charge();", ...loop("B")],
    },
  ]);
  assertProgramV1NativeShape(code, "ew08-dual");
  return buildProgramV1({
    code,
    documentText: "// ew08 dual instance",
    documentFrom: 0,
    entries: [
      { entry: "DualA", deviceId: "dual-a", sectionId: "s", publicFields: [], networks: [], peers: [] },
      { entry: "DualB", deviceId: "dual-b", sectionId: "s", publicFields: [], networks: [], peers: [] },
    ],
  });
}