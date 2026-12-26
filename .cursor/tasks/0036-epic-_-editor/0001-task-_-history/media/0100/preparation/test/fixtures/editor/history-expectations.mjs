/** Независимые эталоны EH; не выводить из ответа Editor. */

export const BASE_TEXT_F = "A😀BC";
export const BASE_LEN_F = 5;

export const ZERO_VIEW = Object.freeze({
  anchor: 0,
  head: 0,
  scrollTop: 0,
  scrollLeft: 0,
});

export const VIEW_ANCHOR5_HEAD1_SCROLL = Object.freeze({
  anchor: 5,
  head: 1,
  scrollTop: 31,
  scrollLeft: 8,
});

/** Две непересекающиеся замены из EH-03 на базе F (одна группа input). */
export const EH03_FORWARD_EDITS = Object.freeze([
  { from: 0, to: 1, insert: "XY" },
  { from: 3, to: 5, insert: "!" },
]);

export const TEXT_AFTER_EH03_FORWARD = "XY😀!";
export const VIEW_CARET5 = Object.freeze({
  anchor: 5,
  head: 5,
  scrollTop: 0,
  scrollLeft: 0,
});

/** Обратные правки относительно итога XY😀!, не исходных смещений. */
export const EH03_UNDO_EDITS = Object.freeze([
  { from: 0, to: 2, insert: "A" },
  { from: 4, to: 5, insert: "BC" },
]);

export const EH03_UNDO_VIEW = Object.freeze({
  anchor: 0,
  head: 0,
  scrollTop: 0,
  scrollLeft: 0,
});

/** Две группы undo для контроля порядка на EH-00. */
export const EH03_UNDO_GROUP_A = Object.freeze([{ from: 4, to: 5, insert: "BC" }]);
export const EH03_UNDO_GROUP_B = Object.freeze([{ from: 0, to: 2, insert: "A" }]);
export const EH03_UNDO_GROUP_ORDER = Object.freeze([EH03_UNDO_GROUP_A, EH03_UNDO_GROUP_B]);

export const EH03_REDO_EDITS = Object.freeze(structuredClone(EH03_FORWARD_EDITS));

export function utf16Length(text) {
  return [...text].reduce((sum, char) => sum + (char.codePointAt(0) > 0xffff ? 2 : 1), 0);
}

export function sliceUtf16(text, from, to) {
  const units = [];
  let index = 0;
  for (const char of text) {
    const width = char.codePointAt(0) > 0xffff ? 2 : 1;
    const next = index + width;
    if (next <= from) {
      index = next;
      continue;
    }
    if (index >= to) break;
    units.push(char);
    index = next;
  }
  return units.join("");
}

export function cloneView(view) {
  return { anchor: view.anchor, head: view.head, scrollTop: view.scrollTop, scrollLeft: view.scrollLeft };
}

/** EH-06: независимые состояния после input и undo/redo (D0, localSeq с 1). */
export const EH06_VIEW_AFTER_X = Object.freeze({
  anchor: 2,
  head: 2,
  scrollTop: 7,
  scrollLeft: 0,
});
export const EH06_VIEW_CARET1_SCROLL7 = Object.freeze({
  anchor: 1,
  head: 1,
  scrollTop: 7,
  scrollLeft: 0,
});
export const EH06_VIEW_AFTER_UNDO_X = Object.freeze({
  anchor: 1,
  head: 1,
  scrollTop: 7,
  scrollLeft: 0,
});
export const EH06_VIEW_AFTER_UNDO_TYPING = Object.freeze({
  anchor: 0,
  head: 0,
  scrollTop: 0,
  scrollLeft: 0,
});
export const EH06_AFTER_X = Object.freeze({ text: "aXbc", localSeq: 4 });
export const EH06_AFTER_UNDO_X = Object.freeze({ text: "abc", localSeq: 5 });
export const EH06_AFTER_UNDO_EMPTY = Object.freeze({ text: "", localSeq: 6 });
export const EH06_VIEW_AFTER_REDO_ABC = Object.freeze({
  anchor: 3,
  head: 3,
  scrollTop: 7,
  scrollLeft: 0,
});
export const EH06_AFTER_REDO_ABC = Object.freeze({ text: "abc", localSeq: 7 });
export const EH06_AFTER_REDO_AXBC = Object.freeze({ text: "aXbc", localSeq: 8 });

/** EH-08 */
export const EH08_AFTER_ABC = Object.freeze({ text: "ABC", localSeq: 3 });
export const EH08_AFTER_UNDO_C = Object.freeze({ text: "AB", localSeq: 4 });
export const EH08_VIEW_AFTER_UNDO_C = Object.freeze({
  anchor: 2,
  head: 2,
  scrollTop: 0,
  scrollLeft: 0,
});
export const EH08_VIEW_AFTER_D = Object.freeze({
  anchor: 3,
  head: 3,
  scrollTop: 0,
  scrollLeft: 0,
});
export const EH08_AFTER_D = Object.freeze({ text: "ABD", localSeq: 5 });
export const EH08_AFTER_UNDO_D = Object.freeze({ text: "AB", localSeq: 6 });

/**
 * EH-07: шесть групп — набор «ab», замена на «c», paste «de», ime «界»,
 * completion «[]», format из двух правок. Прямой проход вручную:
 * "" → "a" → "ab" → "c" → "cde" → "cde界" → "cde[]界" → "xdy[]界".
 * Undo возвращает предыдущий снимок, View до снятой группы и D0 attach.
 * localSeq растёт на каждый input: после семи прямых правок первый undo даёт 8.
 */
export const EH07_VIEW_AFTER_PASTE = Object.freeze({
  anchor: 3,
  head: 3,
  scrollTop: 0,
  scrollLeft: 0,
});
export const EH07_VIEW_AFTER_IME = Object.freeze({
  anchor: 4,
  head: 4,
  scrollTop: 0,
  scrollLeft: 0,
});
export const EH07_VIEW_AFTER_COMPLETION = Object.freeze({
  anchor: 4,
  head: 4,
  scrollTop: 0,
  scrollLeft: 0,
});
export const EH07_VIEW_AFTER_REPLACE = Object.freeze({
  anchor: 1,
  head: 1,
  scrollTop: 0,
  scrollLeft: 0,
});
export const EH07_VIEW_AFTER_AB = Object.freeze({
  anchor: 2,
  head: 0,
  scrollTop: 0,
  scrollLeft: 0,
});

export const EH07_UNDO_EXPECTATIONS = Object.freeze([
  Object.freeze({
    text: "cde[]界",
    localSeq: 8,
    afterView: EH07_VIEW_AFTER_COMPLETION,
  }),
  Object.freeze({
    text: "cde界",
    localSeq: 9,
    afterView: EH07_VIEW_AFTER_IME,
  }),
  Object.freeze({
    text: "cde",
    localSeq: 10,
    afterView: EH07_VIEW_AFTER_PASTE,
  }),
  Object.freeze({
    text: "c",
    localSeq: 11,
    afterView: EH07_VIEW_AFTER_REPLACE,
  }),
  Object.freeze({
    text: "ab",
    localSeq: 12,
    afterView: EH07_VIEW_AFTER_AB,
  }),
  Object.freeze({
    text: "",
    localSeq: 13,
    afterView: ZERO_VIEW,
  }),
]);

export const EH07_AFTER_ALL_UNDOS = Object.freeze({
  text: "",
  localSeq: 13,
  afterView: ZERO_VIEW,
});

/** EH-10: undo вставки «2» в s1.events — текст F, исходный нулевой View attach. */
export const EH10_EVT_UNDO_AFTER = Object.freeze({
  text: BASE_TEXT_F,
  localSeq: 2,
  afterView: ZERO_VIEW,
});

/** EH-09: ожидаемый текст после серии вставок и откатов */
export function eh09TextAfterInsertions(count) {
  let text = "";
  for (let i = 0; i < count; i += 1) {
    text += String.fromCharCode(97 + (i % 26));
  }
  return text;
}

export function eh09LocalSeqAfterInsertions(count) {
  return count;
}