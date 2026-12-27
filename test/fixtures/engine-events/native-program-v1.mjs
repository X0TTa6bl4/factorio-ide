/** Сборка нативных модулей Program v1 (export const events, ctx.charge). Не исполнять в тестах. */

import { MODULE_SECTION_ID } from "./station.mjs";

export const PROGRAM_V1_MARKERS = Object.freeze({
  eventsExport: "export const events",
  charge: "ctx.charge()",
});

export function buildEventsModuleSource(eventRows, preambleLines = []) {
  const lines = [...preambleLines];
  // Именованные тела позволяют считать фактические входы функциями V8.
  for (const row of eventRows) {
    for (const phase of ["init", "main"]) {
      if (!row[phase + "Body"]) continue;
      lines.push(`function ${phase}_${row.deviceId.replaceAll("-", "_")}(ctx) {`);
      for (const line of row[phase + "Body"]) lines.push("  " + line);
      lines.push("}");
    }
  }
  lines.push("export const events = [");
  for (const row of eventRows) {
    lines.push("  {");
    lines.push(`    entry: ${JSON.stringify(row.entry)},`);
    lines.push(`    deviceId: ${JSON.stringify(row.deviceId)},`);
    for (const phase of ["init", "main"]) {
      if (row[phase + "Body"]) lines.push(`    ${phase}: ${phase}_${row.deviceId.replaceAll("-", "_")},`);
    }
    lines.push("  },");
  }
  lines.push("];");
  return lines.join("\n");
}

// Метка исполнимого блока после списания. Нет вызова пользовательского метода,
// записи в поля экземпляра или доступа к наблюдателю из программы.
export function loopWithCharges({ limitVar, index = "i", body = "paidLoop" }) {
  return [
    `for (let ${index} = 0; ${index} < ${limitVar}; ${index}++) {`,
    "  ctx.charge();",
    `  if (${index} >= 0) { /* ${body} */ continue; }`,
    "}",
  ];
}

export function chargeMainEntry() {
  return ["ctx.charge();"];
}

export function buildProgramV1({
  code,
  documentText,
  documentFrom,
  documentTo,
  entries,
}) {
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
          from: documentFrom,
          to: documentTo ?? documentText.length,
        },
      }],
    }],
    entries,
  };
}

export function assertProgramV1NativeShape(code, label = "модуль") {
  if (!code.includes(PROGRAM_V1_MARKERS.eventsExport)) {
    throw new Error(`${label}: нет ${PROGRAM_V1_MARKERS.eventsExport}`);
  }
  if (!code.includes(PROGRAM_V1_MARKERS.charge)) {
    throw new Error(`${label}: нет ${PROGRAM_V1_MARKERS.charge}`);
  }
  if (/\bSender\s*\{/.test(code) || /\bReceiver\s*\{/.test(code)) {
    throw new Error(`${label}: обнаружен необработанный блок документа`);
  }
}