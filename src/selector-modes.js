/** Поля режимов Selector. Подсказки и обязательность читают эту таблицу; проверки значений остаются в конструкторе. */

const MODES = [
  mode("SELECT", "select", ["sort", "index", "compare"]),
  mode("COUNT", "count", ["signal"]),
  mode("RANDOM", "random", ["interval"]),
  mode("STACK_SIZE", "stack-size", []),
  mode("ROCKET_CAPACITY", "rocket-capacity", []),
  mode("QUALITY_FILTER", "quality-filter", ["quality", "compare"]),
  mode("QUALITY_TRANSFER", "quality-transfer", ["source", "destination"]),
  mode("QUALITY_SELECT", "quality-select", ["highest"]),
  mode("TIME", "time", ["game_tick", "day_tick", "day_length"], true),
];

function mode(token, name, fields, anyOf = false) {
  return Object.freeze({
    token,
    name,
    fields: Object.freeze(fields.slice()),
    required: Object.freeze(anyOf ? [] : fields.slice()),
    anyOf: anyOf ? Object.freeze(fields.slice()) : null,
  });
}

export const SELECTOR_MODES = Object.freeze(MODES);

const BY_TOKEN = new Map(SELECTOR_MODES.map((item) => [item.token, item]));
const BY_NAME = new Map(SELECTOR_MODES.map((item) => [item.name, item]));

export function selectorMode(token) {
  return BY_TOKEN.get(token) ?? null;
}

export function selectorModeByName(name) {
  return BY_NAME.get(name) ?? null;
}
