/** Краткая подача уже посчитанной диагностики. Повторной проверки схемы здесь нет. */

const ACTION = {
  syntax: "Исправьте синтаксис в этом месте.",
  "forbidden-effect": "Оставьте декларацию устройства или группы.",
  "unknown-path": "Замените путь на сигнал, качество или операцию из каталога.",
  "unknown-signal": "Замените сигнал на имя из каталога.",
  "unavailable-signal": "Выберите сигнал текущего профиля.",
  "unknown-quality": "Замените качество на значение из каталога.",
  "unavailable-quality": "Выберите качество текущего профиля.",
  "invalid-operation": "Замените операцию на константу этого комбинатора.",
  "foreign-operation": "Выберите операцию этого комбинатора.",
  "invalid-name": "Укажите сеть red_* или green_*.",
  "invalid-constant": "Замените значение целым числом.",
  "invalid-port": "Укажите сеть red_* или green_* либо null.",
  "wrong-color": "Подключите сеть того же цвета, что и порт.",
  "missing-network": "Выберите сеть, которая ещё есть в схеме.",
  "invalid-operand": "Укажите сигнал, целое число или null.",
  "mixed-operand": "Оставьте либо число, либо сигнал.",
  "invalid-mask": "Поставьте true или false.",
  "invalid-signal": "Укажите обычный сигнал каталога.",
  "unsupported-mode": "Замените метасигнал на обычный сигнал или Each.",
  "duplicate-field": "Оставьте поле один раз.",
  "duplicate-device": "Дайте устройству другое имя.",
  "removed-wire": "Удалите эту строку и оставьте имя в порте устройства.",
  "unknown-group": "Объявите группу или уберите ссылку.",
  "invalid-peers": "Укажите событийный блок этой схемы.",
  "unsupported-case": "Этот случай не поддержан, пока нет игрового эталона.",
  "invalid-each": "Each допустим только в одном операнде, и выход Each требует такой операнд.",
  "invalid-class": "Создайте устройство через new и класс этого вида.",
  "invalid-output": "Задайте выход в форме, которую принимает этот комбинатор.",
  "mixed-output": "Оставьте один вид выхода: constant либо red и green.",
  "mixed-source": "Оставьте у секции либо группу, либо filters.",
  "unknown-station": "Укажите объявленную станцию этой схемы.",
  "script-error": "Проверьте указанное место в сценарии.",
  "invalid-run": "run содержит только every_tick и input_changed со значениями boolean.",
  "invalid-event-config": "Оставьте у событийного блока известные параметры.",
  "missing-field": "Добавьте это поле.",
  "missing-argument": "Передайте обязательный аргумент.",
  "missing-output": "Укажите один из каналов time.",
};

export function lineOf(text, offset) {
  const source = typeof text === "string" ? text : "";
  const index = Math.max(0, Math.min(offset, source.length));
  let line = 1;
  for (let cursor = 0; cursor < index; cursor += 1) {
    if (source.charCodeAt(cursor) === 10) line += 1;
  }
  return line;
}

export function columnOf(text, offset) {
  const source = typeof text === "string" ? text : "";
  const index = Math.max(0, Math.min(offset, source.length));
  let column = 1;
  for (let cursor = 0; cursor < index; cursor += 1) {
    if (source.charCodeAt(cursor) === 10) column = 1;
    else column += 1;
  }
  return column;
}

export function plainMessage(value) {
  const raw = typeof value === "string" ? value : "";
  const line = raw.split("\n").find((part) => part.trim() && !/^\s*at\s+/.test(part)) ?? "";
  return line
    .replace(/\s+/g, " ")
    .replace(/ревизи\S*/gi, "")
    .replace(/\b(?:revision|id)\s*[:=]\s*\S+/gi, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,:;])/g, "$1")
    .trim();
}

function located(range) {
  if (!range || !Number.isInteger(range.start) || !Number.isInteger(range.end) || range.end < range.start) return null;
  return { start: range.start, end: range.end };
}

function sentence(reason, action) {
  const head = /[.!?…]$/.test(reason) ? reason : `${reason}.`;
  if (!action || head.includes(action.replace(/\.$/, ""))) return head;
  if ((reason.match(/\. /g) ?? []).length >= 1) return head;
  return `${head} ${action}`;
}

function bindingOf(item, range) {
  if (typeof item?.binding === "string" && item.binding !== "") return item.binding;
  if (item?.precise === false) return "block";
  if (!range) return "document";
  return range.end === range.start ? "insert" : "value";
}

function blockName(item) {
  return typeof item?.block === "string" ? item.block : "";
}

function pathText(item) {
  const block = blockName(item);
  const field = typeof item?.field === "string" ? item.field : "";
  if (!field) return block;
  const rest = block && (field === block || field.startsWith(`${block}.`))
    ? field.slice(block.length).replace(/^\./, "")
    : field;
  const tail = rest ? rest.split(".").join(" → ") : "";
  if (block && tail) return `${block} → ${tail}`;
  return tail || block;
}

function placeLine(item, line, column) {
  const view = item?.view === "events" ? "События" : "Код";
  const parts = [view];
  const block = blockName(item);
  if (item?.view === "events" && block) parts.push(`блок ${block}`);
  else {
    const path = pathText(item);
    if (path) parts.push(path);
  }
  if (item?.phase === "init" || item?.phase === "main") parts.push(`фаза ${item.phase}`);
  if (line && column) parts.push(`строка ${line}, столбец ${column}`);
  else if (line) parts.push(`строка ${line}`);
  if (item?.binding === "block") parts.push("привязка к блоку");
  if (item?.binding === "document") parts.push("привязка к документу");
  return parts.join(" · ");
}

export function presentDiagnostic(item, text, revision = null) {
  const reason = plainMessage(item?.message) || "Проверка не прошла. Причина не распознана; смотрите известный блок или текст сценария.";
  const action = ACTION[item?.code] || "";
  const atHome = item?.home !== false;
  const stale = revision != null && item?.revision != null && item.revision !== revision;
  const raw = !atHome || stale ? null : located(item?.range);
  const binding = bindingOf(item, raw ?? (atHome ? null : located(item?.range)));
  const exact = Boolean(raw) && binding !== "block" && binding !== "document" && item?.precise !== false;
  const blockJump = Boolean(raw) && binding === "block";
  const range = exact || blockJump ? raw : null;
  const sourceRange = located(item?.range);
  const line = !atHome && Number.isInteger(item?.line)
    ? item.line
    : (range ? lineOf(text, range.start) : null);
  const column = atHome && exact ? columnOf(text, range.start) : null;
  const storedPlace = !atHome && typeof item?.place === "string" && item.place !== "" ? item.place : "";
  return {
    code: item?.code ?? "",
    field: item?.field ?? "",
    expected: item?.expected ?? "",
    block: blockName(item),
    view: item?.view === "events" ? "events" : "code",
    phase: item?.phase === "init" || item?.phase === "main" ? item.phase : "",
    binding,
    sentence: sentence(reason, action),
    place: storedPlace || placeLine({ ...item, binding }, line, column),
    jumpLabel: binding === "block" ? "К блоку" : "К месту",
    range,
    sourceRange,
    sectionId: typeof item?.sectionId === "string" ? item.sectionId : "",
    line,
    column,
  };
}

export function countLabel(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  const word = mod10 === 1 && mod100 !== 11
    ? "ошибка"
    : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
      ? "ошибки"
      : "ошибок";
  return `${count} ${word}`;
}

/** Видимая строка свёрнутых ошибок — только значок и число. Имя кнопки хранит количество. */
export function triggerView(model) {
  const counted = model?.kind === "error" || model?.kind === "errors";
  const count = model?.count ?? 0;
  const summary = model?.summary ?? "";
  const label = count === 1
    ? `${countLabel(count)}. ${summary}`
    : count > 1
      ? countLabel(count)
      : (summary || "Замечания");
  return {
    counted,
    text: counted ? "" : summary,
    label: model?.list ? label : "Замечания",
  };
}

export function statusView({
  text = "",
  dirty = false,
  checking = false,
  failed = false,
  playbackError = "",
  playbackItem = null,
  diagnostics = [],
  revision = null,
} = {}) {
  if (dirty) {
    return { kind: "dirty", summary: "Изменено · требуется проверка", items: [], jump: false, list: false, count: 0 };
  }
  const items = diagnostics.map((item) => presentDiagnostic(item, text, revision));
  if (checking && items.length === 0 && !playbackError && !playbackItem) {
    return { kind: "checking", summary: "Проверка…", items, jump: false, list: false, count: 0 };
  }
  if (items.length === 0 && (failed || playbackError || playbackItem)) {
    const presented = playbackItem ? presentDiagnostic(playbackItem, text, revision) : null;
    const message = presented?.sentence || plainMessage(playbackError);
    const summary = failed
      ? `${message ? `${message}. ` : ""}Остановлено. Запустите снова после исправления.`
      : (message || "Шаг не выполнен");
    return {
      kind: "stopped",
      summary,
      items: presented ? [presented] : [],
      jump: Boolean(presented?.range),
      list: Boolean(presented),
      count: presented ? 1 : 0,
    };
  }
  if (items.length === 0) {
    return { kind: "ok", summary: "Код проверен", items, jump: false, list: false, count: 0 };
  }
  const count = items.length;
  if (count === 1) {
    const item = items[0];
    const summary = item.line ? `Строка ${item.line}: ${item.sentence}` : item.sentence;
    return { kind: "error", summary, items, jump: Boolean(item.range), list: true, count };
  }
  return {
    kind: "errors",
    summary: countLabel(count),
    items,
    jump: items.some((item) => item.range),
    list: true,
    count,
  };
}
