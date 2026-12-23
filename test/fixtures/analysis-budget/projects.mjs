/** Независимые проекты G(N), T(N) и D для CUT-06. Эталон сетей задан до открытия. */

import {
  constant,
  project,
  pub08PulseSnapshot,
  section,
} from "../publications/scenarios.mjs";

function distinctConstants(count) {
  return Array.from({ length: count }, (_, index) => constant(`c${index + 1}`, `red_${index + 1}`, 1)).join("\n\n");
}

function asDraftRecord(snapshot) {
  return {
    format: "f-logic-draft",
    version: 1,
    revision: 1,
    ...snapshot,
  };
}

export function expectedCanonicalKeysG(count) {
  return Array.from({ length: count }, (_, index) => ({
    scope: "global",
    sectionId: null,
    color: "red",
    name: `red_${index + 1}`,
    ownerSectionId: "s1",
  }));
}

export function expectedCanonicalKeysAfterPortG(count) {
  return expectedCanonicalKeysG(count).map((row, index) => (
    index === 0 ? { ...row, name: `red_${count + 1}` } : row
  ));
}

/** G(N): s1 global активен, s2 обычный пустой; N различных red_i. */
export function projectG(count) {
  return asDraftRecord(project(
    [
      section({
        id: "s1",
        type: "global-section",
        name: "G",
        scheme: distinctConstants(count),
        networks: Array.from({ length: count }, (_, index) => ({
          name: `red_${index + 1}`,
          color: "red",
          ownerSectionId: "s1",
        })),
      }),
      section({
        id: "s2",
        type: "section",
        name: "Empty",
        scheme: "",
      }),
    ],
    "s1",
  ));
}

/** T(N): импульс PUB-08 плюс N−1 различных красных констант и пустой s2. */
export function projectT(count) {
  const pulse = pub08PulseSnapshot();
  const extra = count > 1 ? `\n\n${distinctConstants(count - 1)}` : "";
  const s1 = pulse.tree.find((node) => node.id === "s1");
  return asDraftRecord(project(
    [
      section({
        id: "s1",
        type: "global-section",
        name: s1.name,
        scheme: `${s1.scheme}${extra}`,
        book: s1.book,
        networks: [
          { name: "green_1", color: "green", ownerSectionId: "s1" },
          ...Array.from({ length: Math.max(0, count - 1) }, (_, index) => ({
            name: `red_${index + 1}`,
            color: "red",
            ownerSectionId: "s1",
          })),
        ],
      }),
      section({
        id: "s2",
        type: "section",
        name: "Empty",
        scheme: "",
      }),
    ],
    "s1",
  ));
}

/** D: два обычных раздела с локальной red_1, без сохранённого global owner. */
export function projectD() {
  return asDraftRecord(project(
    [
      section({
        id: "s1",
        type: "section",
        name: "A",
        scheme: constant("a", "red_1", 1),
      }),
      section({
        id: "s2",
        type: "section",
        name: "B",
        scheme: constant("b", "red_1", 2),
      }),
    ],
    "s1",
  ));
}

export function projectBImport() {
  return asDraftRecord(project(
    [
      section({
        id: "s1",
        type: "section",
        name: "B",
        scheme: constant("other", "green_7", 7),
      }),
    ],
    "s1",
  ));
}
