/** Профиль 0004: N Constant, у каждого своя red_i, enabled и пустой signals.

Пять прогревов и семнадцать учётов — формула ревью для checkConfiguration,
последующих step редактора и runtime.step. Запуск и первый шаг измеряются
отдельно: один прогрев и четыре учёта на новых редакторах.
Абсолютное время не является порогом приёмки.
*/

import { Circuit, Constant, createConfigurationEditor } from "../../../src/index.js";
import { checkConfiguration, configurationCheckCount } from "../../../src/config-check.js";
import { publishCount } from "../../../src/channel-view.js";

export const REVISION_PROFILE = Object.freeze({
  warmup: 5,
  repetitions: 17,
  openWarmup: 1,
  openRepetitions: 4,
  sizes: Object.freeze([200, 1000]),
  signalProfile: "base",
});

export function constantsSource(count) {
  if (!Number.isInteger(count) || count < 1) throw new Error("Размер профиля должен быть целым числом от 1");
  const blocks = [];
  for (let index = 0; index < count; index += 1) {
    blocks.push(`Constant({
  enabled: true,
  red_output: red_${index},
  signals: []
})`);
  }
  return blocks.join("\n\n");
}

export function environment() {
  return {
    runtime: "node",
    version: process.version,
    platform: `${process.platform}/${process.arch}`,
  };
}

export function summarize(samples) {
  if (!Array.isArray(samples) || samples.length === 0) throw new Error("Нет образцов времени");
  const ordered = [...samples].sort((left, right) => left - right);
  const min = ordered[0];
  const max = ordered[ordered.length - 1];
  return {
    count: samples.length,
    min,
    median: ordered[(ordered.length - 1) >> 1],
    max,
    spread: max - min,
  };
}

function timed(samples, action) {
  const started = performance.now();
  const value = action();
  samples.push(performance.now() - started);
  return value;
}

async function timedAsync(samples, action) {
  const started = performance.now();
  const value = await action();
  samples.push(performance.now() - started);
  return value;
}

function assertChecked(checked, size) {
  if (!checked || checked.diagnostics.length > 0) {
    throw new Error(`Схема из ${size} блоков не проходит проверку`);
  }
}

export function boundaryOf(simulation, networks) {
  return {
    tick: simulation.tick,
    history: simulation.historyTicks().length,
    networks: [...networks].map((network) => ({
      name: network.name,
      color: network.color,
      signals: simulation.present(network).map(publishCount),
    })).sort((left, right) => left.name < right.name ? -1 : (left.name > right.name ? 1 : 0)),
  };
}

function editorBoundary(editor) {
  const publication = editor.publication();
  return {
    tick: publication.tick,
    history: publication.history,
    networks: publication.networks.map((network) => ({
      name: network.name,
      color: network.color,
      signals: network.signals.map((signal) => ({
        type: signal.type,
        name: signal.name,
        quality: signal.quality,
        constant: signal.constant,
      })),
    })).sort((left, right) => left.name < right.name ? -1 : (left.name > right.name ? 1 : 0)),
  };
}

async function runtimeOf(size) {
  const circuit = new Circuit({ profile: REVISION_PROFILE.signalProfile });
  for (let index = 0; index < size; index += 1) {
    const network = circuit.network(`red_${index}`);
    circuit.add(new Constant({ enabled: true, red_output: network, signals: [] }));
  }
  return { circuit, simulation: await circuit.createSimulation() };
}

export async function measureRevision(size) {
  const text = constantsSource(size);
  const checkSamples = [];
  for (let index = 0; index < REVISION_PROFILE.warmup; index += 1) {
    assertChecked(checkConfiguration(text, REVISION_PROFILE.signalProfile), size);
  }
  for (let index = 0; index < REVISION_PROFILE.repetitions; index += 1) {
    assertChecked(timed(checkSamples, () => checkConfiguration(text, REVISION_PROFILE.signalProfile)), size);
  }

  const launchSamples = [];
  const firstStepSamples = [];
  const openRuns = REVISION_PROFILE.openWarmup + REVISION_PROFILE.openRepetitions;
  let editor = null;
  let launchChecks = null;
  let firstStepChecks = null;
  for (let index = 0; index < openRuns; index += 1) {
    editor = createConfigurationEditor({ text, profile: REVISION_PROFILE.signalProfile });
    const beforeLaunch = configurationCheckCount();
    const launched = await timedAsync(launchSamples, () => editor.launch());
    const launchDelta = configurationCheckCount() - beforeLaunch;
    if (!launched.applied) throw new Error(`Запуск схемы из ${size} блоков не выполнен`);
    const beforeStep = configurationCheckCount();
    const stepped = await timedAsync(firstStepSamples, () => editor.step());
    const stepDelta = configurationCheckCount() - beforeStep;
    if (!stepped.applied) throw new Error(`Первый шаг схемы из ${size} блоков не выполнен`);
    if (index < REVISION_PROFILE.openWarmup) {
      launchSamples.pop();
      firstStepSamples.pop();
    } else {
      launchChecks = launchDelta;
      firstStepChecks = stepDelta;
    }
  }
  for (let index = 0; index < REVISION_PROFILE.warmup; index += 1) {
    const stepped = await editor.step();
    if (!stepped.applied) throw new Error("Прогрев шага редактора не выполнен");
  }
  const laterSamples = [];
  const beforeLater = configurationCheckCount();
  for (let index = 0; index < REVISION_PROFILE.repetitions; index += 1) {
    const stepped = await timedAsync(laterSamples, () => editor.step());
    if (!stepped.applied) throw new Error("Учитываемый шаг редактора не выполнен");
  }
  const laterChecks = configurationCheckCount() - beforeLater;
  const editorBoundaryAfter = editorBoundary(editor);

  const runtime = await runtimeOf(size);
  const editorSteps = 1 + REVISION_PROFILE.warmup + REVISION_PROFILE.repetitions;
  for (let index = 0; index < editorSteps; index += 1) await runtime.simulation.step();
  if (runtime.simulation.tick !== editorBoundaryAfter.tick) {
    throw new Error(`Тик runtime ${runtime.simulation.tick} не совпал с редактором ${editorBoundaryAfter.tick}`);
  }
  const runtimeBoundary = boundaryOf(runtime.simulation, runtime.circuit.networks);
  const runtimeSamples = [];
  const fresh = await runtimeOf(size);
  for (let index = 0; index < REVISION_PROFILE.warmup; index += 1) await fresh.simulation.step();
  for (let index = 0; index < REVISION_PROFILE.repetitions; index += 1) {
    await timedAsync(runtimeSamples, () => fresh.simulation.step());
  }

  return {
    size,
    textLength: text.length,
    source: "N× Constant({ enabled: true, red_output: red_i, signals: [] })",
    parameters: {
      warmup: REVISION_PROFILE.warmup,
      repetitions: REVISION_PROFILE.repetitions,
      openWarmup: REVISION_PROFILE.openWarmup,
      openRepetitions: REVISION_PROFILE.openRepetitions,
      signalProfile: REVISION_PROFILE.signalProfile,
    },
    checkConfiguration: summarize(checkSamples),
    launch: summarize(launchSamples),
    firstStep: summarize(firstStepSamples),
    laterStep: summarize(laterSamples),
    runtimeStep: summarize(runtimeSamples),
    checks: {
      launch: launchChecks,
      firstStep: firstStepChecks,
      laterSteps: laterChecks,
    },
    equivalent: JSON.stringify(editorBoundaryAfter) === JSON.stringify(runtimeBoundary),
    tick: editorBoundaryAfter.tick,
  };
}

const invoked = process.argv[1] && process.argv[1].endsWith("revision-profile.mjs");
if (invoked) {
  const rows = [];
  for (const size of REVISION_PROFILE.sizes) rows.push(await measureRevision(size));
  console.log(JSON.stringify({ phase: process.env.REVISION_PROFILE_PHASE ?? "measure", env: environment(), rows }, null, 2));
}
