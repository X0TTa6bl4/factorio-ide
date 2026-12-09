/** Замеры интерфейса редактора через Playwright. */

import { summary } from "./stats.mjs";

const DEFAULT_REPS = 7;

export async function raceWithAttemptTimeout(label, attemptTimeoutMs, action) {
  if (attemptTimeoutMs <= 0) return action();
  let timeoutId;
  try {
    return await Promise.race([
      action(),
      new Promise((_, reject) => {
        timeoutId = setTimeout(
          () => reject(new Error(`Таймаут ${attemptTimeoutMs} мс: ${label}`)),
          attemptTimeoutMs,
        );
      }),
    ]);
  } finally {
    clearTimeout(timeoutId);
  }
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

export async function measureView(page, {
  view,
  original,
  canonical,
  wrap,
  width,
  height = 900,
  reps = DEFAULT_REPS,
  attemptTimeoutMs = 0,
}) {
  await applyViewport(page, { width, height, wrap });
  await page.locator(`[data-work-view="${view}"]`).click();
  const selector = view === "code" ? "#document" : "#event-source";
  await page.locator(selector).waitFor();

  const lineCount = original.trimEnd().split("\n").length;
  const countRuns = lineCount >= 4800 ? (wrap ? 2 : 3) : lineCount >= 1200 ? 3 : reps;
  const formatRuns = view === "events" && lineCount >= 120
    ? (lineCount === 120 && !wrap ? 3 : 0)
    : countRuns;

  const raw = await raceWithAttemptTimeout("матрица UI", attemptTimeoutMs, () => page.evaluate(async ({
    viewName,
    messy,
    neat,
    runCount,
    measuredFormats,
  }) => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(performance.now())));
    const nextPaint = async () => {
      await frame();
      return frame();
    };
    const field = document.querySelector(viewName === "code" ? "#document" : "#event-source");
    const btn = document.querySelector("#format");
    if (!field || !btn) throw new Error("Нет поля или кнопки форматирования");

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

    const format = [];
    const unchanged = [];
    const keystroke = [];
    const paste = [];
    const oneInput = [];

    for (let index = 0; index < runCount; index += 1) {
      const runFormat = index < measuredFormats;
      const fillRow = await interact(() => fill(messy));
      if (viewName === "code" && document.querySelector("#document-state").textContent !== "Код проверен") {
        throw new Error(`Схема не прошла проверку: ${document.querySelector("#document-state").textContent}`);
      }
      if (runFormat) format.push(await interact(() => btn.click()));
      else oneInput.push(await interact(replaceFormattedEvent));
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
      if (viewName === "events" && runFormat) {
        await interact(() => fill(messy));
        oneInput.push(await interact(replaceFormattedEvent));
        if (field.value !== neat) throw new Error("Замена одним input изменила результат");
      }
    }

    field.removeEventListener("input", count);
    return { format, unchanged, keystroke, paste, oneInput };
  }, {
    viewName: view,
    messy: original,
    neat: canonical,
    runCount: countRuns,
    measuredFormats: formatRuns,
  }));

  return {
    format: summary(raw.format),
    unchanged: summary(raw.unchanged),
    input: summary(raw.keystroke),
    paste: summary(raw.paste),
    oneInput: summary(raw.oneInput),
    repetitions: countRuns,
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