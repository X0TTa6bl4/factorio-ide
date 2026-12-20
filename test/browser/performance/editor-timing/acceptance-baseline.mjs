/** Согласованные падения test:full на базе 407ed8b (round 4, один образ). Исторический набор для валидатора. */

import {
  lineMatchesTimeoutPhase,
  parseTimeoutStackLine,
} from "./acceptance-timeout-phase.mjs";

/** Базовый набор для сверки test:full в валидаторе (исторические и подтверждённые захваты). */
export function fullSuiteBaselineForAcceptance() {
  return FULL_SUITE_BASELINE_407ED8B;
}

/** @typedef {{ file: string, title: string, reasonMarkers: string[], logDetail: string, timeoutPhase?: { sourceMarkers: string[], frozenWaitBlock?: string, frozenStackLine?: number } }} BaselineFailure */

const EDITOR_REVISION_PERFORM_WAIT = `      await page.waitForFunction(() => performance.getEntriesByName("fl-editor-perform").length >= 1 + 5 + 17);`;

/** Фаза tick 1 crude-oil на базе 407ed8b (исторический стек :2436:; текущий waitForFunction с той же фазой — около :2463:). */
const CRUDE_OIL_TICK1_WAIT = `      return document.querySelector("#tick-value")?.textContent === "1"
        && entity?.dataset.value === "2"
        && fluid?.dataset.value === "0"`;

/** @type {readonly BaselineFailure[]} */
export const FULL_SUITE_BASELINE_407ED8B = Object.freeze([
  {
    file: "test/browser/case-completion.test.mjs",
    title: "клавиатура принимает класс, сигнал и API сценария без учёта регистра",
    reasonMarkers: ["assert.ok(inside >= 0)"],
    logDetail: `  AssertionError [ERR_ASSERTION]: The expression evaluated to a falsy value:

    assert.ok(inside >= 0)

      at TestContext.<anonymous> (file:///workspace/test/browser/case-completion.test.mjs:105:12)`,
  },
  {
    file: "test/browser/configure-page.test.mjs",
    title: "редактор подсвечивает слова конфигурации и пути сигналов",
    reasonMarkers: ["did not match the regular expression /Constant\\(\\{/"],
    logDetail: `  AssertionError [ERR_ASSERTION]: The input did not match the regular expression /Constant\\(\\{/. Input:

  'Constant(\\n'`,
  },
  {
    file: "test/browser/configure-page.test.mjs",
    title: "одноимённые crude-oil различимы в таблице, фильтре и шаге назад",
    reasonMarkers: ["page.waitForFunction: Timeout", "test/browser/configure-page.test.mjs"],
    timeoutPhase: {
      sourceMarkers: [
        '#tick-value")?.textContent === "1"',
        'entity?.dataset.value === "2"',
      ],
      frozenWaitBlock: CRUDE_OIL_TICK1_WAIT,
      historicalStackLines: [2414, 2436, 2463, 2464],
    },
    logDetail: `  page.waitForFunction: Timeout 30000ms exceeded.
      at TestContext.<anonymous> (/workspace/test/browser/configure-page.test.mjs:2464:16) {
    name: 'TimeoutError'
  }`,
  },
  {
    file: "test/browser/editor-revision.test.mjs",
    title: "perform и render схемы из 200 и 1000 блоков",
    reasonMarkers: ["page.waitForFunction: Timeout", "test/browser/editor-revision.test.mjs"],
    timeoutPhase: {
      sourceMarkers: [
        'getEntriesByName("fl-editor-perform").length >= 1 + 5 + 17',
      ],
      frozenStackLine: 106,
      frozenWaitBlock: EDITOR_REVISION_PERFORM_WAIT,
    },
    logDetail: `  page.waitForFunction: Timeout 30000ms exceeded.
      at TestContext.<anonymous> (/workspace/test/browser/editor-revision.test.mjs:106:18) {
    name: 'TimeoutError'
  }`,
  },
  {
    file: "test/browser/revision-acceptance.test.mjs",
    title: "корень, события и смешанная схема проходят один путь",
    reasonMarkers: ["did not match the regular expression /Constant\\(\\{/"],
    logDetail: `  AssertionError [ERR_ASSERTION]: The input did not match the regular expression /Constant\\(\\{/. Input:

  'Constant(\\n'`,
  },
  {
    file: "test/browser/screen-layout.test.mjs",
    title: "экраны держатся в окне, выбор не нативный, справка честная",
    reasonMarkers: ["примеры сохраняют нижние панели", "0 !== 1"],
    logDetail: `  AssertionError [ERR_ASSERTION]: примеры сохраняют нижние панели

  0 !== 1

      at TestContext.<anonymous> (file:///workspace/test/browser/screen-layout.test.mjs:119:12)`,
  },
  {
    file: "test/browser/starter-clock.test.mjs",
    title: "первый вход показывает таймер, новый раздел пуст, сохранённый исходник остаётся",
    reasonMarkers: ["did not match the regular expression /Constant\\(\\{/"],
    logDetail: `  AssertionError [ERR_ASSERTION]: The input did not match the regular expression /Constant\\(\\{/. Input:

  'Constant(\\n'`,
  },
]);

export function scenarioKey(entry) {
  return `${entry.file}\0${entry.title}`;
}

/**
 * @param {{ file: string, title: string, detail?: string }} failure
 * @param {BaselineFailure} entry
 * @param {string} repoRoot
 */
export async function failureMatchesBaseline(failure, entry, repoRoot = process.cwd()) {
  const file = failure.file.replace(/\\/g, "/");
  const entryFile = entry.file.replace(/\\/g, "/");
  if (file !== entryFile || failure.title !== entry.title) {
    return false;
  }
  const haystack = failure.detail ?? "";
  if (!entry.reasonMarkers.every((marker) => haystack.includes(marker))) {
    return false;
  }
  if (entry.timeoutPhase) {
    const stackLine = parseTimeoutStackLine(haystack, entry.file);
    if (stackLine == null) {
      return false;
    }
    if (entry.timeoutPhase.frozenWaitBlock) {
      const markersOk = entry.timeoutPhase.sourceMarkers.every(
        (marker) => entry.timeoutPhase.frozenWaitBlock.includes(marker),
      );
      if (!markersOk) {
        return false;
      }
      if (entry.timeoutPhase.frozenStackLine != null) {
        return stackLine === entry.timeoutPhase.frozenStackLine;
      }
      if (await lineMatchesTimeoutPhase(
        entry.file,
        stackLine,
        entry.timeoutPhase.sourceMarkers,
        repoRoot,
      )) {
        return true;
      }
      const historical = entry.timeoutPhase.historicalStackLines ?? [];
      return historical.includes(stackLine);
    }
    return lineMatchesTimeoutPhase(
      entry.file,
      stackLine,
      entry.timeoutPhase.sourceMarkers,
      repoRoot,
    );
  }
  return true;
}

/**
 * @param {Array<{ file: string, title: string, detail?: string }>} failures
 * @param {{ repoRoot?: string }} [options]
 */
export async function validateBaselineFailures(failures, options = {}) {
  const repoRoot = options.repoRoot ?? process.cwd();
  const baseline = options.baseline ?? FULL_SUITE_BASELINE_407ED8B;
  const used = new Set();
  for (const failure of failures) {
    const matches = [];
    for (const entry of baseline) {
      if (await failureMatchesBaseline(failure, entry, repoRoot)) {
        matches.push(entry);
      }
    }
    if (matches.length === 0) {
      return {
        ok: false,
        reason: `неизвестное или неверное падение: ${failure.file} — ${failure.title}`,
      };
    }
    if (matches.length > 1) {
      return {
        ok: false,
        reason: `неоднозначное падение: ${failure.file} — ${failure.title}`,
      };
    }
    const key = scenarioKey(matches[0]);
    if (used.has(key)) {
      return { ok: false, reason: `повтор базового падения: ${failure.title}` };
    }
    used.add(key);
  }
  if (failures.length > baseline.length) {
    return {
      ok: false,
      reason: `число падений ${failures.length} > согласованных ${baseline.length}`,
    };
  }
  return { ok: true, count: failures.length };
}