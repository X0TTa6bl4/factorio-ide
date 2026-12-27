import { invalid } from "./syntax.js";

// Имена полей не задают порядок выполнения. Порядок элементов массивов значим.
function fingerprint(value) {
  return JSON.stringify(value, (_, item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]));
  });
}

function assignDevices(rows, last) {
  const named = new Map();
  const groups = new Map();
  for (const row of rows) {
    const { section, name, device } = row;
    if (name) {
      const key = [section.id, device.type, name.value].join("/");
      device.id = last?.named.get(key) ?? crypto.randomUUID();
      named.set(key, device.id);
    } else {
      // На этом этапе в портах ещё точные имена сетей с цветом.
      const key = fingerprint([section.id, device]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
  }

  const anonymous = new Map();
  for (const [key, group] of groups) {
    const old = last?.anonymous.get(key);
    // Для одинаковых блоков одна структура не доказывает соответствие.
    // При чистом форматировании сохраняются и порядок, и пометки блоков.
    const marks = group.map((row) => row.block.replace(/\s+/gu, ""));
    const continuous = old?.ids.length === group.length
      && (group.length === 1 || marks.every((mark, i) => mark === old.marks[i]));
    const ids = group.map(({ device }, i) => {
      device.id = continuous ? old.ids[i] : crypto.randomUUID();
      return device.id;
    });
    anonymous.set(key, { ids, marks });
  }
  return { named, anonymous };
}

export function connect(rows, definition, symbols, last) {
  const identities = assignDevices(rows, last);
  const globals = new Set();
  for (const row of rows) {
    if (row.section.scope !== "global") continue;
    for (const link of row.links) globals.add(link.key.toLowerCase());
  }

  const networks = new Map();
  const sources = [];
  for (const { device, section, links, name, source } of rows) {
    if (name) {
      symbols.push({ id: device.id, kind: "device", name: name.value, sectionId: section.id, source: source(name) });
    }
    const ports = new Map();
    for (const link of links) {
      const { key, color, direction, token } = link;
      const folded = key.toLowerCase();
      const sectionId = globals.has(folded) ? null : section.id;
      const scopeKey = (sectionId ?? "global") + "/" + folded;
      let network = networks.get(scopeKey);
      if (!network) {
        const old = last?.networks.get(scopeKey);
        const id = old?.name === link.name ? old.id : crypto.randomUUID();
        network = { id, name: link.name };
        networks.set(scopeKey, network);
        definition.networks.push({ id, color });
        symbols.push({ id, kind: "network", name: link.name, sectionId, source: source(token) });
      } else if (network.name !== link.name) {
        invalid(source(token), "duplicate-name");
      }
      ports.set(key, network.id);
      const target = { deviceId: device.id, networkId: network.id, color, direction };
      sources.push({ target, source: source(token) });
    }
    device.input = device.input.map((key) => ports.get(key));
    device.output = device.output.map((key) => ports.get(key));
    definition.devices.push(device);
  }

  // Facts и профиль неизменны в экземпляре Analyzer. Координаты и подписи
  // не входят в Definition, а номера портов и порядок устройств входят.
  const signature = fingerprint({
    ...definition,
    networks: [...definition.networks].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  });
  const schemeId = last?.signature === signature ? last.schemeId : crypto.randomUUID();
  definition.schemeId = schemeId;
  return { sources, identity: { ...identities, networks, signature, schemeId } };
}
