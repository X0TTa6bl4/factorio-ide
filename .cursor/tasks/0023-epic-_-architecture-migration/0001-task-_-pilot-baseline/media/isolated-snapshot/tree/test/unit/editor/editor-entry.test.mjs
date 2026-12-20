import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { circuitBoundaryTitle, debuggerBoundaryTitle } from "../../../pages/boundary-notice.js";
import { editorEntryLinks, editorMarkup } from "../../../pages/configure/editor-markup.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function read(relative) {
  return readFileSync(path.join(root, relative), "utf8");
}

function shell(html) {
  return html
    .replaceAll('href="./ui/', 'href="STYLE/')
    .replaceAll('href="../../ui/', 'href="STYLE/')
    .replace('src="./pages/configure/editor-document.js"', 'src="BOOT"')
    .replace('src="./editor-document.js"', 'src="BOOT"')
    .replace('src="./pages/configure/page.js"', 'src="PAGE"')
    .replace('src="./page.js"', 'src="PAGE"');
}

test("ссылки редактора зависят только от адреса страницы", () => {
  assert.deepEqual(editorEntryLinks("/"), { home: "./index.html", docs: "./pages/docs/index.html" });
  assert.deepEqual(editorEntryLinks("/index.html"), { home: "./index.html", docs: "./pages/docs/index.html" });
  assert.deepEqual(editorEntryLinks("/factorio-ide/"), { home: "./index.html", docs: "./pages/docs/index.html" });
  assert.deepEqual(editorEntryLinks("/factorio-ide/index.html"), { home: "./index.html", docs: "./pages/docs/index.html" });
  assert.deepEqual(editorEntryLinks("/pages/configure/"), { home: "../../index.html", docs: "../docs/index.html" });
  assert.deepEqual(editorEntryLinks("/pages/configure/index.html"), { home: "../../index.html", docs: "../docs/index.html" });
  assert.deepEqual(editorEntryLinks("/factorio-ide/pages/configure/"), { home: "../../index.html", docs: "../docs/index.html" });
  assert.deepEqual(editorEntryLinks("/factorio-ide/pages/configure/index.html"), { home: "../../index.html", docs: "../docs/index.html" });
  assert.deepEqual(editorEntryLinks("/other-app/pages/configure/"), { home: "../../index.html", docs: "../docs/index.html" });
  assert.throws(() => editorMarkup({ home: "https://evil.example", docs: "./pages/docs/index.html" }));
});

test("каркас редактора записан один раз, оболочки различаются только путями", () => {
  const rootHtml = read("index.html");
  const configureHtml = read("pages/configure/index.html");
  const markup = read("pages/configure/editor-markup.js");
  assert.equal(shell(rootHtml), shell(configureHtml));
  assert.equal(rootHtml.includes('id="document"'), false);
  assert.equal(configureHtml.includes('id="document"'), false);
  assert.equal(rootHtml.includes('src="./pages/configure/page.js"'), true);
  assert.equal(configureHtml.includes('src="./page.js"'), true);
  assert.equal(rootHtml.includes("widgets.js"), false);
  assert.equal(configureHtml.includes("widgets.js"), false);
  assert.equal(markup.includes('id="document"'), true);
  assert.equal(markup.includes("<script"), false);
  const html = editorMarkup(editorEntryLinks("/"));
  assert.match(html, /id="play"/);
  assert.match(html, /id="document"/);
  assert.match(html, /data-event-source/);
  assert.match(html, /href="\.\/index\.html"/);
  assert.match(html, /href="\.\/pages\/docs\/index\.html"/);
  const nested = editorMarkup(editorEntryLinks("/pages/configure/"));
  assert.match(nested, /href="\.\.\/\.\.\/index\.html"/);
  assert.match(nested, /href="\.\.\/docs\/index\.html"/);
});

test("заголовки notice контура и отладчика остаются разными", () => {
  for (const code of ["unsupported-mode", "unsupported-operation", "unsupported-case"]) {
    assert.equal(circuitBoundaryTitle(code), "Неподдержанный режим");
    assert.equal(debuggerBoundaryTitle(code), "Неподдержанный режим");
  }
  assert.equal(circuitBoundaryTitle("invalid-operand"), "Ошибка прогона");
  assert.equal(circuitBoundaryTitle("timeout"), "Ошибка прогона");
  assert.equal(debuggerBoundaryTitle("invalid-operand"), "Неверная конфигурация");
  assert.equal(debuggerBoundaryTitle("mixed-operand"), "Неверная конфигурация");
  assert.equal(debuggerBoundaryTitle("missing-operand"), "Неверная конфигурация");
  assert.equal(debuggerBoundaryTitle("timeout"), "Ошибка прогона");
});
