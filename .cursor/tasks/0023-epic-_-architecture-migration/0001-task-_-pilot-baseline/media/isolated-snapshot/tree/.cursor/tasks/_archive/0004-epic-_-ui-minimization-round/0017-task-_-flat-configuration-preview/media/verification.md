# Проверка превью вложенной конфигурации 0004/0017

Дата: 2026-11-24. Образ `f-logic-dev:1.56.1`, Node.js 22 и Playwright 1.56.1 только в Docker. Грамматика, `src/config-format.js` и файл схемы не менялись. Порядок полей берётся из текста, имена типов не вводились: это остаётся у 0022, форматирование исходника — у 0024.

## Где показывается псевдокод

- Меню у каретки: `pages/caret-complete.js` рисует `display` пункта и блок `.fl-suggest__preview` из `preview`. Вставка идёт через `insert`.
- Данные подсказок: `src/config-editor.js` (`suggestions`) и показ `src/config-preview.js`.
- Образец каталога: `ui/components/code-editor.html`, блок «Превью операндов без фигурных скобок». Соседние `<pre>` и textarea остаются синтаксисом со скобками.
- `ui/components/suggest.html` показывает имена полей, без вложенной записи.
- Текст `#document`, слой подсветки, руководство по синтаксису и сниппеты вставки скобки сохраняют.

## Прогоны

Из корня проекта, код 0:

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  test/unit/editor/config-preview.test.mjs \
  test/unit/editor/inline-completion.test.mjs
```

Итог: 17 тестов, 0 падений, `duration_ms` 211.

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  test/unit/editor/network-editing.test.mjs \
  test/unit/editor/configuration-editor.test.mjs
```

Итог: 51 тест, 0 падений, `duration_ms` 250.

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  test/unit/docs/guide-samples.test.mjs
```

Итог: 2 теста, 0 падений, `duration_ms` 189.

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  --test-name-pattern "превью вложенной конфигурации" \
  test/browser/configure-page.test.mjs
```

Итог: 1 тест, 0 падений, `duration_ms` 804. Ширина окна 320 px, адрес `/factorio-ide/`.

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  --test-name-pattern "набор в незаконченном тексте|каретка обновляет путь|сетевое имя завершается|структурная вставка ведёт" \
  test/browser/configure-page.test.mjs
```

Итог: 4 теста, 0 падений, `duration_ms` 6127. Все команды завершились с кодом 0.

Проверено:

- `Arithmetic` с двумя операндами показывает `left_operand` / `right_operand` и маски `red` / `green` без `{}`. Одинаковые поля стоят под разными ключами.
- Массив `conditions` разделяет элементы пустой строкой; `when_true` и вложенный `filters` сохраняют порядок и значения. Квадратные скобки массива остаются.
- Строка `"{скобки}"` и комментарий `// {заметка}` не теряют скобки. Пустой `state: {}` остаётся ключом `state:`.
- `display` сегмента — `SUM`, `insert` — `Arithmetic.Operation.SUM`. Выбор подсказки не подменяет документ плоским превью: операнды в textarea остаются со скобками.
- На 320 px превью переносится (`pre-wrap`, `overflow-wrap: anywhere`) и не шире меню.
