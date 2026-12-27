/** Фиксированный образец Program v1 для EW-01 (нативный export events). */

import {
  EW01_SYNTAX_DOCUMENT_TEXT,
  EW01_SYNTAX_ORIGINAL_FROM,
  EW01_SYNTAX_ORIGINAL_TO,
} from "./program-ew01-syntax-document.mjs";
import {
  buildProgramV1,
  buildEventsModuleSource,
  chargeMainEntry,
  assertProgramV1NativeShape,
} from "./native-program-v1.mjs";

export { EW01_SYNTAX_DOCUMENT_TEXT, EW01_SYNTAX_ORIGINAL_FROM, EW01_SYNTAX_ORIGINAL_TO };

export const EW01_SYNTAX_EXPECTED_FIELDS = Object.freeze({
  sum: 6,
  label: "ab",
  values: Object.freeze([4, 6]),
  root: 3,
});

export const EW01_SYNTAX_NATIVE_CODE = [
  "function normalizeLabel(ctx, text) {",
  "  ctx.charge();",
  "  switch (text) {",
  '    case " Ab ":',
  "      for (let i = 0; i < 4; i++) ctx.charge();",
  "      const trimmed = text.trim();",
  "      for (let i = 0; i < 2; i++) ctx.charge();",
  "      return trimmed.toLowerCase();",
  "    default:",
  '      return "";',
  "  }",
  "}",
  "function sumTriple(ctx, parts) {",
  "  ctx.charge();",
  "  let total = 0;",
  "  for (const part of parts) {",
  "    ctx.charge();",
  "    total = total + part;",
  "  }",
  "  return total;",
  "}",
  buildEventsModuleSource([
    {
      entry: "SyntaxSample",
      deviceId: "syntax",
      initBody: ["ctx.charge();"],
      mainBody: [
        ...chargeMainEntry(),
        "const self = ctx.self;",
        "const [a, b] = [3, 1];",
        "const sum = sumTriple(ctx, [a, b, 2]);",
        'let label = "";',
        "if (sum === 6) {",
        '  label = normalizeLabel(ctx, " Ab ");',
        "}",
        "const values = [3, 2, 1]",
        "  .filter((x) => { ctx.charge(); ctx.charge(); return x > 1; })",
        "  .map((x) => { ctx.charge(); ctx.charge(); return x * 2; })",
        "  .sort((x, y) => { ctx.charge(); ctx.charge(); return x - y; });",
        "ctx.charge();",
        "const pairs = Object.entries({ values });",
        "ctx.charge();",
        "const wrapped = Object.fromEntries(pairs);",
        "self.sum = sum;",
        "self.label = label;",
        "self.values = wrapped.values;",
        "self.root = Math.sqrt(9);",
      ],
    },
  ]),
].join("\n");

assertProgramV1NativeShape(EW01_SYNTAX_NATIVE_CODE, "ew01-syntax");

export function buildEw01SyntaxProgram() {
  return buildProgramV1({
    code: EW01_SYNTAX_NATIVE_CODE,
    documentText: EW01_SYNTAX_DOCUMENT_TEXT,
    documentFrom: EW01_SYNTAX_ORIGINAL_FROM,
    documentTo: EW01_SYNTAX_ORIGINAL_TO,
    entries: [{
      entry: "SyntaxSample",
      deviceId: "syntax",
      sectionId: "s",
      publicFields: ["sum", "label", "values", "root"],
      networks: [],
      peers: [],
    }],
  });
}