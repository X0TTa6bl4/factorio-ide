---
type: task
status: done
priority: high
created: 2026-12-24
updated: 2026-12-24
module: development-workflow
workflow: STRICT
parent: ../0000-development-workflow.md
predecessor: ../0001-task-_-configuration/0000-configuration.md
---

# 0013. Самостоятельный fix-up WF-01 перед 0002

[Решение WF-01](../../../docs/v2/stage-10-contract.md#уточнение-wf-01-после-0001-обязательно-с-0013) · [Команды и доказательства](../../../docs/v2/stage-10-acceptance.md) · [Исходная задача](../0001-task-_-configuration/0000-configuration.md)

## Основание

На версии 0001 с [PASS №3](../0001-task-_-configuration/media/0000/implementation/reviews/grok-0000-implementation-03.md) P(01) дал 6/6. Архитектурное ревью вернуло CHANGES_REQUIRED. A1 — принятие запрещённой политики в config.py. A2 — неполный конверт и неверные типы в envelope.py. A3 — постоянный счётчик и перезапись L1 в snapshot.py. A4 — пути и поиск корня в paths.py, repo.py и CLI. A5 — частичные проверки и подмена отсутствующего снимка в test_w01.py и w01_support.py. A6 — [сводка №1](../0001-task-_-configuration/media/0000/implementation/p01-summary.json) ссылается на [итог №3](../0001-task-_-configuration/media/0000/implementation/p01-green.json), локальная выборка отдельно не подтверждена.

Выдавать по --path этого корня. Отдельные TESTS и IMPLEMENTATION, новая область media. Только будущие изменения workflow.py, workflow_v2, тестов и вспомогательных данных по плану 0100. Сохранить действующую очередь, исходные постановки, фикстуры и историю 0001. Не вводить next, журнал, постоянный счётчик или новый механизм отчётов.

## Критерии

- [x] AC-01 — [W13-01. Политика и точные типы](tests/W13-01.md) — все варианты и контроли.
- [x] AC-02 — [W13-02. Конверт CLI и граница Git](tests/W13-02.md) — все варианты и контроли.
- [x] AC-03 — [W13-03. Неизменность снимков и доказательства](tests/W13-03.md) — все варианты и контроли.

## План

- [x] [0100. TESTS](./0100-tests.md)
- [x] [0200. Конфигурация и CLI](./0200-core.md)
- [x] [0300. Снимки и итоговая сверка](./0300-boundary.md)

## Приёмка

После 0300 обязательны P(01) и P(13), доказательства по вариантам, проверка нового манифеста и общий IMPLEMENTATION PASS. Состояние NOT_RUN. После close остановиться для повторного архитектурного ревью WF-01. Допуск к 0002 выдаёт старший архитектор по фактической версии.

Приёмка 0000 — [TESTS](./media/0000/tests/reviews/grok-0000-tests-06.md) · [IMPLEMENTATION](./media/0000/implementation/reviews/grok-0000-implementation-02.md) · [GREEN](./media/0000/implementation/0300-green.json)
