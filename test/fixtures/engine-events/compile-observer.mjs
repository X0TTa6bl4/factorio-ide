import assert from "node:assert/strict";
import { Session } from "node:inspector/promises";
import vm from "node:vm";

/** Успешная калибровка: compileFunction без вызова. */
export function buildCalibrationProbeOk() {
  return ["ep-", "marker-", "ok-", "0032-", "0100-a"].join("");
}

/** Ошибочная калибровка: new vm.Script с синтаксической ошибкой. */
export function buildCalibrationProbeFail() {
  return ["ep-", "marker-", "fail-", "0032-", "0100-b"].join("");
}

/**
 * Пассивное наблюдение компиляции через локальный inspector.Session (без сетевого порта).
 * И parsed, и failed parse читаются только через Debugger.getScriptSource(scriptId).
 */
export async function watchCompilation(probe, action) {
  const session = new Session();
  const matches = [];
  const pending = [];

  await session.connect();
  await session.post("Debugger.enable");

  const queueSource = (scriptId, url, kind) => {
    pending.push(
      session.post("Debugger.getScriptSource", { scriptId }).then((body) => {
        if (body.scriptSource.includes(probe)) {
          matches.push({ kind, scriptId, url: url ?? "" });
        }
      }),
    );
  };

  session.on("Debugger.scriptParsed", (notification) => {
    const { scriptId, url } = notification.params;
    queueSource(scriptId, url, "parsed");
  });

  session.on("Debugger.scriptFailedToParse", (notification) => {
    const { scriptId, url } = notification.params;
    queueSource(scriptId, url, "failed");
  });

  let result;
  let actionError;
  try {
    result = await action();
  } catch (error) {
    actionError = error;
  }

  try {
    await Promise.all(pending);
    if (actionError) throw actionError;
    return { matches, result };
  } finally {
    try {
      await session.post("Debugger.disable");
    } finally {
      session.disconnect();
    }
  }
}

/**
 * Пустой интервал → 0; compileFunction без вызова → parsed;
 * некорректный vm.Script → SyntaxError и failed parse через getScriptSource.
 */
export async function calibrateCompileObserver() {
  const okProbe = buildCalibrationProbeOk();
  const failProbe = buildCalibrationProbeFail();

  const { matches: idleOk } = await watchCompilation(okProbe, async () => {});
  if (idleOk.length !== 0) return false;

  const { matches: parsedMatches } = await watchCompilation(okProbe, async () => {
    vm.compileFunction(`void "${okProbe}";`, [], { filename: "ep-calibration-ok.js" });
  });
  if (parsedMatches.filter((row) => row.kind === "parsed").length < 1) return false;

  const { matches: idleFail } = await watchCompilation(failProbe, async () => {});
  if (idleFail.length !== 0) return false;

  const { matches: failedMatches } = await watchCompilation(failProbe, async () => {
    try {
      new vm.Script(`void "${failProbe}"+`);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  });
  if (failedMatches.filter((row) => row.kind === "failed").length < 1) return false;

  return true;
}

export function assertNoCompilation(matches, label) {
  assert.equal(matches.length, 0, label);
}