import { bindWorker, createChannel } from "../../../src/workers/index.js";
import { check, wait } from "../workers/observe.mjs";
import { id, packet } from "../workers/simulation-inputs.mjs";

const ok = (value = null) => ({ ok: true, value });
const operation = (type, handle) => ({ type, handle, validate: () => true });
let direct;

function sender({ port, scope, epoch }) {
  let seq = 0;
  const channel = createChannel({
    port, scope, epoch,
    operations: { load: operation("change") },
    apply: () => {},
  });
  return { channel, scope, epoch, nextSeq: () => ++seq };
}

bindWorker({
  connect(link) {
    check(link.role === "Analysis", "роль Analysis");
    if (link.from === "Analysis") {
      direct = sender(link);
      return direct.channel;
    }
    return createChannel({
      ...link,
      operations: {
        publish: operation("read", async (input) => {
          const definition = input.definition;
          check(definition?.schemeId, "definition.schemeId");
          const analysisId = input.analysisId ?? id();
          const load = packet(direct.scope, direct.epoch, "load", {
            ...direct.scope,
            projectRevision: input.projectRevision,
            analysisId,
            schemeId: definition.schemeId,
            definition,
          }, true, "load", direct.nextSeq());
          return wait(direct.channel.request(load), "load");
        }),
      },
    });
  },
  release() { return ok(); },
});
