/** Эталон планов навигации для событий и привязок (PUB-03, A2). */

export function targetKeyForEvent(sourceIndex, name) {
  const row = (sourceIndex?.entries ?? []).find(
    (entry) => entry.kind === "event" && (entry.name === name || entry.label === name),
  );
  return row?.targetKey ?? null;
}

function outputsForDevice(compiled, deviceId) {
  return (compiled?.plan?.outputs ?? []).filter((row) => row.deviceId === deviceId);
}

/**
 * @param {object} compiled
 * @param {{ entries: object[] }} sourceIndex
 * @param {{ targetKey: string, bindingId?: string|null, view?: string, port?: object|null }} intent
 */
export function navigationEventPlanOracle(compiled, sourceIndex, intent) {
  const entry = (sourceIndex?.entries ?? []).find((row) => row.targetKey === intent.targetKey);
  if (!entry || entry.kind !== "event") return null;

  const outputs = outputsForDevice(compiled, entry.deviceId);
  if (intent.bindingId) {
    const link = outputs.find((row) => row.bindingId === intent.bindingId);
    if (!link?.range) return null;
    if (intent.port && intent.port.color !== link.color) return null;
    return {
      sectionId: link.sectionId ?? entry.sectionId,
      view: "events",
      range: link.range,
      bindingId: intent.bindingId,
      port: intent.port ?? { direction: "out", color: link.color },
    };
  }

  const declaration = outputs
    .filter((row) => row.kind === "event" && row.name === entry.name)
    .sort((left, right) => left.range.start - right.range.start)[0];
  if (!declaration?.range) return null;
  return {
    sectionId: entry.sectionId,
    view: intent.view ?? "events",
    range: declaration.range,
    bindingId: null,
    port: null,
  };
}