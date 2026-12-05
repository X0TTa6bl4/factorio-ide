---
type: task
status: done
priority: medium
created: 2026-12-04
updated: 2026-12-04
parent: ../0000-named-events-and-run-inspection.md
---

# Сквозная приёмка блоков событий, сетей и индексов

## Контекст

Новый синтаксис, фазы, доставка и таблица сходятся в одном рабочем пространстве и требуют общей проверки.

## Цель

Проверенные сквозные примеры и спецификации описывают одинаковый результат в редакторе, на сети и в коде событий.

## Границы

Входит результат этой задачи и его проверка. Контракты смежных задач перечислены в зависимостях. Реализация общего результата проверяется в задаче [0010](../0010-task-_-event-run-acceptance/0000-event-run-acceptance.md).

## Библиотека UI

- [Редактор блоков событий](../../../../ui/index.html#event-block-sample-preview) · [HTML](../../../../ui/components/event-block-editor.html)
- [Поле имени раздела](../../../../ui/index.html#section-name-preview) · [HTML](../../../../ui/components/section-name-field.html)
- [Метка индекса в коде](../../../../ui/index.html#runtime-index-preview) · [HTML](../../../../ui/components/runtime-combinator-index.html)
- [Таблица сигналов с раскрытием вкладов](../../../../ui/index.html#live-signals-preview) · [HTML](../../../../ui/components/live-signal-table.html)
- [Подсказки редактора](../../../../ui/index.html#editor) · [HTML](../../../../ui/components/suggest.html)
- [Строка диагностики](../../../../ui/index.html#feedback) · [HTML](../../../../ui/components/diagnostics.html)

## Управление выполнением

- `work-orchestrator-ru`
- `task-sdd-handoff-ru`

## Skills реализации

- `repo-orientation-ru`

## Skills проверки

- `ci-failure-fix` при воспроизводимом сбое.

## Политика тестирования

- Писать тесты: да, для новых контрактов и регрессий.
- Запускать тесты: да, целевые проверки средствами проекта через Docker.

## Спеки и текст MR

- Спеки: да, интеграционное обновление действующих спецификаций.
- Текст MR: нет.

## План

- [x] [0100 · Контрольный проект и проверка запуска](0100-scenario.md)
- [x] [0200 · Спецификации и примеры](0200-specs.md)

## Критерии приёмки

- [x] Сквозной сценарий подтверждает адреса, порядок, задержку сигналов, доставку сообщений и чтение публичного состояния.
- [x] На одном тике видны согласованные значение сигнала, источники и метки редактора. Сценарий включает ноль от компенсации вкладов.
- [x] Руководство, подсказки, библиотека и спецификации используют одинаковые термины, синтаксис и номера тиков.

## Проверка

Записать фактические результаты целевого Unit и браузерного прогонов через Docker и сохранить снимки широкого и узкого экранов в media этой задачи.

## Зависимости

[0004](../0004-task-_-event-tick-order/0000-event-tick-order.md), [0005](../0005-task-_-event-messages/0000-event-messages.md), [0006](../0006-task-_-events-editor-ui/0000-events-editor-ui.md), [0007](../0007-task-_-combinator-run-index/0000-combinator-run-index.md), [0008](../0008-task-_-network-contributions/0000-network-contributions.md), [0009](../0009-task-_-inline-signal-details/0000-inline-signal-details.md).
