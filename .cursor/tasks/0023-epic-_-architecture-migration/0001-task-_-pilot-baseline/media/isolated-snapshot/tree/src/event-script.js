/** Сборка модуля сценария и жизненный цикл страницы. Главный поток код сценария не исполняет. */

import { Circuit } from "./circuit.js";
import { ConfigError, RuntimeError } from "./errors.js";
import { addressPrelude } from "./event-addresses.js";
import { declaredFieldBindings, parseEventDeclarations, rewriteDeclarationHeaders } from "./event-declarations.js";
import { EventCombinator } from "./event.js";
import { cloneRuntimeJson } from "./json-value.js";

const STOPPED = "Исполнитель сценария остановлен";

function classLine() {
  return /^[ \t]*export[ \t]+class[ \t]+([A-Za-z_$][\w$]*)[ \t]+extends[ \t]+EventCombinator\b/gm;
}

function failResult(code, message) {
  return { ok: false, code, message };
}

function spaces(count) {
  return " ".repeat(count);
}

function skipLineComment(source, index) {
  let cursor = index;
  while (cursor < source.length && source[cursor] !== "\n") cursor += 1;
  return cursor;
}

function skipBlockComment(source, index) {
  const end = source.indexOf("*/", index + 2);
  return end === -1 ? source.length : end + 2;
}

function skipQuoted(source, index) {
  const quote = source[index];
  let cursor = index + 1;
  while (cursor < source.length) {
    if (source[cursor] === "\\") {
      cursor += cursor + 1 < source.length ? 2 : 1;
      continue;
    }
    if (source[cursor] === "\n") break;
    if (source[cursor] === quote) return cursor + 1;
    cursor += 1;
  }
  return cursor;
}

function maskTemplate(source, index) {
  let text = " ";
  let cursor = index + 1;
  while (cursor < source.length) {
    if (source[cursor] === "\\") {
      const take = cursor + 1 < source.length ? 2 : 1;
      text += spaces(take);
      cursor += take;
      continue;
    }
    if (source[cursor] === "$" && source[cursor + 1] === "{") {
      const expressionEnd = skipTemplateExpression(source, cursor + 1);
      text += "  ";
      text += maskTrivia(source.slice(cursor + 2, expressionEnd));
      if (expressionEnd < source.length) {
        text += " ";
        cursor = expressionEnd + 1;
      } else {
        cursor = expressionEnd;
      }
      continue;
    }
    if (source[cursor] === "`") return { text: `${text} `, end: cursor + 1 };
    text += " ";
    cursor += 1;
  }
  return { text, end: source.length };
}

function skipTemplateExpression(source, braceIndex) {
  let depth = 0;
  let cursor = braceIndex;
  while (cursor < source.length) {
    if (source.startsWith("//", cursor)) {
      cursor = skipLineComment(source, cursor);
      continue;
    }
    if (source.startsWith("/*", cursor)) {
      cursor = skipBlockComment(source, cursor);
      continue;
    }
    const quote = source[cursor];
    if (quote === "'" || quote === '"') {
      cursor = skipQuoted(source, cursor);
      continue;
    }
    if (quote === "`") {
      cursor = maskTemplate(source, cursor).end;
      continue;
    }
    if (quote === "{") depth += 1;
    if (quote === "}") {
      depth -= 1;
      if (depth === 0) return cursor;
    }
    cursor += 1;
  }
  return source.length;
}

function maskTrivia(source) {
  let text = "";
  let cursor = 0;
  while (cursor < source.length) {
    if (source.startsWith("//", cursor)) {
      const end = skipLineComment(source, cursor);
      text += spaces(end - cursor);
      cursor = end;
      continue;
    }
    if (source.startsWith("/*", cursor)) {
      const end = skipBlockComment(source, cursor);
      text += spaces(end - cursor);
      cursor = end;
      continue;
    }
    const quote = source[cursor];
    if (quote === "'" || quote === '"') {
      const end = skipQuoted(source, cursor);
      text += spaces(end - cursor);
      cursor = end;
      continue;
    }
    if (quote === "`") {
      const masked = maskTemplate(source, cursor);
      text += masked.text;
      cursor = masked.end;
      continue;
    }
    text += source[cursor];
    cursor += 1;
  }
  return text;
}

export function prepareScenarioClass(source) {
  if (typeof source !== "string") return failResult("invalid-script", "Текст сценария должен быть строкой");
  if (source.trim() === "") return failResult("invalid-script", "Сценарий пуст");
  const masked = maskTrivia(source);
  if (/^\s*import\b/m.test(masked) || /\bimport\s*\(/.test(masked)) {
    return failResult("invalid-script", "Импорт добавляет страница: в сценарии доступны EventCombinator и Signal");
  }
  const matches = [...masked.matchAll(classLine())];
  if (matches.length !== 1) {
    return failResult("invalid-script", "Нужен один export class Имя extends EventCombinator");
  }
  const match = matches[0];
  const withoutClass = `${masked.slice(0, match.index)}${spaces(match[0].length)}${masked.slice(match.index + match[0].length)}`;
  if (/\bexport\b/.test(withoutClass)) {
    return failResult("invalid-script", "Экспортируйте только класс сценария");
  }
  const className = match[1];
  const replacement = `class ${className} extends EventCombinator`;
  const body = `${source.slice(0, match.index)}${replacement}${source.slice(match.index + match[0].length)}`;
  return { ok: true, className, body, userLines: source.split("\n").length };
}

function moduleFooter(engineHref, declared = false) {
  const names = declared
    ? "EventCombinator, Network, Signal, bindDeclaredFields"
    : "EventCombinator, Network, Signal";
  return `import { ${names} } from ${JSON.stringify(engineHref)};\n//# sourceURL=scenario.js\n`;
}

export function compileDeclarationModule(source, devices, engineHref, sectionNames = []) {
  if (typeof engineHref !== "string" || engineHref === "") {
    return failResult("invalid-script", "Адрес движка должен быть непустой строкой");
  }
  const parsed = parseEventDeclarations(source);
  if (parsed.kind !== "declarations") return failResult("invalid-script", "Нужны объявления блоков");
  if (!parsed.ok) {
    const item = parsed.diagnostics[0];
    return { ok: false, code: item.code, message: item.message, diagnostics: parsed.diagnostics };
  }
  if (!Array.isArray(devices) || devices.length !== parsed.declarations.length) {
    return failResult("invalid-script", "Число блоков не совпало с объявлениями");
  }
  const rewritten = rewriteDeclarationHeaders(source, parsed.declarations);
  const names = parsed.declarations.map((item) => item.name);
  const moduleSource = `${rewritten}\n${declaredFieldBindings(parsed.declarations)}\n${addressPrelude(sectionNames)}export const devices = [${names.join(", ")}];\n${moduleFooter(engineHref, true)}`;
  return {
    ok: true,
    mode: "worker",
    moduleSource,
    blocks: devices.map((device, index) => {
      const declaration = parsed.declarations[index];
      return {
        id: device.id,
        className: declaration.name,
        startLine: declaration.startLine,
        userLines: declaration.lineCount,
        lineBase: 0,
      };
    }),
  };
}

export function compileScenarioSource(source, engineHref) {
  if (typeof source !== "string") return failResult("invalid-script", "Текст сценария должен быть строкой");
  if (typeof engineHref !== "string" || engineHref === "") {
    return failResult("invalid-script", "Адрес движка должен быть непустой строкой");
  }
  const prepared = prepareScenarioClass(source);
  if (!prepared.ok) return prepared;
  const moduleSource = `${prepared.body}\nexport const devices = [${prepared.className}];\n${moduleFooter(engineHref)}`;
  return { ok: true, className: prepared.className, moduleSource, userLines: prepared.userLines };
}

function countedLines(text) {
  if (text === "") return 0;
  return text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
}

export function compileBoundSources(blocks, engineHref, sectionNames = []) {
  if (!Array.isArray(blocks)) return failResult("invalid-script", "Список сценариев должен быть массивом");
  if (typeof engineHref !== "string" || engineHref === "") {
    return failResult("invalid-script", "Адрес движка должен быть непустой строкой");
  }
  const prepared = [];
  for (const block of blocks) {
    if (!block || typeof block.id !== "string" || block.id === "") {
      return failResult("invalid-script", "У сценария нет идентификатора блока");
    }
    if (block.declaration) {
      if (typeof block.source !== "string" || typeof block.documentKey !== "string" || typeof block.declaration.name !== "string") {
        return failResult("invalid-script", "У объявления блока нет раздела");
      }
      prepared.push({
        id: block.id,
        kind: "declaration",
        source: block.source,
        documentKey: block.documentKey,
        declaration: block.declaration,
      });
      continue;
    }
    if (block.source == null || (typeof block.source === "string" && block.source.trim() === "")) {
      prepared.push({ id: block.id, kind: "shell" });
      continue;
    }
    const scenario = prepareScenarioClass(block.source);
    if (!scenario.ok) return { ...scenario, block: block.id };
    prepared.push({ id: block.id, kind: "class", ...scenario });
  }
  if (!prepared.some((entry) => entry.kind !== "shell")) {
    return { ok: true, mode: "plain", blocks: [], moduleSource: "" };
  }
  const groups = [];
  prepared.forEach((entry, index) => {
    if (entry.kind === "declaration") {
      const last = groups[groups.length - 1];
      if (last?.kind === "document" && last.key === entry.documentKey && last.source === entry.source) {
        last.items.push(entry);
        return;
      }
      groups.push({ kind: "document", key: entry.documentKey, source: entry.source, items: [entry] });
      return;
    }
    groups.push({ kind: entry.kind, entry, index });
  });
  const header = "const __fLogicDevices = [];\nfunction __fLogicAdd(Class) { __fLogicDevices.push(Class); }\n";
  let line = countedLines(header) + 1;
  const chunks = [header];
  const mapped = [];
  for (const group of groups) {
    if (group.kind === "shell") {
      const className = `Shell_${group.index}`;
      const chunk = `{\nclass ${className} extends EventCombinator {}\n__fLogicAdd(${className});\n}\n`;
      chunks.push(chunk);
      line += countedLines(chunk);
      continue;
    }
    if (group.kind === "class") {
      const entry = group.entry;
      const startLine = line + 1;
      const chunk = `{\n${entry.body}\n__fLogicAdd(${entry.className});\n}\n`;
      chunks.push(chunk);
      mapped.push({
        id: entry.id,
        className: entry.className,
        startLine,
        userLines: entry.userLines,
      });
      line += countedLines(chunk);
      continue;
    }
    const parsed = parseEventDeclarations(group.source);
    if (!parsed.ok || parsed.kind !== "declarations") {
      const item = parsed.diagnostics[0];
      return {
        ok: false,
        code: item?.code ?? "invalid-script",
        message: item?.message ?? "Объявления блоков не собраны",
        block: group.items[0].id,
      };
    }
    const rewritten = rewriteDeclarationHeaders(group.source, parsed.declarations);
    const binds = declaredFieldBindings(parsed.declarations);
    const adds = group.items.map((item) => `__fLogicAdd(${item.declaration.name});`).join("\n");
    const chunk = `{\n${rewritten}\n${binds}\n${adds}\n}\n`;
    const openLine = line;
    for (const item of group.items) {
      mapped.push({
        id: item.id,
        className: item.declaration.name,
        startLine: openLine + item.declaration.startLine,
        userLines: item.declaration.lineCount,
        lineBase: openLine,
      });
    }
    chunks.push(chunk);
    line += countedLines(chunk);
  }
  const names = [];
  for (const name of sectionNames) {
    if (typeof name === "string" && name !== "" && !names.includes(name)) names.push(name);
  }
  for (const block of blocks) {
    if (typeof block?.sectionName === "string" && block.sectionName !== "" && !names.includes(block.sectionName)) {
      names.push(block.sectionName);
    }
  }
  const declared = prepared.some((entry) => entry.kind === "declaration");
  chunks.push(`${addressPrelude(names)}export const devices = __fLogicDevices;\n${moduleFooter(engineHref, declared)}`);
  return { ok: true, mode: "worker", moduleSource: chunks.join(""), blocks: mapped };
}

function scenarioFrames(error) {
  const stacks = [];
  if (error instanceof Error && typeof error.stack === "string") stacks.push(error.stack);
  if (error instanceof Error && error.cause instanceof Error && typeof error.cause.stack === "string") stacks.push(error.cause.stack);
  if (typeof error?.location === "string") stacks.push(error.location);
  if (typeof error?.stack === "string") stacks.push(error.stack);
  return stacks;
}

function scenarioModuleLine(error) {
  const pattern = /(?:^|[^\w/\\])scenario\.js:(\d+):\d+/g;
  for (const stack of scenarioFrames(error)) {
    pattern.lastIndex = 0;
    const match = pattern.exec(stack);
    if (!match) continue;
    const line = Number(match[1]);
    if (line >= 1) return line;
  }
  return null;
}

export function scenarioSourceLine(error, userLines) {
  if (!Number.isInteger(userLines) || userLines < 1) return null;
  const line = scenarioModuleLine(error);
  if (line == null || line > userLines) return null;
  return line;
}

export function locateScenario(error, blocks) {
  if (!Array.isArray(blocks)) return null;
  const line = scenarioModuleLine(error);
  if (line == null) return null;
  const block = blocks.find((item) => line >= item.startLine && line < item.startLine + item.userLines);
  if (!block) return null;
  if (Number.isInteger(block.lineBase)) {
    const sourceLine = line - block.lineBase;
    if (sourceLine < 1) return null;
    return { deviceId: block.id, sourceLine };
  }
  return { deviceId: block.id, sourceLine: line - block.startLine + 1 };
}

export function readTimeoutMs(value) {
  if (!Number.isSafeInteger(value) || value < 1) {
    return failResult("invalid-executor", "Лимит исполнителя должен быть целым числом от 1 мс");
  }
  return { ok: true, timeoutMs: value };
}

export function readScenarioSettings({ stateText }) {
  if (typeof stateText !== "string") {
    return failResult("invalid-state", "Начальное состояние должно быть текстом JSON");
  }
  let parsed;
  try {
    parsed = stateText.trim() === "" ? {} : JSON.parse(stateText);
  } catch {
    return failResult("invalid-state", "Начальное состояние не является JSON");
  }
  try {
    return {
      ok: true,
      state: cloneRuntimeJson(parsed),
    };
  } catch (error) {
    return failResult("invalid-state", error.message);
  }
}

export function formatDiagnostic(error, userLines = null) {
  const code = error && typeof error.code === "string" && error.code !== "" ? error.code : "script-error";
  const raw = error instanceof Error
    ? error.message
    : (error && typeof error.message === "string" ? error.message : "");
  const message = raw.trim() || "Сценарий остановился. Причина не распознана; проверьте init, before и after.";
  let deviceId = error && error.deviceId !== undefined && error.deviceId !== null ? String(error.deviceId) : "";
  const tick = error && error.tick !== undefined && error.tick !== null ? String(error.tick) : "";
  const location = error && typeof error.location === "string" ? error.location : "";
  const phase = error?.phase === "init" || error?.phase === "main" || error?.phase === "before" || error?.phase === "after"
    ? error.phase
    : "";
  const located = Array.isArray(userLines) ? locateScenario(error, userLines) : null;
  let sourceLine = Array.isArray(userLines) ? null : scenarioSourceLine(error, userLines);
  if (located && (deviceId === "" || deviceId === located.deviceId)) {
    deviceId = deviceId || located.deviceId;
    sourceLine = located.sourceLine;
  }
  return {
    code,
    message,
    deviceId,
    tick,
    location,
    phase,
    sourceLine,
    view: "events",
    binding: sourceLine ? "value" : (deviceId || phase ? "block" : "document"),
  };
}

function asError(result) {
  if (result.code === "invalid-run" || result.code === "invalid-executor") {
    return new ConfigError(result.code, result.message);
  }
  return new RuntimeError(result.code, result.message);
}

function workerStopped() {
  return new RuntimeError("worker-stopped", STOPPED);
}

class EventScriptSession {
  #engineHref;
  #openExecutor;
  #status = "idle";
  #revision = 0;
  #dirty = false;
  #stopped = false;
  #flight = null;
  #intent = null;
  #epoch = 0;
  #diagnostic = null;
  #inner = null;
  #release = null;
  #moduleSource = "";
  #timeoutMs = 1000;
  #className = "";
  #userLines = 0;
  #settings = null;
  #circuit = null;
  #simulation = null;
  #device = null;
  #red = null;
  #green = null;
  #memory = null;
  #facade;

  constructor(engineHref, openExecutor) {
    this.#engineHref = engineHref;
    this.#openExecutor = openExecutor;
    this.#facade = {
      replayInit: true,
      prepare: (request) => this.#prepare(request),
    };
  }

  view() {
    const simulation = this.#simulation;
    const published = simulation ? simulation.device(this.#device) : null;
    return {
      status: this.#flight ? "busy" : this.#status,
      revision: this.#revision,
      runId: simulation ? simulation.runId : null,
      tick: simulation ? simulation.tick : null,
      className: this.#className,
      shell: "EventCombinator",
      dirty: this.#dirty,
      diagnostic: this.#diagnostic,
      canStep: Boolean(simulation) && !this.#flight && !this.#dirty && !this.#stopped,
      canReset: Boolean(simulation) && !this.#dirty,
      canStop: Boolean(simulation) && !this.#dirty,
      canCheck: !this.#flight,
      canRemember: Boolean(simulation) && !this.#flight && !this.#dirty,
      canRestore: Boolean(this.#memory) && !this.#flight && !this.#dirty,
      red: simulation ? simulation.present(this.#red) : [],
      green: simulation ? simulation.present(this.#green) : [],
      state: published ? published.state : null,
      messages: published ? published.messages : [],
      rememberedTick: this.#memory ? this.#memory.tick : null,
    };
  }

  setTimeoutMs(value) {
    const timeout = readTimeoutMs(value);
    if (!timeout.ok) throw asError(timeout);
    this.#timeoutMs = timeout.timeoutMs;
  }

  noteEdit() {
    this.#dirty = true;
    if (this.#flight) {
      this.#intent = "edit";
      this.#halt();
      return;
    }
    if (this.#simulation) this.#status = "paused";
  }

  discard() {
    this.#epoch += 1;
    this.#halt();
    const release = this.#release;
    this.#release = null;
    this.#inner = null;
    this.#simulation = null;
    this.#device = null;
    this.#circuit = null;
    this.#red = null;
    this.#green = null;
    this.#memory = null;
    this.#settings = null;
    this.#diagnostic = null;
    this.#dirty = false;
    this.#stopped = false;
    this.#status = "idle";
    this.#className = "";
    this.#moduleSource = "";
    this.#timeoutMs = 1000;
    this.#revision = 0;
    this.#flight = null;
    this.#intent = null;
    try {
      release?.();
    } catch {
      /* исполнитель уже закрыт */
    }
    return this.view();
  }

  async check(input) {
    if (this.#flight) return this.#throw(new RuntimeError("step-busy", "Шаг уже выполняется"));
    const epoch = this.#epoch;
    const done = this.#openFlight();
    try {
      await this.#check(input, epoch);
      if (epoch !== this.#epoch) return this.view();
      done.resolve();
    } catch (error) {
      if (epoch !== this.#epoch) return this.view();
      done.reject(error);
      throw error;
    } finally {
      if (epoch === this.#epoch) {
        this.#flight = null;
        this.#intent = null;
      }
    }
    return this.view();
  }

  async step() {
    if (this.#flight) return this.#throw(new RuntimeError("step-busy", "Шаг уже выполняется"));
    this.#assertRunnable();
    if (this.#stopped) return this.#throw(workerStopped());
    const epoch = this.#epoch;
    const done = this.#openFlight();
    try {
      await this.#step(epoch);
      if (epoch !== this.#epoch) return this.view();
      done.resolve();
    } catch (error) {
      if (epoch !== this.#epoch) return this.view();
      done.reject(error);
      throw error;
    } finally {
      if (epoch === this.#epoch) {
        this.#flight = null;
        this.#intent = null;
      }
    }
    return this.view();
  }

  async reset() {
    const epoch = this.#epoch;
    if (this.#flight) {
      this.#assertRunnable();
      this.#intent = "reset";
      this.#halt();
      await this.#flight;
      if (epoch !== this.#epoch) return this.view();
      return this.view();
    }
    this.#assertRunnable();
    try {
      await this.#simulation.reset();
    } catch (error) {
      if (epoch !== this.#epoch) return this.view();
      if (error && (error.code === "timeout" || error.code === "worker-stopped")) {
        await this.#finishReset(epoch);
        return this.view();
      }
      return this.#pause(error);
    }
    if (epoch !== this.#epoch) return this.view();
    this.#status = "ready";
    this.#diagnostic = null;
    return this.view();
  }

  async stop() {
    if (!this.#simulation || this.#dirty) {
      return this.#throw(new RuntimeError("run-paused", "Нет прогона для остановки"));
    }
    const epoch = this.#epoch;
    if (this.#flight) {
      this.#intent = "stop";
      this.#halt();
      await this.#flight;
      if (epoch !== this.#epoch) return this.view();
      return this.view();
    }
    this.#halt();
    await this.#finishStop(epoch);
    return this.view();
  }

  remember() {
    if (this.#flight) return this.#throw(new RuntimeError("step-busy", "Шаг уже выполняется"));
    this.#assertRunnable();
    this.#memory = this.#simulation.capture();
    return this.#memory.tick;
  }

  async restore() {
    if (this.#flight) return this.#throw(new RuntimeError("step-busy", "Шаг уже выполняется"));
    this.#assertRunnable();
    if (!this.#memory) return this.#throw(new RuntimeError("invalid-snapshot", "Нет запомненной границы"));
    const epoch = this.#epoch;
    await this.#simulation.restore(this.#memory);
    if (epoch !== this.#epoch) return this.view();
    this.#status = "ready";
    this.#diagnostic = null;
    return this.view();
  }

  async #check(input, epoch = this.#epoch) {
    const timeout = readTimeoutMs(input.timeoutMs);
    if (!timeout.ok) return this.#keep(timeout);
    const compiled = compileScenarioSource(input.source, this.#engineHref);
    if (!compiled.ok) return this.#keep(compiled);
    const settings = readScenarioSettings(input);
    if (!settings.ok) return this.#keep(settings);
    this.#halt();
    this.#simulation = null;
    this.#device = null;
    this.#memory = null;
    let opened;
    try {
      opened = await this.#openExecutor(compiled.moduleSource, timeout.timeoutMs);
    } catch (error) {
      if (epoch !== this.#epoch) return this.view();
      this.#status = "failed";
      this.#diagnostic = formatDiagnostic(error, this.#userLines);
      throw error;
    }
    if (epoch !== this.#epoch) {
      try { opened?.executor?.stop?.(); } catch { /* уже остановлен */ }
      try { opened?.release?.(); } catch { /* уже закрыт */ }
      return this.view();
    }
    this.#adopt(opened, timeout.timeoutMs, compiled);
    this.#settings = settings;
    try {
      this.#installCircuit();
      const simulation = await this.#circuit.createSimulation({ executor: this.#facade });
      if (epoch !== this.#epoch) return this.view();
      this.#simulation = simulation;
    } catch (error) {
      if (epoch !== this.#epoch) return this.view();
      this.#halt();
      this.#status = "failed";
      this.#diagnostic = formatDiagnostic(error, this.#userLines);
      throw error;
    }
    if (epoch !== this.#epoch) return this.view();
    this.#revision += 1;
    this.#dirty = false;
    this.#status = "ready";
    this.#diagnostic = null;
    return this.view();
  }

  async #step(epoch = this.#epoch) {
    try {
      await this.#simulation.step();
    } catch (error) {
      if (epoch !== this.#epoch) return this.view();
      return this.#afterFailure(error);
    }
    if (epoch !== this.#epoch) return this.view();
    this.#status = "ready";
    this.#diagnostic = null;
    return this.view();
  }

  async #afterFailure(error) {
    if (this.#intent === "edit") return this.#edited();
    if (this.#intent === "reset") return this.#finishReset();
    if (this.#intent === "stop") return this.#finishStop();
    if (error && (error.code === "timeout" || error.code === "worker-stopped")) {
      this.#attachStepContext(error);
      try {
        await this.#finishStop();
      } catch (reviveError) {
        this.#status = "failed";
        this.#diagnostic = formatDiagnostic(error, this.#userLines);
        throw reviveError;
      }
    }
    return this.#pause(error);
  }

  #edited() {
    this.#status = "paused";
    return this.#throw(new RuntimeError(
      "run-paused",
      "Прогон остановлен: сценарий изменён, прежний ответ не применяется",
    ));
  }

  async #finishStop(epoch = this.#epoch) {
    if (epoch !== this.#epoch || !this.#simulation) return this.view();
    const snapshot = this.#simulation.capture();
    try {
      await this.#replaceWorker();
      if (epoch !== this.#epoch) return this.view();
      await this.#simulation.restore(snapshot);
    } catch (error) {
      if (epoch !== this.#epoch) return this.view();
      this.#stopped = true;
      this.#status = "failed";
      this.#diagnostic = formatDiagnostic(error, this.#userLines);
      throw error;
    }
    if (epoch !== this.#epoch) return this.view();
    this.#status = "paused";
    this.#diagnostic = null;
    return this.view();
  }

  async #finishReset(epoch = this.#epoch) {
    if (epoch !== this.#epoch || !this.#simulation) return this.view();
    try {
      await this.#replaceWorker();
      if (epoch !== this.#epoch) return this.view();
      await this.#simulation.reset();
    } catch (error) {
      if (epoch !== this.#epoch) return this.view();
      this.#stopped = true;
      this.#status = "failed";
      this.#diagnostic = formatDiagnostic(error, this.#userLines);
      throw error;
    }
    if (epoch !== this.#epoch) return this.view();
    this.#status = "ready";
    this.#dirty = false;
    this.#diagnostic = null;
    return this.view();
  }

  async #replaceWorker() {
    const opened = await this.#openExecutor(this.#moduleSource, this.#timeoutMs);
    this.#adopt(opened, this.#timeoutMs, { moduleSource: this.#moduleSource, className: this.#className });
  }

  #adopt(opened, timeoutMs, compiled) {
    const previous = this.#release;
    this.#release = typeof opened.release === "function" ? opened.release : () => {};
    this.#inner = opened.executor;
    this.#stopped = false;
    this.#timeoutMs = timeoutMs;
    this.#moduleSource = compiled.moduleSource;
    this.#className = compiled.className;
    if (Number.isInteger(compiled.userLines)) this.#userLines = compiled.userLines;
    previous?.();
  }

  #installCircuit() {
    const circuit = new Circuit();
    const red = circuit.network("red_1");
    const green = circuit.network("green_1");
    const device = new EventCombinator({
      state: this.#settings.state,
    });
    circuit.add(device);
    circuit.setEventNetworks(device, [
      { name: "red_1", network: red },
      { name: "green_1", network: green },
    ]);
    this.#circuit = circuit;
    this.#device = device;
    this.#red = red;
    this.#green = green;
  }

  #openFlight() {
    let resolve;
    let reject;
    const flight = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    flight.catch(() => {});
    this.#flight = flight;
    return { resolve, reject };
  }

  #prepare(request) {
    const inner = this.#inner;
    return Promise.resolve(inner.prepare(request)).then((response) => {
      if (this.#stopped) throw workerStopped();
      return response;
    });
  }

  #halt() {
    this.#stopped = true;
    if (this.#inner && typeof this.#inner.stop === "function") this.#inner.stop();
  }

  #assertRunnable() {
    if (!this.#simulation || this.#dirty) {
      this.#throw(new RuntimeError("run-paused", "Сначала проверьте сценарий"));
    }
  }

  #keep(result) {
    this.#status = this.#simulation ? "paused" : "failed";
    return this.#throw(asError(result));
  }

  #attachStepContext(error) {
    if (error && (error.code === "timeout" || error.code === "worker-stopped")) {
      if (error.tick === undefined) error.tick = this.#simulation?.tick;
      if (error.deviceId === undefined && this.#circuit && this.#device) {
        error.deviceId = this.#circuit.deviceId(this.#device);
      }
    }
    return error;
  }

  #pause(error) {
    this.#status = "paused";
    this.#attachStepContext(error);
    return this.#throw(error);
  }

  #throw(error) {
    this.#diagnostic = formatDiagnostic(error, this.#userLines);
    throw error;
  }
}

export function createEventScriptSession({ engineHref, openExecutor }) {
  if (typeof engineHref !== "string" || engineHref === "") {
    throw new ConfigError("invalid-script", "Адрес движка должен быть непустой строкой");
  }
  if (typeof openExecutor !== "function") {
    throw new ConfigError("invalid-executor", "Нужна функция openExecutor");
  }
  return new EventScriptSession(engineHref, openExecutor);
}
