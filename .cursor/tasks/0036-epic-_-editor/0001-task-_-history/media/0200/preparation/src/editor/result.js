export function ok(value) {
  return { ok: true, value };
}

export function err(code, retryable = false) {
  return { ok: false, error: { code, retryable } };
}