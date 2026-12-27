import { buildEwStationProgram } from "./ew-station-program.mjs";

export const EW11_MUTATIONS = ["code", "original", "peer", "ports"];
export const EW11_EXPORTS = ["missing-main", "swapped", "device-mismatch", "extra", "missing-entry"];

export function brokenExport(kind) {
  const program = buildEwStationProgram();
  const module = program.modules[0];
  const at = module.code.indexOf("export const events = [");
  const table = module.code.slice(at).match(/  \{\n[^}]+\},\n/g);
  const [first, second] = table;
  const rows = {
    "missing-main": [first.replace("    main: main_sender,\n", ""), second],
    swapped: [second, first],
    "device-mismatch": [first.replace('"sender"', '"foreign"'), second],
    extra: [first, second, second],
    "missing-entry": [first],
  };
  module.code = module.code.slice(0, at) + "export const events = [\n" + rows[kind].join("") + "];";
  module.map[0].generated.to = module.code.length;
  return program;
}

// Согласованную Definition намеренно меняем только на транспортной стороне.
export function tamper(definition, kind) {
  const { modules: [module], entries: [sender] } = definition.program;
  switch (kind) {
    case "code": module.code = module.code.replace("self.n + 1", "self.n + 2"); break;
    case "original": module.map[0].original.from++; break;
    case "peer": sender.peers[0].deviceId = "sender"; break;
    case "ports":
      sender.networks[0].networkId = "O";
      sender.networks[1].networkId = "R";
      definition.devices.find(({ id }) => id === "sender").output = ["R"];
      break;
    default: throw new Error(kind);
  }
}
