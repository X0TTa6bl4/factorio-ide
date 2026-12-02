/** Именованные формы объектов конфигурации. Подсказки, формат и проверка читают один каталог. */

import { tokenize } from "./config-grammar.js";
import { SELECTOR_MODES, selectorMode } from "./selector-modes.js";

const prop = (name, value, extra = {}) => ({
  name,
  value,
  required: extra.required !== false,
  ...extra,
});

const network = (name) => ({
  name,
  value: "network",
  color: name.startsWith("green") ? "green" : "red",
  nullable: true,
  required: false,
});

const bool = (name, required = true) => ({ name, value: "boolean", required });

const operation = (name, owner, group, required = true) => ({
  name,
  value: "operation",
  owner,
  group,
  required,
});

const signal = (name, extra = {}) => ({
  name,
  value: "signal",
  required: extra.required !== false,
  nullable: extra.nullable === true,
  role: extra.role ?? null,
});

/** Порядок полей — канонический. У объединения `order` задаёт подсказку, `union` — варианты. */
export const OBJECT_TYPES = {
  Operand: {
    name: "Operand",
    anchor: "types-operand",
    differs: "Чтение входа. Копия SignalOutput имеет те же поля, но публикует сигнал, а не считает операнд.",
    fields: [prop("red", "boolean"), prop("green", "boolean"), prop("signal", "signal")],
  },
  OperandConst: {
    name: "OperandConst",
    anchor: "types-operand-const",
    differs: "Числовой операнд. Похожие { constant } у SelectorIndex и пара SignalCount — другие контракты.",
    fields: [prop("constant", "int32")],
  },
  SignalCount: {
    name: "SignalCount",
    anchor: "types-signal-count",
    differs: "Конкретный канал и количество. Метасигналы и цветовые флаги запрещены; фиксированный SignalOutput их допускает по своим правилам.",
    fields: [prop("signal", "signal"), prop("constant", "int32")],
  },
  SignalOutput: {
    name: "SignalOutput",
    anchor: "types-signal-output",
    differs: "Настройка ветки when_true или when_false, не строка SignalCount и не операнд.",
    order: ["red", "green", "signal", "constant"],
    union: [
      { id: "fixed", fields: ["signal", "constant"] },
      { id: "copy", fields: ["red", "green", "signal"] },
      { id: "masked", fields: ["red", "green", "signal", "constant"] },
    ],
    fields: [
      prop("red", "boolean"),
      prop("green", "boolean"),
      prop("signal", "signal"),
      prop("constant", "int32"),
    ],
  },
  DeciderCondition: {
    name: "DeciderCondition",
    anchor: "types-decider-condition",
    differs: "Условие сравнивающего. У лампы нет связки logic и другие правила null.",
    fields: [
      prop("left_operand", "object"),
      prop("right_operand", "object"),
      prop("operation", "operation", { owner: "Decider", group: "Operation" }),
      prop("logic", "operation", { owner: "Decider", group: "Logic", required: false }),
    ],
  },
  LampCondition: {
    name: "LampCondition",
    anchor: "types-lamp-condition",
    differs: "Одно сравнение лампы без logic. Слева только Operand, справа Operand или OperandConst.",
    fields: [
      prop("left_operand", "object"),
      prop("right_operand", "object"),
      prop("operation", "operation", { owner: "Lamp", group: "Operation" }),
    ],
  },
  SelectorIndex: {
    name: "SelectorIndex",
    anchor: "types-selector-index",
    differs: "Ранг выбора: либо constant, либо signal. Это не OperandConst и не операнд.",
    order: ["constant", "signal"],
    union: [
      { id: "constant", fields: ["constant"] },
      { id: "signal", fields: ["signal"] },
    ],
    fields: [prop("constant", "int32"), prop("signal", "signal")],
  },
  SignalFilter: {
    name: "SignalFilter",
    anchor: "types-signal-filter",
    differs: "Фильтр секции. В сеть пишется min; max не подменяет выход и может быть null.",
    fields: [
      prop("signal", "signal"),
      prop("min", "int32"),
      prop("max", "int32-or-null"),
    ],
  },
  ConstantSection: {
    name: "ConstantSection",
    anchor: "types-constant-section",
    differs: "Секция постоянного источника. filters и объект группы вместе запрещены.",
    fields: [
      prop("active", "boolean"),
      prop("filters", "object", { required: false }),
      prop("group", "group", { nullable: true }),
      prop("multiplier", "number"),
    ],
  },
  ConstantGroup: {
    name: "ConstantGroup",
    anchor: "types-constant-group",
    differs: "Именованный список фильтров. Совпадение имён не сливает объекты.",
    fields: [prop("name", "string"), prop("filters", "object")],
  },
  EventRun: {
    name: "EventRun",
    anchor: "types-event-run",
    differs: "Когда объект записан, оба флага обязательны. Пропуск всего run подставляет every_tick: true и input_changed: false.",
    fields: [prop("every_tick", "boolean"), prop("input_changed", "boolean")],
  },
  EventOutput: {
    name: "EventOutput",
    anchor: "types-event-output",
    differs: "Аргумент setOutput и pulse, не поле комбинатора в тексте схемы. signals — массив SignalCount.",
    fields: [
      prop("red", "boolean"),
      prop("green", "boolean"),
      prop("signals", "object"),
    ],
  },
  EventClear: {
    name: "EventClear",
    anchor: "types-event-clear",
    differs: "Аргумент clearOutput: только два цветовых флага, без signals.",
    fields: [prop("red", "boolean"), prop("green", "boolean")],
  },
  EventMessage: {
    name: "EventMessage",
    anchor: "types-event-message",
    differs: "Сообщение сценария. type — непустая строка, data — JSON.",
    fields: [prop("type", "string"), prop("data", "json")],
  },
  Peers: {
    name: "Peers",
    anchor: "types-peers",
    differs: "Связь сценариев. receiver — ссылка на событийный блок, не сеть.",
    fields: [prop("receiver", "peer")],
  },
};

const SLOTS = {
  Arithmetic: {
    left_operand: { types: ["Operand", "OperandConst"], nullable: true },
    right_operand: { types: ["Operand", "OperandConst"], nullable: true },
  },
  Decider: {
    left_operand: { types: ["Operand"], nullable: true, conflicts: ["constant"] },
    right_operand: { types: ["Operand", "OperandConst"], nullable: true },
    conditions: { types: ["DeciderCondition"], array: true },
    when_true: { types: ["SignalOutput"], array: true, nullable: true, omitted: null },
    when_false: { types: ["SignalOutput"], array: true, nullable: true, omitted: null },
  },
  Lamp: {
    left_operand: { types: ["Operand"], conflicts: ["constant"] },
    right_operand: { types: ["Operand", "OperandConst"] },
    condition: { types: ["LampCondition"] },
  },
  Constant: {
    signals: { types: ["SignalCount"], array: true },
    sections: { types: ["ConstantSection"], array: true },
    filters: { types: ["SignalFilter"], array: true },
  },
  "Constant.Group": {
    filters: { types: ["SignalFilter"], array: true },
  },
  Selector: {
    index: { types: ["SelectorIndex"] },
  },
  Storage: {
    contents: { types: ["SignalCount"], array: true },
  },
  EventCombinator: {
    run: {
      types: ["EventRun"],
      omitted: { every_tick: true, input_changed: false },
    },
  },
};

const slotField = (name, owner, extra = {}) => {
  const slot = SLOTS[owner][name];
  return {
    name,
    value: "object",
    types: slot.types,
    array: slot.array === true,
    nullable: slot.nullable === true,
    required: extra.required !== false,
  };
};

const DEVICE_DESCRIPTORS = {
  Arithmetic: [
    network("red_input"),
    network("green_input"),
    network("red_output"),
    network("green_output"),
    slotField("left_operand", "Arithmetic"),
    slotField("right_operand", "Arithmetic"),
    operation("operation", "Arithmetic", "Operation"),
    signal("return", { role: "arithmetic-return", required: false }),
  ],
  Constant: [
    bool("enabled"),
    slotField("signals", "Constant", { required: false }),
    slotField("sections", "Constant", { required: false }),
    network("red_output"),
    network("green_output"),
  ],
  Decider: [
    network("red_input"),
    network("green_input"),
    network("red_output"),
    network("green_output"),
    slotField("conditions", "Decider"),
    slotField("when_true", "Decider", { required: false }),
    slotField("when_false", "Decider", { required: false }),
  ],
  Selector: [
    network("red_input"),
    network("green_input"),
    network("red_output"),
    network("green_output"),
    operation("operation", "Selector", "Operation"),
    operation("sort", "Selector", "Sort", false),
    slotField("index", "Selector", { required: false }),
    operation("compare", "Selector", "Compare", false),
    signal("signal", { required: false }),
    { name: "interval", value: "uint32", required: false },
    { name: "quality", value: "quality", required: false },
    { name: "source", value: "source", required: false },
    signal("destination", { required: false }),
    bool("highest", false),
    signal("game_tick", { nullable: true, role: "channel", required: false }),
    signal("day_tick", { nullable: true, role: "channel", required: false }),
    signal("day_length", { nullable: true, role: "channel", required: false }),
  ],
  EventCombinator: [
    network("red_input"),
    network("green_input"),
    network("red_output"),
    network("green_output"),
    { name: "state", value: "json", required: false },
    slotField("run", "EventCombinator", { required: false }),
  ],
  Lamp: [
    network("red_input"),
    network("green_input"),
    slotField("condition", "Lamp"),
    bool("use_colors"),
    { name: "color_mode", value: "literal", options: ["\"mapping\"", "\"components\"", "\"packed\""], required: false },
  ],
  Storage: [
    bool("enabled"),
    { name: "mode", value: "literal", options: ["\"read\""], required: true },
    slotField("contents", "Storage"),
    network("red_output"),
    network("green_output"),
  ],
  Station: [
    network("red_input"),
    network("green_input"),
    network("red_output"),
    network("green_output"),
    signal("depart"),
  ],
  Train: [
    { name: "route", value: "object", required: true },
    { name: "transit", value: "int32", required: true },
    { name: "at", value: "int32", required: true },
  ],
  "Constant.Group": [
    { name: "name", value: "string", required: true },
    slotField("filters", "Constant.Group"),
  ],
};

export const DEVICE_FIELDS = Object.fromEntries(
  Object.entries(DEVICE_DESCRIPTORS).map(([name, fields]) => [name, fields.map((field) => field.name)]),
);

export const PEER_FIELDS = ["receiver"];

const SELECTOR_PORTS = ["red_input", "green_input", "red_output", "green_output", "operation"];
const SELECTOR_EXTRA = [...new Set(SELECTOR_MODES.flatMap((item) => item.fields))];

const PEER_DESCRIPTORS = OBJECT_TYPES.Peers.fields;

export function objectType(name) {
  const type = OBJECT_TYPES[name];
  if (!type) throw new Error(`Неизвестный тип ${name}`);
  return type;
}

export function fieldSlot(owner, key) {
  const slot = SLOTS[owner]?.[key];
  if (!slot) return null;
  return {
    types: slot.types,
    array: slot.array === true,
    nullable: slot.nullable === true,
    elementType: slot.array ? slot.types.join(" | ") : null,
    label: labelOf(slot.types, slot),
    omitted: Object.hasOwn(slot, "omitted") ? slot.omitted : undefined,
    conflicts: slot.conflicts ?? [],
  };
}

/**
 * Режим по полю operation этого объекта.
 * Комментарий, строка и вложенный объект не считаются. Нет целого пути — null, список полей остаётся полным.
 */
export function selectorOperation(text, fields) {
  const field = (fields ?? []).find((item) => item?.name === "operation");
  if (!field || field.reliable === false) return null;
  if (field.status === "ambiguous" || field.status === "incomplete" || field.status === "missing-value") return null;
  return operationName(text, field);
}

function operationName(text, field) {
  const value = field.value;
  if (!value) return null;
  if (value.type === "path") {
    const parts = value.parts ?? [];
    if (value.quality || parts.length !== 3 || parts[0] !== "Selector" || parts[1] !== "Operation") return null;
    return parts[2];
  }
  if (value.type) return null;
  if (value.kind !== "atom") return null;
  const range = field.valueRange ?? value.range;
  if (!range || !Number.isInteger(range.start) || !Number.isInteger(range.end) || range.end < range.start) return null;
  return operationFromTokens(text, range);
}

function operationFromTokens(text, range) {
  const tokens = tokenize(text.slice(range.start, range.end)).filter((token) => token.type !== "comment");
  const expect = ["ident", ".", "ident", ".", "ident"];
  if (tokens.length !== expect.length) return null;
  for (let index = 0; index < expect.length; index += 1) {
    const token = tokens[index];
    if (expect[index] === ".") {
      if (token.type !== ".") return null;
      continue;
    }
    if (token.type !== "ident") return null;
  }
  if (tokens[0].value !== "Selector" || tokens[2].value !== "Operation") return null;
  return tokens[4].value;
}

export function selectorFieldList(operation) {
  const mode = selectorMode(operation);
  return [...SELECTOR_PORTS, ...(mode ? mode.fields : SELECTOR_EXTRA)];
}

function selectorRequirements(operation) {
  const mode = selectorMode(operation);
  if (!mode) return { required: [], anyOf: null };
  return { required: mode.required, anyOf: mode.anyOf ? mode.anyOf.slice() : null };
}

/** Обязательные пропуски по контракту. Режим Selector не делает все его поля обязательными. */
export function absentRequired(schema, seen, choice = {}) {
  const present = seen instanceof Set ? seen : new Set(seen ?? []);
  const missing = [];
  const names = schema?.fields ?? [];
  const descriptors = schema?.descriptors ?? [];
  const blocked = [...present].some((key) => schema?.conflicts?.includes(key));
  if (!blocked && names.length > 0 && descriptors.length > 0) {
    const variants = schema.variants?.length ? schema.variants : [{ fields: names }];
    const relevant = [...present].filter((key) => names.includes(key));
    const open = variants.filter((variant) => relevant.every((key) => variant.fields.includes(key)));
    if (open.length > 0) {
      for (const name of names) {
        if (present.has(name)) continue;
        const spec = descriptors.find((item) => item.name === name);
        if (spec?.required === false) continue;
        if (!open.every((variant) => variant.fields.includes(name))) continue;
        missing.push(name);
      }
    }
  }
  let anyOf = null;
  if (choice.selector) {
    const requirements = selectorRequirements(choice.operation);
    if (requirements.anyOf && !requirements.anyOf.some((name) => present.has(name))) anyOf = requirements.anyOf;
    for (const name of requirements.required) {
      if (!present.has(name) && !missing.includes(name)) missing.push(name);
    }
  }
  return { missing, anyOf };
}

export function schemaFor(owner, key) {
  if (!key) return deviceSchema(owner);
  const slot = fieldSlot(owner, key);
  if (!slot) return unknownSchema();
  return objectSchema(slot.types, slot);
}

export function elementSchema(owner, key) {
  const slot = fieldSlot(owner, key);
  if (slot?.array) return objectSchema(slot.types, slot);
  return schemaFor(owner, key);
}

export function fieldList(owner, key, options = {}) {
  if (!key && owner === "Selector") return selectorFieldList(options.operation ?? null);
  if (!key && owner === "peers") return PEER_FIELDS;
  const schema = options.element ? elementSchema(owner, key) : schemaFor(owner, key);
  if (options.present) return canonicalOrder(schema, options.present);
  return schema.fields.slice();
}

export function remainingFields(schema, seen) {
  const names = schema?.fields ?? [];
  if ([...seen].some((key) => schema?.conflicts?.includes(key))) return [];
  const variants = schema?.variants?.length ? schema.variants : [{ fields: names }];
  const relevant = [...seen].filter((key) => names.includes(key));
  const open = variants.filter((variant) => relevant.every((key) => variant.fields.includes(key)));
  if (open.length === 0) return [];
  const result = [];
  for (const name of names) {
    if (seen.has(name)) continue;
    if (open.some((variant) => variant.fields.includes(name))) result.push(name);
  }
  return result;
}

export function canonicalOrder(schema, present) {
  const keys = [...present];
  const variants = schema?.variants?.length ? schema.variants : [{ fields: schema?.fields ?? [] }];
  const covering = variants.filter((variant) => keys.every((key) => variant.fields.includes(key)));
  if (covering.length === 0) return schema?.fields ?? [];
  covering.sort((left, right) => left.fields.length - right.fields.length || left.index - right.index);
  return covering[0].fields.slice();
}

/** Форма элемента when_true / when_false. null — ключи уже складываются в один вариант. */
export function signalOutputIssue(value, meta = false) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { code: "invalid-output", message: "Настройка выхода должна быть объектом", expected: "SignalOutput" };
  }
  const keys = Object.keys(value);
  const hasConstant = Object.hasOwn(value, "constant");
  const hasRed = Object.hasOwn(value, "red");
  const hasGreen = Object.hasOwn(value, "green");
  if (!Object.hasOwn(value, "signal")) {
    return { code: "invalid-output", message: "У выхода нужен signal", expected: "SignalOutput" };
  }
  if (hasConstant && (hasRed || hasGreen) && !meta) {
    return {
      code: "mixed-output",
      message: "Обычный выход не смешивает constant с маской цветов",
      expected: "SignalOutput",
    };
  }
  if (hasConstant && (hasRed || hasGreen)) {
    if (!hasRed || !hasGreen || keys.length !== 4) {
      return {
        code: "invalid-output",
        message: "Фиксированный метасигнал содержит signal, constant, red и green",
        expected: "SignalOutput",
      };
    }
    return null;
  }
  if (hasConstant) {
    if (keys.length !== 2) {
      return { code: "invalid-output", message: "Фиксированный выход содержит signal и constant", expected: "SignalOutput" };
    }
    return null;
  }
  if (hasRed || hasGreen) {
    if (!hasRed || !hasGreen || keys.length !== 3) {
      return { code: "invalid-output", message: "Копирование содержит signal, red и green", expected: "SignalOutput" };
    }
    return null;
  }
  return { code: "invalid-output", message: "Выход задаёт constant либо red и green", expected: "SignalOutput" };
}

function deviceSchema(owner) {
  if (owner === "peers") return plainSchema("Peers", PEER_DESCRIPTORS);
  const fields = DEVICE_DESCRIPTORS[owner];
  if (!fields) return unknownSchema(owner);
  return plainSchema(owner, fields, "device");
}

function plainSchema(type, descriptors, kind = "object") {
  const names = descriptors.map((field) => field.name);
  return {
    type,
    kind,
    fields: names,
    variants: [{ id: type, index: 0, fields: names }],
    descriptors,
    array: false,
    nullable: false,
    elementType: null,
    label: type,
  };
}

function objectSchema(typeNames, slot) {
  const types = typeNames.map((name) => objectType(name));
  const variants = [];
  types.forEach((type) => {
    variantsOf(type).forEach((variant) => variants.push(variant));
  });
  variants.forEach((variant, index) => {
    variant.index = index;
  });
  const descriptors = [];
  const fields = [];
  const seen = new Set();
  for (const type of types) {
    for (const name of suggestOrder(type)) {
      if (seen.has(name)) continue;
      seen.add(name);
      fields.push(name);
      descriptors.push(descriptorOf(types, name));
    }
  }
  return {
    type: typeNames.join(" | "),
    kind: variants.length > 1 ? "union" : "object",
    fields,
    variants,
    descriptors,
    array: slot.array === true,
    nullable: slot.nullable === true,
    elementType: slot.array ? typeNames.join(" | ") : null,
    label: labelOf(typeNames, slot),
    conflicts: slot.conflicts ?? [],
  };
}

function variantsOf(type) {
  if (type.union) return type.union.map((variant) => ({ id: variant.id, fields: variant.fields.slice() }));
  return [{ id: type.name, fields: type.fields.map((field) => field.name) }];
}

function suggestOrder(type) {
  return type.order ?? type.fields.map((field) => field.name);
}

function descriptorOf(types, name) {
  for (const type of types) {
    const found = type.fields.find((field) => field.name === name);
    if (found) return found;
  }
  return { name, value: "unknown", required: false };
}

function labelOf(types, slot) {
  const body = types.join(" | ");
  const core = slot.array ? `${body}[]` : body;
  return slot.nullable ? `${core} | null` : core;
}

function unknownSchema(type = "unknown") {
  return {
    type,
    kind: "unknown",
    fields: [],
    variants: [],
    descriptors: [],
    array: false,
    nullable: false,
    elementType: null,
    label: type,
  };
}

/** Типы, которые форматтер узнаёт по слоту или заголовку. Поля читаются из OBJECT_TYPES. */
export function formattingTypes() {
  const names = new Set(["Peers", "ConstantGroup"]);
  for (const slots of Object.values(SLOTS)) {
    for (const slot of Object.values(slots)) {
      for (const name of slot.types) names.add(name);
    }
  }
  return Object.values(OBJECT_TYPES).filter((type) => names.has(type.name)).map((type) => ({
    name: type.name,
    fields: (type.order ?? type.fields.map((field) => field.name)).slice(),
  }));
}

const PREVIEW_HOST = {
  Operand: (body) => `Arithmetic({ left_operand: ${body} })`,
  OperandConst: (body) => `Arithmetic({ right_operand: ${body} })`,
  SignalCount: (body) => `Constant({ signals: [${body}] })`,
  SignalOutput: (body) => `Decider({ when_true: [${body}] })`,
  DeciderCondition: (body) => `Decider({ conditions: [${body}] })`,
  LampCondition: (body) => `lamp room = new Lamp({ condition: ${body} })`,
  SelectorIndex: (body) => `Selector({ operation: Selector.Operation.SELECT, index: ${body} })`,
  SignalFilter: (body) => `Constant({ filters: [${body}] })`,
  ConstantSection: (body) => `Constant({ sections: [${body}] })`,
  ConstantGroup: (body) => `group demo = new Constant.Group(${body})`,
  EventRun: (body) => `event clock = new EventCombinator({ run: ${body} })`,
  Peers: (body) => `peers link ${body}`,
};

/** Короткий документ, в котором контекст поля называет тип. Образец для того же форматтера. */
export function formattingPreviewDocument(typeName, breaks = []) {
  const type = OBJECT_TYPES[typeName];
  const host = PREVIEW_HOST[typeName];
  if (!type || !host || !formattingTypes().some((item) => item.name === typeName)) return "";
  return host(sampleObject(type, breaks));
}

function sampleObject(type, breaks) {
  const names = choosePreviewFields(type, breaks);
  const parts = names.map((name) => {
    const field = type.fields.find((item) => item.name === name);
    return `${name}: ${sampleValue(field)}`;
  });
  return `{ ${parts.join(", ")} }`;
}

function choosePreviewFields(type, breaks) {
  const variants = type.union
    ? type.union.map((variant) => variant.fields)
    : [type.fields.map((field) => field.name)];
  const wanted = (breaks ?? []).filter((name) => variants.some((fields) => fields.includes(name)));
  let best = variants[0];
  let score = -1;
  for (const fields of variants) {
    const hit = wanted.filter((name) => fields.includes(name)).length;
    if (hit > score || (hit === score && fields.length > best.length)) {
      best = fields;
      score = hit;
    }
  }
  return best;
}

function sampleValue(field) {
  if (!field) return "null";
  if (field.value === "boolean") return "true";
  if (field.value === "int32" || field.value === "int32-or-null" || field.value === "number" || field.value === "uint32") return "1";
  if (field.value === "signal") return "Signal.Signals.signal_A";
  if (field.value === "string") return "\"a\"";
  if (field.value === "operation") return operationSample(field);
  if (field.value === "peer") return "clock";
  if (field.value === "group" || field.value === "json") return "null";
  if (field.name === "left_operand") return "{ red: true, green: true, signal: Signal.Signals.signal_A }";
  if (field.name === "right_operand") return "{ constant: 1 }";
  if (field.name === "filters") return "[{ signal: Signal.Signals.signal_A, min: 1, max: null }]";
  return "{}";
}

function operationSample(field) {
  const names = {
    "Arithmetic.Operation": "SUM",
    "Decider.Operation": "GT",
    "Decider.Logic": "AND",
    "Lamp.Operation": "GT",
    "Selector.Operation": "SELECT",
    "Selector.Sort": "DESC",
    "Selector.Compare": "EQ",
  };
  const key = `${field.owner}.${field.group}`;
  return `${field.owner}.${field.group}.${names[key] ?? "GT"}`;
}
