/** Имена проводов для подсказок редактора. Не создаёт сети и не зависит от DOM. */

import { nextNetworkName, parseNetworkName } from "./network-document.js";
import { previewSectionWires } from "./section-compile.js";

function listed(wires, accept) {
  const items = [];
  for (const wire of wires ?? []) {
    const parsed = parseNetworkName(wire?.name);
    if (!parsed || parsed.color !== wire.color || !accept(wire)) continue;
    items.push({
      name: wire.name,
      color: wire.color,
      id: typeof wire.id === "string" && wire.id !== "" ? wire.id : wire.name,
      scope: wire.scope,
    });
  }
  return items;
}

/** Глобальные сети проекта и локальные сети одного раздела. Чужие локальные имена не занимают номер. */
export function projectWireScope(snapshot, sectionId, options = {}) {
  const wires = options.plan?.wires ?? previewSectionWires(snapshot)?.plan?.wires ?? [];
  const shared = listed(wires, (wire) => wire.scope === "global");
  const local = listed(wires, (wire) => wire.scope === "local" && wire.sectionId === sectionId);
  return {
    shared,
    local,
    reserved: [...shared, ...local].map((item) => item.name),
  };
}

export function suggestLocalWireName(color, names) {
  const blocked = [];
  for (const name of names ?? []) {
    const parsed = parseNetworkName(name);
    if (parsed?.color === color) blocked.push(name);
  }
  return nextNetworkName(color, blocked);
}
