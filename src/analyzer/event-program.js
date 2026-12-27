import { invalid } from "./syntax.js";
import { compileInstance } from "./event-code.js";

function classesOf(programs, graph) {
  const classes = [];
  const bySection = new Map();
  const byName = new Map();
  const existing = new Set(graph.symbols.filter((s) => s.kind === "device" || s.kind === "const")
    .map((s) => s.sectionId + "/" + s.name.toLowerCase()));
  for (const { section, document, classes: declarations } of programs) {
    const local = new Map();
    bySection.set(section.id, local);
    const matches = byName.get(section.name) ?? [];
    matches.push(local);
    byName.set(section.name, matches);
    const source = ({ from, to }) => ({ ...document, from, to });
    for (const declaration of declarations) {
      const { id, members, abstract } = declaration;
      const key = section.id + "/" + id.value.toLowerCase();
      if (existing.has(key)) invalid(source(id), "duplicate-name");
      existing.add(key);
      const helper = !declaration.parent && members.length > 0 && members.every((m) => m.shared);
      const cls = {
        name: id.value, section, declaration, source, helper, abstract, members: new Map(),
        entry: section.id + "." + id.value, concrete: !helper && !abstract,
      };
      const names = new Set();
      for (const member of members) {
        const name = member.key.value;
        if (names.has(name.toLowerCase())) invalid(source(member.key), "duplicate-name");
        names.add(name.toLowerCase());
        if (["tick", "messages", "random", "randomInt", "send", "__proto__", "prototype"].includes(name)
          || name === "constructor" && (member.shared || member.kind !== "method")) {
          invalid(source(member.key), "forbidden-operation");
        }
        cls.members.set(name, { ...member, owner: cls });
      }
      local.set(cls.name, cls);
      classes.push(cls);
    }
  }

  function lookup(sectionId, path) {
    if (path.length === 1) return bySection.get(sectionId)?.get(path[0]);
    if (path.length !== 2) return;
    const groups = byName.get(path[0]);
    if (groups?.length === 1) return groups[0].get(path[1]);
  }

  function resolve(cls) {
    if (cls.lineage) return;
    cls.resolving = true;
    const ref = cls.declaration.parent;
    if (ref) {
      const path = ref.kind === "name" ? [ref.value] : [ref.object.value, ref.key.value];
      const parent = lookup(cls.section.id, path);
      if (!parent || parent.helper) invalid(cls.source(ref), "unknown-id");
      if (parent.resolving) invalid(cls.source(ref), "cyclic-reference");
      resolve(parent);
      cls.parent = parent;
    }
    cls.resolving = false;
    cls.lineage = [...(cls.parent?.lineage ?? []), cls];
    cls.effective = new Map(cls.parent?.effective);
    for (const [name, member] of cls.members) {
      const previous = cls.effective.get(name);
      if (previous && (previous.kind !== member.kind || previous.shared !== member.shared)) {
        invalid(cls.source(member.key), "duplicate-name");
      }
      cls.effective.set(name, member);
    }
    const main = cls.effective.get("main");
    if (cls.concrete && (main?.kind !== "method" || main.shared || main.params.length)) {
      invalid(cls.source(cls.declaration.id));
    }
    cls.publicFields = [...cls.effective.values()].filter((m) => m.exposed).map((m) => m.key.value);
  }

  for (const cls of classes) {
    resolve(cls);
    const key = cls.section.id + "/event/" + cls.name;
    if (cls.concrete) {
      for (const owner of cls.lineage) owner.instantiated = true;
      cls.id = graph.last?.named.get(key) ?? crypto.randomUUID();
      graph.named.set(key, cls.id);
    }
    graph.symbols.push({ id: cls.id ?? key, kind: "event", name: cls.name,
      sectionId: cls.section.id, source: cls.source(cls.declaration.id) });
    for (const member of cls.members.values()) {
      if (member.kind !== "field") continue;
      graph.symbols.push({ id: (cls.id ?? key) + "/" + member.key.value, kind: "field",
        name: member.key.value, sectionId: cls.section.id, source: cls.source(member.key) });
    }
  }
  return { classes, lookup };
}

// Регистрации уже завершены. Проход по событиям не может создать или продлить жизнь сети.
function bind(cls, graph, accesses) {
  const bindings = new Map();
  const peers = new Map();
  const sectionId = cls.section.id;
  const order = (access) => graph.order.get(access.source.sectionId);
  accesses.sort((a, b) => order(a) - order(b) || a.source.from - b.source.from);
  const seen = new Set();
  for (const { path, peer, source, direction } of accesses) {
    if (peer) {
      peers.set(path, { path, deviceId: peer.id });
      continue;
    }
    const color = path.startsWith("r.") ? "red" : "green";
    const name = path.slice(2);
    const key = (color + "/" + name).toLowerCase();
    const scope = graph.globals.has(key) ? "global" : sectionId;
    const network = graph.networks.get(scope + "/" + key);
    if (!network || network.name !== name) invalid(source, "unknown-id");
    const networkId = network.id;
    if (!bindings.has(path)) bindings.set(path, { path, networkId, directions: [] });
    const { directions } = bindings.get(path);
    if (!directions.includes(direction)) directions.push(direction);
    const token = [source.sectionId, source.from, source.to, direction].join("/");
    if (seen.has(token)) continue;
    seen.add(token);
    graph.sources.push({ target: { deviceId: cls.id, networkId, color, direction }, source });
  }
  const networks = [...bindings.values()].sort((a, b) => Number(a.path.startsWith("g.")) - Number(b.path.startsWith("g.")));
  for (const binding of networks) binding.directions.sort();
  const ports = (direction) => networks.filter((b) => b.directions.includes(direction)).map((b) => b.networkId);
  graph.publish({ type: "event", id: cls.id, entry: cls.entry, input: ports("in"), output: ports("out") }, sectionId);
  return { deviceId: cls.id, entry: cls.entry, sectionId, publicFields: cls.publicFields, networks, peers: [...peers.values()] };
}

// Карта привязана к фрагменту, вложенное выражение предшествует охватывающему.
function append(module, part) {
  if (typeof part === "string") module.code += part;
  else if (Array.isArray(part)) {
    for (const child of part) append(module, child);
  } else {
    const from = module.code.length;
    append(module, part.parts);
    const to = module.code.length;
    if (part.source && to > from) module.map.push({ generated: { from, to }, original: part.source });
  }
}

export function prepareEvents(programs, catalog, graph) {
  const { classes, lookup } = classesOf(programs, graph);
  const entries = [];
  const table = [];
  const fragments = new Map(programs.map(({ section }) =>
    [section.id, { sectionId: section.id, code: "", map: [] }]));
  for (const cls of classes) {
    if (!cls.concrete && cls.instantiated) continue;
    const index = entries.length;
    const { accesses, functions } = compileInstance(cls, lookup, catalog, index);
    if (!cls.concrete) continue;
    const entry = bind(cls, graph, accesses);
    entries.push(entry);
    append(fragments.get(cls.section.id), functions);
    table.push("{entry:" + JSON.stringify(entry.entry) + ",deviceId:" + JSON.stringify(cls.id)
      + ",init:init_" + index + ",main:main_" + index + "}");
  }
  if (!entries.length) return;
  const modules = [...fragments.values()];
  modules.at(-1).code += "export const events = [" + table.join(",") + "];";
  return { version: 1, modules, entries };
}
