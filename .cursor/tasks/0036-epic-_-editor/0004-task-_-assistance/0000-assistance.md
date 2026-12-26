---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/project/contract.md, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles, ui/README.md
tests: test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/ui-component/editor/assistance.test.mjs, test/fixtures/editor, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, ui/tests, ui/fixtures/editor, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-editor.md
predecessor: ../0003-task-_-sync/0000-sync.md
created: 2026-12-26
updated: 2026-12-26
---

# 0036/0004. Применить текущую подсказку и форматирование

## Контракт

Подключить [помощь 0035](../../0035-epic-_-analyzer/0004-task-_-assistance/0000-assistance.md#вызовы-помощи) к полю [0002](../0002-task-_-window/0000-window.md#окно) и [подтверждению 0003](../0003-task-_-sync/0000-sync.md#подтверждение-пакета). Язык, связи и замены определяет Analyzer. Editor запрашивает актуальный результат, показывает его и принимает только для того же Scope, D, localSeq, позиции, запроса и подключения. Для сетевой помощи дополнительно сверить R и analysisId. Неподтверждённый индекс недоступен. Устаревшие ответы не меняют поле, меню, диагностику или фокус.

- По [EDT-004](../../../docs/v2/modules/editor/README.md#edt-004) и [4.7](../../../docs/v2/stage-4-analysis.md#47-editor) клавиши, указатель и касание используют одно действие. Строка меню показывает каноническое имя слева и русскую подпись справа. Поддержать категории и недавний выбор только среди допустимых для текущего запроса. Сохранять доступное имя и состояние, активный пункт и его видимость. Отрисовка сама не делает выбор и не запрашивает повторный анализ.
- Принимать фактическую replace и caret от Analyzer. Не дописывать второй разделитель и не проверять синтаксис в DOM. Каждое подтверждённое completion или format идёт через один input и свою группу. Для длинного форматирования держать Edit в фоне, передавать решение по текущему запросу и окну. Во время композиции запрещены замены. Ручная правка и вставка не запускают форматирование.
- Сохранить единое [расписание](../../0035-epic-_-analyzer/0005-task-_-workers/0000-workers.md#расписание), не вводить второй таймер или собственный полный разбор. Ошибка даёт переход по принятому Source, прежняя корректная топология доступна только с явной пометкой устаревания, без старых текущих значений. Здесь проверить модель и callback перехода к документу, полноценную панель и допуск к симуляции проверить на рабочих страницах позднее.
- Повторить состояния в [каталоге](../0002-task-_-window/0000-window.md#каталог) с тем же view.js и общими чистыми данными, журналировать принятый ключ, источник и вид действия. Удалить дублирующий путь обработки меню там, где теперь действует реальный модуль. Отдельные статические образцы сохранить.

## Критерии приёмки

- [ ] C1. Меню, распознаваемая вставка и фильтрация по текущему адресу. EM-01–08 в 0200.
- [ ] C2. Форматирование обоих документов, навигация, подсветка и запоздалая выдача. EM-09–14 в 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Выбрать и вставить актуальную подсказку](./0200-menu.md)
- [ ] [0300. Принять форматирование и переход](./0300-format.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
