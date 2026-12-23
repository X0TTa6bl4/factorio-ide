import {
  arithmeticDual,
  constant,
  project,
  pub02EmptyNetworkBaseline,
  pub02ZeroSumBaseline,
  pub03MultiSectionSnapshot,
  section,
} from "../publications/scenarios.mjs";

function findNode(nodes, id) {
  for (const node of nodes ?? []) {
    if (node.id === id) return node;
    if (node.children) {
      const nested = findNode(node.children, id);
      if (nested) return nested;
    }
  }
  return null;
}

export { pub02EmptyNetworkBaseline, pub02ZeroSumBaseline, pub03MultiSectionSnapshot };

/** Плоский проект: B/C с общим green_1 и global red_1 (как PUB-03). */
export function vm01FlatActiveBSnapshot() {
  return pub03MultiSectionSnapshot();
}

export function vm01FlatActiveCSnapshot() {
  const snap = structuredClone(pub03MultiSectionSnapshot());
  snap.active = "s3";
  return snap;
}

/** Вариант с переименованным двунаправленным combinатором (подпись подключения). */
export function vm01DualDirectionRenamedSnapshot() {
  const snap = structuredClone(pub03MultiSectionSnapshot());
  const replaceMux = (text) => text.replace(arithmeticDual("mux"), arithmeticDual("mixer"));
  const bravo = findNode(snap.tree, "s2");
  if (bravo?.scheme) bravo.scheme = replaceMux(bravo.scheme);
  if (snap.active === "s2" && typeof snap.scheme === "string") {
    snap.scheme = replaceMux(snap.scheme);
  }
  return snap;
}

/** crude-oil entity vs fluid в одной сети. */
export function vm01CrudeOilSnapshot() {
  const scheme = `constant source = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [
    { signal: Signal.Environment.crude_oil, constant: 2 },
    { signal: Signal.Fluids.crude_oil, constant: 7 }
  ]
})`;
  return project([section({ id: "s1", type: "section", name: "Tank", scheme })], "s1");
}

/** Прогон без шага: топология есть, измерений ещё нет (none). */
export function vm02NoneBeforeStepSnapshot() {
  return pub02ZeroSumBaseline();
}