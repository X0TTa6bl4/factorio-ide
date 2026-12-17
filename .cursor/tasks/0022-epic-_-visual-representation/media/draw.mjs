import { readFileSync, writeFileSync } from "node:fs";

const [input = "scheme.json", output = "scheme.svg"] = process.argv.slice(2);
const scheme = JSON.parse(readFileSync(input, "utf8"));
const cell = 52;
const size = ([width, height]) => [width * cell, height * cell];
const [width, gridHeight] = size(scheme.grid);
const height = gridHeight + 119;
const horizontalInset = 8;
const wireGap = 7;
const wireLanes = 4;
const verticalInset = wireGap * wireLanes / 2;
const sectionInset = 4;
const sections = { global: "#ba9be0", local: "#6bb7cb" };
const types = {
  arithmetic: { label: "Арифметический", size: [1, 2], color: "#80c9f1", symbol: "+" },
  decider: { label: "Сравнивающий", size: [1, 2], color: "#f2b95d", symbol: "≥" },
  constant: { label: "Постоянный", size: [1, 1], color: "#f28379", symbol: "K" },
  selector: { label: "Выбирающий", size: [1, 2], color: "#87c791", symbol: "↕" },
  event: { label: "Событие", size: [2, 2], color: "#b9bec3" },
};
const svg = [];
const ports = new Map();
const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
})[char]);

function rectangle([x, y, w, h], attributes) {
  svg.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" ${attributes}/>`);
}
function label(x, y, value, attributes = "") {
  svg.push(`<text x="${x}" y="${y}" ${attributes}>${escape(value)}</text>`);
}
function point(ref) {
  if (Array.isArray(ref)) return size(ref);
  if (!ports.has(ref)) throw new Error(`Нет порта ${ref}`);
  return ports.get(ref);
}
function trunk(points) {
  svg.push(`<polyline points="${points.map((ref) => point(ref).join(",")).join(" ")}" fill="none"/>`);
}

function cable(points, fromTrunk) {
  const coords = points.map(point);
  let [x, y] = coords[0];
  let path = `M ${x} ${y}`;
  for (const [nextX, nextY] of coords.slice(1)) {
    if (fromTrunk) {
      path += ` L ${nextX} ${nextY}`;
    } else {
      const dx = Math.abs(nextX - x);
      const dy = Math.abs(nextY - y);
      const midX = (x + nextX) / 2;
      const midY = (y + nextY) / 2;
      const sag = Math.min(22, dx / 2.7);
      const bow = dx === 0 ? Math.min(4, dy / 5) : 0;
      path += ` Q ${midX + bow} ${midY + sag} ${nextX} ${nextY}`;
    }
    x = nextX;
    y = nextY;
  }
  svg.push(`<path data-cable="" d="${path}" fill="none"/>`);
}

function dot([x, y], radius, attributes = "") {
  svg.push(`<circle cx="${x}" cy="${y}" r="${radius}" ${attributes}/>`);
}

function devicePorts(device) {
  if (device.type === "event") return device.ports ?? {};
  const h = types[device.type].size[1];
  return {
    ...(device.type === "constant" ? {} : { redIn: [0.35, 0], greenIn: [0.65, 0] }),
    redOut: [0.35, h], greenOut: [0.65, h],
    ...device.ports,
  };
}

function drawDevice(device) {
  const { color, symbol, size: footprint } = types[device.type];
  const [x, y] = size([device.x, device.y]);
  const [w, h] = size(footprint);
  const event = device.type === "event";
  const selected = device.id === scheme.selected;
  const cx = x + w / 2;
  const fill = event ? "url(#stripes)" : "#20262a";
  svg.push(`<g><title>${escape(device.label ?? device.id)}</title>`);
  rectangle([x + horizontalInset, y + verticalInset, w - horizontalInset * 2, h - verticalInset * 2],
    `fill="${fill}" stroke="${selected ? "#fff" : color}" stroke-width="${selected ? 2.8 : 1.6}" rx="${event ? 2 : 6}"`);
  if (event) {
    label(cx, y + h / 2 + 5, device.label, 'fill="#f2f4f5" font-size="15" font-weight="700" text-anchor="middle"');
  } else {
    const constant = device.type === "constant";
    label(cx, y + h / 2 + (constant ? 3 : 6), symbol,
      `fill="${color}" font-size="${constant ? 17 : 24}" font-weight="700" text-anchor="middle"`);
    const arrow = y + h - verticalInset - 6;
    svg.push(`<path d="M ${cx - 4} ${arrow} l 4 4 4 -4" stroke="${color}" stroke-width="1.7" fill="none"/>`);
  }
  svg.push("</g>");
}

const networks = scheme.networks.map((network) => {
  const refs = [...new Set(network.paths.flat().filter((ref) => typeof ref === "string"))];
  return { ...network, refs, active: refs.some((ref) => ref.startsWith(`${scheme.selected}.`)) };
}).sort((a, b) => Number(a.active) - Number(b.active));
const connected = new Set(networks.flatMap((network) => network.refs));

svg.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
  <title>Эскиз визуального представления схемы</title>
  <defs>
    <pattern id="board" width="${cell * 2}" height="${cell * 2}" patternUnits="userSpaceOnUse">
      <rect width="${cell * 2}" height="${cell * 2}" fill="#1e2225"/>
      <path d="M0 0h${cell}v${cell}H0z M${cell} ${cell}h${cell}v${cell}h-${cell}z" fill="#24292c"/>
    </pattern>
    <pattern id="stripes" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
      <rect width="10" height="10" fill="#343a3e"/>
      <rect width="4" height="10" fill="#50565b"/>
    </pattern>
  </defs>
  <g font-family="system-ui, sans-serif">`);
svg.push('<g data-layer="elements">');
rectangle([0, 0, width, gridHeight], 'fill="url(#board)"');
for (const section of scheme.sections) {
  const [x, y, w, h] = section.bounds.map((value) => value * cell);
  const bounds = [x + sectionInset, y + sectionInset, w - sectionInset * 2, h - sectionInset * 2];
  const accent = section.global ? sections.global : sections.local;
  rectangle(bounds, `fill="none" stroke="${accent}" stroke-width="2"`);
  label(bounds[0] + 10, bounds[1] + 20, section.label, `fill="${accent}" font-size="14" font-weight="700"`);
  if (section.subsection) {
    const [sx, sy, sw, sh] = section.subsection.map((value) => value * cell);
    const subsectionInset = sectionInset + 3;
    rectangle([sx + subsectionInset, sy + subsectionInset, sw - subsectionInset * 2, sh - subsectionInset * 2],
      `fill="none" stroke="${accent}" stroke-opacity=".64" stroke-dasharray="5 4"`);
  }
  for (const device of section.devices) {
    for (const [name, [x, y]] of Object.entries(devicePorts(device))) {
      const [px, py] = size([device.x + x, device.y + y]);
      ports.set(`${device.id}.${name}`, [px, py + (y === 0 ? verticalInset : -verticalInset)]);
    }
  }
}
for (const section of scheme.sections) {
  for (const device of section.devices) drawDevice(device);
}
function wireColor(network) {
  if (network.color === "green") return network.active ? "#a0f57d" : "#6ba573";
  return network.active ? "#ff7c71" : "#dd8077";
}

for (const network of networks.filter((item) => item.trunk)) {
  const [tx, ty] = point(network.trunk[1]);
  label(tx - 9, ty - (network.color === "red" ? 25 : 6), network.name,
    `font-size="12" text-anchor="end" fill="${wireColor(network)}"`);
}
for (const [ref, position] of ports) {
  if (!connected.has(ref)) dot(position, 3.5, 'fill="#758089" stroke="#171a1d" stroke-width="1.1"');
}
svg.push('</g><g data-layer="networks">');
for (const network of networks) {
  const color = wireColor(network);
  svg.push(`<g data-highlighted="${network.active}" stroke="${color}" stroke-width="${network.active ? 3 : 1.7}" stroke-linecap="round" stroke-linejoin="round">`);
  if (network.trunk) trunk(network.trunk);
  for (const path of network.paths) {
    const trunkX = network.trunk?.[0][0];
    const fromTrunk = [path[0], path.at(-1)].some((end) => Array.isArray(end) && end[0] === trunkX);
    cable(path, fromTrunk);
  }
  const junctions = new Set(network.junctions ?? []);
  const outline = `fill="${color}" stroke="#171a1d" stroke-width="1.1"`;
  for (const ref of network.refs) {
    if (!junctions.has(ref)) dot(point(ref), 3.5, outline);
  }
  for (const junction of junctions) dot(point(junction), network.active ? 4.2 : 3.6, outline);
  svg.push("</g>");
}
svg.push("</g>");

function drawLegend() {
  const y = gridHeight;
  rectangle([0, y, width, height - y], 'fill="#191d20"');
  rectangle([0, y, width, 1], 'fill="#43494d"');
  label(25, y + 23, "Легенда", 'fill="#f0f2f3" font-size="15" font-weight="700"');
  const present = new Set(scheme.sections.flatMap((section) => section.devices.map((device) => device.type)));
  const entries = Object.entries(types).filter(([key]) => present.has(key));
  entries.forEach(([key, type], index) => {
    const x = 25 + (index % 3) * 225;
    const row = y + 33 + Math.floor(index / 3) * 28;
    rectangle([x, row, 19, 18],
      `fill="${key === "event" ? "url(#stripes)" : "#262b2e"}" stroke="${type.color}" rx="3"`);
    if (type.symbol) label(x + 9.5, row + 13.5, type.symbol,
      `fill="${type.color}" font-size="14" font-weight="700" text-anchor="middle"`);
    label(x + 28, row + 13.5, type.label, 'fill="#e0e3e5" font-size="13"');
  });
  const sectionKinds = [
    { x: 475, name: "Глобальный раздел", color: sections.global, present: scheme.sections.some((section) => section.global) },
    { x: 25, name: "Локальный раздел", color: sections.local, present: scheme.sections.some((section) => !section.global) },
  ];
  for (const section of sectionKinds.filter((item) => item.present)) {
    const row = section.x === 475 ? y + 61 : y + 89;
    rectangle([section.x, row, 19, 18], `fill="none" stroke="${section.color}" rx="2"`);
    label(section.x + 28, row + 13.5, section.name, 'fill="#e0e3e5" font-size="13"');
  }
  svg.push(`<path d="M250 ${y + 98}h19" stroke="#a0f57d" stroke-width="2"/>`);
  dot([259.5, y + 98], 3.2, 'fill="#a0f57d" stroke="#171a1d" stroke-width="1.1"');
  label(278, y + 102.5, "Соединение проводов", 'fill="#e0e3e5" font-size="13"');
  if (networks.some((network) => network.active)) {
    svg.push(`<path d="M475 ${y + 98}h19" stroke="#a0f57d" stroke-width="3"/>`);
    label(503, y + 102.5, "Подсвеченная сеть", 'fill="#e0e3e5" font-size="13"');
  }
}

drawLegend();
svg.push("</g></svg>");
writeFileSync(output, svg.join("\n"));
