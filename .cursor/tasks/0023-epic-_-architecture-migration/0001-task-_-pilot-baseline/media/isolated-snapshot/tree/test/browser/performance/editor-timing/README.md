# Стенд замеров редакторов

Воспроизводимая матрица задержек для кода схемы и сценария событий на странице `pages/configure/`. Черновик изолирован в памяти вкладки; локальный прототип из `dev/artifacts/editor-timing/` не используется.

## Запуск

```sh
./dev/f-logic test:editor-timing
./dev/f-logic test:editor-timing -- --quick
./dev/f-logic test:editor-timing -- --phase=code --sizes=10,50
./dev/f-logic test:editor-timing -- --write-before
```

Полный замер perform/render схемы 200 и 1000 блоков (методика 0004, вне `test:full`):

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node test/browser/performance/editor-timing/revision-schema-perform.mjs

docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node test/browser/performance/editor-timing/revision-schema-perform.mjs --diagnostic
```

Повторная приёмка кнопки событий на **120 строках** с переносом (группа `20`, ширины 1024 и 390 px, три нажатия кнопки с отдельным лимитом попытки):

```sh
./dev/f-logic test:editor-timing -- --phase=events --sizes=20 --widths=1024,390 --reps=3
```

В `latest.json` у каждой UI-ячейки поля `formatButton` и `matrix` фиксируют фактическое число завершённых повторов и исход: `measured`, `skipped_matrix`, `timeout` или `error`. Кнопка и матрица UI выполняются в отдельных браузерных контекстах; при таймауте зависший контекст закрывается до следующей попытки. Лимит `--attempt-timeout-ms` применяется к обеим фазам (у каждой свой отсчёт). Колонка «Кнопка» в отчёте не подставляет опытный `oneInput`.

Проверка изоляции и таймаута матрицы (без ожидания полного лимита 900 с):

```sh
docker run --rm -v "$(pwd):/work" -w /work f-logic-dev node --test test/browser/performance/editor-timing/smoke.test.mjs
./dev/f-logic test:editor-timing -- --quick --attempt-timeout-ms=120000
```

Короткий режим `--quick` проверяет генераторы и один объём на редактор (10 комбинаторов и 12 строк событий), два повтора UI. Полная матрица без `--quick` измеряет объёмы 60/300/1200/4800 строк схемы и 12…4800 строк событий при ширинах 1024 px (с переносом и без) и 390 px (с переносом). UI на объёмах выше `--ui-max` (по умолчанию 1200 строк, для 4800 остаются только чистые функции) пропускается с записью в отчёт.

Сырые результаты: `dev/artifacts/editor-timing/latest.json`. Сводка для эпика: `media/before.md` в задаче 0001 (`--write-before` перезаписывает файл после прогона).

## Файлы

| Файл | Назначение |
|---|---|
| `fixtures.mjs` | Генераторы схемы и событий |
| `pure-timing.mjs` | Чистые функции без DOM |
| `browser-measure.mjs` | Playwright-замеры кнопки, ввода и `fl-editor-render` |
| `run-editor-timing.mjs` | Ручной прогон матрицы (не `*.test.mjs`) |
| `smoke.test.mjs` | Короткая детерминированная проверка стенда |

## Метрики UI

Для каждого сценария сохраняются медиана и максимум синхронного обработчика, суммы `fl-editor-render`, число сырых `input`, а также время до второго `requestAnimationFrame`. Стенд различает реальное форматирование и повтор тем же текстом и сверяет итоговый документ с результатом `formatConfiguration` / `formatEventSource` вне горячего замера.