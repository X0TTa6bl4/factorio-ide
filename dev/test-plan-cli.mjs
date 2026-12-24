import path from "node:path";
import { runPlan } from "./test-plan.mjs";
import { readFileSync, writeFileSync } from "node:fs";

const workspace = () => process.cwd();

function parseArgs(argv) {
  const out = { plan: null, events: null, results: null };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--plan") out.plan = argv[++i];
    else if (token === "--events") out.events = argv[++i];
    else if (token === "--results") out.results = argv[++i];
  }
  return out;
}

export async function runPlanCli(argv) {
  const args = parseArgs(argv);
  if (!args.plan || !args.events) {
    return { exitCode: 2, message: "test:plan требует --plan и --events" };
  }
  const cwd = workspace();
  const planPath = path.resolve(cwd, args.plan);
  const eventsPath = path.resolve(cwd, args.events);
  const resultsPath = args.results ? path.resolve(cwd, args.results) : null;
  const plan = JSON.parse(readFileSync(planPath, "utf8"));
  writeFileSync(eventsPath, "");
  const result = await runPlan(plan, { cwd, eventsPath, resultsPath });
  return { exitCode: result.ok ? 0 : 1, result };
}