# Проверка структуры блоков 0004/0023

Дата: 2026-11-24. Образ `f-logic-dev:1.56.1`, Node.js 22 в Docker.

## Что разбирается

`src/config-blocks.js` считает границы по токенам `tokenize` из `src/config-grammar.js`. Отдельного значения он не исполняет и вторую грамматику не заводит.

- Объект, массив и вызов хранят открывающую и закрывающую скобки, вложенные блоки и границу `exact`, `incomplete` или `ambiguous`.
- Поле хранит диапазоны имени, двоеточия, значения и запятой своего уровня. Вложенные скобки и разделители внешнее поле не режут.
- Строка и комментарий, включая экранирование, не становятся границами.
- Пропущенное значение оставляет `valueRange: null`. Неверная пара не назначает чужую скобку точным концом. Соседнее целое поле остаётся.
- Тип берётся из `src/config-schema.js`, когда слот называет один контракт или поля выбирают один вариант. Пустой операнд `Operand | OperandConst` остаётся `type: null` и `typeStatus: "ambiguous"`. Голый `{ foo: 1 }` остаётся `unknown`.
- `blocksFor(analysis, revision)` возвращает `null`, если revision другая. Редактор после правки не отдаёт старый снимок. Подчёркивание и «К месту» читают диагностику текущей revision.

Подсказки берут контекст каретки из этого разбора. Форматирование отказывается, если граница блока неточная, и печатает имя поля по его диапазону. Проверка конфигурации возвращает тот же снимок в `structure`.

## Прогоны

Из корня проекта.

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  test/unit/editor/config-blocks.test.mjs \
  test/unit/editor/config-format.test.mjs \
  test/unit/editor/inline-completion.test.mjs \
  test/unit/editor/config-types.test.mjs \
  test/unit/editor/configuration-editor.test.mjs
```

Итог: 64 теста, 0 падений, код выхода 0. После удаления неиспользуемых констант подсказок повтор `config-blocks.test.mjs` и `inline-completion.test.mjs`: 21 тест, 0 падений, код выхода 0.

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  test/unit/editor/editor-status.test.mjs \
  test/unit/editor/code-paint.test.mjs \
  test/unit/docs/guide-samples.test.mjs \
  test/unit/editor/config-preview.test.mjs
```

Итог: 12 тестов, 0 падений, код выхода 0.

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  --test-name-pattern "подчёркивание остаётся" \
  test/browser/configure-page.test.mjs
```

Итог: 1 тест, 0 падений, код выхода 0. В странице configure ошибочная строка `"5"` подчёркнута сама, начало `Arithmetic` нет. После замены на целое подчёркивание исчезает, `data-revision` статуса меняется, старой ссылки «К месту» нет.

Полный `test/unit` и весь `configure-page.test.mjs` в этом прогоне не запускались.
