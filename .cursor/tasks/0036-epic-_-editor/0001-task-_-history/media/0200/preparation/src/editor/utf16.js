/** @param {string} text */
export function utf16Length(text) {
  return text.length;
}

/**
 * Позиция UTF-16 допустима для каретки/границы диапазона: [0, length], не внутри суррогатной пары.
 * @param {number} pos
 * @param {string} text
 */
export function isValidUtf16Position(pos, text) {
  const len = text.length;
  if (!Number.isInteger(pos) || pos < 0 || pos > len) {
    return false;
  }
  if (pos > 0 && pos < len) {
    const lead = text.charCodeAt(pos - 1);
    const trail = text.charCodeAt(pos);
    if (lead >= 0xd800 && lead <= 0xdbff && trail >= 0xdc00 && trail <= 0xdfff) {
      return false;
    }
  }
  return true;
}

/**
 * @param {string} text
 * @param {number} from
 * @param {number} to
 */
export function sliceUtf16(text, from, to) {
  return text.slice(from, to);
}