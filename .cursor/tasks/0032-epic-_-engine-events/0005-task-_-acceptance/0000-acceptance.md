---
type: task
status: planned
priority: medium
workflow: STANDARD
checks: suite, architecture, registry, full, audit
files: src/catalog, src/engine, src/application, src/workers, dev/architecture-import-boundaries.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/fixtures/workers, test/fixtures/engine-events, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/versions.env, test/unit/signal-catalog, dev/check-coverage.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ../0000-engine-events.md
predecessor: ../0004-task-_-event-faults/0000-event-faults.md
created: 2026-12-26
updated: 2026-12-26
---

# 0032/0005. Приёмка событий и изоляции

## Контракт

Принять [объём 0032](../0000-engine-events.md#критерии-приёмки) на одном проверенном состоянии дерева. Сверить версии всех четырёх задач и шагов после последней правки общего входа по [правилам эпика](../0000-engine-events.md#версии-и-продолжение). При несовпадении вернуть результат связанной задаче. Дополнительная реализация и новые тесты сюда не входят.

## Критерии приёмки

- [ ] C1. Пять типов, один главный вызов, согласованные данные и почта. EP-01–EP-10, DC-08, EW-01–EW-04, EV-01–EV-14.
- [ ] C2. На отказе 75 сохранена вся граница 74. Проверены обе стороны commit, дубли, исходы lost и отсутствие повтора. EF-01–EF-14.
- [ ] C3. Изоляция подтверждена для испытательного окружения на реальном Worker. Защита, бюджет и внешний таймаут различимы. EP-01–EP-10, EW-01–EW-14, EF-03–EF-14.
- [ ] C4. suite, architecture, registry, full, audit завершены без пропусков. Зафиксированы фактические версии, покрытие и ограничения.

## Проверка

Выполнить последовательно из корня по [правилам тестирования](../../../skills/testing-ru/SKILL.md). `suite` — 26 файлов целиком. На входе [22 файла из 0031](../../0031-epic-_-workers/0006-task-_-acceptance/0000-acceptance.md#проверка), включая актуальные EC-08, DC-08 и 6 файлов регрессии исходного снимка. Добавить 56 тестов 0032, в том числе четыре контроля. Ещё два архитектурных сценария EA-01 и EA-02 входят в architecture, в 56 не учтены. Для каждого проверить полное имя и фактическое завершение всех вариантов на обоих режимах там, где они назначены.

- [0001, 11 проверок EP-00–EP-10](../0001-task-_-event-program/0100-tests.md#обязательные-проверки-для-итогового-green)
- [0002, 15 проверок EW-00–EW-14](../0002-task-_-event-runtime/0100-tests.md#обязательные-проверки-для-итогового-green)
- [0003, 15 проверок EV-00–EV-14](../0003-task-_-event-turns/0100-tests.md#обязательные-проверки-для-итогового-green)
- [0004, 15 проверок EF-00–EF-14](../0004-task-_-event-faults/0100-tests.md#обязательные-проверки-для-итогового-green)

```sh
./dev/f-logic --timeout 1800 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/unit/signal-catalog/chooser-review.test.mjs --file test/unit/signal-catalog/contract.test.mjs --file test/unit/signal-catalog/errors.test.mjs --file test/unit/signal-catalog/format.test.mjs --file test/unit/signal-catalog/runtime-evidence.test.mjs --file test/unit/signal-catalog/snapshot.test.mjs
```

- `architecture` — файл целиком с контролями CA-01–CA-04, WA-01–WA-03, EA-01–EA-02 и реальным деревом src.
- `registry` — ровно RUN-F4 с независимым перечнем и малым реальным запуском. Все вложенные части обязательны.

```sh
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

`full` — все уровни штатного запуска, включая только что проверенные файлы, реальные интеграции Worker и отчёт c8. Сопоставить состав с независимым списком, проверить порядок инициализации production и отсутствие fast-mock. Отдельную серию измерений P05 владельца 0031 не засчитывать по full.

```sh
./dev/f-logic --timeout 1800 test:full
```

### Ручная проверка audit

1. Сверить stationScenario в EP-01, EW-01, EV-01 и EV-07. Проследить связь от привязки R до A(O)=11, его чтения receiver на следующем тике и доставки M. Испорченный code или согласованная подмена портов EW-11 не должны запускать constructor. Для неизменённого входа реально выполняется нативное тело.
2. Проверить по журналам обоих владельцев три строки [сценария Guard](../0004-task-_-event-faults/0100-tests.md#guard-scenario). Различить сохранение именно 74 и ошибочную частичную выдачу B=9 или n=75. Проверить числа вызовов, очереди и будущее снятие импульса. Различить потерю Ack и потерю ответа на решение по EF-10–EF-11.
3. Сопоставить фактические origin, запросы, policy скрипта, содержимое порта и ограничения окружения EW-12. Убедиться, что нет второго пути запуска, зависимости продуктов от test, скрытого флага доверия, доступа программы к контролю бюджета и исполнения до проверки. Сверить две успешные стоимости и отказ B+1 с независимым timeout EF-12 в каждом режиме. По [EW-12](../0002-task-_-event-runtime/0100-tests.md#проверка-действующих-ограничений-ew-12) и EA-01 сверить подготовку до байта, один импорт и отзыв на успехе и при запрете. При блокировке импорта у доверенной службы остаются исходные данные, но нативное тело не исполняется.
4. Проверить чувствительность контроля состава, заменив в копии журнала одно завершение EW-12 повтором EW-11. Сохранение количества не должно скрывать расхождение. Для покрытия сопоставить весь состав Engine и EventWorker с отчётами по Node и браузерным Worker, включая незагруженные файлы и недостигнутые ветви. Для всех непокрытых строк, функций и ветвей указать причины. Пропущенное измерение не даёт 100%.
5. Указать точный допуск [следующих волн](../0000-engine-events.md#версии-и-продолжение). До 0033 не заявлять восстановление, до 0035 — безопасность пользовательского текста. Изоляция проверяется на стенде с подготовленным поставщиком. Публикация и Drive требуют своих проверок.

По каждому из пяти пунктов предъявить фактический результат и ссылку на наблюдение. В [материалах CLI](../../../scripts/README.md#доказательства) в `media/0000/` сохранить журналы, ожидаемые и полученные имена, команды, снимки версий и охват по [TST-007–009](../../../docs/v2/testing/acceptance.md). На архитектурную приёмку передать ту же версию и границы подтверждённых сценариев.

## Наследуемый контекст

- [0032. Критерии приёмки](../0000-engine-events.md#критерии-приёмки)
- [0032/0001/0100. Обязательные проверки для итогового GREEN](../0001-task-_-event-program/0100-tests.md#обязательные-проверки-для-итогового-green)
- [0032/0002/0100. Проверка действующих ограничений EW-12](../0002-task-_-event-runtime/0100-tests.md#проверка-действующих-ограничений-ew-12)
- [0032/0002/0100. Политика графа EA-01](../0002-task-_-event-runtime/0100-tests.md#политика-графа-ea-01)
- [0032/0002/0100. Обязательные проверки для итогового GREEN](../0002-task-_-event-runtime/0100-tests.md#обязательные-проверки-для-итогового-green)
- [0032/0003/0100. Политика графа EA-02](../0003-task-_-event-turns/0100-tests.md#политика-графа-ea-02)
- [0032/0003/0100. Обязательные проверки для итогового GREEN](../0003-task-_-event-turns/0100-tests.md#обязательные-проверки-для-итогового-green)
- [0032/0004/0100. Подключение к общему стенду](../0004-task-_-event-faults/0100-tests.md#guard-scenario)
- [0032/0004/0100. Границы 73–75](../0004-task-_-event-faults/0100-tests.md#границы-7375)
- [0032/0004/0100. Обязательные проверки для итогового GREEN](../0004-task-_-event-faults/0100-tests.md#обязательные-проверки-для-итогового-green)
- [Engine и события](../../../docs/v2/testing/cases.md#engine-и-события)
- [TST-007](../../../docs/v2/testing/acceptance.md#tst-007)
- [TST-008](../../../docs/v2/testing/acceptance.md#tst-008)
- [TST-009](../../../docs/v2/testing/acceptance.md#tst-009)
- [0031/0006. Проверка](../../0031-epic-_-workers/0006-task-_-acceptance/0000-acceptance.md#проверка)
- [Входы станции EP](../0001-task-_-event-program/0100-tests.md#станция-для-положительного-контроля)
- [Варианты EW и бюджет](../0002-task-_-event-runtime/0100-tests.md#вход-и-наблюдение)
- [Завершение канала EW-04](../0002-task-_-event-runtime/0100-tests.md#завершение-канала-ew-04)
- [Сценарии EV и сообщение M](../0003-task-_-event-turns/0100-tests.md#сценарии-ev-01ev-14)
- [Сценарии EF и потеря исполнителя](../0004-task-_-event-faults/0100-tests.md#матрица-проверок)
- [0031/0004. Сброс после потери SimulationWorker](../../0031-epic-_-workers/0004-task-_-simulation/0000-simulation.md#подтверждение-анализа-и-сброс-потерянной-роли)
- [Контракт таблицы events](../../../docs/v2/modules/engine/events.md#подготовленный-модуль-program-v1)
- [0032/0001. Контроль EP-00](../0001-task-_-event-program/0100-tests.md#до-реализации)
- [0032/0002. Контроль EW-00](../0002-task-_-event-runtime/0100-tests.md#до-реализации)
- [0032/0003. Контроль EV-00](../0003-task-_-event-turns/0100-tests.md#до-реализации)
- [0032/0004. Контроль EF-00](../0004-task-_-event-faults/0100-tests.md#до-реализации)
