// Из корня репозитория. Только дочерние процессы загружают Project.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const modes = ["plain", "observed", "extra-traversal", "extra-copy"];
const documentURL = pathToFileURL("src/project/document.js");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const documentSHA = sha256(readFileSync(documentURL));
const indexSHA = sha256(readFileSync("src/project/index.js"));
const observerSHA = sha256(readFileSync("test/fixtures/project/text-pt12-observer.mjs"));

function runSuite() {
  const ids = { project: randomUUID(), operations: [randomUUID(), randomUUID(), randomUUID()] };
  const sessions = new Set();
  let baseline;
  console.log(JSON.stringify({ test: "PT-12", node: process.version, documentSHA, indexSHA, observerSHA, ids }));
  for (const mode of modes) {
    const child = spawnSync(process.execPath, [process.argv[1], mode, JSON.stringify(ids)], {
      encoding: "utf8", timeout: 30000, killSignal: "SIGKILL", stdio: ["ignore", "pipe", "inherit"],
    });
    if (child.error) throw child.error;
    assert.equal(child.signal, null, mode);
    assert.equal(child.status, 0, mode);
    const report = JSON.parse(child.stdout);
    assert.equal(report.mode, mode);
    assert.equal(report.documentSHA, documentSHA);
    assert.equal(report.indexSHA, indexSHA);
    assert.equal(report.observerSHA, observerSHA);
    assert.equal(report.loadedSHA === documentSHA, mode === "plain" || mode === "observed");
    assert.ok(!sessions.has(report.sessionId));
    sessions.add(report.sessionId);
    if (mode === "plain") baseline = report.effect;
    assert.deepEqual(report.effect, baseline, "ответ apply и состояние отличаются от обычного запуска");
    console.log(JSON.stringify({ ...report, matchesPlain: true }));
  }
  console.log("PT-12 PASS: 4 режима, одинаковый результат, оба нарушения бюджета обнаружены");
}

// Только отрицательные контроли. Единственная вставка в фактический apply
// работает один раз по UUID измеряемой операции. Прогрев остаётся исходным.
async function loadProject(mode, measuredId) {
  const entry = pathToFileURL("src/project/index.js").href;
  if (mode === "plain" || mode === "observed") {
    return { createProject: (await import(entry)).createProject, loadedSHA: documentSHA };
  }
  const extra = mode === "extra-traversal" ? `
        const visited = [];
        collectSections(active.content.tree, visited);
        if (visited.length !== 1000) throw Error("incomplete traversal");` : `
        const copy = deepClone(active.content.tree);
        let count = 0;
        for (const node of copy) {
          count++;
          if (node.id !== "s" + count || node.configuration !== "AB" || node.events !== "") {
            throw Error("unexpected copy");
          }
        }
        if (count !== 1000) throw Error("incomplete copy");`;
  const anchor = "      const section = active.tree.findById(sectionId)?.node;";
  let loadedSHA;
  const hook = registerHooks({
    load(url, context, nextLoad) {
      const loaded = nextLoad(url, context);
      if (url !== documentURL.href) return loaded;
      assert.equal(loadedSHA, undefined);
      const original = Buffer.from(loaded.source).toString("utf8");
      assert.equal(sha256(original), documentSHA);
      assert.equal(original.split(anchor).length, 2);
      const insertion = `      if (operationId === ${JSON.stringify(measuredId)}) {${extra}\n      }\n`;
      const source = original.replace(anchor, insertion + anchor);
      loadedSHA = sha256(source);
      return { ...loaded, source };
    },
  });
  try {
    const { createProject } = await import(entry);
    assert.ok(loadedSHA, "не загружен document.js с контрольной вставкой");
    return { createProject, loadedSHA };
  } finally {
    hook.deregister();
  }
}

async function runMode(mode, ids) {
  assert.ok(modes.includes(mode));
  assert.equal(new Set(ids.operations).size, 3);
  const fixture = (file) => import(pathToFileURL("test/fixtures/project/" + file).href);
  const { openCatalogProfile, unwrapOk } = await fixture("document-helpers.mjs");
  const { assertUuid } = await fixture("document-expectations.mjs");
  const { buildThousandSectionContent, replaceEdit, textPatch } = await fixture("text-helpers.mjs");
  const budget = mode === "plain" ? null : await fixture("text-pt12-observer.mjs");
  budget?.installPt12BudgetProbe();
  try {
    const { createProject, loadedSHA } = await loadProject(mode, ids.operations[2]);
    const { version } = await openCatalogProfile("base");
    const project = unwrapOk(createProject({ version }));
    const observer = budget?.createPt12Observer(project);
    const content = buildThousandSectionContent({ id: ids.project, name: "PT12", version });
    const opened = unwrapOk(project.open(content));
    const scope = { projectId: ids.project, sessionId: opened.sessionId };
    assertUuid(scope.sessionId);

    // Эталон задаётся исходными условиями, без чтения результатов Project.
    function checkSnapshot(snap, revision, targetText) {
      const tree = [];
      const documents = [];
      for (let i = 1; i <= 1000; i++) {
        const id = "s" + i;
        tree.push({
          id, type: "section", name: "S" + i, scope: "local",
          configuration: i === 500 ? targetText : "AB", events: "",
        });
        documents.push(
          { sectionId: id, kind: "configuration", documentRevision: i === 500 ? revision : 0 },
          { sectionId: id, kind: "events", documentRevision: 0 },
        );
      }
      assert.deepEqual(snap, {
        ...scope, projectRevision: revision, documents,
        content: { id: ids.project, name: "PT12", profile: "base", factorioVersion: version, tree },
      });
    }

    checkSnapshot(opened, 0, "AB");
    let control = null;
    let delta = null;
    let budgetCheck = "not measured";
    let result;
    const inserts = ["Z", "B", "C"];
    for (let previous = 0; previous < inserts.length; previous++) {
      const operationId = ids.operations[previous];
      const change = textPatch("s500", "configuration", previous, [replaceEdit(1, 2, inserts[previous])]);
      const expected = {
        ok: true, value: {
          ...scope, operationId, previous, projectRevision: previous + 1, changed: true,
          applied: structuredClone(change),
          documents: [{ sectionId: "s500", kind: "configuration", documentRevision: previous + 1 }],
        },
      };
      if (previous === 2 && observer) {
        const revision = { ...scope, projectRevision: 2 };
        const positive = observer.runPositiveControl(revision);
        control = observer.readCounts();
        assert.deepEqual(control, { fullTraversals: 1, fullTreeCopies: 1 });
        checkSnapshot(positive, 2, "AB");
        // measureApply сбрасывает оба счётчика непосредственно перед вызовом.
        result = observer.measureApply(revision, operationId, change);
        delta = observer.readCounts();
      } else {
        result = project.apply({ ...scope, operationId, change });
      }
      assert.deepEqual(result, expected);
      if (previous < 2) {
        const warm = unwrapOk(project.snapshot({ ...scope, projectRevision: previous + 1 }));
        checkSnapshot(warm, previous + 1, previous === 0 ? "AZ" : "AB");
      }
    }

    const after = { ...scope, projectRevision: 3 };
    const snapshot = unwrapOk(project.snapshot(after));
    checkSnapshot(snapshot, 3, "AC");
    for (let i = 1; i <= 1000; i++) {
      for (const kind of ["configuration", "events"]) {
        const sectionId = "s" + i;
        const target = i === 500 && kind === "configuration";
        const text = kind === "events" ? "" : target ? "AC" : "AB";
        const span = { sectionId, kind, from: 0, to: text.length };
        assert.deepEqual(unwrapOk(project.read({ ...after, ...span })), {
          ...span, text, documentRevision: target ? 3 : 0,
        });
      }
    }

    if (mode === "observed") {
      budget.assertPt12BudgetZero(delta, mode);
      budgetCheck = "accepted";
    } else if (budget) {
      budget.assertPt12BudgetExceeded(delta, mode, 1, mode === "extra-copy" ? 1 : 0);
      assert.throws(() => budget.assertPt12BudgetZero(delta, mode), {
        code: "ERR_ASSERTION", actual: 1, expected: 0,
        message: new RegExp(`^${mode}: ожидалось 0 полных обходов, получено 1(?=\r?\n|$)`),
      });
      budgetCheck = "rejected by assertPt12BudgetZero";
    }

    // Сессии создаются независимо. Их UUID уже сверены внутри каждого прогона.
    const { sessionId, ...reply } = result.value;
    const { sessionId: snapshotSession, ...state } = snapshot;
    assert.equal(snapshotSession, sessionId);
    const effect = {
      applySHA: sha256(JSON.stringify(reply)), snapshotSHA: sha256(JSON.stringify(state)),
      revision: snapshot.projectRevision, sections: snapshot.content.tree.length,
      documents: snapshot.documents.length, text: snapshot.content.tree[499].configuration,
    };
    return {
      mode, pid: process.pid, sessionId, documentSHA, indexSHA, observerSHA, loadedSHA,
      control, delta, budgetCheck, effect,
    };
  } finally {
    budget?.uninstallPt12BudgetProbe();
  }
}

if (process.argv.length === 2) runSuite();
else console.log(JSON.stringify(await runMode(process.argv[2], JSON.parse(process.argv[3]))));
