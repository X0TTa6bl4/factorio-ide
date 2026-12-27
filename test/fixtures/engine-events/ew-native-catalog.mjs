import { cases, programFor, joined } from "./trusted-variant-publication.mjs";
import { EVENTS_DOCUMENT_TEXT } from "./station.mjs";
import { EW01_SYNTAX_DOCUMENT_TEXT } from "./program-ew01-syntax-document.mjs";

export const EW_DOCUMENT_SNIPPETS = [EVENTS_DOCUMENT_TEXT, EW01_SYNTAX_DOCUMENT_TEXT];

export function ewNativeSyntaxMatrix() {
  const covered = new Set();
  const rows = [];
  for (const [id, kinds] of Object.entries(cases)) {
    for (const kind of kinds) {
      const code = joined(programFor(id, kind));
      if (covered.has(code)) continue;
      covered.add(code);
      rows.push({ id: id + "/" + kind, code });
    }
  }
  return rows;
}
