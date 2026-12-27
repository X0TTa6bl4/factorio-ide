---
type: task
status: planned
priority: medium
workflow: STANDARD
checks: suite, architecture, registry, full, audit
files: src, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, test/fixtures/engine-events, dev/versions.env, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, test/fixtures/engine-history, test/unit/signal-catalog, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18, dev/check-coverage.mjs
parent: ../0000-engine-history.md
predecessor: ../0004-task-_-scheduler/0000-scheduler.md
created: 2026-12-26
updated: 2026-12-26
---

# 0033/0005. Приёмка Engine

[Границы эпика](../0000-engine-history.md) · [Матрица V2](../../../docs/v2/testing/cases.md) · [Команды](../../../../dev/README.md#выборочный-запуск)

## Контракт

После [0004](../0004-task-_-scheduler/0000-scheduler.md) на проверенной версии. Единая приёмка фактической версии. Новые тесты и продуктовые правки выполняют владельцы своих задач. Сверить актуальность context всех дочерних ID, провести повторные проверки затронутых входов по [порядку эпика](../0000-engine-history.md#приёмка-версии).

## Критерии приёмки

- [ ] A1. ENG-004–005 и 009–012. E01–E07, E11–E12 на всей принятой версии с обоими профилями
- [ ] A2. E09–E10, K07–K08. Ветвление, ошибка на 75, перенос и новый запуск
- [ ] A3. E08, K15. Эталон, планировщик и передача при неизменной сумме
- [ ] A4. Измеренный результат на неизменённой базе и достаточность покрытия

- [ ] A5. Все принятые без отдельного решения владельца варианты по 0028–0033 собраны в [журнале](../../0041-epic-_-acceptance/0000-acceptance.md#вопросы-владельцу). Дана оценка влияния каждого на код и потребителей.

## Проверка

- `suite` — `./dev/f-logic --timeout 1800 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/unit/signal-catalog/chooser-review.test.mjs --file test/unit/signal-catalog/contract.test.mjs --file test/unit/signal-catalog/errors.test.mjs --file test/unit/signal-catalog/format.test.mjs --file test/unit/signal-catalog/runtime-evidence.test.mjs --file test/unit/signal-catalog/snapshot.test.mjs`
- `architecture` — `./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs`
- `registry` — `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"`
- `full` — `./dev/f-logic --timeout 1800 test:full`

В suite обязательны все имена всех выбранных файлов, включая контроли. Сверить с планами ниже и принятыми наборами 0028–0032. Архитектура и RUN-F4 идут отдельными командами. Полный прогон обязателен на конечной версии, без пропусков, отмен и скрытых повторов.

- [0001. История](../0001-task-_-history/0100-tests.md#итоговый-green)
- [0002. Снимки](../0002-task-_-checkpoint/0100-tests.md#итоговый-green)
- [0003. Эталон и версия A](../0003-task-_-baseline/0100-tests.md#итоговый-green)
- [0004. Планировщик и стоимость шага](../0004-task-_-scheduler/0100-tests.md#итоговый-green)

### Ручная проверка audit

- A1. Сверить входы и исполнение 0029–0032 через прямой Engine и SimulationWorker с настоящим EventWorker для событий. Сопоставить результаты шагов, ошибки, отмену и потерю подтверждения. От вызывающего изолированного порта отделить реальные проверки через Application. Программный текст, редактор и панели проверяют следующие эпики.
- A2. Проверить HB и HC на активном и потерянном экземпляре. Проследить конкретные сообщения, поля, удержание, два случайных значения и переходы 74 с ERR → 74 → 73 → 74. В успешном сценарии 75 даёт B=9, на 76 B исчезает. Убедиться, что constructor не повторился при восстановлении и выполнен при новом запуске.
- A3. Повторить HR и HS, проверить независимые ручные ожидания, 20 семян, контроль ложного успеха, число активаций и раздельные затраты для P06. При действующей базе исключить затирание вкладов и скрытый полный обход в любой стадии от готовой дельты до получателя.
- A4. Проверить [методику и серию A](../0003-task-_-baseline/0100-tests.md#измерения), сравнение с конечным B на той же версии, сырые ряды и причины отбраковок. Сверить все исходники с реально загруженными в отдельных процессах и Worker, привязать каждую ветвь к проверке и пробелам. Отдельно оценить остаток ресурсов, стоимость шага и объём сообщений. Не складывать проценты разных прогонов.

- A5. Сопоставить решения ревью и спорные случаи с журналом, отметить, как проверен каждый рабочий вариант. Предъявить открытые вопросы владельцу по окончании работ над движком. Допуск технической версии Engine не означает финальную приёмку этапа 14.

По одному результату на пункт audit с указанием входа, наблюдения, контрпримера, версии и основания вывода. Привязать замеры и отчёты к ревизии, приложить перечень фактически исполненных тестов и журнал каждого запуска в `media/0000/`. Предъявить независимому ревью и затем архитектору. Непроверенное явно отметить.

## Наследуемый контекст

- [0033. Критерии приёмки](../0000-engine-history.md#критерии-приёмки)
- [0033/0001/0100. Итоговый GREEN](../0001-task-_-history/0100-tests.md#итоговый-green)
- [0033/0002/0100. Итоговый GREEN](../0002-task-_-checkpoint/0100-tests.md#итоговый-green)
- [0033/0003/0100. Итоговый GREEN](../0003-task-_-baseline/0100-tests.md#итоговый-green)
- [0033/0003/0100. Измерения](../0003-task-_-baseline/0100-tests.md#измерения)
- [0033/0003/0100. Состав](../0003-task-_-baseline/0100-tests.md#состав)
- [0033/0003/0100. Версии и протокол](../0003-task-_-baseline/0100-tests.md#версии-и-протокол)
- [0033/0004/0100. Итоговый GREEN](../0004-task-_-scheduler/0100-tests.md#итоговый-green)
- [Engine и события](../../../docs/v2/testing/cases.md#engine-и-события)
- [Обязательные структурные бюджеты](../../../docs/v2/testing/performance.md#обязательные-структурные-бюджеты)
- [Методика сравнения](../../../docs/v2/testing/performance.md#методика-сравнения)
- [TST-007](../../../docs/v2/testing/acceptance.md#tst-007)
- [TST-008](../../../docs/v2/testing/acceptance.md#tst-008)
- [TST-009](../../../docs/v2/testing/acceptance.md#tst-009)
- [0033/0001. Контроль HB-00](../0001-task-_-history/0100-tests.md#до-реализации)
- [0033/0002. Контроль HC-00](../0002-task-_-checkpoint/0100-tests.md#до-реализации)
- [0033/0003. Контроль HR-00](../0003-task-_-baseline/0100-tests.md#до-реализации)
- [0033/0004. Контроль HS-00](../0004-task-_-scheduler/0100-tests.md#до-реализации)
- [0033/0001. Сопоставление с HIST](../0001-task-_-history/0100-tests.md#проверки)
