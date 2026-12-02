/** Ставит общий каркас до следующего модуля страницы. Сам черновик не читает. */

import { mountWidgets } from "../../ui/scripts/widgets.js";
import { editorEntryLinks, editorMarkup } from "./editor-markup.js";

const links = editorEntryLinks(location.pathname);
document.body.insertAdjacentHTML("afterbegin", editorMarkup(links));
mountWidgets(document);
revealLocationHash();

function revealLocationHash() {
  const raw = location.hash;
  if (raw.length < 2) return;
  let id;
  try {
    id = decodeURIComponent(raw.slice(1));
  } catch {
    return;
  }
  document.getElementById(id)?.scrollIntoView();
}
