---
type: task
status: done
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/contract/analyzer/program.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, test/fixtures/engine-events, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-analyzer.md
predecessor: ../0002-task-_-topology/0000-topology.md
created: 2026-12-26
updated: 2026-12-27
---

# 0035/0003. Подготовить Program из проверенного дерева событий

## Контракт

Начать после [0002](../0002-task-_-topology/0000-topology.md) и [0032/0001](../../0032-epic-_-engine-events/0001-task-_-event-program/0000-event-program.md). В тех же snapshot, change и analyze реализовать [декларации событий, разрешение и ограничения](../../../docs/v2/modules/engine/events.md#данные-и-разрешение). Здесь создаётся и проверяется Program v1 как данные. Не импортировать модуль, не вызывать constructor, main или пользовательские функции. Нативное исполнение и бюджеты по реальным переходам — [0006](../0006-task-_-execution/0000-execution.md).

- Сначала разобрать и проверить разрешённое подмножество JS в AST. Разрешать только описанные формы и допустимых получателей, запрещать произвольные вызовы и доступ к чужим данным. Статически известные нарушения отклонять при анализе. Для допустимых динамических ключей собственных данных подготовить обязательную проверку в месте доступа. Не разрешать динамические адреса устройств и сетей. Ответ на проверенный message.from разрешён.
- После построения обычных регистраций разрешить наследование и межраздельные имена. Обычный экземпляр имеет свой либо унаследованный main. Абстрактный и вспомогательный блок только со статическими функциями устройств не создают. Учитывать super и производный constructor. Привязки по месту исполнения конечного экземпляра, исходники по месту объявления. Проверить public, чтение и запись сетей, обращение к адресатам своего раздела и `Section.Name`. События выполняются в порядке дерева и кода. Внутри раздела обычные устройства до событий.
- В `program.modules` подготовить по разделам фрагменты одного нативного ES-модуля согласно [форме загрузки 0032](../../0032-epic-_-engine-events/0002-task-_-event-runtime/0000-event-runtime.md#допуск-и-загрузка). Создавать код только из проверенного AST с контролем доступа и [бюджета](../../../docs/v2/testing/performance.md#как-проверить-стоимость-событий). Нативные инструкции без исполнения тел на верхнем уровне, без интерпретатора, внешних библиотек или динамического вычисления исходной строки. generated в границах code конкретного фрагмента, original с точной D и диапазоном UTF-16. Учитывать соединяющие LF при обратном переходе. Подготовить [единственный экспорт events](../../../docs/v2/modules/engine/events.md#подготовленный-модуль-program-v1) на все фрагменты. Использовать контекст конечного экземпляра также для наследуемых методов. Исполнение проверяет 0006.
- Согласовать entries с Event один к одному, полями, явными peer, направлениями и всеми портами. Порядок по первому упоминанию, цвета red перед green, направления in перед out. Одинаковое обращение не размножает связь. При ошибках исключать частичную публикацию. Для schemeId сравнивать нормализованный AST и разрешённую семантику. Карта и позиции обновляются даже при сохранении schemeId.

## Критерии приёмки

- [x] C1. Неисполняемое построение, точные привязки и карта. AP-01–05, AP-13 в 0200.
- [x] C2. Язык, адреса и границы допуска. AP-06–11 в 0200.
- [x] C3. Эквивалентность и приёмка реальным Engine. AP-12, AP-14 в 0200.

## План

- [x] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [x] [0200. Подготовить нативный код и обратную карту без запуска](./0200-program.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).

## Наследуемый контекст

- [Контракт](#контракт)
- [Критерии приёмки](#критерии-приёмки)
- [Проверка](#проверка)
- [ANL-002](../../../docs/v2/modules/analyzer/README.md#anl-002)
- [ANL-004](../../../docs/v2/modules/analyzer/README.md#anl-004)
- [Данные и разрешение](../../../docs/v2/modules/engine/events.md#данные-и-разрешение)
- [API события](../../../docs/v2/modules/engine/events.md#api-события)
- [ENG-013](../../../docs/v2/modules/engine/events.md#eng-013)
- [ENG-015](../../../docs/v2/modules/engine/events.md#eng-015)
- [0032/0001. Контракт](../../0032-epic-_-engine-events/0001-task-_-event-program/0000-event-program.md#контракт)
- [0032/0002. Допуск и загрузка](../../0032-epic-_-engine-events/0002-task-_-event-runtime/0000-event-runtime.md#допуск-и-загрузка)
- [Как проверить стоимость событий](../../../docs/v2/testing/performance.md#как-проверить-стоимость-событий)
- [0032/0001/0100. Станция для положительного контроля](../../0032-epic-_-engine-events/0001-task-_-event-program/0100-tests.md#станция-для-положительного-контроля)
- [0032/0002/0100. Проверка подготовленной программы EW-01](../../0032-epic-_-engine-events/0002-task-_-event-runtime/0100-tests.md#проверка-подготовленной-программы-ew-01)
- [Program v1. Экспорт и вызовы нативного модуля](../../../docs/v2/modules/engine/events.md#подготовленный-модуль-program-v1)
