import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { openCatalogProfile, unwrapOk } from "./document-helpers.mjs";
import {
  applyScope,
  assertApplySuccess,
  assertSnapshotValue,
  assertTextObservation,
  bindApply,
  buildThousandSectionContent,
  expectedSnapshot,
  observedDocument,
  openText,
  replaceEdit,
  textPatch,
} from "./text-helpers.mjs";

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
  // Классификация входа structuredClone сама не входит в счётчик обхода.
  for (let index = 0; index < tree.length; index += 1) {
    const node = tree[index];
    if (node?.type === "section") total += 1;
    if (node?.type === "folder") total += countSectionsInTree(node.children);
  }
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

export function installPt12BudgetProbe() {
  if (installed) {
    return;
  }

  originalStructuredClone = globalThis.structuredClone;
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

export const pt12Modes = ["plain", "observed", "extra-traversal", "extra-copy"];
const projectEntry = new URL("../../../src/project/index.js", import.meta.url);
const documentURL = new URL("./document.js", projectEntry);
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
export function runPt12Mode(mode, ids) {
  const documentSHA = sha256(readFileSync(documentURL));
  const child = spawnSync(process.execPath, [
    fileURLToPath(import.meta.url), mode, JSON.stringify(ids),
  ], { encoding: "utf8", timeout: 30_000, killSignal: "SIGKILL" });
  if (child.error) throw child.error;
  assert.equal(child.signal, null, mode);
  assert.equal(child.status, 0, `${mode}: ${child.stderr}`);
  const report = JSON.parse(child.stdout);
  assert.equal(report.mode, mode);
  assert.equal(report.documentSHA, documentSHA);
  assert.equal(report.loadedSHA === documentSHA, mode === "plain" || mode === "observed");
  return report;
}

async function loadProject(mode, measuredId, documentSHA) {
  if (mode === "plain" || mode === "observed") {
    return { createProject: (await import(projectEntry.href)).createProject, loadedSHA: documentSHA };
  }

  // Только в памяти дочернего процесса. Вставка действует на один измеряемый
  // UUID внутри настоящего apply. Прогрев и возврат результата штатные.
  const extra = mode === "extra-traversal" ? `
        const visited = [];
        collectSections(active.content.tree, visited);
        if (visited.length !== ${PT12_SECTION_COUNT}) throw Error("неполный обход");` : `
        const copy = deepClone(active.content.tree);
        let count = 0;
        for (const node of copy) {
          count++;
          if (node.id !== "s" + count || node.configuration !== "AB" || node.events !== "") {
            throw Error("неверное содержимое копии");
          }
        }
        if (count !== ${PT12_SECTION_COUNT}) throw Error("неполная копия");`;
  const anchor = "      const section = active.tree.findById(sectionId)?.node;";
  let loadedSHA;
  const hook = registerHooks({
    load(url, context, nextLoad) {
      const loaded = nextLoad(url, context);
      if (url !== documentURL.href) return loaded;
      assert.equal(loadedSHA, undefined);
      const original = Buffer.from(loaded.source).toString("utf8");
      assert.equal(sha256(original), documentSHA);
      assert.equal(original.split(anchor).length, 2, "одна точка внутри текстового apply");
      const insertion = `      if (operationId === ${JSON.stringify(measuredId)}) {${extra}\n      }\n`;
      const source = original.replace(anchor, insertion + anchor);
      loadedSHA = sha256(source);
      return { ...loaded, source };
    },
  });
  try {
    const { createProject } = await import(projectEntry.href);
    assert.ok(loadedSHA, "контрольная вставка загружена");
    return { createProject, loadedSHA };
  } finally {
    hook.deregister();
  }
}

async function runTrial(mode, ids) {
  assert.ok(pt12Modes.includes(mode));
  const documentSHA = sha256(readFileSync(documentURL));
  const observed = mode !== "plain";
  if (observed) installPt12BudgetProbe();
  try {
    const { createProject, loadedSHA } = await loadProject(mode, ids.operations[2], documentSHA);
    const { version } = await openCatalogProfile("base");
    const project = unwrapOk(createProject({ version }));
    const content = buildThousandSectionContent({ id: ids.project, name: "PT12", version });
    let r = openText(project, content).scope;
    const apply = bindApply(project, "PT-12");
    const observer = observed ? createPt12Observer(project) : null;
    let positiveControl;
    let counts;
    let result;
    let after;
    const inserts = ["Z", "B", "C"];
    for (let previous = 0; previous < inserts.length; previous += 1) {
      const operationId = ids.operations[previous];
      const change = textPatch("s500", "configuration", previous, [replaceEdit(1, 2, inserts[previous])]);
      const input = structuredClone(change);
      if (previous === 2 && observer) {
        const controlSnapshot = observer.runPositiveControl(r);
        positiveControl = observer.readCounts();
        assertSnapshotValue(controlSnapshot, expectedSnapshot(project, r, [
          observedDocument("s500", "configuration", "AB", 2),
        ]));
        result = unwrapOk(observer.measureApply(r, operationId, input));
        counts = observer.readCounts();
      } else {
        result = unwrapOk(apply({ ...applyScope(r), operationId, change: input }));
      }
      const documentRevision = previous + 1;
      assertApplySuccess(result, {
        scopeOrR: r, operationId, previous, projectRevision: documentRevision,
        applied: change, documents: [{ sectionId: "s500", kind: "configuration", documentRevision }],
      });
      r = { ...r, projectRevision: documentRevision };
      after = assertTextObservation(project, r, [
        observedDocument("s500", "configuration", `A${inserts[previous]}`, documentRevision),
      ]);
    }

    if (mode === "observed") {
      assertPt12BudgetZero(counts, mode);
      const expected = expectedSnapshot(project, r, [
        observedDocument("s500", "configuration", "AC", 3),
      ]);
      const duplicateDocument = structuredClone(after.snapshot);
      duplicateDocument.documents[998] = structuredClone(duplicateDocument.documents[999]);
      assert.throws(
        () => assertSnapshotValue(duplicateDocument, expected),
        { code: "ERR_ASSERTION", actual: duplicateDocument, expected },
      );
    } else if (observed) {
      assertPt12BudgetExceeded(counts, mode, 1, mode === "extra-copy" ? 1 : 0);
      assert.throws(() => assertPt12BudgetZero(counts, mode), {
        code: "ERR_ASSERTION", actual: 1, expected: 0,
        message: new RegExp(`^${mode}: ожидалось 0 полных обходов, получено 1(?=\\r?\\n|$)`),
      });
    }

    // UUID сессии различается между пробами и проверен для всех ответов выше.
    const { sessionId, ...value } = result;
    const { sessionId: snapshotSessionId, ...snapshot } = after.snapshot;
    assert.equal(snapshotSessionId, sessionId);
    return {
      mode, sessionId, documentSHA, loadedSHA, positiveControl, counts,
      effect: {
        apply: sha256(JSON.stringify(value)),
        snapshot: sha256(JSON.stringify(snapshot)),
        reads: sha256(JSON.stringify(after.reads)),
      },
    };
  } finally {
    if (observed) uninstallPt12BudgetProbe();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , mode, ids] = process.argv;
  console.log(JSON.stringify(await runTrial(mode, JSON.parse(ids))));
}
