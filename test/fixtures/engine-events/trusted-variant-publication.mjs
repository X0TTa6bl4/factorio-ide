import { buildEwStationProgram } from "./ew-station-program.mjs";
import { buildEw01SyntaxProgram } from "./program-ew01-syntax-sample.mjs";
import { buildEw03Program } from "./program-ew03-discard.mjs";
import { buildEw05LoopProgram } from "./program-ew05-loop.mjs";
import { buildEw06MethodLoopProgram } from "./program-ew06-method-loop.mjs";
import { buildEw07MapProgram } from "./program-ew07-map.mjs";
import { buildEw08ConstructorLoopProgram, buildEw08DualInstanceProgram } from "./program-ew08-instances.mjs";
import { EW09_INVALID_KEYS, buildEw09StateProgram } from "./program-ew09-state.mjs";
import { EW10_VIOLATIONS, buildEw10Program } from "./program-ew10-forbidden.mjs";
import { EW11_MUTATIONS, EW11_EXPORTS, brokenExport } from "./program-ew11-tamper.mjs";
import { buildEw14BudgetProgram } from "./program-ew14-custom-budget.mjs";

export const cases = {
  "EW-01": ["station", "syntax"],
  "EW-02": ["next", "bad-base"],
  "EW-03": ["discard"],
  "EW-04": ["normal", "error", "held"],
  "EW-05": [99998, 99999, 100000],
  "EW-06": [99997, 99998, 99999],
  "EW-07": [0, 1, 2],
  "EW-08": [99998, 99999, 100000, "dual", "fresh"],
  "EW-09": EW09_INVALID_KEYS,
  "EW-10": ["own", ...EW10_VIOLATIONS],
  "EW-11": [...EW11_MUTATIONS, ...EW11_EXPORTS],
  "EW-12": ["station", "blocked", "byte"],
  "EW-13": ["no-confirmation", "supplier-off", "untrusted", "foreign-origin", "foreign-port"],
  "EW-14": ["edge", "constructor", "main"],
};

// Фабрики фиксированных программ вызываются независимо на сервере и в Worker клиента.
// Ни id варианта, ни фабрики другого варианта гостевому origin не передаются.
export function programFor(testId, kind) {
  if (!cases[testId].includes(kind)) throw new Error(testId + "/" + kind);
  if (kind === "syntax") return buildEw01SyntaxProgram();
  switch (testId) {
    case "EW-03": return buildEw03Program();
    case "EW-05": return buildEw05LoopProgram(kind);
    case "EW-06": return buildEw06MethodLoopProgram(kind);
    case "EW-07": return buildEw07MapProgram(kind);
    case "EW-08":
      if (kind === "dual") return buildEw08DualInstanceProgram(99999);
      if (kind !== "fresh") return buildEw08ConstructorLoopProgram(kind);
      break;
    case "EW-09": return buildEw09StateProgram(kind);
    case "EW-10": return buildEw10Program(kind);
    case "EW-11":
      if (EW11_EXPORTS.includes(kind)) return brokenExport(kind);
      break;
    case "EW-14": return buildEw14BudgetProgram({
      constructorLoops: kind === "constructor" ? 2 : 1,
      mainLoops: kind === "main" ? 3 : 2,
    });
  }
  return buildEwStationProgram();
}

export const joined = (program) => program.modules.map(({ code }) => code).join("\n");
export async function seal(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value, (_, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map((name) => [name, item[name]])) : item));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
