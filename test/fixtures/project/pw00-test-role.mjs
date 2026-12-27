import { published as lastPublishOperationId } from "./pw-catalog-observe.mjs";
// Тестовая роль Project: публичные Catalog, createProject и Project. Не ProjectWorker.
import { bindWorker, createChannel } from "../../../src/workers/index.js";
import { openBaseCatalog } from "./pw00-catalog.mjs";
import { check } from "../workers/observe.mjs";


const ok = (value = null) => ({ ok: true, value });
const fault = (code) => ({ ok: false, error: { code, retryable: false } });
const prefix = new URL(location.href).searchParams.get("prefix") ?? "";

let catalogVersion = null;
/** @type {import("../../../src/project/document.js").ProjectInstance | null} */
let activeProject = null;
/** @type {import("../../../src/project/document.js").ProjectInstance | null} */
let candidateProject = null;
/** R действующей сессии */
let activeR = null;
/** R кандидата до decide */
let candidateR = null;
const links = new Map();

async function ensureCatalog() {
  if (catalogVersion) return;
  const { version } = await openBaseCatalog(prefix);
  catalogVersion = version;
}

async function spawnProjectAsync() {
  await ensureCatalog();
  const { createProject } = await import("../../../src/project/index.js");
  const created = createProject({ version: catalogVersion });
  check(created.ok, "createProject");
  return created.value;
}

function revisionFromSnapshot(snapshot) {
  return {
    projectId: snapshot.projectId,
    sessionId: snapshot.sessionId,
    projectRevision: snapshot.projectRevision,
  };
}

function publishSnapshot(to) {
  check(activeR && activeProject, "нет действующей сессии");
  const link = links.get(to);
  check(link, "link " + to);
  const read = activeProject.read({
    ...activeR,
    sectionId: "s1",
    kind: "configuration",
    from: 0,
    to: 2,
  });
  check(read.ok, "read configuration " + JSON.stringify(read.error));
  const doc = read.value;
  check(typeof doc.documentRevision === "number", "documentRevision в read");
  const revision = doc.documentRevision;
  const operationId = crypto.randomUUID();
  lastPublishOperationId[to] = operationId;
  return link.channel.request({
    projectId: link.scope.projectId,
    sessionId: link.scope.sessionId,
    protocol: 1,
    epoch: link.epoch,
    lane: "direct",
    seq: ++link.seq,
    generation: 0,
    requestId: crypto.randomUUID(),
    operationId,
    op: "snapshot",
    kind: "request",
    payload: {
      text: doc.text,
      revision,
    },
  });
}

function operation(type, handle) {
  return {
    type,
    handle,
    validate: (value) => value !== null && typeof value === "object",
  };
}

const clientOperations = {
  read: operation("read", (payload) => {
    check(activeR && activeProject, "read без сессии");
    const read = activeProject.read({
      ...activeR,
      sectionId: payload.sectionId ?? "s1",
      kind: payload.kind ?? "configuration",
      from: payload.from ?? 0,
      to: payload.to ?? 2,
    });
    return read.ok ? ok(read.value) : read;
  }),
  children: operation("read", (payload) => {
    check(activeR && activeProject, "children без сессии");
    return activeProject.children({ ...activeR, ...payload });
  }),
  findSection: operation("read", (payload) => {
    check(activeR && activeProject, "findSection без сессии");
    return activeProject.findSection({ ...activeR, ...payload });
  }),
  apply: operation("change", (payload, ctx) => {
    check(activeR && activeProject, "apply без сессии");
    const result = activeProject.apply({
      projectId: activeR.projectId,
      sessionId: activeR.sessionId,
      operationId: ctx.operationId,
      change: payload.change,
    });
    if (result.ok) activeR = revisionFromSnapshot(result.value);
    return result;
  }),
  publish: operation("read", ({ to }) => publishSnapshot(to)),
};

const directPortOperations = {
  snapshot: operation("change", (payload) => {
    check(payload !== null && typeof payload === "object");
    return ok();
  }),
};

bindWorker({
  connect({ role, scope, epoch, from, to, port }) {
    check(role === "Project", "роль Project");
    const operations = from === "Application" ? clientOperations : directPortOperations;
    const channel = createChannel({
      port,
      scope,
      epoch,
      operations,
      apply: () => {},
    });
    if (from === "Project") {
      links.set(to, { channel, scope, epoch, seq: 0 });
    }
    return channel;
  },
  async bootstrap({ op, payload }) {
    await ensureCatalog();
    if (op === "create") {
      if (!payload?.name) return fault("invalid-input");
      candidateProject = await spawnProjectAsync();
      const created = candidateProject.create({ name: payload.name });
      if (!created.ok) return created;
      const opened = candidateProject.open(created.value);
      if (!opened.ok) return opened;
      candidateR = revisionFromSnapshot(opened.value);
      return ok({
        projectId: candidateR.projectId,
        sessionId: candidateR.sessionId,
        projectRevision: candidateR.projectRevision,
      });
    }
    if (op === "open") {
      candidateProject = await spawnProjectAsync();
      const opened = candidateProject.open(payload);
      if (!opened.ok) return opened;
      candidateR = revisionFromSnapshot(opened.value);
      return ok({
        projectId: candidateR.projectId,
        sessionId: candidateR.sessionId,
        projectRevision: candidateR.projectRevision,
      });
    }
    if (op === "decode") return fault("invalid-input");
    return fault("invalid-input");
  },
  decide({ scope, accept }) {
    if (!candidateR || candidateR.projectId !== scope.projectId ||
        candidateR.sessionId !== scope.sessionId) {
      return fault("stale");
    }
    if (accept) {
      activeProject = candidateProject;
      activeR = candidateR;
    }
    candidateProject = null;
    candidateR = null;
    return ok();
  },
  release() {
    links.clear();
    return ok();
  },
});
