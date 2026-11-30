# Проверка именованных типов 0004/0022

Дата: 2026-11-24. Образ `f-logic-dev:1.56.1`, Node.js 22 в Docker. Игровая семантика веток не менялась: порядок ключей в объекте на расчёт не влияет.

## Каталог

Единый источник — `src/config-schema.js`, `OBJECT_TYPES`. Имена взяты из уже принятых контрактов: `Operand`, `OperandConst`, `SignalCount`. Ветка сравнивающего названа `SignalOutput`, потому что в API это отдельный выходной тип. Похожие поля не слиты:

- `Operand` и копирующий `SignalOutput` — `red`, `green`, `signal`, но чтение операнда и публикация выхода различаются.
- `SignalCount` и фиксированный `SignalOutput` — `signal`, `constant`, но у количества канала метасигнал запрещён.
- `OperandConst` и числовой `SelectorIndex` — одно поле `constant`, но это операнд и ранг выбора.

Порядок формы с цветом: `red`, `green`, `signal`. Маскированный выход добавляет `constant` в конце. Фиксированный без маски остаётся `signal`, `constant`.

Подсказки оставшихся полей, форматирование и `signalOutputIssue` читают этот каталог. Сравнивающий вызывает `signalOutputIssue` до разбора значений. Конструкторы типов в тексте схемы не появились.

## Прогоны

Из корня проекта, код 0:

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  test/unit/editor/config-types.test.mjs \
  test/unit/editor/config-format.test.mjs \
  test/unit/editor/inline-completion.test.mjs \
  test/unit/editor/config-preview.test.mjs \
  test/unit/docs/guide-samples.test.mjs \
  test/unit/runtime/decider.test.mjs
```

Итог первого прогона: 50 тестов, 1 падение. Падал только новый тест якорей: `JSON.stringify` экранирует кавычки в `data-doc-target`. Проверка переведена на имена якорей. Повтор вместе с редактором, арифметическим, постоянным и событийным:

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  test/unit/editor/config-types.test.mjs \
  test/unit/editor/configuration-editor.test.mjs \
  test/unit/runtime/event.test.mjs \
  test/unit/runtime/constant.test.mjs \
  test/unit/runtime/arithmetic.test.mjs
```

Итог: 85 тестов, 0 падений, `duration_ms` 1075. Код выхода 0.

## Руководство в браузере

Открыт `http://127.0.0.1:4173/pages/docs/index.html#types` на уже запущенном `./dev/f-logic serve`. Страница собралась: неизвестный `data-doc-target` иначе прерывает скрипт. Статья «Типы объектов» видна, у `SignalOutput` указано `SignalOutput[] | null` и три варианта. Переход «Сравнивающий» открыл `#decider`. Ссылка `SignalOutput` из этой статьи открыла `#types-signal-output`.

Превью подсказки по-прежнему показывает порядок полей из текста. После форматирования копирования текст и превью идут `red`, `green`, `signal`.

У `Selector.day_length` подсказка сигнала появилась: поле читается как канал, раньше список его не предлагал. Расчёт выбирающего не менялся.
