import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");
const media = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.cursor/tasks/_archive/0006-epic-_-event-scenarios-on-scheme/0004-task-_-scenario-workbench/media",
);

const SCHEME = `Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})
Constant({
  enabled: true,
  green_output: green_very_long_station_buffer_name,
  signals: []
})
event station_logic = new EventCombinator({
  state: {}
})
event other_logic = new EventCombinator({
  state: { kept: true }
})
`;

const SCRIPT = `export class StationLogic extends EventCombinator {
  main() {
    Network.green_very_long_station_buffer_name.set(Signal.Signals.signal_A, 1);
  }
}
`;

let server;
let browser;
let port;

function schemeReady() {
  const status = document.querySelector("#editor-status");
  const step = document.querySelector("#step");
  return status?.dataset.kind === "ok" && status.dataset.revision !== "" && step?.disabled === false;
}

function track(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

async function openEditor(width, height = 800) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator("#document").waitFor();
  await page.waitForFunction(schemeReady);
  return { context, page, errors };
}

async function showDialog(page, id) {
  await page.locator(id).evaluate((node) => {
    if (!node.open) node.show();
  });
}

async function shot(page, name) {
  mkdirSync(media, { recursive: true });
  await page.screenshot({ path: path.join(media, name) });
}

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  await server?.close();
});

test("пустой экран ведёт к схеме, блок и провода редактируются, шаг показывает сигнал", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900);
  try {
    await page.locator("#document").fill("Constant({ enabled: true, green_output: green_1, signals: [] })\n");
    await page.waitForFunction(schemeReady);
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").fill("");
    await page.locator("#event-source").evaluate((node) => node.blur());
    await page.locator("[data-event-empty]").waitFor();
    assert.match(await page.locator("[data-event-empty]").innerText(), /Сценария раздела ещё нет/);
    const schemeBefore = await page.locator("#document").inputValue();
    await page.locator("[data-event-create]").click();
    await page.waitForFunction(() => document.querySelector("#event-source")?.value.includes("Block {"));
    assert.match(await page.locator("#event-source").inputValue(), /main\(\)/);
    assert.equal(await page.locator("#document").inputValue(), schemeBefore);
    assert.equal((await page.locator("#document").inputValue()).includes("event "), false);
    assert.equal(await page.locator("[data-event-wire-summary], [data-event-edit-bindings], [data-event-example], [data-event-commands], [data-event-help]").count(), 0);
    assert.equal(await page.locator("[data-event-open-settings]").isHidden(), true);
    assert.equal(await page.locator("[data-event-open-debug], #event-debug-dialog").count(), 0);
    assert.equal(await page.locator("#scheme-view .fl-editor").evaluate((node) => getComputedStyle(node).outlineStyle), "none");

    await page.locator("[data-work-view='code']").click();
    await page.locator("#document").fill(SCHEME);
    await page.waitForFunction(schemeReady);
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-block").waitFor();
    assert.equal(await page.locator("#event-editor-status").isHidden(), true);
    assert.equal(await page.locator("#event-editor-status").evaluate((node) => node.getBoundingClientRect().height), 0);
    await page.locator("[data-event-open-settings]").click();
    await page.locator("#event-settings").waitFor();
    await page.locator("#event-settings").evaluate((node) => node.close());
    assert.equal(await page.locator("#event-block [role='option']").first().textContent(), "station_logic");
    assert.equal(await page.locator(".fl-event-side").count(), 0);
    const editorBox = await page.locator("#event-source").boundingBox();
    const toolbarBox = await page.locator("#toolbar").boundingBox();

    await showDialog(page, "#event-bindings-dialog");
    const bindings = page.locator("#event-bindings-dialog");
    await bindings.waitFor();
    const afterOpen = await page.locator("#event-source").boundingBox();
    const toolbarAfter = await page.locator("#toolbar").boundingBox();
    assert.equal(Math.round(afterOpen.height), Math.round(editorBox.height));
    assert.equal(Math.round(toolbarAfter.y), Math.round(toolbarBox.y));
    await bindings.locator("[data-event-wire-search]").fill("green_1");
    await bindings.locator("label").filter({ hasText: "green_1" }).locator("input").check();
    await bindings.getByRole("button", { name: "Пишет в" }).click();
    await page.mouse.move(0, 0);
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#event-bindings-dialog [data-event-direction='out']")).borderTopColor === "rgb(231, 182, 108)");
    const direction = await page.locator("#event-bindings-dialog [data-event-direction]").evaluateAll((nodes) => nodes.map((node) => {
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      return {
        text: node.textContent.trim(),
        pressed: node.getAttribute("aria-pressed"),
        color: style.color,
        border: style.borderTopColor,
        borderWidth: style.borderTopWidth,
        background: style.backgroundColor,
        height: Math.round(box.height),
      };
    }));
    assert.deepEqual(direction.map((item) => [item.text, item.pressed]), [["Читает из", "false"], ["Пишет в", "true"]]);
    assert.equal(direction[0].height, direction[1].height);
    assert.equal(direction[0].borderWidth, "1px");
    assert.equal(direction[1].borderWidth, "1px");
    assert.equal(direction[1].color, "rgb(231, 182, 108)");
    assert.equal(direction[1].border, "rgb(231, 182, 108)");
    assert.equal(direction[1].background, "rgb(41, 46, 40)");
    assert.equal(direction[0].color, "rgb(168, 177, 159)");
    assert.equal(direction[0].border, "rgb(62, 69, 59)");
    assert.equal(direction[0].background, "rgb(41, 46, 40)");
    await bindings.locator("[data-event-wire-search]").fill("buffer");
    await bindings.locator("label").filter({ hasText: "buffer" }).locator("input").check();
    await shot(page, "events-bindings-1440.png");
    await bindings.getByRole("button", { name: "Вставить имя в код" }).click();
    await page.waitForFunction(() => document.activeElement?.id === "event-source");
    assert.match(await page.locator("#event-source").inputValue(), /green_very_long_station_buffer_name/);
    assert.equal(await page.locator("[data-event-wire-summary]").count(), 0);
    await shot(page, "events-1440.png");

    await page.locator("#event-source").fill("");
    await showDialog(page, "#event-example-dialog");
    await page.locator("#event-example-output .fl-selectbox__control").click();
    await page.locator("#event-example-output [role='option']").first().click();
    assert.match(await page.locator("[data-event-example-code]").innerText(), /green_very_long_station_buffer_name/);
    await page.locator("#event-example-template .fl-selectbox__control").click();
    await page.locator("#event-example-template [role='option'][data-value='edge']").click();
    assert.match(await page.locator("[data-event-example-code]").innerText(), /signal_C/);
    await page.locator("#event-example-template .fl-selectbox__control").click();
    await page.locator("#event-example-template [role='option'][data-value='pulse']").click();
    await page.locator("[data-event-insert-example]").click();
    assert.match(await page.locator("#event-source").inputValue(), /this\.nextTick === 15/);
    assert.match(await page.locator("#event-source").inputValue(), /green_very_long_station_buffer_name/);
    await page.locator("#event-source").fill(`${SCRIPT}\n// station`);
    const caret = await page.locator("#event-source").evaluate((node) => {
      node.focus();
      node.setSelectionRange(4, 4);
      return node.selectionStart;
    });
    assert.equal(caret, 4);
    await page.locator("#event-block .fl-selectbox__control").click();
    await page.locator("#event-block [role='option']", { hasText: "other_logic" }).click();
    assert.equal(await page.locator("#event-source").inputValue(), "");
    await page.locator("#event-source").fill("export class OtherLogic extends EventCombinator {\n  main() {}\n}\n// other");
    await page.locator("#event-block .fl-selectbox__control").click();
    await page.locator("#event-block [role='option']", { hasText: "station_logic" }).click();
    const restored = await page.locator("#event-source").evaluate((node) => ({
      text: node.value,
      start: node.selectionStart,
    }));
    assert.match(restored.text, /\/\/ station/);
    assert.equal(restored.start, 4);

    await page.locator("#event-settings").evaluate((node) => {
      node.showModal();
    });
    await page.locator("#event-state-json").fill("{");
    await page.locator("[data-event-state-error]").waitFor();
    assert.doesNotMatch(await page.locator("#document").inputValue(), /state: \{[^}]*$/);
    await page.locator("#event-state-json").fill('{"armed":1}');
    await page.waitForFunction(() => /armed/.test(document.querySelector("#document").value));
    assert.match(await page.locator("#document").inputValue(), /"armed": 1|armed: 1|"armed":1/);
    assert.equal((await page.locator("#document").inputValue()).includes("every_tick"), false);
    await page.locator("#event-settings").evaluate((node) => node.close());
    await page.locator("[data-work-view='code']").click();
    await page.locator("#undo").click();
    await page.waitForFunction(() => !/armed/.test(document.querySelector("#document").value));
    await page.locator("[data-work-view='events']").click();

    await page.locator("#event-source").fill(SCRIPT);
    const beforeRun = await page.evaluate(() => ({
      stage: document.querySelector(".fl-screen__stage").getBoundingClientRect().top,
      quiet: Math.round(document.querySelector("#live-signals .fl-live-signals__row[data-quiet]")?.getBoundingClientRect().height ?? 0),
    }));
    assert.ok(beforeRun.quiet > 0);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    await page.waitForFunction(() => document.querySelector("#live-signals .fl-live-signals__row[data-channel='signal-A'][data-value='1']"));
    assert.equal(await page.locator("[data-signal-mode], [data-signal-mode-switch], [data-event-signals]").count(), 0);
    assert.equal(await page.locator("[data-network-group='local']").innerText(), "Сети раздела");
    assert.doesNotMatch(await page.locator("#signal-panel").innerText(), /Глобальных сетей пока нет|Нет прогона/);
    await page.locator("#signal-filter").fill("signal-A");
    await page.waitForFunction(() => {
      const rows = [...document.querySelectorAll("#live-signals .fl-live-signals__row[data-value]")];
      return rows.length > 0 && rows.every((node) => node.dataset.channel === "signal-A");
    });
    await page.locator("#signal-filter").fill("");
    await page.locator("[data-work-view='code']").click();
    await page.waitForFunction(() => document.querySelector("#live-signals .fl-live-signals__row[data-channel='signal-A'][data-value='1']"));
    assert.equal(await page.locator(".fl-screen__stage").evaluate((node) => node.getBoundingClientRect().top), beforeRun.stage);
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").fill(`${SCRIPT}\n// again`);
    await page.waitForFunction(() => document.querySelector("#signal-panel")?.dataset.run === "none"
      && document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelector("#tick-value")?.dataset.current === "false"
      && !document.querySelector("[data-run-pending]")
      && !document.querySelector("#stale-note"));
    assert.equal(await page.locator("#live-signals [data-value]").count(), 0);
    assert.equal(await page.locator("#live-signals .fl-live-signals__row[data-quiet]").count() > 0, true);
    assert.equal(await page.locator(".fl-screen__stage").evaluate((node) => node.getBoundingClientRect().top), beforeRun.stage);
    const beforeToggle = await page.locator("#event-source").evaluate((node) => {
      node.focus();
      node.setSelectionRange(6, 6);
      return { text: node.value, block: document.querySelector("#event-block").value };
    });
    await page.locator("[data-work-view='networks']").click();
    await page.waitForFunction(() => document.querySelector("[data-workbench]")?.dataset.networks === "false");
    await page.locator("[data-work-view='networks']").click();
    await page.waitForFunction(() => document.querySelector("[data-workbench]")?.dataset.networks === "true");
    const afterToggle = await page.locator("#event-source").evaluate((node) => ({
      text: node.value,
      start: node.selectionStart,
      block: document.querySelector("#event-block").value,
    }));
    assert.equal(afterToggle.text, beforeToggle.text);
    assert.equal(afterToggle.start, 6);
    assert.equal(afterToggle.block, beforeToggle.block);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("узкий экран держит код, панель подключений и результат шага", { timeout: 180_000 }, async () => {
  for (const width of [390, 320]) {
    const { context, page, errors } = await openEditor(width, 700);
    try {
      await page.locator("#document").fill(SCHEME);
      await page.waitForFunction(schemeReady);
      await page.locator("[data-work-view='events']").click();
      await page.locator("#event-source").waitFor();
      const openedBlock = await page.locator("#event-block .fl-selectbox__value").innerText();
      assert.equal(await page.locator(".fl-event-side").count(), 0);
      assert.equal(await page.locator("#toolbar").isVisible(), true);
      const lines = Array.from({ length: 80 }, (_, index) => `// line ${index} ${"x".repeat(80)}`).join("\n");
      await page.locator("#event-source").fill(`${SCRIPT}\n${lines}`);
      const before = await page.locator("#event-source").evaluate((node) => {
        node.scrollTop = 180;
        node.dispatchEvent(new Event("scroll"));
        const gutter = document.querySelector("#event-gutter");
        return {
          height: node.getBoundingClientRect().height,
          scroll: node.scrollTop,
          gutter: gutter.scrollTop,
        };
      });
      assert.ok(before.scroll > 0);
      assert.equal(before.gutter, before.scroll);
      await showDialog(page, "#event-bindings-dialog");
      await page.locator("#event-bindings-dialog").waitFor();
      const during = await page.locator("#event-source").evaluate((node) => node.getBoundingClientRect().height);
      assert.equal(Math.round(during), Math.round(before.height));
      await page.locator("#event-bindings-dialog").getByRole("button", { name: "Закрыть" }).click();
      await page.locator("[data-work-view='code']").focus();
      assert.equal(await page.locator("#event-source").evaluate((node) => node.scrollTop) > 0, true);
      assert.equal(await page.locator(".fl-event-stepbar").count(), 0);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
      assert.equal(overflow, true, String(width));
      await shot(page, `events-${width}.png`);
      await showDialog(page, "#event-bindings-dialog");
      await shot(page, `events-bindings-${width}.png`);
      if (width === 390) {
        const dialog = page.locator("#event-bindings-dialog");
        await dialog.getByRole("button", { name: "Пишет в" }).click();
        await dialog.locator("[data-event-wire-search]").fill("buffer");
        await dialog.locator("label").filter({ hasText: "buffer" }).locator("input").check();
        await dialog.getByRole("button", { name: "Вставить имя в код" }).click();
        await page.waitForFunction(() => document.activeElement?.id === "event-source");
        assert.match(await page.locator("#event-source").inputValue(), /green_very_long_station_buffer_name/);
        await showDialog(page, "#event-example-dialog");
        await page.locator("#event-example-output .fl-selectbox__control").click();
        await page.locator("#event-example-output [role='option']").first().click();
        await page.locator("#event-example-template .fl-selectbox__control").click();
        await page.locator("#event-example-template [role='option'][data-value='edge']").click();
        await page.locator("#event-example-template .fl-selectbox__control").click();
        await page.locator("#event-example-template [role='option'][data-value='pulse']").click();
        await page.locator("[data-event-insert-example]").click();
        assert.match(await page.locator("#event-source").inputValue(), /green_very_long_station_buffer_name/);
        await page.locator("#event-source").fill(SCRIPT);
        await page.locator("#step").click();
        await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
        await page.locator("#step").click();
        await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
        await page.locator("[data-work-view='networks']").click();
        await page.waitForFunction(() => document.querySelector("#live-signals .fl-live-signals__row[data-channel='signal-A'][data-value='1']"));
        assert.match(await page.locator("#live-signals").innerText(), /signal-A/);
        assert.equal(await page.locator("[data-signal-mode]").count(), 0);
        await page.locator("[data-work-view='events']").click();
        await page.locator("#event-source").waitFor();
        assert.match(await page.locator("#event-source").inputValue(), /Network\.green_very_long_station_buffer_name/);
        assert.equal(await page.locator("#event-block .fl-selectbox__value").innerText(), openedBlock);
        assert.equal(await page.locator("#event-block").evaluate((node) => node.value), await page.locator("#event-block [aria-selected='true']").getAttribute("data-value"));
      }
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }
});

test("при .fl-event-side split от 720 px, ниже — stack и скрытая колонка", { timeout: 90_000 }, async () => {
  const { context, page, errors } = await openEditor(900, 800);
  try {
    await page.locator("#document").fill(SCHEME);
    await page.waitForFunction(schemeReady);
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").waitFor();
    await page.evaluate(() => {
      const work = document.querySelector("[data-event-work]");
      const side = document.createElement("div");
      side.className = "fl-event-side";
      side.textContent = "panel";
      work.appendChild(side);
    });
    await page.setViewportSize({ width: 899, height: 800 });
    await page.waitForFunction(() => document.querySelector("[data-event-work]")?.dataset.eventLayout === "split");
    const wide = await page.evaluate(() => {
      const work = document.querySelector("[data-event-work]");
      const side = document.querySelector(".fl-event-side");
      const style = getComputedStyle(side);
      return {
        layout: work?.dataset.eventLayout ?? "",
        sideWidth: Math.round(side.getBoundingClientRect().width),
        sideDisplay: style.display,
      };
    });
    assert.equal(wide.layout, "split");
    assert.equal(wide.sideWidth, 240);
    assert.equal(wide.sideDisplay, "flex");

    await page.setViewportSize({ width: 719, height: 800 });
    await page.waitForFunction(() => document.querySelector("[data-event-work]")?.dataset.eventLayout === "stack");
    const narrow = await page.evaluate(() => {
      const work = document.querySelector("[data-event-work]");
      const side = document.querySelector(".fl-event-side");
      return {
        layout: work?.dataset.eventLayout ?? "",
        sideDisplay: getComputedStyle(side).display,
        sideWidth: Math.round(side.getBoundingClientRect().width),
      };
    });
    assert.equal(narrow.layout, "stack");
    assert.equal(narrow.sideDisplay, "none");
    assert.equal(narrow.sideWidth, 0);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("поле сценария занимает ширину области при 831 px без пустой колонки справа", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEditor(831, 982);
  try {
    await page.locator("#document").fill(SCHEME);
    await page.waitForFunction(schemeReady);
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").waitFor();
    const metrics = await page.evaluate(() => {
      const view = document.querySelector("#events-view");
      const work = document.querySelector("[data-event-work]");
      const field = document.querySelector("#event-source");
      const editor = field.closest(".fl-editor");
      const main = document.querySelector(".fl-event-main");
      return {
        layout: work?.dataset.eventLayout ?? "",
        view: Math.round(view.getBoundingClientRect().width),
        main: Math.round(main.getBoundingClientRect().width),
        editor: Math.round(editor.getBoundingClientRect().width),
        field: Math.round(field.getBoundingClientRect().width),
        slack: Math.round(view.getBoundingClientRect().right - editor.getBoundingClientRect().right),
      };
    });
    assert.equal(metrics.layout, "stack", JSON.stringify(metrics));
    assert.ok(metrics.slack <= 4, JSON.stringify(metrics));
    assert.ok(metrics.field > 200, JSON.stringify(metrics));
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("поле сценария занимает узкий центр при открытых дереве и сетях", { timeout: 180_000 }, async () => {
  for (const width of [901, 1024]) {
    const { context, page, errors } = await openEditor(width, 800);
    try {
      await page.locator("#document").fill(SCHEME);
      await page.waitForFunction(schemeReady);
      await page.locator("[data-work-view='events']").click();
      await page.locator("#event-source").waitFor();
      const metrics = await page.evaluate(() => {
        const view = document.querySelector("#events-view");
        const field = document.querySelector("#event-source");
        const gutter = document.querySelector("#event-gutter");
        const editor = field.closest(".fl-editor");
        return {
          view: Math.round(view.getBoundingClientRect().width),
          field: Math.round(field.getBoundingClientRect().width),
          gutter: Math.round(gutter.getBoundingClientRect().width),
          editor: Math.round(editor.getBoundingClientRect().width),
          sideGone: document.querySelector(".fl-event-side") === null,
          layout: document.querySelector("[data-event-work]")?.dataset.eventLayout ?? "",
        };
      });
      assert.equal(metrics.layout, "stack", JSON.stringify(metrics));
      assert.equal(metrics.sideGone, true, JSON.stringify(metrics));
      assert.ok(metrics.field > 140, JSON.stringify(metrics));
      assert.ok(metrics.field !== 32 && metrics.field !== 100, JSON.stringify(metrics));
      assert.ok(Math.abs(metrics.field - (metrics.editor - metrics.gutter)) <= 2, JSON.stringify(metrics));
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }
});

test("Enter вставляет строку при закрытых подсказках и принимает пункт при открытых", { timeout: 90_000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900);
  const field = page.locator("#event-source");
  const source = "export class StationLogic extends EventCombinator {\n  main() {}\n}\n";
  try {
    await page.locator("#document").fill(`event station_logic = new EventCombinator({
  state: {}
})
`);
    await page.waitForFunction(schemeReady);
    await page.locator("[data-work-view='events']").click();
    await field.waitFor();
    await field.fill(source);
    const middle = source.indexOf("main") + 2;
    await field.evaluate((node, caret) => {
      node.focus();
      node.setSelectionRange(caret, caret);
    }, middle);
    await page.keyboard.press("Enter");
    const broken = await field.evaluate((node) => ({ value: node.value, caret: node.selectionStart }));
    assert.equal(broken.value, `${source.slice(0, middle)}\n  ${source.slice(middle)}`);
    assert.equal(broken.caret, middle + 3);
    await page.locator("#undo").click();
    assert.equal(await field.inputValue(), source);

    const end = source.indexOf("main() {}") + "main() {}".length;
    await field.evaluate((node, caret) => {
      node.focus();
      node.setSelectionRange(caret, caret);
    }, end);
    await page.keyboard.press("Enter");
    const extended = await field.evaluate((node) => ({ value: node.value, caret: node.selectionStart }));
    assert.equal(extended.value, `${source.slice(0, end)}\n  ${source.slice(end)}`);
    assert.equal(extended.caret, end + 3);
    await page.locator("#undo").click();
    assert.equal(await field.inputValue(), source);

    await field.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
    await page.keyboard.type("sen", { delay: 15 });
    await page.waitForFunction(() => document.querySelector("[data-suggest='event-caret'] [data-active='true']")?.dataset.value === "this.send");
    assert.equal(await page.locator("[data-suggest='event-caret']").evaluate((node) => node.matches(":popover-open")), true);
    const typed = await field.inputValue();
    assert.match(typed, /sen$/);
    await page.keyboard.press("Enter");
    const accepted = await field.inputValue();
    assert.equal(accepted, `${typed.slice(0, -3)}this.send()`);
    assert.equal(accepted.includes("\n\n"), false);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});
