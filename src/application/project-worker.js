import { Catalog } from "../catalog/index.js";
import { createProject } from "../project/index.js";
import { bindWorker, createChannel } from "../workers/index.js";

const ok = (value = null) => ({ ok: true, value });
const fault = (code) => ({ ok: false, error: { code, retryable: false } });
const scopeOf = ({ projectId, sessionId }) => ({ projectId, sessionId });
const matches = (owner, scope) => owner?.projectId === scope.projectId && owner.sessionId === scope.sessionId;

let active;
let candidate;
let loading;

async function loadCatalogFile(path, signal) {
  const response = await fetch(new URL("../../" + path, import.meta.url), { signal });
  if (!response.ok) throw new Error("Не удалось загрузить каталог");
  return response.json();
}

async function bootstrap({ op, payload }) {
  loading?.abort();
  if (op !== "create" && op !== "open") return fault("invalid-input");
  const profile = op === "create" ? "base" : payload?.profile;
  const controller = new AbortController();
  loading = controller;
  try {
    const catalog = await Catalog.open(profile, (path) => loadCatalogFile(path, controller.signal));
    if (controller.signal.aborted) return fault("cancelled");
    if (!catalog.ok) return catalog;

    // open меняет состояние экземпляра. До decide действующий Project остаётся
    // доступным на прежних портах даже при открытии того же projectId.
    const created = createProject({ version: catalog.value.version });
    if (!created.ok) return created;
    const project = created.value;
    const content = op === "create" ? project.create(payload) : ok(payload);
    if (!content.ok) return content;
    const opened = project.open(content.value);
    if (!opened.ok) return opened;
    const { projectId, sessionId, projectRevision } = opened.value;
    candidate = { projectId, sessionId, projectRevision, project, mirrors: new Set() };
    return ok({ projectId, sessionId, projectRevision });
  } finally {
    if (loading === controller) loading = undefined;
  }
}

function fields(...keys) {
  return (input) => input !== null && typeof input === "object" && !Array.isArray(input) &&
    Object.keys(input).length === keys.length && keys.every((key) => Object.hasOwn(input, key));
}

function clientOperations(owner) {
  const { project } = owner;
  function query(method, ...keys) {
    return {
      type: "read",
      validate: fields("projectRevision", ...keys),
      handle: (input, { header }) => project[method]({ ...input, ...scopeOf(header) }),
    };
  }

  return {
    read: query("read", "sectionId", "kind", "from", "to"),
    children: query("children", "parentId", "offset", "limit"),
    findSection: query("findSection", "name"),
    apply: {
      type: "change",
      validate: fields("change"),
      handle({ change }, { header, operationId }) {
        const result = project.apply({ ...scopeOf(header), operationId, change });
        // Повтор operationId возвращает прежний успех с changed=true.
        // Только переход с текущей ревизии даёт новую публикацию.
        if (result.ok && result.value.changed && result.value.previous === owner.projectRevision) {
          owner.projectRevision = result.value.projectRevision;
          for (const publish of owner.mirrors) publish(result.value);
        }
        return result;
      },
    },
  };
}

// На прямом порту Project только отправляет команды. Обработчиков встречных
// запросов здесь нет. Полные данные и дельты даёт сам экземпляр Project.
const mirrorOperations = {
  snapshot: {
    type: "change",
    validate: fields("projectId", "sessionId", "projectRevision", "documents", "content"),
  },
  change: {
    type: "change",
    validate: (delta) => delta.changed === true && delta.projectRevision === delta.previous + 1,
  },
};

function connectMirror(owner, scope, epoch, port) {
  let seq = 0;
  let confirmed = null;
  let inFlight = null;
  let closed = false;
  const pending = new Map();
  const channel = createChannel({
    port, scope, epoch, operations: mirrorOperations,
    apply(result) {
      if (result.ok && result.value !== null) throw new Error("Некорректное подтверждение зеркала");
      confirmed = result.ok ? inFlight : null;
    },
    onTransportError: lost,
  });

  function close(reason) {
    if (closed) return;
    closed = true;
    owner.mirrors.delete(publish);
    pending.clear();
    port.removeEventListener("close", lost);
    channel.close(reason);
  }

  function lost() {
    close("worker-lost");
  }

  async function deliver() {
    while (!closed && active === owner && confirmed !== owner.projectRevision) {
      const sync = confirmed === null;
      let payload;
      if (sync) {
        const snapshot = owner.project.snapshot({ ...scope, projectRevision: owner.projectRevision });
        if (!snapshot.ok) return close(snapshot.error.code);
        payload = snapshot.value;
        // Снимок включает всё, что было принято до его создания. Более новые
        // правки остаются в pending на время ожидания решения этого адресата.
        pending.clear();
      } else {
        payload = pending.get(confirmed);
        if (!payload) return close("gap");
        pending.delete(confirmed);
      }

      inFlight = payload.projectRevision;
      const result = await channel.request({
        ...scope, epoch, protocol: 1, lane: "mirror", seq: ++seq, generation: 0,
        kind: "request", requestId: crypto.randomUUID(),
        op: sync ? "snapshot" : "change",
        operationId: sync ? crypto.randomUUID() : payload.operationId,
        payload,
      });
      inFlight = null;
      // Workers завершает request после обработки Reply и отправки Ack.
      // При gap нужна новая пара портов с начальной синхронизацией.
      if (!result.ok && (sync || result.error.code !== "base-mismatch")) {
        return close(result.error.code);
      }
    }
  }

  function publish(delta) {
    if (delta) pending.set(delta.previous, delta);
    if (inFlight === null) deliver().catch(lost);
  }

  port.addEventListener("close", lost);
  owner.mirrors.add(publish);
  publish();
  return { close };
}

bindWorker({
  bootstrap,
  decide({ scope, accept }) {
    if (!matches(candidate, scope)) return fault("stale");
    if (accept) active = candidate;
    candidate = undefined;
    return ok();
  },
  connect({ role, scope, epoch, from, to, port, cancellation }) {
    if (role !== "Project" || !matches(active, scope)) {
      throw new Error("Недопустимый порт Project");
    }
    if (from === "Application" && to === role) {
      return createChannel({ port, scope, epoch, cancellation, operations: clientOperations(active) });
    }
    if (from === role && (to === "Editor" || to === "Analysis")) {
      return connectMirror(active, scope, epoch, port);
    }
    throw new Error("Недопустимое направление Project");
  },
  release() {
    loading?.abort();
    active = candidate = undefined;
  },
});
