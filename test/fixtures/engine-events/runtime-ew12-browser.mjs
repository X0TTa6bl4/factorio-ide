// Выполняется только в отдельном экземпляре доверенного Worker до подключения.
export async function externalProbe({ control, keys }) {
  const violations = [];
  const record = (event) => violations.push({
    directive: event.effectiveDirective, policy: event.disposition, origin: event.blockedURI,
  });
  addEventListener("securitypolicyviolation", record);
  try {
    const connect = await fetch(control).then(() => "allowed", (error) => error.name);
    const script = await import(control).then(() => "allowed", (error) => error.name);
    const end = performance.now() + 3000;
    while (violations.length < 2 && performance.now() < end) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    return {
      guestIdb: (await indexedDB.databases()).some((db) => db.name === keys.idb),
      guestCache: await caches.has(keys.cache),
      violations, connect, script, url: location.href,
    };
  } finally {
    removeEventListener("securitypolicyviolation", record);
  }
}

export async function importProbe(url) {
  try { return (await import(url)).value; }
  catch (error) { return error.name; }
}
