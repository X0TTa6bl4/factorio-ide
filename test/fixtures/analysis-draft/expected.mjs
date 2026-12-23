export const ANALYSIS_DRAFT_TEST_PATH = "test/integration/analysis-draft.test.mjs";
export const RUNNER_AREA = "network-panel";

export const CONFIGURE_PATH = "/factorio-ide/pages/configure/";
export const AUTOSAVE_MS = 400;
export const HEAVY_DEBOUNCE_MS = 1000;

/**
 * Имя команды упаковки черновика в Analysis Worker (IMPLEMENTATION обязан использовать его).
 * Произвольные другие kind не считаются упаковкой.
 */
export const DRAFT_PACKAGING_KIND = "pack-draft";

/** Сообщение экспорта, пока актуальный полный снимок ещё не готов (решение 10). */
export const DRAFT_SNAPSHOT_NOT_READY = "Актуальный снимок ещё не готов";

/** @deprecated используй сравнение с DRAFT_PACKAGING_KIND */
export const WORKER_NON_PACKAGING_KINDS = new Set(["inspect-project", "check-section"]);

export function isDraftPackagingOutbound(row) {
  return row?.kind === DRAFT_PACKAGING_KIND;
}