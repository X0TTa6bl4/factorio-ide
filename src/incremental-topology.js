/** Выборочный пересчёт топологии редактора: граф связей и обновление представления. */

import { compareText } from "./compare.js";
import { buildEditorTopology, refreshEditorTopologyPresentation } from "./editor-topology.js";
import {
  inspectedForEditorTopology,
  inspectSections,
  portNetworkMentions,
  probeSectionBundles,
  sectionPath,
  sectionSourceKey,
  treeSectionLayoutKey,
} from "./section-compile.js";
import { noteMainBudgetMetric } from "./analysis-budget-metrics.js";
const SECTION_TYPES = new Set(["section", "global-section"]);

/** Стабильная подпись выходных портов по дереву (без полного probe). */
export function wireOutputStamp(snapshot) {
  const parts = [];
  const collectScheme = (scheme, sectionId) => {
    if (typeof scheme !== "string" || scheme === "") return;
    for (const match of scheme.matchAll(/red_output:\s*(\S+)/gu)) {
      parts.push(`${sectionId}:${match[1]}`);
    }
  };
  walk(snapshot?.tree, (node) => {
    if (!SECTION_TYPES.has(node?.type)) return;
    collectScheme(node.scheme, node.id ?? "");
  });
  if (parts.length === 0 && typeof snapshot?.scheme === "string") {
    collectScheme(snapshot.scheme, snapshot.active ?? "root");
  }
  return parts.sort().join("|");
}

/** Подпись структуры дерева и портов без probe разделов. */
export function projectGraphStamp(snapshot) {
  return `${treeSectionLayoutKey(snapshot?.tree)}\0${wireOutputStamp(snapshot)}`;
}

function walk(nodes, visit) {
  for (const node of nodes ?? []) {
    visit(node);
    if (Array.isArray(node?.children)) walk(node.children, visit);
  }
}

function listSections(tree) {
  const sections = [];
  walk(tree, (node) => {
    if (SECTION_TYPES.has(node?.type)) sections.push(node);
  });
  sections.sort((left, right) => compareText(left.id, right.id));
  return sections;
}

function blocksOf(book) {
  if (!book || typeof book !== "object" || Array.isArray(book) || !Array.isArray(book.blocks)) return [];
  return book.blocks.filter((block) => block && typeof block === "object");
}

function wireNameOf(binding) {
  if (typeof binding?.network === "string" && binding.network !== "") return binding.network;
  if (typeof binding?.port === "string" && binding.port !== "") return binding.port;
  return "";
}

function savedOwnerRecords(tree) {
  const rows = [];
  walk(tree, (node) => {
    if (!SECTION_TYPES.has(node?.type)) return;
    for (const item of node.networks ?? []) {
      rows.push({
        sectionId: node.id,
        name: item?.name ?? "",
        color: item?.color ?? "",
        ownerSectionId: Object.hasOwn(item ?? {}, "ownerSectionId") ? item.ownerSectionId : null,
      });
    }
  });
  rows.sort((left, right) => (
    compareText(left.sectionId, right.sectionId)
    || compareText(left.color, right.color)
    || compareText(left.name, right.name)
  ));
  return rows;
}

function sortedUses(uses) {
  return [...(uses ?? [])]
    .map((item) => `${item.color}:${item.name}`)
    .sort(compareText);
}

function graphPortKeys(section, bundle, fallback) {
  if (bundle?.valid) {
    return portNetworkMentions(section?.scheme ?? "")
      .map((item) => `${item.color}:${item.name}:${item.field}`)
      .sort(compareText);
  }
  if (fallback?.uses?.length) return [...fallback.uses].sort(compareText);
  return portNetworkMentions(section?.scheme ?? "")
    .map((item) => `${item.color}:${item.name}:${item.field}`)
    .sort(compareText);
}

function eventBindingKeys(section, bundle) {
  const keys = [];
  for (const script of bundle?.scripts ?? []) {
    for (const binding of script.bindings ?? []) {
      keys.push(`${binding.direction ?? ""}:${binding.color ?? ""}:${binding.network ?? ""}`);
    }
  }
  for (const block of blocksOf(section.book)) {
    for (const binding of block.bindings ?? []) {
      const name = wireNameOf(binding);
      const color = binding?.color ?? "";
      keys.push(`${binding.direction ?? ""}:${color}:${name}`);
    }
  }
  if (blocksOf(section.book).length === 0 && typeof section.scenario?.source === "string") {
    for (const mention of networkMentionsFromScenario(section.scenario.source)) {
      keys.push(`mention:${mention.color}:${mention.name}`);
    }
  }
  keys.sort(compareText);
  return keys;
}

function networkMentionsFromScenario(source) {
  const found = [];
  const re = /Network\.(red|green)_([A-Za-z0-9_]+)/gu;
  let match = re.exec(source);
  while (match) {
    found.push({ color: match[1], name: `${match[1]}_${match[2]}` });
    match = re.exec(source);
  }
  return found;
}

/** Срез входов графа проводов (без имён блоков, layout и текста сценария). */
export function sectionWireGraphSlice(bundle, section, fallback = null) {
  const networks = (Array.isArray(section.networks) ? section.networks : [])
    .map((item) => ({
      name: item?.name ?? "",
      color: item?.color ?? "",
      ...(Object.hasOwn(item ?? {}, "ownerSectionId") ? { ownerSectionId: item.ownerSectionId } : {}),
    }))
    .sort((left, right) => compareText(left.name, right.name) || compareText(left.color, right.color));
  if (!bundle) {
    return {
      id: section.id,
      broken: true,
      type: section.type ?? "section",
      uses: [],
      bindings: [],
      networks,
    };
  }
  return {
    id: section.id,
    broken: !bundle.valid,
    type: section.type ?? "section",
    uses: graphPortKeys(section, bundle, fallback),
    bindings: eventBindingKeys(section, bundle),
    networks,
  };
}

function wireGraphKeyFromSlices(tree, slices) {
  const rows = [...slices]
    .map((slice) => ({
      id: slice.id,
      type: slice.type,
      uses: slice.uses,
      bindings: slice.bindings,
      networks: slice.networks,
    }))
    .sort((left, right) => compareText(left.id, right.id));
  return JSON.stringify({
    owners: savedOwnerRecords(tree),
    slices: rows,
  });
}

/** Ключ графа проводов: порты, привязки событий и записи владельцев (без layout и presentation). */
export function wireGraphKey(snapshot, bundles, tree, sections, confirmedSlices = null) {
  noteMainBudgetMetric("fullGraphKeys", 1);
  const byId = new Map((sections ?? []).map((section) => [section.id, section]));
  const slices = (bundles ?? []).map((bundle) => {
    const section = byId.get(bundle.section.id) ?? bundle.section;
    const fallback = confirmedSlices?.get(section.id) ?? null;
    return sectionWireGraphSlice(bundle, section, fallback);
  });
  return wireGraphKeyFromSlices(tree, slices);
}

function rememberConfirmedSlices(confirmedSlices, bundles, sections) {
  const byId = new Map((sections ?? []).map((section) => [section.id, section]));
  for (const bundle of bundles ?? []) {
    if (!bundle?.valid) continue;
    const section = byId.get(bundle.section.id) ?? bundle.section;
    const slice = sectionWireGraphSlice(bundle, section);
    confirmedSlices.set(section.id, { uses: slice.uses, bindings: slice.bindings });
  }
}

function topologyFromInspected(inspected) {
  return buildEditorTopology(inspected, { listSections, sectionPath });
}

export function wirePlanFromTopology(topology) {
  if (!topology) return null;
  if (topology.wirePlan?.wires) return topology.wirePlan;
  if (topology.networks) return { wires: topology.networks };
  return null;
}

/**
 * Планировщик топологии: отделяет граф проводов от представления (диапазоны, подписи).
 */
export function createEditorTopologyPlanner(options = {}) {
  const profile = options.profile ?? "base";
  let graphKey = "";
  let topology = null;
  let recalcCount = 0;
  let pendingRevision = "";
  const confirmedSlices = new Map();

  function attachWirePlan(topo) {
    return {
      ...topo,
      wirePlan: topo.networks ? { wires: topo.networks } : (topo.wirePlan ?? null),
    };
  }

  function refreshPresentation(snapshot, probed) {
    const inspected = inspectedForEditorTopology(snapshot, { profile, probed });
    const next = topologyFromInspected(inspected);
    return attachWirePlan({
      ...next,
      sourceRevision: inspected.revision ?? sectionSourceKey(snapshot),
      graphKey,
    });
  }

  function reset() {
    graphKey = "";
    topology = null;
    recalcCount = 0;
    pendingRevision = "";
    confirmedSlices.clear();
  }

  return {
    get recalcCount() {
      return recalcCount;
    },
    reset,
    get current() {
      return topology;
    },
    wirePlan() {
      return wirePlanFromTopology(topology);
    },
    pendingRevision: () => pendingRevision,
    /**
     * @returns {{ topology, graphChanged, needsHeavy, sourceRevision, graphKey }}
     */
    sync(snapshot, options = {}) {
      const revision = options.sourceRevision ?? sectionSourceKey(snapshot ?? {});
      const probed = probeSectionBundles(snapshot ?? {}, { profile });
      const { bundles, tree, sections } = probed;
      const nextGraphKey = wireGraphKey(snapshot, bundles, tree, sections, confirmedSlices);
      const graphChanged = nextGraphKey !== graphKey;
      if (!graphChanged && topology) {
        pendingRevision = "";
        rememberConfirmedSlices(confirmedSlices, bundles, sections);
        if (options.refreshPresentation === true) {
          const refreshed = refreshPresentation(snapshot, probed);
          topology = { ...refreshed, graphKey: nextGraphKey };
        } else if (options.refreshPresentation === "light") {
          const refreshed = refreshEditorTopologyPresentation(topology, probed, {
            listSections,
            sectionPath,
            revision,
          });
          if (refreshed) topology = { ...refreshed, graphKey: nextGraphKey, sourceRevision: revision };
        }
        return {
          topology,
          graphChanged: false,
          needsHeavy: false,
          sourceRevision: revision,
          graphKey: nextGraphKey,
        };
      }
      pendingRevision = options.pendingRevision ?? revision;
      return {
        topology,
        graphChanged,
        needsHeavy: graphChanged,
        sourceRevision: revision,
        graphKey: nextGraphKey,
      };
    },
    applyHeavy(snapshot, inspected) {
      const probed = probeSectionBundles(snapshot ?? {}, { profile });
      const { bundles, tree, sections } = probed;
      rememberConfirmedSlices(confirmedSlices, bundles, sections);
      const nextGraphKey = wireGraphKey(snapshot, bundles, tree, sections, confirmedSlices);
      const next = topologyFromInspected(inspected);
      graphKey = nextGraphKey;
      pendingRevision = "";
      const revision = inspected.revision ?? sectionSourceKey(snapshot);
      topology = attachWirePlan({
        ...next,
        sourceRevision: revision,
        graphKey: nextGraphKey,
      });
      recalcCount += 1;
      return topology;
    },
    applyHeavyLocal(snapshot) {
      const inspected = inspectSections(snapshot ?? {}, { profile });
      return this.applyHeavy(snapshot, inspected);
    },
    topologyForSourceRevision(revision) {
      if (!topology || topology.sourceRevision !== revision) return null;
      return topology;
    },
  };
}