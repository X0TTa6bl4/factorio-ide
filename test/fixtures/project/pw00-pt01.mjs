import { check } from "../workers/observe.mjs";

function textPatch(sectionId, kind, documentRevision, edits) {
  return {
    type: "text",
    patch: { sectionId, kind, documentRevision, edits },
  };
}

function replaceEdit(from, to, insert) {
  return { from, to, insert };
}

function applyScope(scopeOrR) {
  return { projectId: scopeOrR.projectId, sessionId: scopeOrR.sessionId };
}

function readRFromApplyResult(result) {
  return {
    projectId: result.projectId,
    sessionId: result.sessionId,
    projectRevision: result.projectRevision,
  };
}

function readWhole(project, r, sectionId, kind, len) {
  const read = project.read({
    ...r,
    sectionId,
    kind,
    from: 0,
    to: len,
  });
  check(read.ok, "read " + JSON.stringify(read.error));
  return read.value;
}

/** Тексты configuration после каждого из семи шагов PT-01 (независимое ожидание). */
export const PT01_TEXT_AFTER_EACH_STEP = ["A", "AB", "AC", "AB", "AC", "AD", "AB"];

export function readSpanForText(text) {
  return { from: 0, to: text.length };
}

export function buildEmptyContent(projectId, name, version) {
  return {
    id: projectId,
    name,
    profile: "base",
    factorioVersion: version,
    tree: [
      {
        id: "s1",
        type: "section",
        name: "Main",
        scope: "local",
        configuration: "",
        events: "",
      },
    ],
  };
}

export function buildContentWithConfiguration(projectId, name, version, configuration) {
  const content = buildEmptyContent(projectId, name, version);
  content.tree[0].configuration = configuration;
  return content;
}

export function runPt01ThroughR7(project, version, projectId, name) {
  const content = buildEmptyContent(projectId, name, version);
  let open = project.open(content);
  check(open.ok, "open " + JSON.stringify(open.error));
  let r = {
    projectId: open.value.projectId,
    sessionId: open.value.sessionId,
    projectRevision: open.value.projectRevision,
  };
  const planned = [
    { edits: [replaceEdit(0, 0, "A")], text: "A", nextR: 1 },
    { edits: [replaceEdit(1, 1, "B")], text: "AB", nextR: 2 },
    { edits: [replaceEdit(1, 2, "C")], text: "AC", nextR: 3 },
    { edits: [replaceEdit(1, 2, "B")], text: "AB", nextR: 4 },
    { edits: [replaceEdit(1, 2, "C")], text: "AC", nextR: 5 },
    { edits: [replaceEdit(1, 2, "D")], text: "AD", nextR: 6 },
    { edits: [replaceEdit(1, 2, "B")], text: "AB", nextR: 7 },
  ];
  const texts = [];
  for (const step of planned) {
    const baseD = step.nextR - 1;
    const operationId = crypto.randomUUID();
    const change = textPatch("s1", "configuration", baseD, step.edits);
    const result = project.apply({ ...applyScope(r), operationId, change });
    check(result.ok, "apply step " + step.nextR + " " + JSON.stringify(result.error));
    check(result.value.previous === baseD, "previous");
    check(result.value.projectRevision === step.nextR, "r");
    r = readRFromApplyResult(result.value);
    const read = readWhole(project, r, "s1", "configuration", step.text.length);
    check(read.text === step.text && read.documentRevision === step.nextR, "observation " + step.text);
    texts.push({ text: step.text, documentRevision: read.documentRevision, projectRevision: r.projectRevision });
  }
  const finalRead = readWhole(project, r, "s1", "configuration", 2);
  check(finalRead.text === "AB" && finalRead.documentRevision === 7, "AB D7");
  const mId = crypto.randomUUID();
  const mChange = textPatch("s1", "configuration", 7, [replaceEdit(1, 2, "C")]);
  return { r, mId, mChange, texts, finalRead, content };
}

export function applyM(project, r, mId, mChange) {
  const result = project.apply({ ...applyScope(r), operationId: mId, change: mChange });
  check(result.ok, "m " + JSON.stringify(result.error));
  const r8 = readRFromApplyResult(result.value);
  const read = readWhole(project, r8, "s1", "configuration", 2);
  check(read.text === "AC" && read.documentRevision === 8, "AC D8");
  return {
    previous: result.value.previous,
    projectRevision: result.value.projectRevision,
    documentRevision: read.documentRevision,
    text: read.text,
    operationId: mId,
  };
}