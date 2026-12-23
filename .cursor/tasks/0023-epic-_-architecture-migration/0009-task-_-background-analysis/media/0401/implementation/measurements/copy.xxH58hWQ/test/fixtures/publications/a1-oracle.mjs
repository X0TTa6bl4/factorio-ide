/** Независимый эталон канонического ключа сети A1 — не использовать алгоритм производителя. */

export function canonicalNetworkKeyA1(wire) {
  const scope = wire.scope;
  return {
    scope,
    sectionId: scope === "global" ? null : (wire.sectionId ?? null),
    color: wire.color,
    name: wire.name,
  };
}

export function networkKeyId(key) {
  return `${key.scope}\0${key.sectionId ?? ""}\0${key.color}\0${key.name}`;
}

export function networkKeysFromPlan(plan) {
  const keys = new Map();
  for (const wire of plan?.wires ?? []) {
    keys.set(wire.id, networkKeyId(canonicalNetworkKeyA1(wire)));
  }
  return keys;
}

export function networkKeysFromTopologyNetworks(networks) {
  return (networks ?? []).map((wire) => ({
    internalId: wire.id,
    networkKey: networkKeyId(canonicalNetworkKeyA1(wire)),
    ownerSectionId: wire.ownerSectionId ?? null,
  }));
}

export function networkKeysFromOutputLinks(links, plan) {
  const byId = new Map((plan?.wires ?? []).map((wire) => [wire.id, wire]));
  return (links ?? []).map((link) => {
    const wire = byId.get(link.networkId);
    const key = wire ? networkKeyId(canonicalNetworkKeyA1(wire)) : null;
    return { networkId: link.networkId, networkKey: key };
  });
}

export function stableKeysForWires(plan, wireNamesBySection) {
  const result = new Map();
  for (const [sectionId, names] of Object.entries(wireNamesBySection)) {
    for (const name of names) {
      const wire = plan.wires.find(
        (item) => item.name === name && (item.sectionId === sectionId || item.scope === "global"),
      );
      if (wire) result.set(`${sectionId}:${name}`, networkKeyId(canonicalNetworkKeyA1(wire)));
    }
  }
  return result;
}