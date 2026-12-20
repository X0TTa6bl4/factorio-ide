/** Карточка ошибки опубликованной границы. Заголовок задаёт страница, переход к коду — нет. */

export function circuitBoundaryTitle(code) {
  if (code === "unsupported-mode" || code === "unsupported-operation" || code === "unsupported-case") {
    return "Неподдержанный режим";
  }
  return "Ошибка прогона";
}

export function debuggerBoundaryTitle(code) {
  if (code === "unsupported-case" || code === "unsupported-mode" || code === "unsupported-operation") {
    return "Неподдержанный режим";
  }
  if (code.startsWith("invalid-") || code === "mixed-operand" || code === "missing-operand") {
    return "Неверная конфигурация";
  }
  return "Ошибка прогона";
}

export function showBoundaryNotice(host, item, { icon, titleFor }) {
  host.replaceChildren();
  if (!item) {
    const note = document.createElement("p");
    note.className = "fl-muted";
    note.textContent = "Ошибок опубликованной границы нет.";
    host.append(note);
    return;
  }
  const notice = document.createElement("div");
  notice.className = "fl-notice fl-notice--error";
  const body = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = titleFor(item.code);
  const meta = document.createElement("p");
  meta.className = "fl-notice__meta";
  const parts = [`код ${item.code}`];
  if (item.deviceId) parts.push(`блок ${item.deviceId}`);
  if (item.tick !== "") parts.push(`тик ${item.tick}`);
  meta.textContent = parts.join(" · ");
  const message = document.createElement("p");
  message.textContent = item.message;
  body.append(title, meta, message);
  notice.append(icon.content.cloneNode(true), body);
  host.append(notice);
}
