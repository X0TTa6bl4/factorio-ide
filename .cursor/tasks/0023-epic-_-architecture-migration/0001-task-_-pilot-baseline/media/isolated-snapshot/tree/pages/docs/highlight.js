/** Выбор подсветки фрагмента руководства. Пустой язык — без токенизации. */

import { paintConfiguration, paintJavaScript } from "../code-paint.js";

const PAINTERS = {
  configuration: paintConfiguration,
  javascript: paintJavaScript,
};

export function exampleLanguage(text) {
  const source = String(text ?? "").trim();
  if (!source || source.length > 500 || source.includes("...")) return "";
  if (/^(?:export\s+)?class\s/u.test(source) || /\bfunction\b/u.test(source) || source.includes("this.")) return "javascript";
  if (source.includes("{") && source.includes(":")) return "configuration";
  return "";
}

export function painterFor(language) {
  return PAINTERS[language] ?? null;
}
