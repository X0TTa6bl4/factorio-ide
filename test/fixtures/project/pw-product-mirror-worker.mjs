import { bindWorker, createChannel } from "../../../src/workers/index.js";
import { check } from "../workers/observe.mjs";
import { serveProbe } from "./pw-bootstrap-tools.mjs";
import { modeObservation, watchPort } from "./pw-delivery.mjs";
import { exact, fault, ok, scopeOf } from "./pw-product-expectations.mjs";
import { checkLargeSnapshot } from "./pw-pt12-delivery.mjs";

const role = new URL(location.href).searchParams.get("role");
let receiver;

// Только потребитель опубликованных дельт для плоских примеров PW.
// Назначение ID, выбор позиции и вычисление ревизий остаются у Project.
function consume(state, { applied, documents, projectRevision, nodeId }) {
  const rows = state.content.tree;
  const index = rows.findIndex((s) => s.id === (applied.id ?? applied.patch?.sectionId));
  check(index >= 0, "адрес узла");
  const node = rows[index];
  switch (applied.type) {
    case "text": {
      const { kind, edits } = applied.patch;
      check(edits.length === 1, "одна замена PW");
      const [{ from, to, insert }] = edits;
      node[kind] = node[kind].slice(0, from) + insert + node[kind].slice(to);
      break;
    }
    case "copySection":
      rows.splice(applied.index, 0, { ...node, id: nodeId, name: applied.name });
      break;
    case "setScope": node.scope = applied.scope; break;
    case "move": rows.splice(applied.index, 0, ...rows.splice(index, 1)); break;
    case "remove":
      rows.splice(index, 1);
      state.documents = state.documents.filter((d) => d.sectionId !== applied.id);
      break;
    default: throw new Error(applied.type);
  }
  for (const doc of documents) {
    const i = state.documents.findIndex((d) => d.sectionId === doc.sectionId && d.kind === doc.kind);
    if (i < 0) state.documents.push(structuredClone(doc));
    else state.documents[i] = structuredClone(doc);
  }
  if (applied.type === "move") {
    state.documents = rows.flatMap((s) => state.documents.filter((d) => d.sectionId === s.id));
  }
  state.projectRevision = projectRevision;
}

function attach(port, scope, epoch) {
  const tap = watchPort(port);
  const decisions = [];
  const dropped = [];
  let state;
  let saved;
  let large = false;

  function operation(op) {
    return {
      type: "change",
      validate: (data) => !!data && typeof data === "object",
      handle(payload, { header, operationId }) {
        const before = structuredClone(payload);
        let result;
        if (payload.projectId !== scope.projectId || payload.sessionId !== scope.sessionId) {
          result = fault("stale");
        } else if (op === "snapshot") {
          state = structuredClone(payload);
          large = state.content.tree.length > 2;
          result = ok();
        } else if (payload.previous !== state?.projectRevision) {
          result = fault("base-mismatch");
        } else {
          consume(state, payload);
          result = ok();
        }
        decisions.push({ op, header, operationId, payload: before, result, revision: state?.projectRevision });
        return result;
      },
    };
  }

  function inspect(action, args) {
    switch (action) {
      case "progress":
        return {
          revision: state?.projectRevision, held: tap.delayed.length, dropped: dropped.length,
          acks: tap.log.filter((e) => e.kind === "receive" && e.packet.kind === "ack").length,
          replies: tap.log.filter((e) => e.kind === "send" && e.packet.kind === "reply").length,
        };
      case "inspect":
        check(!large && !args?.large, "крупный снимок остаётся в фоне");
        return { log: tap.log, state, decisions, dropped, delayed: tap.delayed };
      case "large": {
        check(large, "крупная база");
        const verified = checkLargeSnapshot(state, scope, args);
        // Payload начального снимка проверяется целиком здесь же, до выдачи меток.
        const snapshots = decisions.filter((d) => d.op === "snapshot");
        exact(snapshots.length, 1, "число обработанных баз");
        checkLargeSnapshot(snapshots[0].payload, scope, { ...args, revision: 0, text: "AB" });
        const log = tap.log.slice(args.start).map((entry) => {
          if (entry.packet.op !== "snapshot" || entry.packet.kind !== "request") return entry;
          const { payload, ...packet } = entry.packet;
          return { kind: entry.kind, packet };
        });
        return { verified, log, headers: decisions.map(({ header, operationId }) => ({ header, operationId })) };
      }
      case "save": saved = structuredClone(state); return;
      case "rollback":
        check(saved && saved.projectRevision === 7, "сохранённая r7");
        state = structuredClone(saved);
        return;
      case "hold-sync": tap.pause = (packet) => packet.kind === "request" && packet.op === "snapshot"; return;
      case "resume": tap.release(); return;
      case "lose-first":
        tap.drop = (packet) => {
          if (packet.op !== "change" || packet.kind !== "reply" || dropped.length) return false;
          dropped.push(structuredClone(packet));
          return true;
        };
        return;
      case "damage-first":
        tap.damage = (packet) => {
          if (packet.op !== "change" || packet.kind !== "request") return;
          tap.damage = null;
          packet.payload.applied.patch.edits[0].insert = "B";
        };
        return;
      default: throw new Error("проба " + action);
    }
  }

  receiver = inspect;
  return createChannel({
    port, scope, epoch,
    operations: { snapshot: operation("snapshot"), change: operation("change") },
    apply() {},
  });
}

serveProbe((action, args) => {
  if (action === "mode") return modeObservation(args.cell);
  check(receiver, "ожидается подключение " + role);
  return receiver(action, args);
});

bindWorker({
  connect({ role: local, from, to, port, scope, epoch }) {
    check(local === role && from === "Project" && to === role, "адресат");
    return attach(port, scopeOf(scope), epoch);
  },
});
