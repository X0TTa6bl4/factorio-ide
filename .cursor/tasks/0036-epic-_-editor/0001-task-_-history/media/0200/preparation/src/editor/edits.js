/**
 * @param {string} text
 * @param {{ from: number, to: number, insert: string }[]} edits
 */
export function applyEditsFromEnd(text, edits) {
  let current = text;
  const ordered = [...edits].sort((a, b) => b.from - a.from || b.to - a.to);
  for (const edit of ordered) {
    current = current.slice(0, edit.from) + edit.insert + current.slice(edit.to);
  }
  return current;
}

/**
 * Обратные правки относительно итога после прямой группы.
 * Диапазоны в координатах финального текста, упорядочены по from,
 * применимы с конца и восстанавливают исходный текст.
 *
 * @param {string} before
 * @param {{ from: number, to: number, insert: string }[]} forwardEdits
 */
export function computeInverseEdits(before, forwardEdits) {
  const sorted = [...forwardEdits].sort((a, b) => a.from - b.from || a.to - b.to);
  let offset = 0;
  const inverseEdits = [];
  for (const e of sorted) {
    const deletedLen = e.to - e.from;
    const insertedLen = e.insert.length;
    const afterFrom = e.from + offset;
    const afterTo = afterFrom + insertedLen;
    inverseEdits.push({
      from: afterFrom,
      to: afterTo,
      insert: before.slice(e.from, e.to),
    });
    offset += insertedLen - deletedLen;
  }
  return inverseEdits;
}

/**
 * @param {{ from: number, to: number, insert: string }[]} edits
 */
export function editsDeepEqual(a, b) {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].from !== b[i].from || a[i].to !== b[i].to || a[i].insert !== b[i].insert) {
      return false;
    }
  }
  return true;
}