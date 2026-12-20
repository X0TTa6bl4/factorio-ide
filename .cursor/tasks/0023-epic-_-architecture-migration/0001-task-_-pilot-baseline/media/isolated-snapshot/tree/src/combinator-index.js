/** Индексы обычных комбинаторов на один прогон. В текст схемы не записываются. */

const PREFIX = Object.freeze({
  arithmetic: "A",
  decider: "D",
  constant: "C",
  selector: "S",
});

function copyRange(range) {
  if (!range || !Number.isInteger(range.start)) return null;
  return { start: range.start, end: Number.isInteger(range.end) ? range.end : range.start };
}

function braceAnchor(statement) {
  const start = statement?.object?.range?.start;
  if (Number.isInteger(start)) return start + 1;
  const fallback = statement?.range?.start;
  return Number.isInteger(fallback) ? fallback : 0;
}

function lineRange(text, offset) {
  const source = typeof text === "string" ? text : "";
  const at = Math.max(0, Math.min(source.length, Number.isInteger(offset) ? offset : 0));
  const start = source.lastIndexOf("\n", Math.max(0, at - 1)) + 1;
  const next = source.indexOf("\n", at);
  return { start, end: next === -1 ? source.length : next };
}

function lineNumber(text, offset) {
  const source = typeof text === "string" ? text : "";
  const at = Math.max(0, Math.min(source.length, Number.isInteger(offset) ? offset : 0));
  return source.slice(0, at).split("\n").length;
}

/**
 * Обычные комбинаторы каждого раздела в порядке объявлений.
 * Один счётчик на раздел: A1, D2, C3. Следующий раздел снова с 1.
 * @param {Array<{ id?: string, name?: string, text?: string, statements?: Array<object>, devices?: Array<object> }>} sections
 * @param {string|number|null} revision ревизия исходника, к которой привязаны диапазоны
 */
export function indexCombinators(sections, revision) {
  const entries = [];
  for (const section of sections ?? []) {
    const statements = (section?.statements ?? []).filter((item) => item?.type === "device");
    const devices = section?.devices ?? [];
    const text = typeof section?.text === "string" ? section.text : "";
    let count = 0;
    const limit = Math.min(statements.length, devices.length);
    for (let index = 0; index < limit; index += 1) {
      const statement = statements[index];
      const device = devices[index];
      if (!device?.id || statement.kind !== device.kind) break;
      const prefix = PREFIX[statement.kind];
      if (!prefix) continue;
      count += 1;
      const indexLabel = `${prefix}${count}`;
      const blockName = typeof device.name === "string" && device.name !== ""
        ? device.name
        : (typeof statement.name === "string" && statement.name !== "" ? statement.name : null);
      const anchor = braceAnchor(statement);
      const span = lineRange(text, anchor);
      entries.push({
        deviceId: device.id,
        sectionId: typeof section.id === "string" ? section.id : "",
        sectionName: typeof section.name === "string" ? section.name : "",
        kind: statement.kind,
        label: blockName ?? indexLabel,
        indexLabel,
        index: count,
        range: copyRange(statement.range),
        anchor,
        line: lineNumber(text, anchor),
        lineRange: span,
      });
    }
  }
  return { revision: revision ?? null, entries };
}
