/**
 * Фрагменты dev/commands.mjs для сверки быстрого набора (RUN-F4-FAST / RUN-F4-BREAK).
 */

/** Все быстрые корни — совпадает с реестром при полной регистрации. */
export const SNIPPET_FAST_ALL_NODE_ROOTS = `
if (command === "test") {
  let code = await runTests("test/unit");
  code ||= await runTests("test/module");
  code ||= await runTests("test/viewmodel");
  code ||= await runTests("test/contract");
  process.exit(code);
}
`;

/** Только unit — расходится с полным быстрым реестром. */
export const SNIPPET_FAST_UNIT_ONLY = `
if (command === "test") {
  process.exit(await runTests("test/unit"));
}
`;

/** Токен suite:fast в комментарии при фактическом runTests unit — не подмена реестра. */
export const SNIPPET_FAST_TOKEN_COMMENT_UNIT_ONLY = `
if (command === "test") {
  // suite: "fast" — планировщик должен читать runTests, не комментарий
  process.exit(await runTests("test/unit"));
}
`;

/** Планировщик suite:fast по реестру (включая служебные пути в переданном наборе). */
export const SNIPPET_SELECT_RUNNER_FAST = `
if (command === "test") {
  await selectRunnerTests(registry, { suite: "fast" });
}
`;

/**
 * Четыре быстрых корня и повтор одного.
 * После Set состав совпадает с полным быстрым реестром; дубль виден только до Set.
 */
export const SNIPPET_FAST_DUPLICATE_UNIT_ROOT = `
if (command === "test") {
  let code = await runTests("test/unit");
  code ||= await runTests("test/module");
  code ||= await runTests("test/viewmodel");
  code ||= await runTests("test/contract");
  code ||= await runTests("test/unit");
  process.exit(code);
}
`;

export const INJECTED_FAST_FIXTURE_ENTRY = {
  path: "test/fixtures/runner-acceptance/injected-fast.test.mjs",
  level: "unit",
  executionProfile: "node",
  areas: [],
};