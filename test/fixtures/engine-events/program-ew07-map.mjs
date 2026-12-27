import { buildProgramV1, buildEventsModuleSource, chargeMainEntry } from "./native-program-v1.mjs";
import { assertProgramV1NativeShape } from "./native-program-v1.mjs";

const DOC = "// ew07 map probe\n";

function emptyMethods(extraMethods) {
  const lines = [];
  for (let i = 0; i < extraMethods; i++) {
    lines.push(`function paidMethod${i}() {}`);
  }
  return lines;
}

function nativeCode(extraMethods) {
  const preamble = emptyMethods(extraMethods);
  return [
    ...preamble,
    "function paidElement(ctx, x) { ctx.charge(); return paidHandler(x); }",
    "function paidHandler(x) { return x + 1; }",
    buildEventsModuleSource([
      {
        entry: "MapProbe",
        deviceId: "map",
        initBody: [
          "ctx.charge();",
          "const data = [];",
          "for (let i = 0; i < 49999; i++) { ctx.charge(); data[i] = i; }",
          "ctx.self.data = data;",
        ],
        mainBody: [
          ...chargeMainEntry(),
          "const mapped = ctx.self.data.map((x) => { ctx.charge(); return paidElement(ctx, x); });",
          "ctx.self.last = mapped[mapped.length - 1];",
          "ctx.self.len = mapped.length;",
          ...Array.from({ length: extraMethods }, (_, i) => `ctx.charge(); paidMethod${i}();`),
        ],
      },
    ]),
  ].join("\n");
}

export const nativeCodesEw07 = [0, 1, 2].map((n) => nativeCode(n));

export function buildEw07MapProgram(extraMethods) {
  const code = nativeCode(extraMethods);
  assertProgramV1NativeShape(code, "ew07");
  return buildProgramV1({
    code,
    documentText: DOC + `MapProbe methods ${extraMethods}`,
    documentFrom: 0,
    entries: [{
      entry: "MapProbe",
      deviceId: "map",
      sectionId: "s",
      publicFields: ["last", "len"],
      networks: [],
      peers: [],
    }],
  });
}