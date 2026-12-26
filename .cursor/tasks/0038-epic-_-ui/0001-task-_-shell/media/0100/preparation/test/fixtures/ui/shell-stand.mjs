/**
 * Устаревший стенд (stand.html). Актуальный сценарий: openCatalogDocument + mountDualShell.
 */

async function mountOne(container, model, handlerId) {
  const ui = await import("/src/ui/index.js");
  if (typeof ui.createShell !== "function") {
    throw new Error("src/ui/index.js: ожидалась createShell");
  }
  const shell = ui.createShell(container);
  shell.mount(model, {
    onChoice(payload) {
      return window.__flShellOnChoice({ handlerId, ...payload });
    },
    onCancel(payload) {
      window.__flShellOnCancel({ handlerId, ...payload });
    },
  });
  return shell;
}

/** @param {object} model */
export async function boot(model) {
  window.__flShellJournal = [];
  const hostA = document.getElementById("host-a");
  const hostB = document.getElementById("host-b");
  if (!hostA || !hostB) throw new Error("стенд: контейнеры host-a/host-b отсутствуют");
  const shellA = await mountOne(hostA, model, "recipient-a");
  const shellB = await mountOne(hostB, model, "recipient-b");
  window.__flShellRoots = { a: shellA, b: shellB };
  return { count: 2 };
}

export function readJournal() {
  return structuredClone(window.__flShellJournal ?? []);
}