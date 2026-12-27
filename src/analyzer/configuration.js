import { Engine } from "../engine/index.js";
import { ConfigurationError, invalid, parse } from "./syntax.js";
import { sectionValues } from "./values.js";
import { buildDevice } from "./devices.js";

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

function position(a, b) {
  return a.source.from - b.source.from || a.source.to - b.source.to;
}

// У отсутствующего обязательного поля нет литерала. Указываем ближайшую запись или объявление.
function locate(locations, pointer) {
  while (pointer) {
    if (locations.has(pointer)) return locations.get(pointer);
    pointer = pointer.slice(0, pointer.lastIndexOf("/"));
  }
  return { from: 0, to: 0 };
}

export function compileConfiguration(snapshot, catalog, facts, world, schemeId) {
  const [section] = snapshot.content.tree;
  const [document] = snapshot.documents;
  const definition = {
    schemeId, profile: catalog.profile, version: catalog.version, networks: [], devices: [],
  };
  if (world) definition.world = world;
  const diagnostics = [];
  const symbols = [];
  const sources = [];
  const locations = new Map();
  const networks = new Map();

  function source({ from, to }) {
    return { ...document, from, to };
  }

  function report(code, token, level = "error") {
    diagnostics.push({ code, level, message: messages[code] ?? code, source: source(token) });
  }

  function register(token, name, color, deviceId, direction) {
    const key = color + "/" + name.toLowerCase();
    let network = networks.get(key);
    if (network && network.name !== name) invalid(token, "duplicate-name");
    if (!network) {
      const id = "network/" + section.id + "/" + color + "/" + name;
      network = { id, name };
      networks.set(key, network);
      definition.networks.push({ id, color });
      symbols.push({ id, kind: "network", name, sectionId: section.scope === "global" ? null : section.id,
        source: source(token) });
    }
    const target = { deviceId, networkId: network.id, color, direction };
    sources.push({ target, source: source(token) });
    return network.id;
  }

  function recordError(error) {
    if (!(error instanceof ConfigurationError)) throw error;
    report(error.message, error.token);
  }

  try {
    const declarations = parse(section.configuration);
    const values = sectionValues(declarations, catalog, report);
    const context = { read: values.read, locations, register, report };
    for (const declaration of declarations) {
      const { name, type } = declaration;
      const kind = type.value === "const" ? "const" : "device";
      const index = definition.devices.length;
      const id = [kind, section.id, type.value, name?.value ?? index].join("/");
      if (name) symbols.push({ id, kind, name: name.value, sectionId: section.id, source: source(name) });
      if (kind === "const") continue;
      try {
        definition.devices.push(buildDevice(declaration, id, "/devices/" + index, context));
      } catch (error) {
        recordError(error);
      }
    }
    if (!diagnostics.some((d) => d.level === "error")) {
      const circuit = Engine.createCircuit(definition, facts);
      if (!circuit.ok) report(circuit.error.code, locate(locations, circuit.error.path));
      else values.warnUnused();
    }
  } catch (error) {
    recordError(error);
  }

  diagnostics.sort((a, b) => position(a, b) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  if (diagnostics.some((d) => d.level === "error")) return { status: "invalid", diagnostics };
  return { status: "valid", diagnostics, schemeId, definition, symbols: symbols.sort(position), sources: sources.sort(position) };
}
