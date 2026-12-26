import assert from "node:assert/strict";

/**
 * Сверка маршрутизации обработчика: действие привязано к переданному получателю, не к глобальному.
 * @param {Array<{ handlerId: string, requestId: string, choiceId: string }>} expected
 * @param {Array<{ handlerId: string, requestId: string, choiceId: string }>} actual
 */
export function assertHandlerRouting(expected, actual) {
  assert.deepEqual(actual, expected);
}

export const GOOD_HANDLER_ROUTING = [
  { handlerId: "recipient-a", requestId: "req-a", choiceId: "cancel" },
  { handlerId: "recipient-b", requestId: "req-b", choiceId: "local" },
];

export function routingWithGlobalInsteadOfPassed() {
  return [
    { handlerId: "global-fallback", requestId: "req-a", choiceId: "cancel" },
    { handlerId: "recipient-b", requestId: "req-b", choiceId: "local" },
  ];
}

export function routingWithSwappedRecipients() {
  return [
    { handlerId: "recipient-b", requestId: "req-a", choiceId: "cancel" },
    { handlerId: "recipient-a", requestId: "req-b", choiceId: "local" },
  ];
}

export function exerciseHandlerRoutingControl(t) {
  assertHandlerRouting(GOOD_HANDLER_ROUTING, GOOD_HANDLER_ROUTING);
  for (const [label, corrupt] of [
    ["глобальный обработчик", routingWithGlobalInsteadOfPassed()],
    ["переставленные получатели", routingWithSwappedRecipients()],
  ]) {
    assert.throws(
      () => assertHandlerRouting(GOOD_HANDLER_ROUTING, corrupt),
      { code: "ERR_ASSERTION" },
      label,
    );
    t.diagnostic(`UG-01 контроль маршрутизации: ${label}`);
  }
}