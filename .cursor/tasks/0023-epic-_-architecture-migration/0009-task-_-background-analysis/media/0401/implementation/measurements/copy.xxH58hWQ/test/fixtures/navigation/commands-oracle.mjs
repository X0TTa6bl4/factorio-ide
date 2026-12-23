import assert from "node:assert/strict";

const ABSOLUTE_RANGE_KEYS = ["range", "absoluteRange", "selectionStart", "selectionEnd", "line", "column"];

/** Команда навигации без абсолютного диапазона (контракт NAV-05). */
export function navigationCommandFromIntent(intent) {
  const command = {
    sessionId: intent.sessionId,
    sectionId: intent.sectionId,
    view: intent.view ?? "code",
    targetKey: intent.targetKey,
    port: intent.port ?? null,
    bindingId: intent.bindingId ?? null,
  };
  assertCommandHasNoAbsoluteRange(command);
  return command;
}

export function assertCommandHasNoAbsoluteRange(command) {
  for (const key of ABSOLUTE_RANGE_KEYS) {
    assert.equal(key in command, false, `запрещённый ключ команды: ${key}`);
  }
  if (command.port && typeof command.port === "object") {
    for (const key of ABSOLUTE_RANGE_KEYS) {
      assert.equal(key in command.port, false);
    }
  }
}