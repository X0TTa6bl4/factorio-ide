/**
 * Публичный вход виджета панели «Сети» (0007).
 */

export { NETWORK_WIDGET_STUB_MARKER } from "./constants.mjs";
import { mountNetworkPanel } from "./panel.mjs";

/**
 * @param {{
 *   container: HTMLElement,
 *   initialLayout?: { groups?: Record<string, boolean> },
 *   onLayoutChange?: (payload: { groups: Record<string, boolean> }) => void,
 *   onNavigate?: (target: object) => void,
 * }} options
 */
export function createNetworkPanel(options) {
  return mountNetworkPanel(options);
}