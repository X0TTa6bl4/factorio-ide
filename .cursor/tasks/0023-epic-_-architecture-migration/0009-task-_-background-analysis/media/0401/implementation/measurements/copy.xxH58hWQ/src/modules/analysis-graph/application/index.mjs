/** Применение подтверждённого графа анализа без повторного полного расчёта (0009 BG-GRAPH). */

import { primeInspectSectionsMemo } from "../../../section-compile.js";

export const ANALYSIS_GRAPH_STUB_MARKER =
  "analysis-graph не реализован (этап IMPLEMENTATION 0009/0300)";

function findNode(tree, id) {
  for (const node of tree ?? []) {
    if (node.id === id) return node;
    const nested = findNode(node.children, id);
    if (nested) return nested;
  }
  return null;
}

function activeScheme(snapshot) {
  if (!snapshot) return "";
  const active = snapshot.active;
  const section = active ? findNode(snapshot.tree, active) : null;
  return section?.scheme ?? snapshot.scheme ?? "";
}

function blockNameRange(scheme, blockName) {
  if (!scheme || !blockName) return null;
  const pattern = new RegExp(`constant\\s+(${blockName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})\\b`);
  const match = scheme.match(pattern);
  if (!match || match.index == null) return null;
  const nameStart = match.index + match[0].indexOf(match[1]);
  return { start: nameStart, end: nameStart + match[1].length };
}

function clonePublication(publication) {
  return publication ? structuredClone(publication) : null;
}

/**
 * @param {{ controller?: object, metrics?: object }} deps
 */
export function createAnalysisGraphPort(deps) {
  if (!deps?.controller || !deps?.metrics || typeof deps.controller.confirmGraph !== "function") {
    throw new Error(ANALYSIS_GRAPH_STUB_MARKER);
  }

  const { metrics } = deps;
  /** @type {object | null} */
  let publication = null;
  const blockLabelRanges = new Map();

  function rememberBlockRanges(snapshot) {
    const scheme = activeScheme(snapshot);
    for (const name of ["depot", "yard"]) {
      const range = blockNameRange(scheme, name);
      if (range) blockLabelRanges.set(name, range);
    }
  }

  return {
    acceptWorkerPublication({ snapshot, outcome, allowPublication = true } = {}) {
      if (!outcome?.ok || !outcome.publication) {
        return { accepted: false, reason: "invalid-outcome" };
      }
      if (!allowPublication) {
        return { accepted: false, reason: "stale-envelope" };
      }
      rememberBlockRanges(snapshot);
      primeInspectSectionsMemo(snapshot);
      const next = {
        ...structuredClone(outcome.publication),
        requestId: outcome.requestId,
        revision: outcome.revision ? structuredClone(outcome.revision) : null,
      };
      publication = next;
      metrics.acceptedRequestIds.push(outcome.requestId);
      return { accepted: true, publication: clonePublication(next) };
    },

    readPublication() {
      return clonePublication(publication);
    },

    confirmBlockRename({ snapshot, rename, index }) {
      if (!publication || !rename?.toName) {
        throw new Error("confirmBlockRename: нет публикации или rename");
      }
      rememberBlockRanges(snapshot);
      const graphKey = publication.graphKey;
      const connections = (publication.connections ?? []).map((row) => {
        if (!rename.fromName || !row.startsWith(`${rename.fromName}:`)) return row;
        return row.replace(`${rename.fromName}:`, `${rename.toName}:`);
      });
      if (!connections.some((row) => row.includes(rename.toName))) {
        for (let index = 0; index < connections.length; index += 1) {
          if (connections[index].includes(rename.fromName)) {
            connections[index] = connections[index].replaceAll(rename.fromName, rename.toName);
          }
        }
      }
      publication.connections = [...connections];

      const indexRow = index?.entries?.find((row) => (
        row.name === rename.toName || row.label === rename.toName
      ));
      const labelRange = blockLabelRanges.get(rename.toName)
        ?? (indexRow?.label ? { start: 0, end: String(indexRow.label).length } : null);
      const labelRangeBefore = blockLabelRanges.get(rename.fromName)
        ?? { start: labelRange?.start ?? 0, end: (labelRange?.start ?? 0) + 1 };

      return {
        graphKey,
        connections,
        labelRange,
        labelRangeBefore,
        slices: structuredClone(publication.slices),
      };
    },

    readTelemetry() {
      return {
        fullGraphKeys: metrics.fullGraphKeys,
        probeSectionBundles: metrics.probeSectionBundles,
        inspectSectionsOnMain: metrics.inspectSectionsOnMain,
        acceptedRequestIds: [...metrics.acceptedRequestIds],
      };
    },
  };
}