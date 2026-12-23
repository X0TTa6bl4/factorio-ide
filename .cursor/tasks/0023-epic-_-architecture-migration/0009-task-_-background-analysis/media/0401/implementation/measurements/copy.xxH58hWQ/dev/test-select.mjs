import { realpathSync, statSync } from "node:fs";
import path from "node:path";
import { run } from "node:test";
import { spec } from "node:test/reporters";
import { parseArgs } from "node:util";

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
  const missing = new Set(names);
  const patterns = names.map(name => "^" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$");
  let failed = false;
  const groups = [
    { files: unit, execArgv: [] },
    { files: browser, execArgv: ["--import=./test/browser/playwright-test-setup.mjs"] },
  ];
  for (const { files, execArgv } of groups) {
    if (!files.length) continue;
    const tests = run({
      files,
      concurrency: 1,
      execArgv,
      testNamePatterns: patterns.length ? patterns : undefined,
    });
    // Node 22 засчитывает файл без совпадений как успешный тест и включает его в итоги.
    let hasEmptyFile = false;
    const results = tests.filter(({ type, data }) => {
      if (type === "test:pass" && data.line === 1 && data.column === 1 && files.includes(data.name)) {
        hasEmptyFile = true;
        if (!names.length) {
          console.error(`В файле нет тестов: ${data.name}`);
          failed = true;
        }
        return false;
      }
      if (hasEmptyFile && type === "test:diagnostic" && !data.file) return false;
      if (type === "test:fail") failed = true;
      if ((type === "test:pass" || type === "test:fail") && !data.skip && !data.todo) {
        missing.delete(data.name);
      }
      return true;
    });
    for await (const chunk of results.compose(spec)) process.stdout.write(chunk);
  }
  for (const name of missing) console.error(`Тест не выполнен: ${name}`);
  return failed || missing.size ? 1 : 0;
}

let selection;
try {
  selection = selectTests(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
process.exitCode = await runSelectedTests(selection);
