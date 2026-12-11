/** Страница примеров: относительные ссылки и диагностика отсутствующего ресурса. */

import { trainExampleDraft } from "../../src/train-example.js";
import { EVENT_DEMO } from "../release.js";

const body = document.querySelector("#demo-rows");
const status = document.querySelector("#demo-status");
const detail = document.querySelector("#demo-detail");

function cell(text, label) {
  const item = document.createElement("td");
  item.textContent = text;
  if (label) item.dataset.label = label;
  return item;
}

function addRow(title, kinds, expect, href, fileName) {
  const row = document.createElement("tr");
  row.className = "fl-demo-row";
  const name = document.createElement("td");
  name.className = "fl-demo-name";
  const label = document.createElement("span");
  label.textContent = title;
  const link = document.createElement("a");
  link.className = "fl-demo-open";
  link.href = href;
  link.textContent = fileName ? "Скачать проект" : "Открыть";
  if (fileName) link.download = fileName;
  name.append(label, link);
  row.append(name, cell(kinds, "Устройства"), cell(expect, "Ожидание"));
  body.append(row);
}

async function loadDemos() {
  try {
    const { SCHEME_IDS, schemeMeta } = await import("../debugger/schemes.js");
    body.replaceChildren();
    for (const id of SCHEME_IDS) {
      const meta = schemeMeta(id);
      addRow(meta.title, meta.kinds, meta.expect, `../debugger/index.html?scheme=${id}`);
    }
    addRow(
      EVENT_DEMO.title,
      EVENT_DEMO.kinds,
      EVENT_DEMO.expect,
      "../event/index.html",
    );
    const trainFile = new Blob([trainExampleDraft()], { type: "application/json" });
    addRow(
      "Поезда с прерываниями",
      "Два события поездов, глобальные сети",
      "Погрузка и поездка в депо начинаются на тике 2. Откройте файл через «Загрузить копию» в редакторе.",
      URL.createObjectURL(trainFile),
      "f-logic-trains.json",
    );
    status.textContent = "Готово";
    status.dataset.state = "ready";
    detail.textContent = "Модули примеров загружены. Ожидаемые границы тиков записаны в таблице.";
  } catch (error) {
    status.textContent = "Ошибка";
    status.dataset.state = "failed";
    detail.textContent = `Не удалось загрузить модули: ${error instanceof Error ? error.message : String(error)}`;
  }
}

loadDemos();

document.querySelector("#probe-missing").addEventListener("click", async () => {
  const diagnostic = document.querySelector("#missing-diagnostic");
  const url = new URL("./absent.js", document.baseURI);
  diagnostic.textContent = "Запрос отправлен.";
  try {
    const response = await fetch(url);
    const payload = (await response.text()).trim();
    diagnostic.textContent = response.ok
      ? `Ресурс ${url.pathname} неожиданно доступен.`
      : `Ресурс не найден: ${response.status} ${url.pathname}. ${payload || "Нет тела ответа"}. Это отсутствие файла, а не совместимость с Factorio.`;
  } catch (error) {
    diagnostic.textContent = `Не удалось запросить ресурс: ${error instanceof Error ? error.message : String(error)}`;
  }
});
