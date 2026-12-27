import { MODULE_SECTION_ID } from "./station.mjs";

export function buildSingleEntryProgram({
  entry,
  deviceId,
  code,
  documentText,
  documentMarker,
  publicFields = [],
  networks = [],
  peers = [],
}) {
  const marker = documentMarker ?? `${entry} {`;
  const docFrom = documentText.indexOf(marker);
  if (docFrom < 0) {
    throw new Error("маркер документа не найден: " + marker);
  }
  const length = code.length;
  return {
    version: 1,
    modules: [{
      sectionId: MODULE_SECTION_ID,
      code,
      map: [{
        generated: { from: 0, to: length },
        original: {
          sectionId: MODULE_SECTION_ID,
          kind: "events",
          documentRevision: 7,
          from: docFrom,
          to: documentText.length,
        },
      }],
    }],
    entries: [{
      entry,
      deviceId,
      sectionId: MODULE_SECTION_ID,
      publicFields,
      networks,
      peers,
    }],
  };
}