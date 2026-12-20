/**
 * ViewModel панели «Сети»: снимок групп, подключений и каналов (0006).
 */

import { projectNetworkPanelSnapshot } from "./snapshot.mjs";

export {
  PROJECTION_SCHEMA_STUB_MARKER,
  validatePresentationNavigationTarget,
  validatePresentationPatch,
  validatePresentationSnapshot,
} from "./schema.mjs";

export {
  PROJECTION_VERSIONS_STUB_MARKER,
  applyPresentationDelivery,
  createPresentationConsumer,
  filterPresentationSupplierDelivery,
} from "./versions.mjs";

export {
  PROJECTION_INCREMENTAL_STUB_MARKER,
  createNetworkPanelProjectionState,
  filterPreparedSnapshotTerms,
  ingestPublicationNetworkDelta,
  readNetworkPanelProjectionMetrics,
  updateNetworkPanelProjection,
} from "./incremental.mjs";

export const NETWORK_PRESENTATION_STUB_MARKER =
  "network presentation snapshot не реализован (этап IMPLEMENTATION 0006/0100)";

function isValidSnapshotInput(input) {
  if (!input || typeof input !== "object") return false;
  if (typeof input.sessionId !== "string" || input.sessionId === "") return false;
  if (typeof input.activeSectionId !== "string" || input.activeSectionId === "") return false;
  const runState = input.runState;
  if (runState !== "none" && runState !== "current" && runState !== "stale") return false;
  if (!input.topology || typeof input.topology !== "object") return false;
  return true;
}

/**
 * @param {object} input вход Workspace + топология + публикация прогона
 * @returns {object} снимок Presentation
 */
export function buildNetworkPanelSnapshot(input) {
  if (!isValidSnapshotInput(input)) {
    throw new Error(NETWORK_PRESENTATION_STUB_MARKER);
  }
  return projectNetworkPanelSnapshot(input);
}