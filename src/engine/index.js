import { getCombinatorTypes, getOperations, getSchema, prepareCircuit } from "./circuit.js";
import { createSimulation } from "./simulation.js";

export const Engine = Object.freeze({
  getCombinatorTypes,
  getSchema,
  getOperations,
  createCircuit(definition, facts) {
    return prepareCircuit(definition, facts, createSimulation);
  },
});
