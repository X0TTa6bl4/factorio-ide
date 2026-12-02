/** Сравнение строк по кодам UTF-16, без локали машины. */

export function compareText(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/** Префикс без учёта регистра. Свёртка — Unicode default case, не локаль машины. */
export function startsFold(value, prefix) {
  const text = String(value ?? "");
  const head = String(prefix ?? "");
  return head.length <= text.length && fold(text.slice(0, head.length)) === fold(head);
}

/** Равенство без учёта регистра, той же свёрткой, что `startsFold`. */
export function equalsFold(left, right) {
  return fold(left) === fold(right);
}

function fold(value) {
  return String(value ?? "").toLowerCase();
}
