import { state, change } from "./prepared-station-changes.mjs";

export const prepareDiscard = [state("probe", { nested: { count: 0 }, old: 4 })];
export const firstDiscard = [change(state("probe", { nested: { count: 1 } }, ["old"]))];
export const nextDiscard = [change(state("probe", { nested: { count: 2 } }, ["old"]))];
