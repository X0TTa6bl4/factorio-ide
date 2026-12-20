/** Правила зачёта/отбраковки повторов BASE-02.03–02.05 (единые для protocol и verify). */

export function validateScaleJournal(row) {
  const reasons = [];
  if (!row) {
    reasons.push("нет журнала scale");
    return { valid: false, reasons };
  }
  if (row.networkKeyCount !== 1000) reasons.push(`networkKeyCount=${row.networkKeyCount}`);
  if (row.domKeysOnly !== true) reasons.push("ключи сетей должны быть только из DOM");
  if (row.tickBefore === "—" || row.tickAfterStep === "—") reasons.push("тик «—»");
  if (row.tickBefore === row.tickAfterStep) reasons.push("тик не изменился");
  const before = row.portValueBefore;
  const after = row.portValueAfter;
  if (after == null || after === "") reasons.push("значение целевого канала после шага null");
  if (before === after) reasons.push("целевой канал не изменил значение");
  if (row.changedNetworkCount !== 1) reasons.push(`changedNetworkCount=${row.changedNetworkCount}`);
  if (!Array.isArray(row.changedNetworks) || row.changedNetworks.length !== 1) {
    reasons.push("changedNetworks должен содержать ровно одну сеть");
  } else if (row.changedNetworks[0] !== row.targetNetwork) {
    reasons.push(`changedNetworks[0]=${row.changedNetworks[0]} ≠ target`);
  }
  if (row.usedDomFallback === true) reasons.push("запрещён fallback changedNetworks");
  if (row.observerThroughApply !== true) reasons.push("MutationObserver не покрывал применение");
  if (!Array.isArray(row.domMutations) || row.domMutations.length < 1) {
    reasons.push("нет полного журнала domMutations");
  } else if (row.domMutationCount != null && row.domMutationCount !== row.domMutations.length) {
    reasons.push(`domMutationCount=${row.domMutationCount} ≠ domMutations.length=${row.domMutations.length}`);
  } else if ((row.domMutationCount ?? 0) < 1) {
    reasons.push("нет зафиксированных DOM-мутаций");
  }
  if (row.domMutationsTruncated === true) reasons.push("domMutations усечён");
  return { valid: reasons.length === 0, reasons };
}

export function validatePortJournal(row) {
  const reasons = [];
  if (!row) {
    reasons.push("нет port-change");
    return { valid: false, reasons };
  }
  if (row.beforePort == null || row.afterEditPort == null) reasons.push("порт не прочитан из текста");
  if (row.beforePort === row.afterEditPort) reasons.push("текст порта не изменился");
  if (row.afterEditPort !== "red_2" || row.beforePort !== "red_1") reasons.push("ожидали red_1→red_2");
  if (row.revisionAfter <= row.revisionBefore) reasons.push("ревизия не выросла после публикации");
  if (row.topologyPendingAfter === true) reasons.push("топология всё ещё pending");
  if (row.acceptedLinkOnRed2 !== true) reasons.push("нет принятой связи на red_2");
  if (row.debounceWaitMs == null || row.publicationWaitMs == null) reasons.push("нет раздельных debounceWaitMs/publicationWaitMs");
  if (row.debounceMs === 1000 && (row.debounceWaitMs < 500 || row.publicationWaitMs < 0)) {
    reasons.push(`debounce 1000: debounceWaitMs=${row.debounceWaitMs}`);
  }
  if (row.debounceMs === 0 && row.debounceWaitMs > 300) reasons.push(`debounce 0: debounceWaitMs=${row.debounceWaitMs}`);
  if (row.heavyInvoked !== true) reasons.push("heavy/inspectProject не вызван для порта");
  if (row.debounceMs === 1000 && row.heavyInvoked === true) {
    const inspectMs = row.inspectDurationMs ?? 0;
    if (row.publicationWaitMs <= 0 && inspectMs > 0) {
      reasons.push("publicationWaitMs обнулён при ненулевом inspect");
    }
    if (row.publicationWaitMs >= 0 && inspectMs > 0 && row.publicationWaitMs < inspectMs * 0.5) {
      reasons.push("publicationWaitMs меньше длительности inspect (слияние с debounce)");
    }
  }
  if (row.workerCreated !== true) reasons.push("workerCreated не true в port journal");
  if (row.noWorkerFlag === true) reasons.push("noWorkerFlag не допускается в port journal");
  return { valid: reasons.length === 0, reasons };
}

export function topologyStructuralDigest(graphFp) {
  if (!graphFp?.ok) return null;
  return JSON.stringify({
    networkNames: graphFp.networkNames ?? [],
    connectionKeys: graphFp.connectionKeys ?? [],
  });
}

export function validateSpaceJournal(row) {
  const reasons = [];
  if (!row) {
    reasons.push("нет space-journal");
    return { valid: false, reasons };
  }
  if (row.inputMs == null || row.inputMs < 0) reasons.push("нет inputMs");
  if (row.debounceWaitMs == null || row.debounceWaitMs < 0) reasons.push("нет debounceWaitMs");
  if (row.publicationWaitMs == null || row.publicationWaitMs < 0) reasons.push("нет publicationWaitMs");
  if (row.heavyInvoked === true) reasons.push("пробел не должен вызывать heavy inspectProject");
  if (row.workerCreated !== true) reasons.push("workerCreated не true в space journal");
  if (row.noWorkerFlag === true) reasons.push("noWorkerFlag не допускается в space journal");
  if (row.connectionDigestBefore == null || row.connectionDigestAfter == null) {
    reasons.push("нет digest рёбер");
  } else if (row.connectionDigestBefore !== row.connectionDigestAfter) {
    reasons.push("ключи связей изменились после пробелов");
  }
  if (row.topologyStructuralBefore == null || row.topologyStructuralAfter == null) {
    reasons.push("нет структурного digest графа");
  } else if (row.topologyStructuralBefore !== row.topologyStructuralAfter) {
    reasons.push("топология (сети/рёбра) изменилась после пробелов");
  }
  return { valid: reasons.length === 0, reasons };
}

export function validateTenByTenJournal(row) {
  const reasons = [];
  if (!row?.expandLinksMs?.ok || !row.expandSignalMs?.ok) {
    reasons.push("раскрытие недоступно");
  }
  if (row.expandLinksMs?.listVisible !== true) reasons.push("список подключений не виден");
  if (row.expandSignalMs?.listVisible !== true) reasons.push("список источников сигнала не виден");
  if (row.expandSignalMs?.controlFound !== true) reasons.push("нет контрола раскрытия сигнала");
  const comp = row.composition;
  if (!comp || typeof comp !== "object") {
    reasons.push("нет composition");
  } else {
    if (comp.connectionCount !== 10) reasons.push(`connectionCount=${comp.connectionCount}`);
    if (comp.signalCount !== 10) reasons.push(`signalCount=${comp.signalCount}`);
    if (!comp.networkKey) reasons.push("нет networkKey в composition");
    if (!comp.signalKeyDom) reasons.push("нет signalKeyDom в composition");
  }
  return { valid: reasons.length === 0, reasons };
}

export function creditSampleFromMeasurement(measurement, label) {
  if (!measurement) return { included: false, reason: "нет измерения" };
  if (label === "ten-by-ten-one-network") {
    const v = validateTenByTenJournal(measurement);
    return v.valid ? { included: true } : { included: false, reason: v.reasons.join("; ") };
  }
  if (label === "scale-1000-network-keys") {
    const v = validateScaleJournal(measurement);
    return v.valid ? { included: true } : { included: false, reason: v.reasons.join("; ") };
  }
  if (measurement.valid === false) return { included: false, reason: measurement.creditExcludeReason ?? "valid=false" };
  return { included: true };
}

export function validateInvalidRepeatEntry(entry) {
  if (!entry?.liveProbe) return { ok: false, reason: "не liveProbe" };
  if (entry.synthetic === true) return { ok: false, reason: "синтетическая запись" };
  if (entry.valid !== false) return { ok: false, reason: "ошибочный повтор помечен valid" };
  if (!entry.reason) return { ok: false, reason: "нет причины" };
  if (entry.observed !== true) return { ok: false, reason: "не observed" };
  return { ok: true };
}

/** Наблюдаемый отказ (не только флаги) для RED-проб BASE-02.05. */
export function validateInvalidRepeatObservation(entry) {
  if (!entry?.case) return { ok: false, reason: "нет case" };
  switch (entry.case) {
    case "missing-port": {
      if ((entry.badNetworkLinks ?? 0) > 0) return { ok: false, reason: "связи на отвергнутый порт" };
      if (entry.portRejected !== true) return { ok: false, reason: "порт не отвергнут" };
      return { ok: true };
    }
    case "unchanged-tick": {
      if (entry.stepAttempted !== true) return { ok: false, reason: "нет попытки шага" };
      if (entry.tickBefore === "—" || entry.tickAfterStep === "—") {
        return { ok: false, reason: "тик не числовой" };
      }
      const before = Number(entry.tickBefore);
      const after = Number(entry.tickAfterStep);
      if (!Number.isFinite(before) || !Number.isFinite(after)) {
        return { ok: false, reason: "тик не числовой" };
      }
      if (entry.tickRereadAfterMs == null) return { ok: false, reason: "нет повторного чтения тика" };
      return { ok: before === after };
    }
    case "publication-timeout":
      return { ok: entry.timedOut === true && (entry.waitMs ?? 0) >= 1000 };
    case "zero-channels-changed": {
      if (entry.tickBefore === "—" || entry.tickAfterStep === "—") {
        return { ok: false, reason: "тик не числовой" };
      }
      return { ok: entry.changedNetworkCount === 0 };
    }
    case "two-channels-changed":
      return { ok: entry.changedNetworkCount === 2 };
    case "step-click-blocked": {
      if (entry.stepDisabled !== true) return { ok: false, reason: "step не disabled" };
      return { ok: entry.clickRejected === true && entry.tickUnchanged === true };
    }
    default:
      return { ok: false, reason: `неизвестный case ${entry.case}` };
  }
}

/** Вход 3 warmup + A + invalid X + B для методики verify. */
export function buildShortSequenceMeasurements({
  warmup = 3,
  creditReps = 3,
  a = 42,
  xReason = "invalid",
  b = 84,
  includeInvalidProbe = true,
} = {}) {
  const measurements = [];
  for (let rep = 0; rep < warmup + creditReps; rep += 1) {
    if (rep < warmup) {
      measurements[rep] = { valid: true, ms: 1000 + rep, journalMs: 2000, validationValid: true };
      continue;
    }
    if (rep === warmup) {
      measurements[rep] = { valid: true, journalMs: a, ms: a, validationValid: true };
    } else if (includeInvalidProbe && rep === warmup + 1) {
      measurements[rep] = { valid: false, ms: 99, validationValid: false, excludeReason: xReason };
    } else if (includeInvalidProbe && rep === warmup + 2) {
      measurements[rep] = { valid: true, ms: b, validationValid: true };
    } else {
      measurements[rep] = { valid: true, ms: rep, validationValid: true };
    }
  }
  return measurements;
}

/** Зеркало UI-цикла ten-by-ten / scale в baseline-performance-protocol.mjs */
export function accumulateUiCreditSeries({
  warmup,
  reps,
  measurements,
  metric = "expand",
}) {
  const values = [];
  const excludedAttempts = [];
  for (let rep = 0; rep < warmup + reps; rep += 1) {
    const isWarmupRep = rep < warmup;
    if (isWarmupRep) continue;
    const collectJournal = rep === warmup;
    const row = measurements[rep];
    if (!row) {
      excludedAttempts.push({ rep, reason: "нет измерения" });
      continue;
    }
    let ms = null;
    let included = false;
    if (metric === "expand") {
      if (collectJournal && row.validationValid) {
        ms = row.journalMs;
        included = typeof ms === "number" && !Number.isNaN(ms);
      } else if (!collectJournal && row.valid === true) {
        ms = row.ms;
        included = typeof ms === "number" && !Number.isNaN(ms);
      }
    } else if (metric === "scale") {
      const ok = collectJournal ? row.validationValid : row.valid === true;
      if (ok && typeof row.ms === "number") {
        ms = row.ms;
        included = true;
      }
    }
    if (included) values.push(ms);
    else {
      excludedAttempts.push({
        rep,
        reason: row.excludeReason ?? row.creditExcludeReason ?? (row.valid === false ? "valid=false" : `${metric} не зачтён`),
      });
    }
  }
  return { values, excludedAttempts };
}

export function accumulateUiCreditMs(opts) {
  return accumulateUiCreditSeries(opts).values;
}

/** Зеркало цикла port/space debounce в baseline-performance-protocol.mjs */
export function accumulatePortSpaceCreditSeries({ portWarmup, portReps, measurements }) {
  const values = [];
  const excludedAttempts = [];
  for (let rep = 0; rep < portWarmup + portReps; rep += 1) {
    const portCreditRep = rep >= portWarmup;
    if (!portCreditRep) continue;
    const row = measurements[rep];
    if (!row) {
      excludedAttempts.push({ rep, reason: "нет измерения" });
      continue;
    }
    if (row.validationValid && typeof row.ms === "number" && !Number.isNaN(row.ms)) {
      values.push(row.ms);
    } else {
      excludedAttempts.push({
        rep,
        reason: row.excludeReason ?? (row.validationValid === false ? "validation invalid" : "port/space не зачтён"),
      });
    }
  }
  return { values, excludedAttempts };
}

export function accumulatePortSpaceCreditMs(opts) {
  return accumulatePortSpaceCreditSeries(opts).values;
}

/** Устаревший off-by-warmup цикл порта (27 при WARMUP=3, REPS=30) — для RED verify. */
export function accumulatePortSpaceCreditSeriesLegacyBug({ portWarmup, portReps, measurements }) {
  const values = [];
  const excludedAttempts = [];
  for (let rep = 0; rep < portReps; rep += 1) {
    const portCreditRep = rep >= portWarmup;
    if (!portCreditRep) continue;
    const row = measurements[rep];
    if (!row) continue;
    if (row.validationValid && typeof row.ms === "number") values.push(row.ms);
    else if (row) {
      excludedAttempts.push({ rep, reason: row.excludeReason ?? "validation invalid" });
    }
  }
  return { values, excludedAttempts };
}

export function accumulatePortSpaceCreditMsLegacyBug(opts) {
  return accumulatePortSpaceCreditSeriesLegacyBug(opts).values;
}