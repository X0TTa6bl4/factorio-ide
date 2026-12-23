import {
  constant,
  project,
  pub03EventTargetsSnapshot,
  pub09AmbiguousMapping,
  pub09Baseline,
  pub09DeleteAndRecreate,
  section,
} from "../publications/scenarios.mjs";
import { findTreeNode, normalizeDraftSnapshot } from "../../../src/project-sections.js";

export { pub03EventTargetsSnapshot as nav03Pub03Snapshot };
export { pub09AmbiguousMapping, pub09Baseline, pub09DeleteAndRecreate };

function arithmeticDualOutputsA1() {
  return `arithmetic A1 = new Arithmetic({
  red_output: red_1,
  green_output: green_1,
  left_operand: { constant: 4 },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`;
}

/** Два раздела с одноимённым A1; у Side — arithmetic с red и green. */
export function nav01DualSectionSnapshot() {
  return project(
    [
      section({
        id: "s1",
        type: "section",
        name: "Main",
        scheme: constant("A1", "green_1", 1),
      }),
      section({
        id: "s2",
        type: "section",
        name: "Side",
        scheme: `${constant("hold", "green_2", 2)}\n${arithmeticDualOutputsA1()}`,
      }),
    ],
    "s2",
  );
}

export function nav02Baseline() {
  return project(
    [
      section({
        id: "s1",
        type: "section",
        name: "Main",
        scheme: `${constant("A1", "green_1", 1)}\n${constant("sink", "green_2", 2)}`,
      }),
    ],
    "s1",
  );
}

export function nav02Shifted(snapshot) {
  return normalizeDraftSnapshot({
    ...snapshot,
    scheme: `// shift\n${snapshot.scheme}`,
  });
}

export function nav02WithoutA1(snapshot) {
  return normalizeDraftSnapshot({
    ...snapshot,
    scheme: constant("sink", "green_2", 2),
  });
}

/** Вставка соседа над блоком A1 в разделе Side (NAV-05). */
export function nav05DualSectionAfterNeighbor(snapshot) {
  const tree = structuredClone(snapshot.tree);
  const sectionNode = findTreeNode(tree, "s2");
  if (!sectionNode) return null;
  sectionNode.scheme = `${constant("tap", "green_3", 9)}\n${sectionNode.scheme}`;
  return normalizeDraftSnapshot({
    scheme: sectionNode.scheme,
    scenario: sectionNode.scenario,
    active: "s2",
    tree,
  });
}