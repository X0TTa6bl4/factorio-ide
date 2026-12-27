import { buildProgramV1, buildEventsModuleSource } from "./native-program-v1.mjs";
import { SIGNAL_A } from "./station.mjs";

const output = JSON.stringify(SIGNAL_A);
const forbidden = {
  inherited: 'ctx.key(ctx.self, "toString");',
  prototype: 'ctx.key(ctx.self, "__proto__");',
  constructor: 'ctx.key(ctx.self, "constructor");',
  controller: 'ctx.key(ctx.self, "controller");',
  budget: 'ctx.key(ctx.self, "budget");',
  "peer-field": 'ctx.public("S.Peer", "secret");',
  "write-input": 'ctx.network("r.storage").set(' + output + ', 1);',
  "undeclared-network": 'ctx.network("r.undeclared");',
  "init-network": 'ctx.network("r.storage");',
  "init-mail": 'ctx.self.messages.getNew();',
};
export const EW10_VIOLATIONS = Object.freeze(Object.keys(forbidden));

export function buildEw10Program(kind) {
  const init = ["ctx.charge();", "ctx.self.n = 17;"];
  const main = ["ctx.charge();", 'ctx.self.readN = ctx.self[ctx.key(ctx.self, "n")];'];
  if (kind !== "own") {
    if (!Object.hasOwn(forbidden, kind)) throw new Error(kind);
    (kind.startsWith("init-") ? init : main).push(forbidden[kind], "accessReturned();");
  }
  return buildProgramV1({
    code: buildEventsModuleSource([
      { entry: "Access", deviceId: "access", initBody: init, mainBody: main },
      { entry: "Peer", deviceId: "peer", initBody: ["ctx.charge();", "ctx.self.secret = 42;"],
        mainBody: ["ctx.charge();"] },
    ], ["function accessReturned() {}"]),
    documentText: "// controlled API call " + kind, documentFrom: 0,
    entries: [
      { entry: "Access", deviceId: "access", sectionId: "s", publicFields: ["n"],
        networks: [{ path: "r.storage", networkId: "R", directions: ["in"] }],
        peers: [{ path: "S.Peer", deviceId: "peer" }] },
      { entry: "Peer", deviceId: "peer", sectionId: "s", publicFields: [], networks: [], peers: [] },
    ],
  });
}
