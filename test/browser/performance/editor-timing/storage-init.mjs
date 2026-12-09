/** Скрипт изоляции черновика: память вкладки вместо persistent storage. */

export const ISOLATED_STORAGE_INIT = `
for (const name of ["localStorage", "sessionStorage"]) {
  const data = new Map();
  const storage = {
    get length() { return data.size; },
    key(index) { return [...data.keys()][index] ?? null; },
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(String(key), String(value)); },
    removeItem: (key) => { data.delete(key); },
    clear: () => { data.clear(); },
  };
  Object.defineProperty(window, name, { value: storage, configurable: true });
}
`;