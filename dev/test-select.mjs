import { realpathSync, statSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { runSelection } from "./test-execution.mjs";

function selectTests(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      file: { type: "string", multiple: true },
      name: { type: "string", multiple: true },
      list: { type: "boolean" },
    },
  });
  const files = new Set([...(values.file ?? []), ...positionals].map(file => path.normalize(file)));
  if (!files.size) throw new Error("Укажите хотя бы один файл через --file <путь>.");
  const names = new Set(values.name);
  for (const name of names) {
    if (!name.trim()) throw new Error("Пустое имя теста в --name.");
  }
  for (const file of files) {
    const inTestDirectory = file.startsWith("test/unit/") || file.startsWith("test/browser/");
    if (!inTestDirectory || !file.endsWith(".test.mjs") ||
        !statSync(file, { throwIfNoEntry: false })?.isFile() || realpathSync(file) !== path.resolve(file)) {
      throw new Error(`Неизвестный файл тестов: ${file}`);
    }
  }
  return {
    unit: [...files].filter(file => file.startsWith("test/unit/")),
    browser: [...files].filter(file => file.startsWith("test/browser/")),
    names: [...names],
    list: values.list,
  };
}

async function runSelectedTests({ unit, browser, names, list }) {
  if (list) {
    console.log([...unit, ...browser].join("\n"));
    return 0;
  }
  return runSelection({ unit, browser, names, requiredFiles: [...unit, ...browser] });
}

let selection;
try {
  selection = selectTests(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
process.exitCode = await runSelectedTests(selection);
