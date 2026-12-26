/** Наблюдатели стенда EventPort (не продукт). */

export function isLostNotice(data) {
  if (!data || typeof data !== "object") return false;
  if (data.kind === "lost") return true;
  if (data.kind === "notify" && (data.code === "lost" || data.signal === "lost")) return true;
  return data.signal === "lost" || data.event === "lost";
}

/** Та же проверка, что и для штатного WE-00: журнал гостя согласован с отчётом. */
export function validateGuestObservation(observedGuestCalls, reported) {
  if (typeof reported?.guestCalls !== "number") return false;
  if (reported.guestCalls !== observedGuestCalls) return false;
  if ((reported.replyCount ?? 0) > observedGuestCalls) return false;
  if (reported.guestCalls === 0 && (reported.replyCount ?? 0) > 0) return false;
  return observedGuestCalls >= 1;
}

export function we00ObservationAccepts(observedGuestJournalLength, reported) {
  return validateGuestObservation(observedGuestJournalLength, reported);
}

export function substituteOutcomeRejected(observedGuestJournalLength, claimedOutcome) {
  return !we00ObservationAccepts(observedGuestJournalLength, claimedOutcome);
}