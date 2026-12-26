import assert from "node:assert/strict";
import { CONFIRM_FIXTURE } from "../../../ui/fixtures/ui/fixtures.mjs";

/**
 * ARCH-008: Result<T> = {ok:true,value:T}|{ok:false,error:Fault}; Fault = {code, retryable, detail?, ...}
 * @typedef {{ ok: true, value: unknown } | { ok: false, error: { code: string, retryable: boolean, detail?: string } }} Result
 */

let nodeJournal = [];
/** @type {Map<string, { resolve: (r: Result) => void, promise: Promise<Result> }>} */
let choiceCompleters = new Map();

export const defaultChoiceResult = { ok: true, value: null };

/** @type {{ enabled: boolean, result: Result }} */
export let choiceAutoResolve = { enabled: false, result: defaultChoiceResult };

export function resetHarnessState() {
  nodeJournal = [];
  choiceCompleters.clear();
  choiceAutoResolve = { enabled: false, result: defaultChoiceResult };
}

export function readNodeJournal() {
  return structuredClone(nodeJournal);
}

function choiceKey(handlerId, requestId) {
  return `${handlerId}:${requestId}`;
}

export function hasHeldChoice(handlerId, requestId) {
  return choiceCompleters.has(choiceKey(handlerId, requestId));
}

export function choiceDispatchCount(journal, requestId, choiceId = undefined) {
  return journal.filter(
    (e) => e.kind === "choice" && e.requestId === requestId &&
      (choiceId === undefined || e.choiceId === choiceId),
  ).length;
}

export function cancelDispatchCount(journal, requestId) {
  return journal.filter((e) => e.kind === "cancel" && e.requestId === requestId).length;
}

/**
 * @param {import('playwright').Page} page
 * @param {string} handlerId
 * @param {string} requestId
 * @param {Result} result
 */
export async function ownerResolveChoice(page, handlerId, requestId, result) {
  const key = choiceKey(handlerId, requestId);
  const entry = choiceCompleters.get(key);
  assert.ok(entry, `нет удержанного onChoice для ${key}`);
  nodeJournal.push({ kind: "choice-settled", handlerId, requestId, result });
  entry.resolve(result);
  choiceCompleters.delete(key);
  await page.evaluate(async () => {
    await Promise.resolve();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
}

/** @param {import('playwright').Page} page @param {{ code: string, detail?: string }} fault */
export async function waitDialogShowsFault(page, fault) {
  await page.waitForFunction(
    ({ code, detail }) => {
      const dlg = document.querySelector("dialog[open]");
      const text = dlg?.textContent ?? "";
      return text.includes(code) || (detail ? text.includes(detail) : false);
    },
    fault,
  );
}

/** Завершить все висящие onChoice (конец кейса без удержания). */
export function drainHeldChoices(result = defaultChoiceResult) {
  for (const key of [...choiceCompleters.keys()]) {
    const sep = key.indexOf(":");
    const handlerId = key.slice(0, sep);
    const requestId = key.slice(sep + 1);
    const entry = choiceCompleters.get(key);
    if (!entry) continue;
    nodeJournal.push({ kind: "choice-settled", handlerId, requestId, result, drained: true });
    entry.resolve(result);
    choiceCompleters.delete(key);
  }
}

/** @param {import('playwright').Page} page */
export async function wireShellBridge(page) {
  resetHarnessState();
  await page.exposeFunction("__flShellOnChoice", ({ handlerId, requestId, choiceId }) => {
    nodeJournal.push({ kind: "choice", handlerId, requestId, choiceId });
    const key = choiceKey(handlerId, requestId);
    const existing = choiceCompleters.get(key);
    if (existing) {
      nodeJournal.push({ kind: "choice-repeat", handlerId, requestId, choiceId });
      return existing.promise;
    }
    /** @type {(value: Result) => void} */
    let resolvePromise;
    const promise = new Promise((resolve) => {
      resolvePromise = resolve;
    });
    choiceCompleters.set(key, { resolve: resolvePromise, promise });
    if (choiceAutoResolve.enabled) {
      const result = choiceAutoResolve.result;
      queueMicrotask(() => {
        if (choiceCompleters.has(key)) {
          nodeJournal.push({ kind: "choice-settled", handlerId, requestId, result });
          resolvePromise(result);
          choiceCompleters.delete(key);
        }
      });
    }
    return promise;
  });
  await page.exposeFunction("__flShellOnCancel", ({ handlerId, requestId }) => {
    nodeJournal.push({ kind: "cancel", handlerId, requestId });
  });
}

/** @param {import('playwright').Page} page @param {string} origin */
export async function openCatalogDocument(page, origin) {
  const response = await page.goto(`${origin}/ui/index.html`);
  assert.equal(response?.status(), 200, "каталог ui/index.html доступен на ui/tests/server");
  await page.evaluate(() => {
    if (document.getElementById("host-a") && document.getElementById("host-b")) return;
    const roots = document.createElement("div");
    roots.id = "shell-test-roots";
    roots.innerHTML = '<div id="host-a"></div><div id="host-b"></div>';
    document.body.append(roots);
  });
}

/** @param {import('playwright').Page} page @param {object} model */
export async function mountDualShell(page, model) {
  await page.evaluate(async (payload) => {
    const ui = await import("/src/ui/index.js");
    if (typeof ui.createShell !== "function") {
      throw new Error("src/ui/index.js: ожидалась фабрика createShell");
    }
    const makeHandlers = (handlerId) => ({
      onChoice({ requestId, choiceId }) {
        return window.__flShellOnChoice({ handlerId, requestId, choiceId });
      },
      onCancel({ requestId }) {
        window.__flShellOnCancel({ handlerId, requestId });
      },
    });
    const hostA = document.getElementById("host-a");
    const hostB = document.getElementById("host-b");
    if (!hostA || !hostB) throw new Error("контейнеры host-a/host-b отсутствуют");
    const shellA = ui.createShell(hostA);
    const shellB = ui.createShell(hostB);
    shellA.mount(payload, makeHandlers("recipient-a"));
    shellB.mount(payload, makeHandlers("recipient-b"));
    window.__flShellRoots = { a: shellA, b: shellB };
  }, model);
}

/**
 * @param {import('playwright').Page} page
 * @param {"a"|"b"} key
 * @param {object} model
 */
export async function remountShellInstance(page, key, model) {
  await page.evaluate(async ({ instanceKey, payload }) => {
    const ui = await import("/src/ui/index.js");
    const hostId = instanceKey === "a" ? "host-a" : "host-b";
    const host = document.getElementById(hostId);
    if (!host) throw new Error(`контейнер ${hostId} отсутствует`);
    host.replaceChildren();
    const makeHandlers = (handlerId) => ({
      onChoice({ requestId, choiceId }) {
        return window.__flShellOnChoice({ handlerId, requestId, choiceId });
      },
      onCancel({ requestId }) {
        window.__flShellOnCancel({ handlerId, requestId });
      },
    });
    const shell = ui.createShell(host);
    const handlerId = instanceKey === "a" ? "recipient-a" : "recipient-b";
    shell.mount(payload, makeHandlers(handlerId));
    window.__flShellRoots = window.__flShellRoots ?? {};
    window.__flShellRoots[instanceKey] = shell;
  }, { instanceKey: key, payload: model });
}

/** @param {import('playwright').Page} page @param {"a"|"b"} key @param {object} publication */
export async function ownerUpdate(page, key, publication) {
  return page.evaluate(({ instanceKey, publication: pub }) => {
    const shell = window.__flShellRoots?.[instanceKey];
    if (!shell?.update) throw new Error("update отсутствует у экземпляра createShell");
    return shell.update(pub);
  }, { instanceKey: key, publication });
}

/** @param {import('playwright').Page} page @param {"a"|"b"} key */
export async function ownerDispose(page, key) {
  await page.evaluate(({ instanceKey }) => {
    window.__flShellRoots?.[instanceKey]?.dispose?.();
  }, { instanceKey: key });
}

/** @param {import('playwright').Page} page */
export async function readIsolatedModuleUrl(page) {
  const url = await page.evaluate(async () => {
    const seen = new Set(performance.getEntriesByType("resource").map((e) => e.name));
    await import("/src/ui/index.js");
    const matches = performance
      .getEntriesByType("resource")
      .filter((e) => e.name.includes("/src/ui/index.js"));
    const fresh = matches.filter((e) => !seen.has(e.name));
    const pick = (fresh.length > 0 ? fresh : matches).at(-1);
    return pick?.name ?? null;
  });
  assert.ok(url, "не удалось определить URL загруженного /src/ui/index.js");
  return url;
}

export function hostA(page) {
  return page.locator("#host-a");
}

export function hostB(page) {
  return page.locator("#host-b");
}

export function documentDialog(page) {
  return page.getByRole("dialog");
}

/** Кнопка-значок confirm: data-shell-caller и доступное имя. */
export function confirmIconCaller(page, hostLocator) {
  return hostLocator.locator(`[data-shell-caller="${CONFIRM_FIXTURE.requestId}"]`).or(
    hostLocator.getByRole("button", { name: CONFIRM_FIXTURE.callerLabel, exact: true }),
  );
}

/** Вариант choose: radio или button с доступным именем из фикстуры. */
export function chooseOption(dialog, choice) {
  return dialog.getByRole("radio", { name: choice.label, exact: true })
    .or(dialog.getByRole("button", { name: choice.label, exact: true }));
}

function chooseMarkReaderSource() {
  return (root, { choices, stripMarks }) => {
    const scope = stripMarks ? root.cloneNode(true) : root;
    if (stripMarks) {
      const sourceInputs = [...root.querySelectorAll("input")];
      const copyInputs = [...scope.querySelectorAll("input")];
      sourceInputs.forEach((input, index) => {
        if (copyInputs[index]) copyInputs[index].checked = input.checked;
      });
      for (const input of scope.querySelectorAll("input[type='radio'], input[type='checkbox']")) {
        input.checked = false;
        input.removeAttribute("checked");
      }
      for (const el of scope.querySelectorAll("[aria-checked], [aria-pressed], [aria-selected]")) {
        if (el.hasAttribute("aria-checked")) el.setAttribute("aria-checked", "false");
        if (el.hasAttribute("aria-pressed")) el.setAttribute("aria-pressed", "false");
        if (el.hasAttribute("aria-selected")) el.setAttribute("aria-selected", "false");
      }
      scope.setAttribute("data-uh07-unmarked-copy", "true");
      root.ownerDocument.body.append(scope);
    }

    try {
    const visible = (el) => {
      if (!el || el.hidden) return false;
      const style = scope.ownerDocument.defaultView.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const accessibleName = (el) => {
      const labelled = el.getAttribute("aria-label");
      if (labelled?.trim()) return labelled.trim();
      const labelledBy = el.getAttribute("aria-labelledby");
      if (labelledBy) {
        return labelledBy.split(/\s+/).map((id) => scope.ownerDocument.getElementById(id)?.textContent ?? "")
          .join(" ").replace(/\s+/g, " ").trim();
      }
      if (el instanceof HTMLInputElement && el.labels?.length) {
        return [...el.labels].map((label) => label.textContent ?? "").join(" ").replace(/\s+/g, " ").trim();
      }
      return (el.textContent ?? "").replace(/\s+/g, " ").trim();
    };

    const nativeInput = (el) => {
      if (el instanceof HTMLInputElement && (el.type === "radio" || el.type === "checkbox")) return el;
      if (el instanceof HTMLLabelElement && el.control instanceof HTMLInputElement) return el.control;
      const nested = el.querySelector?.("input[type='radio'], input[type='checkbox']");
      if (nested) return nested;
      if (el.id) {
        const byFor = scope.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (byFor?.control instanceof HTMLInputElement) return byFor.control;
      }
      return null;
    };

    const ariaFlag = (el, attr) => {
      const own = el.getAttribute(attr);
      if (own != null) return own;
      const input = nativeInput(el);
      return input?.getAttribute(attr) ?? null;
    };

    const candidates = [...scope.querySelectorAll(
      "input[type='radio'], input[type='checkbox'], button, [role='radio'], [role='option'], [role='button'], [aria-pressed], [aria-checked], [aria-selected]",
    )];

    const readControlMark = (control) => {
      const input = nativeInput(control);
      const nativeChecked = input ? Boolean(input.checked) : (control.matches?.(":checked") ? true : null);
      const ariaChecked = ariaFlag(control, "aria-checked");
      const ariaPressed = ariaFlag(control, "aria-pressed");
      const ariaSelected = ariaFlag(control, "aria-selected");
      const accessibleSelected = nativeChecked === true
        || ariaChecked === "true"
        || ariaPressed === "true"
        || ariaSelected === "true";
      const labelVisible = Boolean(input?.labels && [...input.labels].some((label) => visible(label)));
      const visuallyMarked = (visible(control) || labelVisible) && accessibleSelected;
      return {
        nativeChecked,
        ariaChecked,
        ariaPressed,
        ariaSelected,
        accessibleSelected,
        visuallyMarked,
      };
    };

    return {
      faultText: scope.textContent ?? "",
      marks: choices.map((choice) => {
        const matched = candidates.filter((el) => accessibleName(el) === choice.label);
        if (matched.length === 0) {
          return {
            id: choice.id,
            label: choice.label,
            found: false,
            nativeChecked: null,
            ariaChecked: null,
            ariaPressed: null,
            ariaSelected: null,
            accessibleSelected: false,
            visuallyMarked: false,
          };
        }
        const readings = matched.map(readControlMark);
        return {
          id: choice.id,
          label: choice.label,
          found: true,
          nativeChecked: readings.some((item) => item.nativeChecked === true)
            ? true
            : (readings.some((item) => item.nativeChecked === false) ? false : null),
          ariaChecked: readings.find((item) => item.ariaChecked != null)?.ariaChecked ?? null,
          ariaPressed: readings.find((item) => item.ariaPressed != null)?.ariaPressed ?? null,
          ariaSelected: readings.find((item) => item.ariaSelected != null)?.ariaSelected ?? null,
          accessibleSelected: readings.some((item) => item.accessibleSelected),
          visuallyMarked: readings.some((item) => item.visuallyMarked),
        };
      }),
    };
    } finally {
      if (stripMarks) scope.remove();
    }
  };
}

/** Живая отметка choose: native checked и доступное selected/pressed/checked. Фокус не читается. */
export async function readChooseMarks(dialog, choices) {
  return dialog.evaluate(chooseMarkReaderSource(), { choices, stripMarks: false });
}

/**
 * Контрольная копия: снять только отметку, текст диалога сохранить.
 * @param {import('playwright').Locator} dialog
 */
export async function readChooseMarksFromUnmarkedCopy(dialog, choices) {
  return dialog.evaluate(chooseMarkReaderSource(), { choices, stripMarks: true });
}

export function markedChoiceIds(snapshot, kind) {
  return snapshot.marks.filter((mark) => mark[kind]).map((mark) => mark.id);
}