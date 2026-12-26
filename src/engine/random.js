// Фиксированный порядок полей сохраняет границы строк и не зависит от порядка
// вызовов. FNV-1a по кодовым единицам JS и финальное перемешивание fmix32.
export function randomUnit({ seed, phase, tick, deviceId, index }) {
  const key = JSON.stringify([seed, phase, tick, deviceId, index]);
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

export function choose(candidates, u) {
  return candidates[Math.floor(u * candidates.length)];
}

export function drawRandom(candidates, tuple) {
  const u = randomUnit(tuple);
  return choose(candidates, u);
}
