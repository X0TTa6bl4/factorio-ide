import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { discoverCases, localPath, runPlan } from "./test-plan.mjs";

export async function runPlanCli(args) {
  const { values, tokens } = parseArgs({
    args, tokens: true,
    options: {
      discover: { type: "boolean" }, root: { type: "string", multiple: true },
      plan: { type: "string" }, events: { type: "string" }, results: { type: "string" },
    },
  });
  const names = tokens.filter(t => t.kind === "option" && t.name !== "root").map(t => t.name);
  if (new Set(names).size !== names.length) throw Error("Повтор параметра test:plan");
  if (values.discover) {
    if (names.length !== 1) throw Error("--discover принимает только --root");
    const cases = discoverCases(values.root ?? ["test"]);
    console.log(JSON.stringify({ schema: 1, cases }, null, 2));
    return { exitCode: 0 };
  }
  if (!values.plan || !values.events || values.root) throw Error("test:plan требует --plan и --events [--results]");
  const plan = JSON.parse(readFileSync(localPath(process.cwd(), values.plan), "utf8"));
  const result = await runPlan(plan, {
    eventsPath: values.events, resultsPath: values.results, progress: line => process.stdout.write(line),
  });
  if (result.mismatch.length) console.error(JSON.stringify(result.mismatch));
  return { exitCode: result.ok ? 0 : 1, result };
}
