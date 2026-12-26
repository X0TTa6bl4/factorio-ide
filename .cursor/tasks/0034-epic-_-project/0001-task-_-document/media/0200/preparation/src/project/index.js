import { createProjectDocument } from "./document.js";

function fail(code, retryable = false) {
  return { ok: false, error: { code, retryable } };
}

function ok(value) {
  return { ok: true, value };
}

/**
 * @param {{ version: string }} factoryOptions
 * @returns {import("./document.js").ProjectInstance}
 */
export function createProject(factoryOptions) {
  if (
    !factoryOptions ||
    typeof factoryOptions !== "object" ||
    Array.isArray(factoryOptions)
  ) {
    return fail("invalid-input");
  }
  const keys = Object.keys(factoryOptions);
  if (keys.length !== 1 || keys[0] !== "version") {
    return fail("invalid-input");
  }
  const { version } = factoryOptions;
  if (typeof version !== "string" || version.length === 0) {
    return fail("invalid-input");
  }
  return ok(createProjectDocument(version));
}