/** Редактор событий: нет меню отладки, диагностика блока и подсказки нового формата. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { STATION_SOURCE, TRAIN_SOURCE } from "../../pages/docs/event-entities.js";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const DUPLICATE = `Arrivals {
  before() {}
}

Arrivals {
  before() {}
}
`;

let server;
let browser;
let port;

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

async function openEvents(width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator("#document").waitFor();
  await page.locator("[data-work-view='events']").click();
  await page.locator("#event-source").waitFor();
  return { context, page, errors };
}

test("широкий и узкий экран: редактор, диагностика строки и подсказки", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  try {
    assert.equal(await page.locator("[data-event-open-debug], #event-debug-dialog, [data-event-debug-tab]").count(), 0);
    await page.locator("#event-source").fill("");
    await page.locator("#event-source").evaluate((node) => node.blur());
    await page.locator("[data-event-create]").click();
    await page.waitForFunction(() => {
      const field = document.querySelector("#event-source");
      return field?.value.startsWith("Block {") && field.selectionEnd === "Block".length;
    });

    await page.locator("#event-source").fill(DUPLICATE);
    await page.locator("[data-event-diagnostic-toggle]").click();
    const list = page.locator("[data-event-diagnostic-list]");
    await page.waitForFunction(() => {
      const text = document.querySelector("[data-event-diagnostic-list]")?.textContent ?? "";
      return text.includes("уже есть") && text.includes("блок Arrivals") && text.includes("строка");
    });
    await list.locator("[data-notice]").focus();
    await page.keyboard.press("Enter");
    const selected = await page.locator("#event-source").evaluate((node) => ({
      start: node.selectionStart,
      text: node.value.slice(node.selectionStart, node.selectionEnd),
      later: node.value.indexOf("Arrivals", node.selectionStart + 1),
    }));
    assert.equal(selected.text, "Arrivals");
    assert.equal(selected.later, -1);

    const broken = await page.locator("#event-source").inputValue();
    await page.locator("#event-source").focus();
    await page.locator("#event-source").evaluate((node) => {
      const at = node.value.length;
      node.setSelectionRange(at, at);
    });
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#event-source").inputValue(), `${broken}\n`);

    await page.locator("#event-source").fill("Arrivals {\n  before() {\n    \n  }\n}\n");
    await page.locator("#event-source").evaluate((node) => {
      const at = node.value.indexOf("before() {") + "before() {".length;
      node.focus();
      node.setSelectionRange(at, at);
    });
    await page.keyboard.type("this.");
    const menu = page.locator("[data-suggest='event-caret']");
    await menu.waitFor();
    const options = await menu.locator("[role='option']").allTextContents();
    assert.equal(options.some((item) => item.includes("this.tick")), true);
    assert.equal(options.some((item) => item.includes("this.send")), true);
    assert.equal(options.some((item) => item.includes("this.messages.getNew")), true);
    assert.equal(options.some((item) => item.includes("this.messages.getLast")), true);
    assert.equal(options.some((item) => item.includes("peers")), false);
    await page.keyboard.press("Escape");

    await page.setViewportSize({ width: 390, height: 700 });
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").waitFor({ state: "visible" });
    assert.equal(await page.locator("[data-event-open-debug], #event-debug-dialog").count(), 0);
    await page.locator("#event-source").fill("Arrivals {\n  pub\n}\n");
    await page.locator("#event-source").evaluate((node) => {
      const at = node.value.indexOf("pub") + 3;
      node.focus();
      node.setSelectionRange(at, at);
    });
    await page.keyboard.press("Control+Space");
    await menu.waitFor();
    assert.match(await menu.innerText(), /public/);
    await page.locator("[data-event-diagnostic-toggle]").waitFor({ state: "hidden" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
    assert.equal(overflow, true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("форматирование, подсказки и диагностика в редакторе событий", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  const source = page.locator("#event-source");
  const menu = page.locator("[data-suggest='event-caret']");
  async function fillAt(text, marker) {
    await source.fill(text);
    await source.evaluate((field, marker) => {
      const at = field.value.indexOf(marker) + marker.length;
      field.setSelectionRange(at, at);
    }, marker);
  }
  try {
    await fillAt("Block {\n\tbe\n}\n", "be");
    await page.keyboard.press("Control+Space");
    await menu.getByRole("option", { name: /before/ }).waitFor();
    await page.keyboard.press("Enter");
    assert.equal(await source.inputValue(), "Block {\n\tbefore() {\n\t\t\n\t}\n}\n");
    await page.keyboard.type("Network.red_1.se");
    await menu.getByRole("option", { name: /set/ }).waitFor();
    await page.keyboard.press("Tab");
    await page.keyboard.type("Signal.Signals.signal_a");
    await menu.getByRole("option", { name: /signal_A/ }).waitFor();
    await page.keyboard.press("Enter");
    assert.match(await source.inputValue(), /Network\.red_1\.set\(Signal\.Signals\.signal_A\)/);
    assert.ok(await page.locator("#events-view .fl-editor__paint .method").getByText("before", { exact: true }).count());

    await fillAt("Block {\n\tlastRun\n}\n", "lastRun");
    await page.keyboard.press("Control+Space");
    assert.equal(await menu.getByRole("option", { name: /lastRun/ }).count(), 3);
    await menu.getByRole("option", { name: /lastRun.*публичное поле/ }).click();
    assert.equal(await source.inputValue(), "Block {\n\tpublic lastRun = null;\n}\n");
    assert.equal(await source.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "null");

    const messy = "Block {\n  before(){\nif(this.tick === 10) {\nNetwork.red_1.set(Signal.Signal.signal_a, 1)\n}\n}\n}";
    await source.fill(messy);
    await page.locator("#format").click();
    const neat = "Block {\n\tbefore() {\n\t\tif (this.tick === 10) {\n\t\t\tNetwork.red_1.set(Signal.Signal.signal_a, 1)\n\t\t}\n\t}\n}";
    assert.equal(await source.inputValue(), neat);
    await page.locator("#undo").click();
    assert.equal(await source.inputValue(), messy);
    await page.locator("#redo").click();
    assert.equal(await source.inputValue(), neat);
    await page.locator("#events-view .fl-editor__paint .err").getByText("Signal", { exact: true }).waitFor();
    await page.locator("[data-event-diagnostic-toggle]").click();
    await page.locator("[data-event-diagnostic-list] [data-code='unknown-signal-path']").getByText(/Signals/).waitFor();
    await source.fill(neat.replace("Signal.Signal.signal_a", "Signal.Signals.signal_A"));
    await page.locator("[data-event-diagnostic-toggle]").waitFor({ state: "hidden" });

    await fillAt("Block {\n\tafter() {}\n}\n", "after() {");
    await page.keyboard.press("Enter");
    assert.equal(await source.inputValue(), "Block {\n\tafter() {\n\t\t\n\t}\n}\n");
    await page.keyboard.press("Enter");
    assert.equal(await source.inputValue(), "Block {\n\tafter() {\n\t\t\n\t\t\n\t}\n}\n");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

const PHASE_RAW = [
  "Block {",
  "before(){",
  "if(this.tick === 2){",
  "Network.green_1.set(Signal.Signals.signal_A, 1)",
  "}",
  "}",
  "after(){",
  "}",
  "gate(){",
  "const quiet = 1",
  "}",
  "}",
].join("\n");

const BRACE_GAP_RAW = [
  "Block {",
  "\tbefore() {",
  "\t\tif (ready)",
  "\t\t{",
  "\t\t\twork()",
  "\t\t}",
  " else {",
  "\t\t\trecover()",
  "\t\t}",
  "\t}",
  "}",
].join("\n");

const BRACE_GAP_NEAT = [
  "Block {",
  "\tbefore() {",
  "\t\tif (ready) {",
  "\t\t\twork()",
  "\t\t} else {",
  "\t\t\trecover()",
  "\t\t}",
  "\t}",
  "}",
].join("\n");

const PHASE_NEAT = [
  "Block {",
  "\tbefore() {",
  "\t\tif (this.tick === 2) {",
  "\t\t\tNetwork.green_1.set(Signal.Signals.signal_A, 1)",
  "\t\t}",
  "\t}",
  "\tafter() {",
  "\t}",
  "\tgate() {",
  "\t\tconst quiet = 1",
  "\t}",
  "}",
].join("\n");

test("форматирование, Enter, история и цвет методов сценария", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  const source = page.locator("#event-source");
  const menu = page.locator("[data-suggest='event-caret']");
  async function tickText() {
    return page.locator("#tick-value").textContent();
  }
  try {
    await source.fill(PHASE_RAW);
    await source.evaluate((node) => {
      const at = node.value.indexOf("signal_A");
      node.focus();
      node.setSelectionRange(at, at + "signal_A".length);
    });
    await page.locator("#format").click();
    assert.equal(await source.inputValue(), PHASE_NEAT);
    assert.equal(await source.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "signal_A");
    await page.locator("#format").click();
    assert.equal(await source.inputValue(), PHASE_NEAT);
    await page.locator("#undo").click();
    assert.equal(await source.inputValue(), PHASE_RAW);
    await page.locator("#redo").click();
    assert.equal(await source.inputValue(), PHASE_NEAT);

    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
      && document.querySelector("#tick-value")?.dataset.current === "true");
    await page.locator("#format").click();
    assert.equal(await tickText(), "0");
    assert.equal(await source.inputValue(), PHASE_NEAT);

    await source.fill(PHASE_RAW);
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—");
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
      && document.querySelector("#tick-value")?.dataset.current === "true");
    await page.locator("#format").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelector("#event-source")?.value.includes("\tbefore() {"));
    assert.equal(await source.inputValue(), PHASE_NEAT);

    await page.locator("#undo").click();
    assert.equal(await source.inputValue(), PHASE_RAW);
    await source.focus();
    const repeated = await source.evaluate((node) => {
      node.dispatchEvent(new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        code: "KeyL",
        key: "l",
        ctrlKey: true,
        altKey: true,
        repeat: true,
      }));
      node.dispatchEvent(new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        code: "KeyL",
        key: "l",
        ctrlKey: true,
        altKey: true,
        isComposing: true,
      }));
      return node.value;
    });
    assert.equal(repeated, PHASE_RAW);
    await source.press("Meta+Alt+l");
    assert.equal(await source.inputValue(), PHASE_RAW);
    await source.press("Control+Alt+l");
    assert.equal(await source.inputValue(), PHASE_NEAT);

    await source.fill("Block {\n\tbefore() {}\n\tafter() {}\n}\n");
    await source.evaluate((node) => {
      const at = node.value.indexOf("before() {") + "before() {".length;
      node.focus();
      node.setSelectionRange(at, at);
    });
    await page.keyboard.press("Enter");
    assert.equal(await source.inputValue(), "Block {\n\tbefore() {\n\t\t\n\t}\n\tafter() {}\n}\n");
    await page.keyboard.press("Enter");
    assert.equal(await source.inputValue(), "Block {\n\tbefore() {\n\t\t\n\t\t\n\t}\n\tafter() {}\n}\n");
    await source.fill("Block {\n\tbefore() { return 1}\n}\n");
    await source.evaluate((node) => {
      const at = node.value.indexOf("}");
      node.focus();
      node.setSelectionRange(at, at);
    });
    await page.keyboard.press("Enter");
    assert.equal(await source.inputValue(), "Block {\n\tbefore() { return 1\n\t\t\n\t}\n}\n");
    const paragraph = await source.evaluate((node) => {
      const at = node.value.indexOf("before() {") + "before() {".length;
      node.focus();
      node.setSelectionRange(at, at);
      const event = new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertParagraph",
      });
      node.dispatchEvent(event);
      return { prevented: event.defaultPrevented, value: node.value };
    });
    assert.equal(paragraph.prevented, true);
    assert.match(paragraph.value, /before\(\) \{\n\t\t return 1/u);

    await source.fill("Block {\n\tbe\n}\n");
    await source.evaluate((node) => {
      const at = node.value.indexOf("be") + 2;
      node.focus();
      node.setSelectionRange(at, at);
    });
    await page.keyboard.press("Control+Space");
    await menu.getByRole("option", { name: /before/ }).waitFor();
    await page.keyboard.press("Enter");
    assert.equal(await source.inputValue(), "Block {\n\tbefore() {\n\t\t\n\t}\n}\n");
    assert.equal(await source.inputValue().then((value) => value.includes("be\n")), false);

    const composing = await source.evaluate((node) => {
      const before = node.value;
      node.focus();
      const event = new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertLineBreak",
        isComposing: true,
      });
      node.dispatchEvent(event);
      return { prevented: event.defaultPrevented, same: node.value === before };
    });
    assert.equal(composing.prevented, false);
    assert.equal(composing.same, true);
    await source.evaluate((node) => {
      const at = node.value.length;
      const chunk = "if(x){";
      node.focus();
      node.setRangeText(chunk, at, at, "end");
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: chunk }));
    });
    assert.match(await source.inputValue(), /if\(x\)\{/u);

    await source.fill(PHASE_NEAT.replace("Signal.Signals.signal_A", "Signal.Signal.signal_a"));
    await page.locator("#events-view .fl-editor__paint .err").getByText("Signal", { exact: true }).waitFor();
    const colors = await page.evaluate(() => {
      const paint = document.querySelector("#events-view .fl-editor__paint");
      const colorOf = (className, text) => {
        const node = [...paint.querySelectorAll(`.${className}`)].find((item) => item.textContent === text);
        return node ? getComputedStyle(node).color : "";
      };
      return {
        before: colorOf("method", "before"),
        after: colorOf("method", "after"),
        gate: colorOf("method", "gate"),
        set: colorOf("method", "set"),
        plain: getComputedStyle(paint).color,
        quiet: [...paint.querySelectorAll(".method")].some((node) => node.textContent === "quiet"),
      };
    });
    assert.notEqual(colors.before, "");
    assert.equal(colors.before, colors.after);
    assert.equal(colors.before, colors.gate);
    assert.equal(colors.before, colors.set);
    assert.notEqual(colors.before, colors.plain);
    assert.equal(colors.quiet, false);

    const aligned = await page.evaluate(() => {
      const area = document.querySelector("#event-source");
      const paint = area.closest(".fl-editor").querySelector(".fl-editor__paint");
      const token = "Signal";
      const start = area.value.lastIndexOf(token);
      area.focus();
      area.setSelectionRange(start, start + token.length);
      const previous = { maxHeight: area.style.maxHeight, width: area.style.width };
      area.style.maxHeight = "80px";
      area.style.width = "220px";
      area.scrollTop = 40;
      area.scrollLeft = 24;
      area.dispatchEvent(new Event("scroll"));
      const style = getComputedStyle(area);
      const box = area.getBoundingClientRect();
      const host = document.createElement("div");
      host.style.position = "fixed";
      host.style.left = `${box.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft)}px`;
      host.style.top = `${box.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop)}px`;
      host.style.visibility = "hidden";
      host.style.whiteSpace = "pre";
      host.style.fontFamily = style.fontFamily;
      host.style.fontSize = style.fontSize;
      host.style.fontWeight = style.fontWeight;
      host.style.fontStyle = style.fontStyle;
      host.style.lineHeight = style.lineHeight;
      host.style.letterSpacing = style.letterSpacing;
      host.style.fontVariantLigatures = style.fontVariantLigatures;
      host.style.fontFeatureSettings = style.fontFeatureSettings;
      host.style.tabSize = style.tabSize || "2";
      const probe = document.createElement("span");
      probe.textContent = token;
      host.append(document.createTextNode(area.value.slice(0, start)), probe);
      document.body.append(host);
      const expected = probe.getBoundingClientRect();
      const mark = [...paint.querySelectorAll(".err")].find((node) => node.textContent === token);
      const actual = mark.getBoundingClientRect();
      const paintStyle = getComputedStyle(paint);
      const measured = {
        dx: Math.abs(actual.left - (expected.left - area.scrollLeft)),
        dy: Math.abs(actual.top - (expected.top - area.scrollTop)),
        transform: paint.style.transform,
        scrollLeft: area.scrollLeft,
        scrollTop: area.scrollTop,
        selected: area.value.slice(area.selectionStart, area.selectionEnd),
        tab: style.tabSize,
        paintTab: paintStyle.tabSize,
        font: style.fontFamily,
        paintFont: paintStyle.fontFamily,
      };
      host.remove();
      area.style.maxHeight = previous.maxHeight;
      area.style.width = previous.width;
      area.scrollTop = 0;
      area.scrollLeft = 0;
      area.dispatchEvent(new Event("scroll"));
      return measured;
    });
    assert.equal(aligned.selected, "Signal");
    assert.equal(aligned.scrollLeft, 24);
    assert.equal(aligned.scrollTop, 40);
    assert.ok(aligned.dx <= 2, `dx ${aligned.dx} ${JSON.stringify(aligned)}`);
    assert.ok(aligned.dy <= 2, `dy ${aligned.dy} ${JSON.stringify(aligned)}`);
    assert.equal(aligned.tab, aligned.paintTab);
    assert.equal(aligned.transform, `translate(${-aligned.scrollLeft}px, ${-aligned.scrollTop}px)`);

    const wrapped = await page.evaluate(() => {
      const area = document.querySelector("#event-source");
      const line = `const lane = "${"x".repeat(180)}";`;
      area.value = `Block {\n\tbefore() {\n\t\t${line}\n\t}\n}\n`;
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
      document.documentElement.dataset.codeWrap = "on";
      document.documentElement.style.setProperty("--fl-code-size", "20px");
      area.wrap = "soft";
      document.dispatchEvent(new CustomEvent("fl-display-preferences", { bubbles: true }));
      return area.value.indexOf("x");
    });
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#event-source")).fontSize === "20px"
      && document.documentElement.dataset.codeWrap === "on");
    const wrapDelta = await page.evaluate((index) => {
      const area = document.querySelector("#event-source");
      const paint = area.closest(".fl-editor").querySelector(".fl-editor__paint");
      const later = index + 80;
      function paintRect(at) {
        const walker = document.createTreeWalker(paint, NodeFilter.SHOW_TEXT);
        let left = at;
        let node = walker.nextNode();
        while (node) {
          if (left < node.textContent.length) {
            const range = document.createRange();
            range.setStart(node, left);
            range.setEnd(node, left + 1);
            return range.getBoundingClientRect();
          }
          left -= node.textContent.length;
          node = walker.nextNode();
        }
        return null;
      }
      function mirrorRect(at) {
        const style = getComputedStyle(area);
        const box = area.getBoundingClientRect();
        const host = document.createElement("div");
        host.style.cssText = "position:fixed;visibility:hidden;box-sizing:border-box;overflow:hidden";
        host.style.left = `${box.left}px`;
        host.style.top = `${box.top}px`;
        host.style.width = `${area.clientWidth}px`;
        host.style.height = `${area.offsetHeight}px`;
        host.style.whiteSpace = style.whiteSpace;
        host.style.overflowWrap = style.overflowWrap;
        host.style.wordBreak = style.wordBreak;
        host.style.padding = style.padding;
        host.style.fontFamily = style.fontFamily;
        host.style.fontSize = style.fontSize;
        host.style.fontWeight = style.fontWeight;
        host.style.fontStyle = style.fontStyle;
        host.style.lineHeight = style.lineHeight;
        host.style.letterSpacing = style.letterSpacing;
        host.style.fontVariantLigatures = style.fontVariantLigatures;
        host.style.fontFeatureSettings = style.fontFeatureSettings;
        host.style.tabSize = style.tabSize || "2";
        const mark = document.createElement("span");
        mark.textContent = area.value[at];
        host.append(document.createTextNode(area.value.slice(0, at)), mark);
        document.body.append(host);
        host.scrollTop = area.scrollTop;
        host.scrollLeft = area.scrollLeft;
        const rect = mark.getBoundingClientRect();
        host.remove();
        return rect;
      }
      const seen = paintRect(later);
      const expected = mirrorRect(later);
      const head = paintRect(index);
      return {
        dx: Math.abs(seen.left - expected.left),
        dy: Math.abs(seen.top - expected.top),
        dropped: seen.top > head.top + 4,
      };
    }, wrapped);
    assert.equal(wrapDelta.dropped, true);
    assert.ok(wrapDelta.dx <= 2, `wrap dx ${wrapDelta.dx}`);
    assert.ok(wrapDelta.dy <= 2, `wrap dy ${wrapDelta.dy}`);
    await page.evaluate(() => {
      document.documentElement.dataset.codeWrap = "off";
      document.documentElement.style.setProperty("--fl-code-size", "12px");
      const area = document.querySelector("#event-source");
      area.wrap = "off";
      document.dispatchEvent(new CustomEvent("fl-display-preferences", { bubbles: true }));
    });
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#event-source")).fontSize === "12px");

    await page.setViewportSize({ width: 390, height: 700 });
    await page.locator("[data-work-view='events']").click();
    await source.waitFor({ state: "visible" });
    await source.fill("Block {\n\tbefore() {}\n\tafter() {}\n\tgate() {}\n}\n");
    const narrowColors = await page.evaluate(() => {
      const paint = document.querySelector("#events-view .fl-editor__paint");
      const method = getComputedStyle(paint.querySelector(".method")).color;
      return { method, plain: getComputedStyle(paint).color };
    });
    assert.notEqual(narrowColors.method, narrowColors.plain);
    await source.evaluate((node) => {
      const at = node.value.indexOf("gate() {") + "gate() {".length;
      node.focus();
      node.setSelectionRange(at, at);
    });
    await page.keyboard.press("Enter");
    assert.equal(await source.inputValue(), "Block {\n\tbefore() {}\n\tafter() {}\n\tgate() {\n\t\t\n\t}\n}\n");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
    assert.equal(overflow, true);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("[data-work-view='code']").click();
    const scheme = page.locator("#document");
    await scheme.fill("Constant({enabled:true,red_output:red_1,signals:[{signal:Signal.Signals.signal_A,constant:1}]})");
    await page.locator("#format").click();
    const formattedScheme = await scheme.inputValue();
    assert.match(formattedScheme, /enabled: true,/);
    assert.match(formattedScheme, /red_output: red_1\b/);
    assert.match(formattedScheme, /signal: Signal\.Signals\.signal_A,/);
    assert.match(formattedScheme, /constant: 1/);
    await scheme.evaluate((node) => {
      const at = node.value.indexOf("constant: 1") + "constant: 1".length;
      node.focus();
      node.setSelectionRange(at, at);
    });
    await page.keyboard.press("Enter");
    const afterEnter = await scheme.inputValue();
    assert.match(afterEnter, /enabled: true,/);
    assert.match(afterEnter, /signal: Signal\.Signals\.signal_A,/);
    assert.match(afterEnter, /red_output: red_1\b/);
    assert.notEqual(afterEnter, formattedScheme);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("пробел перед переносимой скобкой не требует второго форматирования", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  const source = page.locator("#event-source");
  try {
    await source.fill(BRACE_GAP_RAW);
    const caret = await source.evaluate((node) => {
      const token = "work";
      const at = node.value.indexOf(token);
      node.focus();
      node.setSelectionRange(at, at + token.length);
      return { start: node.selectionStart, end: node.selectionEnd };
    });
    const firstFormat = await page.evaluate(() => {
      const node = document.querySelector("#event-source");
      let count = 0;
      const tally = () => { count += 1; };
      node.addEventListener("input", tally);
      document.querySelector("#format").click();
      node.removeEventListener("input", tally);
      return count;
    });
    assert.equal(firstFormat, 1);
    assert.equal(await source.inputValue(), BRACE_GAP_NEAT);
    assert.equal(
      await source.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)),
      "work",
    );
    const secondFormat = await source.evaluate(() => {
      const node = document.querySelector("#event-source");
      let count = 0;
      const tally = () => { count += 1; };
      node.addEventListener("input", tally);
      node.dispatchEvent(new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        code: "KeyL",
        key: "l",
        ctrlKey: true,
        altKey: true,
      }));
      node.removeEventListener("input", tally);
      return count;
    });
    assert.equal(secondFormat, 0);
    assert.equal(await source.inputValue(), BRACE_GAP_NEAT);
    await page.locator("#undo").click();
    assert.equal(await source.inputValue(), BRACE_GAP_RAW);
    assert.deepEqual(await source.evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
    })), caret);
    await page.locator("#redo").click();
    assert.equal(await source.inputValue(), BRACE_GAP_NEAT);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("форматирование сценария публикует одно изменение и восстанавливает каретку", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  const source = page.locator("#event-source");
  try {
    await source.fill(PHASE_RAW);
    const caret = await source.evaluate((node) => {
      const at = node.value.indexOf("signal_A");
      node.setSelectionRange(at, at + "signal_A".length);
      return { start: node.selectionStart, end: node.selectionEnd };
    });
    const inputs = await page.evaluate(() => {
      const node = document.querySelector("#event-source");
      let count = 0;
      const tally = () => { count += 1; };
      node.addEventListener("input", tally);
      document.querySelector("#format").click();
      node.removeEventListener("input", tally);
      return count;
    });
    assert.equal(inputs, 1);
    assert.equal(await source.inputValue(), PHASE_NEAT);
    const neatCaret = await source.evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
    }));
    assert.equal(
      await source.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)),
      "signal_A",
    );
    await page.locator("#undo").click();
    assert.equal(await source.inputValue(), PHASE_RAW);
    assert.deepEqual(await source.evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
    })), caret);
    await page.locator("#redo").click();
    assert.equal(await source.inputValue(), PHASE_NEAT);
    assert.deepEqual(await source.evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
    })), neatCaret);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("заготовки станции и поезда из руководства работают в общем прогоне", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  try {
    const field = page.locator("#event-source");
    for (const [source, present] of [
      [STATION_SOURCE, (tick) => tick >= 3 && tick <= 6],
      [TRAIN_SOURCE, (tick) => tick >= 1 && tick <= 3],
    ]) {
      await field.fill(source);
      for (let tick = 0; tick <= 7; tick++) {
        await page.locator("#step").click();
        await page.waitForFunction((value) => {
          const output = document.querySelector("#tick-value");
          return output?.textContent === String(value) && output.dataset.current === "true";
        }, tick);
        const signal = page.locator('#live-signals .fl-live-signals__row[data-network="red_1"][data-channel="signal-T"]');
        assert.equal(await signal.count(), Number(present(tick)), `${source.split(" ")[0]}: ${tick}`);
        if (present(tick)) assert.equal(await signal.getAttribute("data-value"), "1");
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("корни, фазы, заготовки и методы блока дополняются с клавиатуры и мыши", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  const source = page.locator("#event-source");
  const menu = page.locator("[data-suggest='event-caret']");
  async function place(marker) {
    await source.evaluate((field, marker) => {
      const at = field.value.indexOf(marker) + marker.length;
      field.focus();
      field.setSelectionRange(at, at);
    }, marker);
  }
  try {
    await source.fill("Block {\n\tbefore() {\n\t\t\n\t}\n\tafter() {\n\t}\n}\n");
    await place("before() {\n\t\t");
    for (const char of "Netw") await page.keyboard.type(char);
    await menu.getByRole("option", { name: /Network/ }).waitFor();
    assert.equal(await menu.getByRole("option", { name: /red_1/ }).count(), 0);
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
    assert.match(await source.inputValue(), /Netw/);
    await page.keyboard.press("Control+Space");
    await menu.getByRole("option", { name: /Network/ }).waitFor();
    await page.keyboard.press("Enter");
    await menu.getByRole("option", { name: /red_1/ }).waitFor();
    await page.keyboard.press("Enter");
    await page.keyboard.type(".");
    await menu.getByRole("option", { name: /^set/ }).click();
    assert.match(await source.inputValue(), /Network\.red_1\.set\(/);

    await source.fill("Block {\n\tbefore() {\n\t\t\n\t}\n}\n");
    await place("before() {\n\t\t");
    for (const char of "Sig") await page.keyboard.type(char);
    await menu.getByRole("option", { name: /^Signal\s/ }).click();
    await menu.getByRole("option", { name: /^Signals\s/ }).waitFor();
    await menu.getByRole("option", { name: /^Signals\s/ }).click();
    for (const char of "signal_a") await page.keyboard.type(char);
    await menu.getByRole("option", { name: /signal_A/ }).waitFor();
    await page.keyboard.press("Enter");
    const signalText = await source.inputValue();
    assert.match(signalText, /Signal\.Signals\.signal_A/);
    assert.equal(signalText.includes("signal_a"), false);

    await source.fill("Block {\n\tbefore() {\n\t\t\n\t}\n}\n");
    await place("before() {\n\t\t");
    for (const char of "thi") await page.keyboard.type(char);
    await menu.getByRole("option", { name: /this\.tick/ }).waitFor();
    await page.keyboard.press("Enter");
    assert.match(await source.inputValue(), /this\.tick/);

    await source.fill("Block {\n\t\n}\n");
    await place("Block {\n\t");
    for (const char of "bef") await page.keyboard.type(char);
    await menu.getByRole("option", { name: /before/ }).waitFor();
    await page.keyboard.press("Tab");
    assert.equal(await source.inputValue(), "Block {\n\tbefore() {\n\t\t\n\t}\n}\n");
    const inside = await source.evaluate((node) => node.value[node.selectionStart - 1] === "\t" && node.value[node.selectionStart] === "\n");
    assert.equal(inside, true);

    await source.fill("Block {\n\tpublic mark = 0;\n\tbefore() {\n\t\t\n\t}\n}\n");
    await place("before() {\n\t\t");
    for (const char of "Mai") await page.keyboard.type(char);
    await menu.getByRole("option", { name: /Main/ }).waitFor();
    await page.keyboard.press("Enter");
    await menu.getByRole("option", { name: /^Block\s/ }).waitFor();
    await page.keyboard.press("Enter");
    await menu.getByRole("option", { name: /mark/ }).waitFor();
    assert.match(await source.inputValue(), /Main\.Block\./);

    await source.fill("Block {\n\tbefore() {\n\t\tif\n\t}\n}\n");
    await place("if");
    await page.keyboard.press("Control+Space");
    await menu.getByRole("option", { name: /условие/ }).click();
    assert.equal(await source.inputValue(), "Block {\n\tbefore() {\n\t\tif () {\n\t\t\t\n\t\t}\n\t}\n}\n");
    const condition = await source.evaluate((node) => node.value.slice(node.selectionStart - 4, node.selectionStart + 1));
    assert.equal(condition, "if ()");
    await page.locator("#undo").click();
    assert.equal(await source.inputValue(), "Block {\n\tbefore() {\n\t\tif\n\t}\n}\n");

    await source.fill("Block {\n\tbefore() {\n\t\tfor\n\t}\n}\n");
    await place("\tfor");
    await page.keyboard.press("Control+Space");
    await page.keyboard.press("Enter");
    assert.match(await source.inputValue(), /for \(;;\) \{\n\t\t\t\n\t\t\}/);
    const header = await source.evaluate((node) => node.value.slice(node.selectionStart, node.selectionStart + 3));
    assert.equal(header, ";;)");

    await source.fill("Block {\n\tbefore() {\n\t\tif (\n\t}\n}\n");
    await place("if");
    await page.keyboard.press("Control+Space");
    await page.keyboard.press("Enter");
    assert.equal(await source.inputValue(), "Block {\n\tbefore() {\n\t\tif (\n\t}\n}\n");

    await source.fill("Alpha {\n\tbefore() {\n\t\t\n\t}\n\tupdate() {}\n}\nBeta {\n\tother() {}\n}\n");
    await place("before() {\n\t\t");
    for (const char of "this.up") await page.keyboard.type(char);
    await menu.getByRole("option", { name: /this\.update/ }).waitFor();
    assert.equal(await menu.getByRole("option", { name: /this\.other/ }).count(), 0);
    await page.keyboard.press("Enter");
    assert.match(await source.inputValue(), /this\.update\(\)/);
    const args = await source.evaluate((node) => node.value.slice(node.selectionStart - 1, node.selectionStart + 1));
    assert.equal(args, "()");

    await source.fill("Block {\n\tbefore() {\n\t\t// Netw\n\t}\n}\n");
    await place("// Netw");
    await page.keyboard.press("Control+Space");
    assert.equal(await menu.getByRole("option").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("принятие Network в существующем пути не удваивает точку", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  const source = page.locator("#event-source");
  const menu = page.locator("[data-suggest='event-caret']");
  const original = "Block {\n\tbefore() {\n\t\tNetw.green_1.set(Signal.Signals.signal_A, 1)\n\t\tthis.tick;\n\t}\n}\n";
  try {
    await source.fill(original);
    await source.evaluate((field) => {
      const at = field.value.indexOf("Netw") + "Netw".length;
      field.focus();
      field.setSelectionRange(at, at);
    });
    await page.keyboard.press("Control+Space");
    await menu.getByRole("option", { name: /Network/ }).click();
    await menu.getByRole("option", { name: /red_1/ }).waitFor();
    const value = await source.inputValue();
    assert.equal(value.includes(".."), false);
    assert.match(value, /Network\.green_1\.set\(Signal\.Signals\.signal_A, 1\)\n\t\tthis\.tick;/);
    const caret = await source.evaluate((node) => ({
      before: node.value[node.selectionStart - 1],
      after: node.value.slice(node.selectionStart, node.selectionStart + "green_1".length),
    }));
    assert.equal(caret.before, ".");
    assert.equal(caret.after, "green_1");
    await page.locator("#undo").click();
    assert.equal(await source.inputValue(), original);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("опечатка пути видна до запуска, а запись тика 10 выходит на тике 11", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  const source = page.locator("#event-source");
  const bad = [
    "Block {",
    "\tmain() {",
    "\t\tif (this.tick === 10) {",
    "\t\t\tNetwork.red_1.set(Signal.Signal.signal_a, 1);",
    "\t\t}",
    "\t}",
    "}",
  ].join("\n");
  try {
    await source.fill("North {\n\tbefore() {}\n}\nSouth {\n\tbefore() {\n\t\tfoo foo\n\t}\n}\n");
    await page.locator("[data-event-diagnostic-toggle]").click();
    await page.locator("[data-event-diagnostic-list]").getByText(/Неожиданное имя|Синтаксическая ошибка/).waitFor();
    assert.equal(await page.locator("[data-event-diagnostic-list] [data-jump]").count(), 0);

    await source.fill(bad);
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—");
    const toggle = page.locator("[data-event-diagnostic-toggle]");
    await toggle.waitFor();
    if (await page.locator("[data-event-diagnostic-root]").getAttribute("data-open") !== "true") await toggle.click();
    await page.locator("[data-event-diagnostic-list] [data-code='unknown-signal-path']").getByText(/Signals/).waitFor();
    await page.locator("#events-view .fl-editor__paint .err").getByText("Signal", { exact: true }).waitFor();
    const jumped = await page.evaluate(() => {
      const button = document.querySelector("[data-event-diagnostic-list] [data-jump]");
      const field = document.querySelector("#event-source");
      button.click();
      return {
        text: field.value.slice(field.selectionStart, field.selectionEnd),
        start: field.selectionStart,
        end: field.selectionEnd,
        count: document.querySelectorAll("[data-event-diagnostic-list] [data-jump]").length,
      };
    });
    assert.equal(jumped.text, "Signal", JSON.stringify(jumped));

    const partial = bad.replace("Signal.Signal.signal_a", "Signal.Signals.signal_a");
    await source.fill(partial);
    await page.locator("[data-event-diagnostic-list]").getByText(/signal_A/).waitFor();
    await page.locator("#events-view .fl-editor__paint .err").getByText("signal_a", { exact: true }).waitFor();
    await source.evaluate((node) => {
      const at = node.value.indexOf("signal_a");
      node.focus();
      node.setSelectionRange(at, at + "signal_a".length);
    });
    await page.keyboard.type("signal_A");
    await toggle.waitFor({ state: "hidden" });
    assert.match(await source.inputValue(), /Signal\.Signals\.signal_A/);

    async function reach(tick) {
      for (let guard = 0; guard < 16; guard += 1) {
        if (await page.locator("#tick-value").textContent() === tick) return;
        const previous = await page.locator("#tick-value").textContent();
        await page.locator("#step").click();
        await page.waitForFunction((value) => {
          const node = document.querySelector("#tick-value");
          return node && node.textContent !== value && node.textContent !== "—";
        }, previous);
      }
      throw new Error(`тик ${tick} не наступил`);
    }
    const row = "#live-signals .fl-live-signals__row[data-network='red_1'][data-channel='signal-A']";
    await reach("10");
    if (await page.locator(row).count() !== 0) {
      assert.notEqual(await page.locator(row).getAttribute("data-value"), "1");
    }
    await reach("11");
    await page.waitForFunction(() => document.querySelector("#live-signals .fl-live-signals__row[data-network='red_1'][data-channel='signal-A']")?.dataset.value === "1");
    await reach("12");
    assert.equal(await page.locator(row).getAttribute("data-value"), "1");

    await source.fill("Block {\n\tmain() {\n\t\tif (this.tick === 1) throw new Error(\"stop\");\n\t}\n}\n");
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—");
    await toggle.waitFor({ state: "hidden" });
    await reach("1");
    await page.locator("#step").click();
    await toggle.waitFor();
    if (await page.locator("[data-event-diagnostic-root]").getAttribute("data-open") !== "true") await toggle.click();
    const runtime = page.locator("[data-event-diagnostic-list] [data-code='script-error']");
    await runtime.waitFor();
    assert.match(await runtime.innerText(), /stop/);
    assert.match(await runtime.innerText(), /тик 1/);
    assert.match(await source.inputValue(), /throw new Error\("stop"\)/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("пропущенный set() подсвечивается до запуска и гаснет после аргумента", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  const source = page.locator("#event-source");
  const bad = [
    "Clock {",
    "\tmain() {",
    "\t\tif (this.tick === 1) {",
    "\t\t\tNetwork.red_1.set();",
    "\t\t}",
    "\t}",
    "}",
  ].join("\n");
  try {
    await source.fill(bad);
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—");
    const toggle = page.locator("[data-event-diagnostic-toggle]");
    await toggle.waitFor();
    if (await page.locator("[data-event-diagnostic-root]").getAttribute("data-open") !== "true") await toggle.click();
    const notice = page.locator("[data-event-diagnostic-list] [data-code='missing-argument']");
    await notice.getByText(/set/).waitFor();
    await notice.getByText(/signal/).waitFor();
    await page.locator("#events-view .fl-editor__paint .err").getByText("set", { exact: true }).waitFor();
    const jumped = await page.evaluate(() => {
      const button = document.querySelector("[data-event-diagnostic-list] [data-jump]");
      const field = document.querySelector("#event-source");
      button.click();
      return field.value.slice(field.selectionStart, field.selectionEnd);
    });
    assert.equal(jumped, "Network.red_1.set()");

    await source.evaluate((node) => {
      const at = node.value.indexOf("set()");
      const cursor = at + "set(".length;
      node.focus();
      node.setSelectionRange(cursor, cursor);
    });
    await page.keyboard.type("Signal.Signals.signal_0");
    await toggle.waitFor({ state: "hidden" });
    assert.match(await source.inputValue(), /Network\.red_1\.set\(Signal\.Signals\.signal_0\)/);

    async function reach(tick) {
      for (let guard = 0; guard < 8; guard += 1) {
        if (await page.locator("#tick-value").textContent() === tick) return;
        const previous = await page.locator("#tick-value").textContent();
        await page.locator("#step").click();
        await page.waitForFunction((value) => {
          const node = document.querySelector("#tick-value");
          return node && node.textContent !== value && node.textContent !== "—";
        }, previous);
      }
      throw new Error(`тик ${tick} не наступил`);
    }
    const row = "#live-signals .fl-live-signals__row[data-network='red_1'][data-channel='signal-0']";
    await reach("1");
    if (await page.locator(row).count() !== 0) {
      assert.notEqual(await page.locator(row).getAttribute("data-value"), "1");
    }
    await reach("2");
    await page.waitForFunction(() => document.querySelector("#live-signals .fl-live-signals__row[data-network='red_1'][data-channel='signal-0']")?.dataset.value === "1");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

const MATRIX_F16_RAW = [
  "Review {",
  "\ttotal = 0;",
  "\tmain()",
  "\t{",
  "\t\tthis.total += 1; }",
  "}",
].join("\n");

const MATRIX_F16_NEAT = [
  "Review {",
  "\ttotal = 0;",
  "\tmain() {",
  "\t\tthis.total += 1;",
  "\t}",
  "}",
].join("\n");

const MATRIX_E06 = [
  "Review {",
  "\ttotal = 0;",
  "\tmain() {",
  "\t\tthis.total += 1;",
].join("\n");

test("матрица U02: F16 формат, повтор, undo и redo в редакторе схемы", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  const source = page.locator("#event-source");
  try {
    await source.fill(MATRIX_F16_RAW);
    const rawCaret = await source.evaluate((node) => {
      const token = "this.total";
      const at = node.value.indexOf(token) + token.length;
      node.focus();
      node.setSelectionRange(at, at);
      return { start: node.selectionStart, end: node.selectionEnd };
    });
    await page.locator("#format").click();
    assert.equal(await source.inputValue(), MATRIX_F16_NEAT);
    const neatCaret = await source.evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
      token: node.value.slice(
        node.selectionStart - "this.total".length,
        node.selectionEnd,
      ),
    }));
    assert.equal(neatCaret.token, "this.total");
    const secondInputs = await source.evaluate(() => {
      let count = 0;
      const tally = () => { count += 1; };
      const node = document.querySelector("#event-source");
      node.addEventListener("input", tally);
      document.querySelector("#format").click();
      node.removeEventListener("input", tally);
      return count;
    });
    assert.equal(secondInputs, 0);
    assert.equal(await source.inputValue(), MATRIX_F16_NEAT);
    assert.deepEqual(await source.evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
    })), { start: neatCaret.start, end: neatCaret.end });
    await page.locator("#undo").click();
    assert.equal(await source.inputValue(), MATRIX_F16_RAW);
    assert.deepEqual(await source.evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
    })), rawCaret);
    await page.locator("#redo").click();
    assert.equal(await source.inputValue(), MATRIX_F16_NEAT);
    assert.deepEqual(await source.evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
    })), { start: neatCaret.start, end: neatCaret.end });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("матрица U05: E06 сохраняет ошибку при форматировании на странице схемы", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  const source = page.locator("#event-source");
  try {
    await source.fill(MATRIX_E06);
    await page.locator("[data-event-diagnostic-toggle]").click();
    const diagnosticLine = page.locator("[data-event-diagnostic-list]").getByText("Блок Review не закрыт.", { exact: true });
    await diagnosticLine.waitFor();
    const diagnosticBefore = await page.locator("[data-event-diagnostic-list]").textContent();
    await page.locator("#format").click();
    assert.equal(await source.inputValue(), MATRIX_E06);
    await diagnosticLine.waitFor();
    const diagnosticAfter = await page.locator("[data-event-diagnostic-list]").textContent();
    assert.equal(diagnosticAfter, diagnosticBefore);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
