---
type: task
status: done
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/module/analyzer/assistance.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, test/fixtures/engine-events, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-analyzer.md
predecessor: ../0003-task-_-program/0000-program.md
created: 2026-12-26
updated: 2026-12-27
---

# 0035/0004. Дать локальные подсказки и форматировать оба документа

## Контракт

После [0003](../0003-task-_-program/0000-program.md) открыть через `src/analyzer/index.js` фабрику `createAssistant({catalog}) → Result` с теми же правилами языка и Catalog. Отдельный экземпляр для локального зеркала. Синхронные методы возвращают Result, длительные — Promise с Result. [ANL-005](../../../docs/v2/modules/analyzer/README.md#anl-005), [EDT-002](../../../docs/v2/modules/editor/README.md#edt-002) и [формы данных](../../../docs/v2/modules/project/contract.md#analyzer--editor-engine-и-application) задают стык.

### Подтверждение префикса

- `snapshot` и `change` получают подтверждённую базу в формах 0002. `input(Scope & D & {localSeq:pos,edits:Edit+})` меняет только видимый текст по порядку местных операций начиная с 1. До ввода localSeq=0. Сохранять независимые последовательности для обоих видов и разделов. `pending(Scope & Doc & {operationId,through:pos})` фиксирует включённый в очередной пакет префикс по localSeq до отправки Project.apply. Успех обеих команд — null. В одном документе допустим один такой пакет. Отдельный ввод остаётся доступным.
- Сначала подтвердить pending у EditorWorker. При отказе установки не отправлять apply и не терять ввод. По соответствующему change снять только подтверждённый префикс, продвинуть D и сохранить оставшийся локальный текст. При тождественном результате change нет. Вызывающий передаёт `settle(Scope & Doc & {operationId,result})` с фактическим решением Project через клиентский порт. Успех settle — null. Решение с changed=true и прямое change могут прийти в любом порядке. Одно применение подтверждённого префикса, один переход D. У changed=false снят только префикс, D прежняя. Подмена ID или старый ответ не продвигают базу.
- Ошибка либо разрыв прерывают продвижение до сверки с владельцем. Не считать потерянный ответ отказом и не дублировать текст. При подтверждённом change потеря клиентского ответа не откатывает зеркало. Неоднозначный остаток сохранить до решения по конфликту. Полная работа с историей, реальным буфером, конфликтом и повтором — [0036](../../0036-epic-_-editor/0000-editor.md).
- `index(R & {analysisId,symbols})` принимает точную публикацию той же R, `index(R & {analysisId:null})` отзывает её. Успех null. Не передавать Definition. При отставании D, другой сессии и отсутствии подходящей публикации не использовать неподтверждённые связи.

### Вызовы помощи

`highlight(Cursor,Span)`, `complete(Cursor,analysisId|null)`, `validate(Cursor)`, `format(Cursor,settings)` работают по текущему видимому вводу. Полный текст им не передавать повторно. Для highlight запрошенный Span уже включает запас видимости, не выходить за него. Результат привязан к точному D, localSeq, позиции и requestId. Подсказка возвращает одно корректное replace и абсолютную позицию caret после вставки. Использовать актуальные операции, допустимые по типу и заполненным полям, поиск без учёта регистра, каноническую вставку и категории Catalog. Недавние варианты, клавиши и касания принадлежат Editor.

Настройки явного форматирования в [Q30](../../0041-epic-_-acceptance/0000-acceptance.md#вопросы-владельцу). В line одноуровневые поля идут в строку, в fields каждое с новой строки, в custom перенос перед полем из breaks. Сохранять комментарии, порядок исполнения и обязательные переносы. Штатный отступ табуляцией. При невозможности разобрать синтаксис возвращать invalid-syntax без правки. После принятой замены повторный format выдаёт [].

## Критерии приёмки

- [x] C1. Категории, операции, автодополнение и видимые имена. AH-01–06 в 0200.
- [x] C2. Диапазоны, диагностика, версии и неподтверждённый ввод. AH-07–10 в 0200. Порядок транспортных решений в AW 0005.
- [x] C3. Явное форматирование с сохранением смысла и комментариев. AH-11–14 в 0200.

## План

- [x] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [x] [0200. Вернуть актуальное локальное решение](./0200-assistance.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).

## Наследуемый контекст

- [Контракт](#контракт)
- [Подтверждение префикса](#подтверждение-префикса)
- [Вызовы помощи](#вызовы-помощи)
- [Критерии приёмки](#критерии-приёмки)
- [Проверка](#проверка)
- [ANL-002](../../../docs/v2/modules/analyzer/README.md#anl-002)
- [ANL-005](../../../docs/v2/modules/analyzer/README.md#anl-005)
- [ANL-007](../../../docs/v2/modules/analyzer/README.md#anl-007)
- [EDT-002](../../../docs/v2/modules/editor/README.md#edt-002)
- [Editor ↔ Application](../../../docs/v2/modules/project/contract.md#editor--application)
- [Язык и адресация](../../../docs/v2/stage-4-analysis.md#язык-и-адресация)
- [0035/0002. Контракт](../0002-task-_-topology/0000-topology.md#контракт)
- [0028. Допуск канала](../../0028-epic-_-catalog/0000-catalog.md#допуск-канала)
- [0035/0001/0100. Тест-кейсы](../0001-task-_-configuration/0100-tests.md#тест-кейсы)
- [0035/0002/0100. Тест-кейсы](../0002-task-_-topology/0100-tests.md#тест-кейсы)
- [0035/0003/0100. Тест-кейсы](../0003-task-_-program/0100-tests.md#тест-кейсы)
