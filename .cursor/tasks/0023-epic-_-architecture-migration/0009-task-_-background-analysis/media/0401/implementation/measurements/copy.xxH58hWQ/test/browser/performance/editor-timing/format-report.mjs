/** Текстовый отчёт серии замеров редактора. */

const FORMAT_STATUS_LABELS = {
  skipped_matrix: "пропуск матрицы",
  timeout: "таймаут",
  error: "ошибка",
};

function val(row, key, index = 0) {
  if (key === "format" && row?.formatButton && row.formatButton.status !== "measured") {
    const tag = FORMAT_STATUS_LABELS[row.formatButton.status] ?? row.formatButton.status;
    const attempts = row.formatButton.attempted ? `, ${row.formatButton.attempted} попыт.` : "";
    return `— (${tag}${attempts})`;
  }
  if (key !== "format" && row?.matrix?.status && row.matrix.status !== "measured") {
    const tag = FORMAT_STATUS_LABELS[row.matrix.status] ?? row.matrix.status;
    const attempts = row.matrix.attempted ? `, ${row.matrix.attempted} повтор.` : "";
    return `— (${tag}${attempts})`;
  }
  const med = row?.[key]?.median;
  if (!med || med[index] == null || Number.isNaN(med[index])) return "—";
  const attempts = key === "format" && row?.formatButton?.status === "measured" && row.formatButton.completed
    ? ` [${row.formatButton.completed}/${row.formatButton.attempted}]`
    : "";
  return `${String(med[index]).replace(".", ",")}${attempts}`;
}

function areaLabel(row) {
  const wrap = row.wrap ? "с переносом" : "без переноса";
  return `${row.width}, ${wrap}`;
}

function pureCell(timing) {
  if (!timing || Number.isNaN(timing.m)) return "—";
  return String(timing.m).replace(".", ",");
}

export function buildBeforeMarkdown({
  command,
  appSha,
  harnessVersion,
  environment,
  samples,
  skipped = [],
}) {
  const lines = [];
  lines.push("# Серия «до» — редакторы f logic", "");
  lines.push(`Команда: \`${command}\``);
  lines.push(`SHA приложения: \`${appSha}\``);
  lines.push(`Версия сценария стенда: \`${harnessVersion}\``);
  lines.push(`Окружение: ${environment.browser}; Node ${environment.node}; Playwright ${environment.playwright}`);
  lines.push(`Повторов UI (цель): ${environment.reps}; прогрев чистых функций: ${environment.pureWarm}`);
  lines.push("");
  lines.push("Цифры в миллисекундах: медиана синхронного обработчика и до второго `requestAnimationFrame` там, где есть UI-замер. Сырые JSON — в `dev/artifacts/editor-timing/`.");
  lines.push("");

  const codeUi = samples.filter((row) => row.kind === "ui" && row.view === "code");
  if (codeUi.length) {
    lines.push("## Код комбинаторов", "");
    lines.push("| Строк | Область | Кнопка | Повтор без изменений | Один символ | Замена текста | До 2-го кадра после кнопки | До 2-го кадра после символа |");
    lines.push("|---:|:---|---:|---:|---:|---:|---:|---:|");
    for (const row of codeUi) {
      lines.push(`| ${row.lines} | ${areaLabel(row)} | ${val(row, "format")} | ${val(row, "unchanged")} | ${val(row, "input")} | ${val(row, "paste")} | ${val(row, "format", 1)} | ${val(row, "input", 1)} |`);
    }
    lines.push("");
  }

  const codePure = samples.filter((row) => row.kind === "pure" && row.view === "code");
  if (codePure.length) {
    lines.push("### Чистые функции схемы", "");
    lines.push("| Строк | Символов | Токены | Парсер | Блоки | Проверка | Подсветка | Форматтер |");
    lines.push("|---:|---:|---:|---:|---:|---:|---:|---:|");
    for (const row of codePure) {
      const pure = row.pure;
      lines.push(`| ${row.lines} | ${row.chars.toLocaleString("ru-RU")} | ${pureCell(pure.tokenize)} | ${pureCell(pure.parse)} | ${pureCell(pure.blocks)} | ${pureCell(pure.check)} | ${pureCell(pure.syntaxColors)} | ${pureCell(pure.format)} |`);
    }
    lines.push("");
  }

  const eventsUi = samples.filter((row) => row.kind === "ui" && row.view === "events");
  if (eventsUi.length) {
    lines.push("## Код событий", "");
    lines.push("| Строк | Область | Кнопка | Повтор без изменений | Один символ | Замена текста | Один `input` | До 2-го кадра после кнопки | input при кнопке |");
    lines.push("|---:|:---|---:|---:|---:|---:|---:|---:|---:|");
    for (const row of eventsUi) {
      lines.push(`| ${row.lines} | ${areaLabel(row)} | ${val(row, "format")} | ${val(row, "unchanged")} | ${val(row, "input")} | ${val(row, "paste")} | ${val(row, "oneInput")} | ${val(row, "format", 1)} | ${val(row, "format", 3)} |`);
    }
    lines.push("");
  }

  const eventsPure = samples.filter((row) => row.kind === "pure" && row.view === "events");
  if (eventsPure.length) {
    lines.push("### Чистые функции событий", "");
    lines.push("| Строк | Символов | Форматтер | Подсветка |");
    lines.push("|---:|---:|---:|---:|");
    for (const row of eventsPure) {
      lines.push(`| ${row.lines} | ${row.chars.toLocaleString("ru-RU")} | ${pureCell(row.pure.format)} | ${pureCell(row.pure.syntaxColors)} |`);
    }
    lines.push("");
  }

  if (skipped.length) {
    lines.push("## Пропуски и ограничения", "");
    for (const item of skipped) lines.push(`- ${item}`);
    lines.push("");
  }

  return `${lines.join("\n")}\n`;
}