import assert from "node:assert/strict";
import { unwrapOk } from "./document-helpers.mjs";
import { applyScope } from "./text-helpers.mjs";

const PT12_SECTION_COUNT = 1000;

/** @type {typeof structuredClone} */
let originalStructuredClone = globalThis.structuredClone;
/** @type {() => IterableIterator<unknown>} */
let originalArrayIterator = Array.prototype[Symbol.iterator];
let installed = false;

let traversalSectionsSeen = 0;
let traversalRecorded = false;

/**
 * @type {{
 *   applyWindow: boolean,
 *   controlWindow: boolean,
 *   counts: { fullTraversals: number, fullTreeCopies: number },
 * } | null}
 */
let probe = null;

function countSectionsInTree(tree) {
  if (!Array.isArray(tree)) {
    return 0;
  }
  let total = 0;
  function walk(nodes) {
    for (const node of nodes) {
      total += 1;
      if (node?.type === "folder" && Array.isArray(node.children)) {
        walk(node.children);
      }
    }
  }
  walk(tree);
  return total;
}

function looksLikeTreeNode(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    (value.type === "section" || value.type === "folder")
  );
}

function looksLikeNodeArray(array) {
  return Array.isArray(array) && array.length > 0 && looksLikeTreeNode(array[0]);
}

function isFullTreeCloneSource(value) {
  if (value === null || typeof value !== "object") {
    return false;
  }
  if (Array.isArray(value)) {
    return value.length >= PT12_SECTION_COUNT && value[0]?.type === "section";
  }
  if (value.content?.tree && countSectionsInTree(value.content.tree) >= PT12_SECTION_COUNT) {
    return true;
  }
  if (Array.isArray(value.tree) && countSectionsInTree(value.tree) >= PT12_SECTION_COUNT) {
    return true;
  }
  return false;
}

function isCountingWindow() {
  return Boolean(probe && (probe.applyWindow || probe.controlWindow));
}

function resetCounts() {
  if (probe) {
    probe.counts = { fullTraversals: 0, fullTreeCopies: 0 };
  }
  traversalSectionsSeen = 0;
  traversalRecorded = false;
}

function trackSectionVisit() {
  if (!isCountingWindow()) {
    return;
  }
  traversalSectionsSeen += 1;
  if (!traversalRecorded && traversalSectionsSeen >= PT12_SECTION_COUNT) {
    probe.counts.fullTraversals += 1;
    traversalRecorded = true;
  }
}

function noteFullTreeCopy() {
  if (!isCountingWindow()) {
    return;
  }
  probe.counts.fullTreeCopies += 1;
  if (!traversalRecorded) {
    probe.counts.fullTraversals += 1;
    traversalRecorded = true;
  }
}

/** Обход как collectSections (for...of по узлам, без копирования). */
export function walkTreeLikeCollectSections(tree) {
  let sections = 0;
  function walk(nodes) {
    for (const node of nodes) {
      if (node.type === "section") {
        sections += 1;
      } else if (node.type === "folder") {
        walk(node.children);
      }
    }
  }
  walk(tree);
  return sections;
}

export function installPt12BudgetProbe() {
  if (installed) {
    return;
  }

  originalStructuredClone = globalThis.structuredClone.bind(globalThis);
  originalArrayIterator = Array.prototype[Symbol.iterator];

  globalThis.structuredClone = function pt12StructuredClone(value, options) {
    const out = originalStructuredClone(value, options);
    if (isCountingWindow() && isFullTreeCloneSource(value)) {
      noteFullTreeCopy();
    }
    return out;
  };

  Array.prototype[Symbol.iterator] = function pt12ArrayIterator() {
    const inner = originalArrayIterator.call(this);
    if (!isCountingWindow() || !looksLikeNodeArray(this)) {
      return inner;
    }
    return (function* pt12NodeWalk() {
      for (const value of inner) {
        if (value?.type === "section") {
          trackSectionVisit();
        }
        yield value;
      }
    })();
  };

  installed = true;
  probe = {
    applyWindow: false,
    controlWindow: false,
    counts: { fullTraversals: 0, fullTreeCopies: 0 },
  };
}

export function uninstallPt12BudgetProbe() {
  if (!installed) {
    return;
  }
  globalThis.structuredClone = originalStructuredClone;
  Array.prototype[Symbol.iterator] = originalArrayIterator;
  installed = false;
  probe = null;
  traversalSectionsSeen = 0;
  traversalRecorded = false;
}

/**
 * @param {object} project экземпляр с apply/snapshot после open
 */
export function createPt12Observer(project) {
  if (!probe) {
    throw new Error("PT-12: сначала installPt12BudgetProbe()");
  }
  const applyFn = typeof project.apply === "function" ? project.apply.bind(project) : null;
  const snapshotFn = project.snapshot.bind(project);

  return {
    readCounts() {
      return { ...probe.counts };
    },

    measureApply(r, operationId, change) {
      if (!applyFn) {
        throw new Error("apply отсутствует");
      }
      probe.applyWindow = true;
      resetCounts();
      try {
        return applyFn({
          ...applyScope(r),
          operationId,
          change,
        });
      } finally {
        probe.applyWindow = false;
      }
    },

    runPositiveControl(r) {
      probe.controlWindow = true;
      resetCounts();
      try {
        const snap = unwrapOk(snapshotFn(r));
        assert.equal(snap.documents.length, PT12_SECTION_COUNT * 2);
        assert.equal(probe.counts.fullTreeCopies, 1, "положительный контроль: полная копия");
        assert.equal(probe.counts.fullTraversals, 1, "положительный контроль: полный обход");
        return snap;
      } finally {
        probe.controlWindow = false;
      }
    },

    runExtraTraversalProbe(r) {
      const snap = unwrapOk(snapshotFn(r));
      probe.controlWindow = true;
      resetCounts();
      try {
        assert.equal(walkTreeLikeCollectSections(snap.content.tree), PT12_SECTION_COUNT);
        return { ...probe.counts };
      } finally {
        probe.controlWindow = false;
      }
    },

    runExtraCopyProbe(r) {
      const snap = unwrapOk(snapshotFn(r));
      probe.controlWindow = true;
      resetCounts();
      try {
        globalThis.structuredClone(snap.content);
        return { ...probe.counts };
      } finally {
        probe.controlWindow = false;
      }
    },
  };
}

export function assertPt12BudgetZero(counts, label) {
  assert.equal(
    counts.fullTraversals,
    0,
    `${label}: ожидалось 0 полных обходов, получено ${counts.fullTraversals}`,
  );
  assert.equal(
    counts.fullTreeCopies,
    0,
    `${label}: ожидалось 0 полных копий дерева, получено ${counts.fullTreeCopies}`,
  );
}

export function assertPt12BudgetExceeded(counts, label, expectTraversals, expectCopies) {
  assert.equal(counts.fullTraversals, expectTraversals, `${label}: обходы`);
  assert.equal(counts.fullTreeCopies, expectCopies, `${label}: копии`);
}