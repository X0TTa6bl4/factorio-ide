/** Публичное руководство: дерево и статьи из реестра, поведение — из библиотеки. */

import { mountDocumentation } from "../../ui/scripts/docs.js";
import { bindEditorFocus } from "../../ui/scripts/widgets.js";
import { fillPaint, mountCodePaint } from "../code-paint.js";
import { DISPLAY_PREFERENCES_EVENT } from "../../src/preferences.js";
import { DOC_GROUPS, DOC_HOME, DOC_SAMPLES, docArticles } from "./content.js";
import { mountDocExamples, renderDocExample } from "./examples.js";
import { exampleLanguage, painterFor } from "./highlight.js";

const articles = docArticles();
const bySlug = new Map(articles.map((article) => [article.slug, article]));

function sectionIds(article) {
  return article.sections.map((section) => section.id);
}

function knownTarget(target) {
  if (bySlug.has(target)) return true;
  return articles.some((article) => sectionIds(article).includes(target) || `${article.slug}-also` === target);
}

function link(item) {
  const node = document.createElement("a");
  if (item.href) {
    node.href = item.href;
    node.textContent = item.label;
    return node;
  }
  node.href = `#${item.target}`;
  node.dataset.docTarget = item.target;
  node.textContent = item.label;
  return node;
}

function addHtml(parent, html) {
  const holder = document.createElement("template");
  holder.innerHTML = html.trim();
  parent.append(holder.content);
}

function figure(block) {
  const sample = block.sample ? DOC_SAMPLES[block.sample] : null;
  const text = sample ? sample.text : block.text ?? "";
  const language = block.language ?? (sample ? "configuration" : "");
  const box = document.createElement("figure");
  box.className = "fl-docs__code";
  box.dataset.docCode = "";
  if (language) box.dataset.docLang = language;
  const caption = document.createElement("figcaption");
  const name = document.createElement("span");
  name.textContent = block.caption;
  const button = document.createElement("button");
  button.className = "fl-button";
  button.type = "button";
  button.dataset.docCopy = "";
  button.textContent = "Копировать";
  caption.append(name, button);
  const status = document.createElement("p");
  status.className = "fl-docs__copy-status";
  status.role = "status";
  status.ariaLive = "polite";
  status.dataset.docCopyStatus = "";
  box.append(caption, readOnlyCode(text, block.label, language), status);
  return box;
}

function readOnlyCode(text, label, language) {
  const paint = painterFor(language);
  if (!paint) {
    const pre = document.createElement("pre");
    pre.tabIndex = 0;
    pre.setAttribute("aria-label", label);
    const code = document.createElement("code");
    code.textContent = text;
    pre.append(code);
    return pre;
  }
  const editor = document.createElement("div");
  editor.className = "fl-editor fl-editor--read";
  const area = document.createElement("textarea");
  area.className = "fl-textarea";
  area.readOnly = true;
  area.spellcheck = false;
  area.wrap = "off";
  area.autocomplete = "off";
  area.autocapitalize = "off";
  area.rows = Math.max(1, text.split("\n").length);
  area.value = text;
  area.setAttribute("aria-label", label);
  area.setAttribute("aria-readonly", "true");
  editor.append(area);
  bindEditorFocus(editor, area);
  mountCodePaint(area, paint, null, { literal: true });
  return editor;
}

function fitReadCode(editor) {
  const area = editor.querySelector("textarea");
  const sheet = editor.querySelector(".fl-editor__sheet");
  if (!area || !sheet) return;
  area.wrap = document.documentElement.dataset.codeWrap === "on" ? "soft" : "off";
  const style = getComputedStyle(area);
  const fontSize = parseFloat(style.fontSize);
  const parsedLine = parseFloat(style.lineHeight);
  const line = Number.isFinite(parsedLine) && parsedLine > 0
    ? parsedLine
    : (Number.isFinite(fontSize) ? fontSize * 1.9 : 22.8);
  const pad = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
  area.style.height = "0px";
  const full = Math.max(area.scrollHeight, line + pad);
  const cap = Math.min(window.innerHeight * 0.7, 28 * 16);
  const height = Math.max(line + pad, Math.min(full, cap));
  area.style.height = `${height}px`;
  sheet.style.height = `${height}px`;
}

function paintSnippets(root) {
  for (const code of root.querySelectorAll(".fl-docs__article code")) {
    if (code.closest(".fl-editor") || code.classList.contains("fl-docs__token")) continue;
    const language = exampleLanguage(code.textContent);
    const paint = painterFor(language);
    if (!paint) continue;
    const text = code.textContent;
    fillPaint(code, paint(text));
    code.classList.add("fl-docs__token");
    code.dataset.docLang = language;
  }
}

function renderBlock(parent, block) {
  if (block.example) {
    parent.append(renderDocExample(block));
    return;
  }
  if (block.html) {
    addHtml(parent, block.html);
    return;
  }
  if (block.steps) {
    const list = document.createElement("ol");
    list.className = "fl-docs__steps";
    for (const item of block.steps) {
      const line = document.createElement("li");
      line.textContent = item;
      list.append(line);
    }
    parent.append(list);
    return;
  }
  if (block.sample || typeof block.text === "string") {
    parent.append(figure(block));
    return;
  }
  if (block.result) {
    const box = document.createElement("div");
    box.className = "fl-docs__result";
    const label = document.createElement("span");
    label.textContent = "Ожидаемый результат";
    const text = document.createElement("p");
    text.textContent = block.result;
    box.append(label, text);
    parent.append(box);
    return;
  }
  if (block.note || block.error) {
    const data = block.error ?? block.note;
    const box = document.createElement("aside");
    box.className = block.error ? "fl-docs__callout fl-docs__callout--error" : "fl-docs__callout";
    const title = document.createElement("strong");
    title.textContent = data.title;
    box.append(title);
    addHtml(box, `<p>${data.html}</p>`);
    parent.append(box);
  }
}

function renderArticle(article, index, list) {
  const node = document.createElement("article");
  node.className = "fl-docs__article";
  node.dataset.docArticle = article.slug;
  node.setAttribute("aria-labelledby", article.slug);
  if (index > 0) node.hidden = true;
  const eyebrow = document.createElement("p");
  eyebrow.className = "fl-docs__eyebrow";
  eyebrow.textContent = `${article.group} / ${String(index + 1).padStart(2, "0")}`;
  const title = document.createElement("h1");
  title.id = article.slug;
  title.tabIndex = -1;
  title.dataset.docHeading = article.slug;
  title.textContent = article.title;
  const lead = document.createElement("p");
  lead.className = "fl-docs__lead";
  lead.textContent = article.lead;
  node.append(eyebrow, title, lead);
  if (article.related?.length) {
    const related = document.createElement("div");
    related.className = "fl-docs__related";
    const label = document.createElement("span");
    label.textContent = "Перед началом";
    related.append(label, ...article.related.map(link));
    node.append(related);
  }
  for (const section of article.sections) {
    const block = document.createElement("section");
    const heading = document.createElement("h2");
    heading.id = section.id;
    heading.dataset.docHeading = section.id;
    heading.textContent = section.title;
    block.append(heading);
    for (const item of section.blocks) renderBlock(block, item);
    node.append(block);
  }
  if (article.seeAlso?.length) {
    const section = document.createElement("section");
    const heading = document.createElement("h2");
    const id = `${article.slug}-also`;
    heading.id = id;
    heading.dataset.docHeading = id;
    heading.textContent = "См. также";
    const row = document.createElement("p");
    row.className = "fl-docs__related";
    row.append(...article.seeAlso.map(link));
    section.append(heading, row);
    node.append(section);
  }
  const footer = document.createElement("footer");
  footer.className = "fl-docs__pager";
  const previous = list[index - 1];
  const next = list[index + 1];
  if (previous) footer.append(link({ target: previous.slug, label: `← ${previous.title}` }));
  else footer.append(Object.assign(document.createElement("span"), { className: "fl-muted", textContent: article.group }));
  if (next) footer.append(link({ target: next.slug, label: `Следующая: ${next.title} →` }));
  else {
    const tail = document.createElement("span");
    tail.className = "fl-muted";
    tail.textContent = article.group;
    footer.append(tail);
  }
  node.append(footer);
  return node;
}

function renderTree() {
  const tree = document.createElement("nav");
  tree.className = "fl-docs__tree";
  tree.setAttribute("aria-label", "Разделы руководства");
  tree.dataset.docTree = "";
  const label = document.createElement("p");
  label.className = "fl-docs__label";
  label.textContent = "Руководство пользователя";
  tree.append(label);
  for (const group of DOC_GROUPS) {
    const details = document.createElement("details");
    details.open = true;
    const summary = document.createElement("summary");
    summary.textContent = group.title;
    summary.setAttribute("aria-expanded", "true");
    details.addEventListener("toggle", () => {
      summary.setAttribute("aria-expanded", String(details.open));
    });
    details.append(summary);
    for (const article of group.articles) {
      details.append(link({ target: article.slug, label: article.title }));
    }
    tree.append(details);
  }
  const note = document.createElement("p");
  note.className = "fl-docs__nav-note";
  note.append("Общее правило — в одной статье.", document.createElement("br"), "В примерах — ссылка на него.");
  tree.append(note);
  return tree;
}

function renderMissing() {
  const box = document.createElement("div");
  box.className = "fl-docs__article";
  box.dataset.docMissing = "";
  box.hidden = true;
  const title = document.createElement("h1");
  title.tabIndex = -1;
  title.textContent = "Раздел не найден";
  const text = document.createElement("p");
  text.append("Проверьте адрес или откройте ");
  text.append(link({ target: DOC_HOME, label: "начало руководства" }));
  text.append(".");
  box.append(title, text);
  return box;
}

const root = document.querySelector("[data-docs]");
root.dataset.docHome = DOC_HOME;
const home = root.querySelector("[data-doc-nav-home]");
home.append(renderTree());
const host = root.querySelector("[data-doc-articles]");
articles.forEach((article, index) => host.append(renderArticle(article, index, articles)));
host.append(renderMissing());
paintSnippets(root);
const fitReaders = () => root.querySelectorAll(".fl-editor--read").forEach(fitReadCode);
fitReaders();
window.addEventListener("resize", fitReaders);
document.addEventListener(DISPLAY_PREFERENCES_EVENT, fitReaders);

for (const item of root.querySelectorAll("[data-doc-target]")) {
  if (!knownTarget(item.dataset.docTarget)) {
    throw new Error(`Неизвестный якорь руководства: ${item.dataset.docTarget}`);
  }
}

mountDocumentation(root);
mountDocExamples(root);
