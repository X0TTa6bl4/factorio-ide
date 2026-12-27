import { getCombinatorTypes, getOperations, getSchema, prepareCircuit } from "./circuit.js";
import { createSimulation } from "./simulation.js";
import { createEventRuntime } from "./event-runtime.js";

export { stepSimulation } from "./simulation.js";

export const Engine = Object.freeze({
  getCombinatorTypes,
  getSchema,
  getOperations,
  createEventRuntime,
  createCircuit(definition, facts) {
    return prepareCircuit(definition, facts, createSimulation);
  },
});
