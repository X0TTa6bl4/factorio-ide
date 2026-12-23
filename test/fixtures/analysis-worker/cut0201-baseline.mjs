/** Независимый oracle CUT-02.01 (red_1 → red_9), не из текущего readSurfaces. */

export const CUT0201_WIRE_A = "red_1";
export const CUT0201_WIRE_B = "red_9";
/** Эталон fingerprint подсказок red_output на B (до наблюдения caret). */
export const CUT0201_HINTS_FINGERPRINT_B = "red_9";

/** Эталон B по схеме и контракту потребителей (без копирования marks снимка). */
export function cut0201IndependentBaselineB(hintsRedOutputFingerprint = "") {
  return {
    wire: CUT0201_WIRE_B,
    panelMark: CUT0201_WIRE_B,
    diagnosticsMark: "ok||Код проверен",
    domDiagnosticsMark: "ok||Код проверен",
    indexWireOracle: CUT0201_WIRE_B,
    hintsProbe: "red_output",
    hintsRedOutputFingerprint: hintsRedOutputFingerprint,
  };
}

export function diagnosticsContentMarkPlain(content) {
  if (!content) return "";
  return `${content.kind ?? ""}|${content.itemsFingerprint ?? ""}|${content.documentState ?? content.summary ?? ""}`;
}