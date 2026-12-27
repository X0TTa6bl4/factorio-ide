import {
  buildProgramV1,
  buildEventsModuleSource,
  chargeMainEntry,
  assertProgramV1NativeShape,
} from "./native-program-v1.mjs";

export const EW03_DOCUMENT_TEXT = [
  "// discard-probe section s, revision 7",
  "DiscardProbe {",
  "  constructor() {",
  "    this.nested = { count: 0 };",
  "    this.old = 4;",
  "  }",
  "  main() {",
  "    if (this.tick === 0) {",
  "      this.nested.count = this.nested.count + 1;",
  "      this.old = undefined;",
  "    } else {",
  "      this.nested.count = this.nested.count + 1;",
  "    }",
  "  }",
  "}",
].join("\n");

export const EW03_ORIGINAL_FROM = EW03_DOCUMENT_TEXT.indexOf("DiscardProbe {");
export const EW03_ORIGINAL_TO = EW03_DOCUMENT_TEXT.length;

export const EW03_NATIVE_CODE = buildEventsModuleSource([
  {
    entry: "DiscardProbe",
    deviceId: "probe",
    initBody: [
      "ctx.charge();",
      "ctx.self.nested = { count: 0 };",
      "ctx.self.old = 4;",
    ],
    mainBody: [
      ...chargeMainEntry(),
      "const self = ctx.self;",
      "if (self.tick === 0) {",
      "  self.nested.count = self.nested.count + 1;",
      "  self.old = undefined;",
      "} else {",
      "  self.nested.count = self.nested.count + 1;",
      "}",
    ],
  },
]);

assertProgramV1NativeShape(EW03_NATIVE_CODE, "ew03");

export function buildEw03Program() {
  return buildProgramV1({
    code: EW03_NATIVE_CODE,
    documentText: EW03_DOCUMENT_TEXT,
    documentFrom: EW03_ORIGINAL_FROM,
    documentTo: EW03_ORIGINAL_TO,
    entries: [{
      entry: "DiscardProbe",
      deviceId: "probe",
      sectionId: "s",
      publicFields: ["nested", "old"],
      networks: [],
      peers: [],
    }],
  });
}