/** Эталон диапазонов открытия: индекс комбинаторов и порты топологии редактора. */

export function targetKeyForDevice(sourceIndex, sectionId, name) {
  const row = (sourceIndex?.entries ?? []).find(
    (entry) => entry.sectionId === sectionId && (entry.name === name || entry.label === name),
  );
  return row?.targetKey ?? null;
}

export function deviceIdForTargetKey(sourceIndex, targetKey) {
  return (sourceIndex?.entries ?? []).find((entry) => entry.targetKey === targetKey)?.deviceId ?? null;
}

function portsForDevice(compiled, deviceId) {
  return (compiled?.editorTopology?.ports ?? []).filter((port) => port.deviceId === deviceId);
}

/**
 * План открытия по актуальному снимку: объявление или конкретный выход.
 * @param {object} compiled результат compileProjectSections
 * @param {{ entries: object[] }} sourceIndex индекс targetKey из 0004
 * @param {{ targetKey: string, port?: { direction: "in"|"out", color: "red"|"green" }|null }} intent
 */
export function navigationOpenPlanOracle(compiled, sourceIndex, intent) {
  const deviceId = deviceIdForTargetKey(sourceIndex, intent.targetKey);
  if (!deviceId) return null;
  const indexRow = (compiled.combinatorIndex?.entries ?? []).find((row) => row.deviceId === deviceId);
  if (!indexRow) return null;

  const sectionId = indexRow.sectionId;
  if (!intent.port) {
    return {
      sectionId,
      view: "code",
      range: indexRow.range ?? null,
      port: null,
    };
  }

  const match = portsForDevice(compiled, deviceId).find(
    (link) => link.color === intent.port.color && link.direction === intent.port.direction,
  );
  if (!match?.range) return null;
  return {
    sectionId,
    view: "code",
    range: match.range,
    port: { direction: intent.port.direction, color: intent.port.color },
  };
}