/** Примеры руководства: разбор и границы тиков, ошибочные фрагменты дают ожидаемый код. */

import assert from "node:assert/strict";
import test from "node:test";
import { createConfigurationEditor } from "../../../src/config-editor.js";
import { paintConfiguration, paintJavaScript } from "../../../pages/code-paint.js";
import { exampleLanguage } from "../../../pages/docs/highlight.js";
import { DOC_ALIASES, DOC_GROUPS, DOC_SAMPLES, docArticles } from "../../../pages/docs/content.js";
import { ARRIVAL_SOURCE } from "../../../pages/docs/event-entities.js";
import { RELEASE_NOTE } from "../../../pages/release.js";

function signalAt(publication, network, signal) {
  const row = publication.networks.find((item) => item.name === network);
  assert.ok(row, network);
  const hit = row.signals.find((item) => item.name === signal);
  return hit ? hit.constant : null;
}

test("запускаемые примеры руководства дают записанные границы", async () => {
  for (const [id, sample] of Object.entries(DOC_SAMPLES)) {
    const editor = createConfigurationEditor({ text: sample.text });
    if (sample.diagnostic) {
      const launched = await editor.launch();
      assert.equal(launched.applied, false, id);
      assert.equal(editor.diagnostics.some((item) => item.code === sample.diagnostic), true, `${id}: ${editor.diagnostics.map((item) => item.code).join(",")}`);
      continue;
    }
    const launched = await editor.launch();
    assert.equal(launched.applied, true, `${id}: ${editor.diagnostics.map((item) => item.message).join("; ")}`);
    let tick = editor.publication().tick;
    for (;;) {
      for (const item of sample.expect.filter((entry) => entry.tick === tick)) {
        const actual = signalAt(editor.publication(), item.network, item.signal);
        if (item.absent) assert.equal(actual, null, `${id} граница ${tick} ${item.network} ${item.signal}`);
        else assert.equal(actual, item.value, `${id} граница ${tick} ${item.network} ${item.signal}`);
      }
      if (tick >= sample.steps) break;
      const stepped = await editor.step();
      assert.equal(stepped.applied, true, `${id} шаг ${tick}`);
      tick = stepped.tick;
    }
  }
});

test("якоря и примеры статей существуют, руководство не копирует Laravel", () => {
  const articles = docArticles();
  const ids = new Set(articles.flatMap((article) => [article.slug, `${article.slug}-also`, ...article.sections.map((section) => section.id)]));
  const targets = new Set();
  const walk = (value) => {
    if (typeof value === "string") {
      for (const match of value.matchAll(/data-doc-target="([^"]+)"/g)) targets.add(match[1]);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (!value || typeof value !== "object") return;
    if (typeof value.target === "string") targets.add(value.target);
    if (typeof value.sample === "string") assert.ok(DOC_SAMPLES[value.sample], value.sample);
    Object.values(value).forEach(walk);
  };
  walk(DOC_GROUPS);
  for (const target of targets) assert.equal(ids.has(target), true, target);
  const text = JSON.stringify(articles);
  assert.equal(text.includes(RELEASE_NOTE), true);
  assert.match(text, /Ctrl\+Alt\+L/);
  assert.match(text, /⌥⌘L/);
  assert.match(text, /Tab — отступ/);
  assert.doesNotMatch(text, /совместимо с Factorio/);
  assert.doesNotMatch(text, /Laravel|<\?php|ui\/index\.html/);
  assert.equal(articles.some((article) => article.slug === "compatibility"), true);
  assert.equal(articles.some((article) => article.slug === "editor"), true);
  const script = articles.find((article) => article.slug === "event").sections
    .flatMap((section) => section.blocks)
    .find((block) => block.language === "javascript");
  assert.equal(script.text, ARRIVAL_SOURCE);
  assert.equal(articles.some((article) => article.sections.some((section) => section.id === "types-operand")), true);
  const section = (slug, id) => articles.find((article) => article.slug === slug).sections.find((item) => item.id === id);
  assert.equal(section("simulation", "simulation-controls").blocks.some((block) => block.example === "toolbar"), true);
  assert.equal(section("editor", "editor-format").blocks.some((block) => block.example === "edit"), true);
  assert.equal(section("editor", "editor-errors").blocks.some((block) => block.example === "diagnostic"), true);
  assert.equal(articles.some((article) => article.sections.some((item) => item.id === "simulation-initial" || item.title === "Начальное состояние")), false);
  assert.doesNotMatch(text, /тик\/с» видна в списке|Недоступная кнопка остаётся|сбросить примеры|сброс примеров/i);
  assert.doesNotMatch(text, /Пустая сеть показывает «пусто»|Объявите обе сети|слева от отмены|красной волнистой|красный треугольник/);
  assert.equal(text.includes("wire"), true);
  assert.equal(Object.values(DOC_SAMPLES).some((sample) => /\bwire\b/.test(sample.text)), false);
});

function articleSection(slug, id) {
  const articles = docArticles();
  const article = articles.find((item) => item.slug === slug);
  assert.ok(article, slug);
  const section = article.sections.find((item) => item.id === id);
  assert.ok(section, id);
  return section.blocks.map((block) => block.html ?? "").join("\n");
}

function editorResetThenStep(text) {
  const resetAt = text.indexOf("«Сброс»");
  assert.ok(resetAt >= 0, text);
  const idle = /тик(?: снова)? «—»/.exec(text.slice(resetAt));
  assert.ok(idle, text);
  const afterIdle = text.slice(resetAt + idle.index + idle[0].length);
  const stepAt = afterIdle.indexOf("«Шаг»");
  assert.ok(stepAt >= 0, text);
  assert.match(afterIdle.slice(stepAt), /границ[уы] 0/);
}

test("сброс общего редактора показывает «—», следующий шаг публикует тик 0", () => {
  editorResetThenStep(articleSection("quick-start", "quick-start-reset"));
  const controls = articleSection("simulation", "simulation-controls");
  editorResetThenStep(controls);
  assert.match(controls, /На отладчике «Сброс» по-прежнему возвращает расчёт на границу 0/);
  const stand = articleSection("debugger", "debugger-controls");
  assert.match(stand, /«Сброс» возвращает её на 0/);
  assert.doesNotMatch(stand, /«—»/);
});

test("подсветка не меняет текст примеров конфигурации и сценария", () => {
  for (const [id, sample] of Object.entries(DOC_SAMPLES)) {
    const parts = paintConfiguration(sample.text);
    assert.equal(parts.map((part) => part.text).join(""), sample.text, id);
    assert.equal(parts.some((part) => String(part.className).includes("err")), false, id);
    assert.equal(parts.some((part) => part.className === "kw" || part.className === "type"), true, id);
  }
  const script = paintJavaScript(ARRIVAL_SOURCE);
  assert.equal(script.map((part) => part.text).join(""), ARRIVAL_SOURCE);
  const tabbed = "Feed {\n\tbefore() {}\n}\n";
  assert.equal(paintJavaScript(tabbed).map((part) => part.text).join(""), tabbed);
  assert.ok(script.some((part) => part.className === "method" && part.text === "after"));
  assert.equal(exampleLanguage("{ red: true, green: false, signal: Signal.Signals.signal_A }"), "configuration");
  assert.equal(exampleLanguage("wire red_1 { }"), "");
  assert.equal(exampleLanguage("Constant({ enabled: true, red_output: red_1 })"), "configuration");
  assert.equal(exampleLanguage("{ signal, constant }"), "");
  assert.equal(exampleLanguage("{ ... }"), "");
  assert.equal(exampleLanguage("SignalCount"), "");
  assert.equal(exampleLanguage(ARRIVAL_SOURCE), "javascript");
});

test("станция и поезд в руководстве — событийные сценарии", () => {
  const articles = docArticles();
  const ids = new Set(articles.flatMap((article) => [
    article.slug,
    `${article.slug}-also`,
    ...article.sections.map((section) => section.id),
  ]));
  assert.equal(DOC_ALIASES.trains, "event-entity-station");
  assert.equal(DOC_ALIASES["trains-example"], "event-entity-station");
  assert.equal(DOC_ALIASES["trains-limits"], "event-entity-limits");
  for (const target of Object.values(DOC_ALIASES)) assert.equal(ids.has(target), true, target);
  assert.equal(articles.some((article) => article.slug === "trains"), false);
  const entities = DOC_GROUPS.find((group) => group.title === "Устройства, события и готовые сущности");
  assert.deepEqual(entities.articles.map((article) => article.slug), [
    "event",
    "event-entities",
    "event-entity-station",
    "event-entity-train",
    "storage",
    "lamp",
  ]);
  assert.equal(DOC_GROUPS.filter((group) => group.articles.some((article) => article.slug === "lamp")).length, 1);
  assert.deepEqual(
    articles.filter((article) => /станц|поезд/i.test(article.title)).map((article) => article.slug),
    ["event-entity-station", "event-entity-train"],
  );
  const text = JSON.stringify(articles);
  assert.doesNotMatch(text, /new Station\s*\(/);
  assert.doesNotMatch(text, /new Train\s*\(/);
  assert.doesNotMatch(text, /stationPresence|depart:|route:|transit:/);
  assert.match(text, /Station \{/);
  assert.match(text, /Train \{/);
  assert.match(text, /Storage \{/);
});
