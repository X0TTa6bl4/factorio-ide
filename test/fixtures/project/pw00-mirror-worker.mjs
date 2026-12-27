import { bindWorker, createChannel } from "../../../src/workers/index.js";
import { check } from "../workers/observe.mjs";
import { modeObservation } from "./pw-delivery.mjs";
import { ok } from "./pw-product-expectations.mjs";
import { serveProbe } from "./pw-bootstrap-tools.mjs";

const role = new URL(location.href).searchParams.get("role");
let state;
serveProbe((action, args) => {
  if (action === "mode") return modeObservation(args.cell);
  check(action === "state", action);
  return state;
});

bindWorker({
  connect({ role: local, scope, epoch, from, to, port }) {
    check(local === role && from === "Project" && to === role, "роль зеркала");
    const snapshot = {
      type: "change",
      validate: (data) => typeof data?.text === "string",
      handle(payload, ctx) {
        state = {
          text: payload.text, revision: payload.revision, lastEpoch: ctx.header.epoch,
          lastHeader: { ...ctx.header, operationId: ctx.operationId },
        };
        return ok();
      },
    };
    return createChannel({ port, scope, epoch, operations: { snapshot }, apply() {} });
  },
});
