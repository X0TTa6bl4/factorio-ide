/** Замеры интерфейса редактора через Playwright. */

import { summary } from "./stats.mjs";
import { ISOLATED_STORAGE_INIT } from "./storage-init.mjs";

const DEFAULT_REPS = 7;
const EVENTS_HEAVY_FORMAT_LINES = 120;
const CONTEXT_CLOSE_TIMEOUT_MS = 30_000;

export async function raceWithAttemptTimeout(label, attemptTimeoutMs, action, { onTimeout } = {}) {
  if (attemptTimeoutMs <= 0) return action();
  let timeoutId;
  let timedOut = false;
  let actionPromise;
  try {
    actionPromise = action();
    return await Promise.race([
      actionPromise,
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
          timedOut = true;
          reject(new Error(`Таймаут ${attemptTimeoutMs} мс: ${label}`));
        }, attemptTimeoutMs);
      }),
    ]);
  } catch (error) {
    if (timedOut && onTimeout) {
      await onTimeout();
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    if (timedOut && actionPromise) {
      actionPromise.catch(() => {});
    }
  }
}

async function closeMeasureContext(context, label, attemptTimeoutMs) {
  if (!context) return;
  const closeLimit = attemptTimeoutMs > 0
    ? Math.min(attemptTimeoutMs, CONTEXT_CLOSE_TIMEOUT_MS)
    : CONTEXT_CLOSE_TIMEOUT_MS;
  try {
    await raceWithAttemptTimeout(
      `закрытие ${label}`,
      closeLimit,
      () => context.close(),
    );
  } catch (error) {
    throw new Error(`Сбой закрытия контекста (${label}): ${error.message}`);
  }
}

function prepareFailureError(phase, { width, height }, cause, closeError) {
  const viewport = width != null && height != null ? `, viewport ${width}×${height}` : "";
  let message = `Сбой подготовки стенда (${phase}${viewport}): ${cause.message}`;
  if (closeError) {
    message += `; ${closeError.message}`;
  }
  const error = new Error(message);
  error.cause = cause;
  return error;
}

export async function openEditorTimingPage(
  browser,
  origin,
  { width, height },
  { attemptTimeoutMs = 0 } = {},
) {
  const viewport = { width, height };
  const viewportLabel = `${width}×${height}`;
  let context;
  try {
    context = await browser.newContext({ viewport });
  } catch (error) {
    throw error;
  }

  let phase = "инициализация";
  try {
    phase = "addInitScript";
    await context.addInitScript(ISOLATED_STORAGE_INIT);
    phase = "newPage";
    const page = await context.newPage();
    phase = "goto";
    await page.goto(`${origin}/factorio-ide/pages/configure/`);
    phase = "ожидание редактора";
    await waitForConfigureEditor(page);
    phase = "помощники стенда";
    await installTimingHelpers(page, origin);
    return { context, page };
  } catch (cause) {
    let closeError;
    try {
      await closeMeasureContext(context, `подготовка ${viewportLabel}`, attemptTimeoutMs);
    } catch (error) {
      closeError = error;
    }
    throw prepareFailureError(phase, viewport, cause, closeError);
  }
}

async function prepareMeasureCell(page, { view, wrap, width, height }) {
  await applyViewport(page, { width, height, wrap });
  await page.locator(`[data-work-view="${view}"]`).click();
  const selector = view === "code" ? "#document" : "#event-source";
  await page.locator(selector).waitFor();
}

function emptyMatrixRaw() {
  return {
    format: [],
    unchanged: [],
    keystroke: [],
    paste: [],
    oneInput: [],
  };
}

function matrixOutcomeFromError(error, attempted) {
  const timedOut = String(error?.message ?? error).includes("Таймаут");
  return {
    raw: emptyMatrixRaw(),
    matrix: {
      status: timedOut ? "timeout" : "error",
      reason: error.message,
      attempted,
      completed: 0,
    },
  };
}

function summarizeMatrix(raw, attempted) {
  const completed = raw.unchanged?.length ?? 0;
  return {
    raw,
    matrix: {
      status: "measured",
      reason: null,
      attempted,
      completed,
    },
  };
}

export function resolveUiMatrixPolicy({ view, lineCount, wrap, reps = DEFAULT_REPS }) {
  const countRuns = lineCount >= 4800 ? (wrap ? 2 : 3) : lineCount >= 1200 ? 3 : reps;

  if (view !== "events" || lineCount < EVENTS_HEAVY_FORMAT_LINES) {
    return {
      countRuns,
      formatButtonRuns: countRuns,
      formatButtonStatus: "measured",
      formatButtonSkipReason: null,
      isolatedFormatButton: false,
      inlineFormatButtonRuns: countRuns,
    };
  }

  if (lineCount === EVENTS_HEAVY_FORMAT_LINES) {
    const formatButtonRuns = 3;
    return {
      countRuns,
      formatButtonRuns,
      formatButtonStatus: "measured",
      formatButtonSkipReason: null,
      isolatedFormatButton: true,
      inlineFormatButtonRuns: 0,
    };
  }

  return {
    countRuns,
    formatButtonRuns: 0,
    formatButtonStatus: "skipped_matrix",
    formatButtonSkipReason: "кнопка событий отключена в матрице при 300+ строках",
    isolatedFormatButton: false,
    inlineFormatButtonRuns: 0,
  };
}

export async function waitForConfigureEditor(page) {
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
    && document.querySelector("#toolbar")?.dataset.playback === "paused"
    && document.querySelector("#document"));
}

export async function applyViewport(page, { width, height, wrap }) {
  await page.setViewportSize({ width, height });
  await page.evaluate((wrapOn) => {
    document.documentElement.style.setProperty("--fl-code-size", "12px");
    document.documentElement.dataset.codeWrap = wrapOn ? "on" : "off";
    for (const area of document.querySelectorAll(".fl-editor textarea")) {
      area.wrap = wrapOn ? "soft" : "off";
    }
    document.dispatchEvent(new CustomEvent("fl-display-preferences", {
      bubbles: true,
      detail: { fontSize: 12, wrap: wrapOn, formats: {} },
    }));
  }, wrap);
  await page.waitForFunction((wrapOn) => document.documentElement.dataset.codeWrap === (wrapOn ? "on" : "off"), wrap);
}

export async function installTimingHelpers(page, origin) {
  await page.addInitScript(() => {
    window.__flTiming = { ready: false, formatEventSource: null };
  });
  await page.addScriptTag({
    type: "module",
    content: `
      import { formatEventSource } from ${JSON.stringify(`${origin}/src/event-editing.js`)};
      window.__flTiming = { ready: true, formatEventSource };
    `,
  });
  await page.waitForFunction(() => window.__flTiming?.ready === true && typeof window.__flTiming.formatEventSource === "function");
}

async function runBrowserMeasure(page, payload) {
  return page.evaluate(async ({
    viewName,
    messy,
    neat,
    runCount,
    measuredFormats,
    mode,
    prepareWithOneInput,
  }) => {
    if (mode === "format-button" && window.__flEditorTimingHoldFormatButton) {
      await new Promise((resolve) => {
        window.__flEditorTimingReleaseFormatButton = resolve;
      });
    }
    if (mode === "matrix" && window.__flEditorTimingHoldMatrix) {
      await new Promise((resolve) => {
        window.__flEditorTimingReleaseMatrix = resolve;
      });
    }

    const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(performance.now())));
    const nextPaint = async () => {
      await frame();
      return frame();
    };
    const field = document.querySelector(viewName === "code" ? "#document" : "#event-source");
    const btn = document.querySelector("#format");
    if (!field || !btn) throw new Error("Нет поля или кнопки форматирования");
    if (messy === neat) throw new Error("Вход не отличается от ожидаемого формата");

    let events = 0;
    const count = () => { events += 1; };
    field.addEventListener("input", count);

    function fill(text) {
      field.focus({ preventScroll: true });
      field.value = text;
      const offset = text.indexOf("\n") + 1;
      field.setSelectionRange(offset, offset);
      field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertReplacementText" }));
    }

    async function interact(action) {
      await frame();
      performance.clearMeasures("fl-editor-render");
      events = 0;
      const start = performance.now();
      action();
      const handler = performance.now() - start;
      const entries = performance.getEntriesByName("fl-editor-render");
      const render = entries.reduce((total, entry) => total + entry.duration, 0);
      const frames = await nextPaint() - start;
      return [handler, frames, render, events, entries.length];
    }

    const replaceFormattedEvent = () => {
      const formatted = window.__flTiming.formatEventSource(field.value, {
        start: field.selectionStart,
        end: field.selectionEnd,
      });
      field.setRangeText(formatted.text, 0, field.value.length);
      field.setSelectionRange(formatted.start, formatted.end);
      field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertReplacementText" }));
    };

    const assertSchemeOk = () => {
      if (viewName === "code" && document.querySelector("#document-state").textContent !== "Код проверен") {
        throw new Error(`Схема не прошла проверку: ${document.querySelector("#document-state").textContent}`);
      }
    };

    const format = [];
    if (mode === "format-button") {
      for (let index = 0; index < runCount; index += 1) {
        await interact(() => fill(messy));
        assertSchemeOk();
        if (field.value === neat) throw new Error("Поле уже в целевом формате перед нажатием кнопки");
        format.push(await interact(() => btn.click()));
        if (field.value !== neat) throw new Error(`Форматирование ${viewName} не совпало`);
      }
      field.removeEventListener("input", count);
      return { format };
    }

    const unchanged = [];
    const keystroke = [];
    const paste = [];
    const oneInput = [];

    for (let index = 0; index < runCount; index += 1) {
      const runFormat = index < measuredFormats;
      const fillRow = await interact(() => fill(messy));
      assertSchemeOk();
      if (prepareWithOneInput) {
        await interact(replaceFormattedEvent);
      } else if (runFormat) {
        format.push(await interact(() => btn.click()));
      } else if (viewName === "events") {
        oneInput.push(await interact(replaceFormattedEvent));
      } else {
        format.push(await interact(() => btn.click()));
      }
      if (field.value !== neat) throw new Error(`Форматирование ${viewName} не совпало`);
      const repeatRow = await interact(() => btn.click());
      if (field.value !== neat) throw new Error("Повтор форматирования изменил текст");
      const at = field.value.indexOf("// ") + 3;
      const keyRow = await interact(() => {
        field.focus({ preventScroll: true });
        field.setSelectionRange(at, at);
        const proceed = field.dispatchEvent(new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType: "insertText",
          data: "x",
        }));
        if (!proceed || !document.execCommand("insertText", false, "x")) {
          throw new Error("Вставка символа не сработала");
        }
      });
      if (field.value !== neat.slice(0, at) + "x" + neat.slice(at)) {
        throw new Error("Символ не вставлен в ожидаемую позицию");
      }
      unchanged.push(repeatRow);
      keystroke.push(keyRow);
      paste.push(fillRow);
      if (viewName === "events" && (runFormat || prepareWithOneInput)) {
        await interact(() => fill(messy));
        oneInput.push(await interact(replaceFormattedEvent));
        if (field.value !== neat) throw new Error("Замена одним input изменила результат");
      }
    }

    field.removeEventListener("input", count);
    return { format, unchanged, keystroke, paste, oneInput };
  }, payload);
}

export async function measureView({ browser, origin }, {
  view,
  original,
  canonical,
  wrap,
  width,
  height = 900,
  reps = DEFAULT_REPS,
  attemptTimeoutMs = 0,
  formatButtonAttemptTimeoutMs = attemptTimeoutMs,
  matrixAttemptTimeoutMs = attemptTimeoutMs,
  measureHooks = null,
}) {
  const lineCount = original.trimEnd().split("\n").length;
  const policy = resolveUiMatrixPolicy({ view, lineCount, wrap, reps });
  const cellLabel = `${view}/${lineCount}/${width}/${wrap ? "wrap" : "nowrap"}`;

  const commonPayload = {
    viewName: view,
    messy: original,
    neat: canonical,
  };

  let formatButton = {
    status: policy.formatButtonStatus,
    reason: policy.formatButtonSkipReason,
    attempted: policy.formatButtonRuns,
    completed: 0,
  };
  let formatSummary = null;

  const matrixPayload = {
    ...commonPayload,
    runCount: policy.countRuns,
    measuredFormats: policy.inlineFormatButtonRuns,
    mode: "matrix",
    prepareWithOneInput: policy.isolatedFormatButton
      || (view === "events" && lineCount >= EVENTS_HEAVY_FORMAT_LINES && policy.formatButtonRuns === 0),
  };

  if (policy.isolatedFormatButton && policy.formatButtonRuns > 0) {
    let formatSession = await openEditorTimingPage(
      browser,
      origin,
      { width, height },
      { attemptTimeoutMs: formatButtonAttemptTimeoutMs },
    );
    try {
      await prepareMeasureCell(formatSession.page, { view, wrap, width, height });
      if (measureHooks?.formatButtonPage) {
        await measureHooks.formatButtonPage(formatSession.page, formatSession.context);
      }
      try {
        const isolated = await raceWithAttemptTimeout(
          `кнопка ${cellLabel}`,
          formatButtonAttemptTimeoutMs,
          () => runBrowserMeasure(formatSession.page, {
            ...commonPayload,
            runCount: policy.formatButtonRuns,
            mode: "format-button",
          }),
          {
            onTimeout: async () => {
              await closeMeasureContext(
                formatSession.context,
                `кнопка ${cellLabel}`,
                formatButtonAttemptTimeoutMs,
              );
              formatSession = null;
            },
          },
        );
        formatSummary = summary(isolated.format);
        formatButton = {
          status: "measured",
          reason: null,
          attempted: policy.formatButtonRuns,
          completed: isolated.format.length,
        };
      } catch (error) {
        const timedOut = String(error?.message ?? error).includes("Таймаут");
        formatButton = {
          status: timedOut ? "timeout" : "error",
          reason: error.message,
          attempted: policy.formatButtonRuns,
          completed: 0,
        };
      }
    } finally {
      if (formatSession) {
        await closeMeasureContext(
          formatSession.context,
          `кнопка ${cellLabel}`,
          formatButtonAttemptTimeoutMs,
        );
      }
    }
  }

  let raw;
  let matrix;

  if (policy.isolatedFormatButton) {
    let matrixSession = await openEditorTimingPage(
      browser,
      origin,
      { width, height },
      { attemptTimeoutMs: matrixAttemptTimeoutMs },
    );
    try {
      await prepareMeasureCell(matrixSession.page, { view, wrap, width, height });
      if (measureHooks?.matrixPage) {
        await measureHooks.matrixPage(matrixSession.page, matrixSession.context);
      }
      try {
        raw = await raceWithAttemptTimeout(
          `матрица ${cellLabel}`,
          matrixAttemptTimeoutMs,
          () => runBrowserMeasure(matrixSession.page, matrixPayload),
          {
            onTimeout: async () => {
              await closeMeasureContext(
                matrixSession.context,
                `матрица ${cellLabel}`,
                matrixAttemptTimeoutMs,
              );
              matrixSession = null;
            },
          },
        );
        ({ raw, matrix } = summarizeMatrix(raw, policy.countRuns));
      } catch (error) {
        ({ raw, matrix } = matrixOutcomeFromError(error, policy.countRuns));
      }
    } finally {
      if (matrixSession) {
        await closeMeasureContext(
          matrixSession.context,
          `матрица ${cellLabel}`,
          matrixAttemptTimeoutMs,
        );
      }
    }
  } else {
    let session = await openEditorTimingPage(
      browser,
      origin,
      { width, height },
      { attemptTimeoutMs: matrixAttemptTimeoutMs },
    );
    try {
      await prepareMeasureCell(session.page, { view, wrap, width, height });
      if (measureHooks?.matrixPage) {
        await measureHooks.matrixPage(session.page, session.context);
      }
      try {
        raw = await raceWithAttemptTimeout(
          `матрица ${cellLabel}`,
          matrixAttemptTimeoutMs,
          () => runBrowserMeasure(session.page, matrixPayload),
          {
            onTimeout: async () => {
              await closeMeasureContext(session.context, `матрица ${cellLabel}`, matrixAttemptTimeoutMs);
              session = null;
            },
          },
        );
        ({ raw, matrix } = summarizeMatrix(raw, policy.countRuns));
      } catch (error) {
        ({ raw, matrix } = matrixOutcomeFromError(error, policy.countRuns));
      }
    } finally {
      if (session) {
        await closeMeasureContext(session.context, `матрица ${cellLabel}`, matrixAttemptTimeoutMs);
      }
    }
  }

  if (!policy.isolatedFormatButton) {
    formatSummary = summary(raw.format);
    if (policy.formatButtonRuns > 0) {
      formatButton = {
        status: raw.format.length ? "measured" : "error",
        reason: raw.format.length ? null : "кнопка не дала ни одного успешного замера",
        attempted: policy.formatButtonRuns,
        completed: raw.format.length,
      };
    }
  }

  return {
    format: formatSummary,
    formatButton,
    matrix,
    unchanged: summary(raw.unchanged),
    input: summary(raw.keystroke),
    paste: summary(raw.paste),
    oneInput: summary(raw.oneInput),
    repetitions: policy.countRuns,
  };
}

export async function measureIdleFrames(page, reps = DEFAULT_REPS) {
  const idle = await page.evaluate(async (count) => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(performance.now())));
    const nextPaint = async () => {
      await frame();
      return frame();
    };
    const samples = [];
    for (let index = 0; index < count; index += 1) {
      await frame();
      const start = performance.now();
      samples.push(await nextPaint() - start);
    }
    return samples;
  }, reps);
  return idle;
}