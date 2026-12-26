import assert from "node:assert/strict";
import { CHOOSE_FIXTURE, CONFIRM_FIXTURE } from "./fixtures.mjs";

/** Заведомо правильный журнал выбора для контроля UH-00. */
export const GOOD_CHOICE_JOURNAL = [
  {
    kind: "confirm",
    requestId: CONFIRM_FIXTURE.requestId,
    outcome: "cancel",
    choiceId: "cancel",
    handlerId: "shell-a",
  },
  {
    kind: "choose",
    requestId: CHOOSE_FIXTURE.requestId,
    outcome: "accepted",
    choiceId: "local",
    handlerId: "shell-a",
  },
];

export function journalWithDuplicateDecision(base = GOOD_CHOICE_JOURNAL) {
  const last = base.at(-1);
  return [...base, { ...last }];
}

export function journalWithChangedRequestId(base = GOOD_CHOICE_JOURNAL) {
  return base.map((entry, index) =>
  index === 0 ? { ...entry, requestId: `${entry.requestId}-stale` } : entry);
}

export function journalTreatingCancelAsAccepted(base = GOOD_CHOICE_JOURNAL) {
  return base.map((entry) =>
    entry.outcome === "cancel" ? { ...entry, outcome: "accepted", choiceId: "ok" } : entry);
}

/**
 * Независимое сравнение журнала выбора: каждое поле, порядок и число записей.
 * @param {typeof GOOD_CHOICE_JOURNAL} expected
 * @param {typeof GOOD_CHOICE_JOURNAL} actual
 */
export function assertChoiceJournal(expected, actual) {
  assert.equal(actual.length, expected.length, "число записей журнала");
  for (let index = 0; index < expected.length; index += 1) {
    const want = expected[index];
    const got = actual[index];
    assert.deepEqual(
      got,
      want,
      `запись ${index}: ожидалось ${JSON.stringify(want)}, получено ${JSON.stringify(got)}`,
    );
  }
}

export function exerciseChoiceJournalControl(t) {
  assertChoiceJournal(GOOD_CHOICE_JOURNAL, GOOD_CHOICE_JOURNAL);
  const variants = [
    ["повтор решения", journalWithDuplicateDecision(), "число записей журнала"],
    ["изменённый ID", journalWithChangedRequestId(), "запись 0"],
    ["подтверждена отмена", journalTreatingCancelAsAccepted(), "запись 0"],
  ];
  for (const [label, corrupt, hint] of variants) {
    assert.throws(
      () => assertChoiceJournal(GOOD_CHOICE_JOURNAL, corrupt),
      (error) => error.code === "ERR_ASSERTION" && String(error.message).includes(hint),
      label,
    );
    t.diagnostic(`UH-00 контроль: ${label} — расхождение обнаружено`);
  }
}