import { prepareCircuit } from "./circuit.js";
import { createSimulation } from "./simulation.js";

export const Engine = Object.freeze({
  createCircuit(definition, facts) {
    return prepareCircuit(definition, facts, createSimulation);
  },
});
