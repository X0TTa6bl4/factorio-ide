/** Связка страницы configure с контроллером анализа (0009 CUT-02 / BG-READY). */

export const ANALYSIS_EDITOR_BRIDGE_STUB_MARKER =
  "analysis-editor-bridge не реализован (этап IMPLEMENTATION 0009/0400)";

/**
 * @param {{ page?: object, host?: object, controller?: object, graphPort?: object }} deps
 */
export function createAnalysisEditorBridge(deps) {
  if (!deps?.controller || !deps?.host) {
    throw new Error(ANALYSIS_EDITOR_BRIDGE_STUB_MARKER);
  }
  throw new Error(ANALYSIS_EDITOR_BRIDGE_STUB_MARKER);
}