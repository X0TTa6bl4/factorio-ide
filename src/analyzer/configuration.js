import { Engine } from "../engine/index.js";
import { ConfigurationError, parse } from "./syntax.js";
import { sectionValues } from "./values.js";
import { buildDevice } from "./devices.js";
import { nodes } from "./snapshot.js";
import { connect } from "./topology.js";

const messages = {
  "invalid-syntax": "Нарушен синтаксис конфигурации",
  "invalid-input": "Недопустимое поле или значение",
  "duplicate-name": "Имя уже объявлено",
  "unknown-id": "Неизвестное имя",
  "cyclic-reference": "Циклическая ссылка между константами",
  "unknown-entry": "Запись отсутствует в каталоге",
  "unsupported-signal": "Эту запись нельзя использовать как сигнал",
  "unsupported-quality": "Качество недоступно в выбранном профиле",
  "unsupported-case": "Это сочетание параметров не поддерживается",
  "empty-source": "У сигнала нет выбранных цветов сети",
  "unused-const": "Константа не используется",
};

// У отсутствующего обязательного поля нет литерала. Указываем ближайшую запись или объявление.
function locate(locations, pointer) {
  while (pointer) {
    if (locations.has(pointer)) return locations.get(pointer);
    pointer = pointer.slice(0, pointer.lastIndexOf("/"));
  }
  return undefined;
}

function prepareSection(section, document, declarations, catalog, output) {
  const { symbols, rows, locations, report, warnings } = output;
  const source = ({ from, to }) => ({ ...document, from, to });
  const issue = (code, token, level) => report(code, source(token), level);
  const values = sectionValues(declarations, catalog, issue);
  warnings.push(values.warnUnused);
  let start = 0;
  for (const declaration of declarations) {
    const { name, type, value } = declaration;
    const block = section.configuration.slice(start, value.to);
    start = value.to;
    if (type.value === "const") {
      const id = [section.id, "const", name.value].join("/");
      symbols.push({ id, kind: "const", name: name.value, sectionId: section.id, source: source(name) });
      continue;
    }

    const links = [];
    function register(token, name, color, direction) {
      const key = color + "/" + name;
      links.push({ key, name, token, color, direction });
      return key;
    }
    const local = new Map();
    try {
      const device = buildDevice(declaration, "/devices/" + rows.length, {
        read: values.read, locations: local, register, report: issue,
      });
      for (const [pointer, token] of local) locations.set(pointer, source(token));
      rows.push({ device, name, section, source, links, block });
    } catch (error) {
      if (!(error instanceof ConfigurationError)) throw error;
      issue(error.message, error.token);
    }
  }
}

export function createCompiler(catalog, facts, world) {
  // Язык и профиль фиксированы на всё время жизни экземпляра.
  let cache = new Map();
  let last;

  return function compile(snapshot) {
    const definition = {
      profile: catalog.profile, version: catalog.version, networks: [], devices: [],
    };
    if (world) definition.world = world;
    const diagnostics = [];
    const symbols = [];
    const rows = [];
    const warnings = [];
    const locations = new Map();
    const parsed = new Map();
    const order = new Map();
    const hasErrors = () => diagnostics.some((d) => d.level === "error");
    function report(code, source, level = "error") {
      diagnostics.push({ code, level, message: messages[code] ?? code, source });
    }

    let index = 0;
    for (const section of nodes(snapshot.content.tree)) {
      if (section.type !== "section") continue;
      order.set(section.id, index);
      const doc = snapshot.documents[index++];
      const events = snapshot.documents[index++];
      if (section.events) report("unsupported-case", { ...events, from: 0, to: section.events.length });
      try {
        const old = cache.get(section.id);
        const text = section.configuration;
        const declarations = old?.revision === doc.documentRevision && old.text === text
          ? old.declarations : parse(text);
        parsed.set(section.id, { text, revision: doc.documentRevision, declarations });
        prepareSection(section, doc, declarations, catalog, { symbols, rows, locations, report, warnings });
      } catch (error) {
        if (!(error instanceof ConfigurationError)) throw error;
        const { from, to } = error.token;
        report(error.message, { ...doc, from, to });
      }
    }
    cache = parsed;

    let topology;
    if (!hasErrors()) {
      try {
        topology = connect(rows, definition, symbols, last);
      } catch (error) {
        if (!(error instanceof ConfigurationError)) throw error;
        report(error.message, error.token);
      }
    }
    if (topology) {
      const circuit = Engine.createCircuit(definition, facts);
      if (!circuit.ok) {
        const source = locate(locations, circuit.error.path) ?? { ...snapshot.documents[0], from: 0, to: 0 };
        report(circuit.error.code, source);
      } else {
        for (const warn of warnings) warn();
      }
    }

    function position(a, b) {
      return order.get(a.source.sectionId) - order.get(b.source.sectionId)
        || Number(a.source.kind === "events") - Number(b.source.kind === "events")
        || a.source.from - b.source.from || a.source.to - b.source.to;
    }
    diagnostics.sort((a, b) => position(a, b) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
    if (hasErrors()) return { status: "invalid", diagnostics };
    last = topology.identity;
    return {
      status: "valid", diagnostics, schemeId: definition.schemeId, definition,
      symbols: symbols.sort(position), sources: topology.sources.sort(position),
    };
  };
}
