---
type: task
status: planned
priority: medium
workflow: STANDARD
checks: suite, architecture, registry, timing, full, audit
files: src, dev/architecture-import-boundaries.mjs, test/fixtures/analyzer-stations, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/fixtures/analyzer, data/v1-control, test, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ../0000-analyzer.md
predecessor: ../0007-task-_-stations/0000-stations.md
created: 2026-12-26
updated: 2026-12-26
---

# 0035/0008. Сверить все выходы Analyzer и фактические границы

## Контракт

После [0007](../0007-task-_-stations/0000-stations.md) сверить [все входы](../0000-analyzer.md#входы-и-исполнители), фактическую реализацию и каждую ревизию по CLI. При изменении общих файлов, набора проверок, производителей или потребителей сначала восстановить приёмку на [одной версии](../0000-analyzer.md#версии-и-проверки). В этом шаге не менять продукт, входы или тесты. Подтвердить действие функциональных контролей, включая намеренно неверные копии результатов, отдельно от успешности всего набора.

## Критерии приёмки

- [ ] C1. K02–05 и K16. Реальный Project и оба Catalog дают проверенные устройства, роли сетей, индексы, порты, вызовы, диапазоны и настоящий исполняемый результат.
- [ ] C2. K06 и K14. Публикация согласована на всех подключённых адресатах. Таймеры, остановка и стоимость реакции измерены при работе полных вычислений в обоих режимах.
- [ ] C3. Все E01–12 прошли от текста. Источник Program, единая точка загрузки, отказ и продолжение прогона при переносе координат подтверждены отдельно.
- [ ] C4. Целые R41 и R146 сверены до и после запуска с независимыми рядами и проверкой обрыва. Ограничения применения зафиксированы.
- [ ] C5. Реальный состав совпадает с назначенным, архитектурные границы и отрицательные контроли действуют. Доказательства относятся к принятым версиям.

## Проверка

| Критерий | Весь обязательный диапазон | Независимое наблюдение |
|---|---|---|
| C1 | [AC-00–12](../0001-task-_-configuration/0100-tests.md#тест-кейсы), [AN-00–12](../0002-task-_-topology/0100-tests.md#тест-кейсы) | Сопоставить конфигурацию и прямой Engine, диагностику и реальные вклады. На всех пяти границах K05 проверять роли и значения |
| C1, C3 | [AP-00–14](../0003-task-_-program/0100-tests.md#тест-кейсы) | Отсутствие запуска на этапе анализа, разрешение адресов и проверяемые координаты |
| C1, C2 | [AH-00–14](../0004-task-_-assistance/0100-tests.md#тест-кейсы) | Применить фактический Edit, проверить итоговую каретку, формат, сохранение смысла и отказ неподходящей базы |
| C2 | [AW-00–14](../0005-task-_-workers/0100-tests.md#тест-кейсы), [AM-01](../0005-task-_-workers/0100-tests.md#отдельный-замер-p05) | Реальные сообщения обоих зеркал, размер передач, блокировка старого результата, незавершённые вычисления, сырые измерения |
| C3 | [AX-00–16](../0006-task-_-execution/0100-tests.md#тест-кейсы) | От подтверждённой роли и проверенных байтов до тика, обратного шага, нового Source ошибки на том же runId и следующего запуска |
| C4 | [AR-00–07](../0007-task-_-stations/0100-tests.md#тест-кейсы) | Два помеченных ряда R41 и полный R146 до заранее выведенной H, H≥360 |
| C5 | [AA-01](../0001-task-_-configuration/0100-tests.md#политика-импортов), [AA-02](../0005-task-_-workers/0100-tests.md#границы-импортов), [AA-03](../0006-task-_-execution/0100-tests.md#граф-и-исполнение), RUN-F4 | Рёбра всего графа и недопустимые варианты, запуск с независимым перечнем и журналом |

Последовательно выполнить suite, architecture, registry, timing, full по [TST-008](../../../docs/v2/testing/acceptance.md#tst-008). В suite 35 целых файлов. В семи Analyzer ровно 96 статических имён с семью контролями. Ещё 28 файлов обеспечивают регрессию Project, Catalog, Engine и Workers. В architecture полная проверка включая AA-01–03. В registry только RUN-F4 с реальным запуском малой выборки. В timing отдельная серия AM-01 с [условиями 0005](../0005-task-_-workers/0100-tests.md#отдельный-замер-p05) без покрытия. В full весь фактический набор, браузерные входы и действующая политика покрытия.

```sh
./dev/f-logic --timeout 1800 test:select --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -v "$PWD:/workspace:ro" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s 1800s node --test test/fixtures/analyzer/p05.mjs
./dev/f-logic --timeout 1800 test:full
```

### Ручная проверка audit

1. C1. Проверить координаты по буквальному тексту, отличия Item от Recipe и явное недопустимое качество. На последовательности K05 получить 2/5 → 7 → 7 → 7 → 2/5 в исходных и прямых вариантах, по отдельности проверить снятие каждой регистрации. Проверить отличие сохранения schemeId от простого повторения старой карты.
2. C2. По одной правке восстановить цепочку localSeq → pending → apply → две доставки change и settle → публикация index и load. Повторить для тождественного пакета без change, отказа pending и потери ответа. Подтвердить отсутствие пересылки целого текста. Сопоставить начало и конец измерений с реально остановленной работой и отвергнуть подавление результата без остановки.
3. C3. На E01–12 указать фактический вход Analyzer и независимый ответ. Сопоставить авторизацию обоих получателей, отдельный прямой канал происхождения и отсутствие прав гостя. Проверить отказ подмены и срыв загрузки с отзывом URL. На эквивалентной правке проследить новый Source у реального отказа и отсутствие повторного конструктора.
4. C4. Подтвердить связь с подлинниками V1. Выбрать по одному устройству каждого типа, проверить обе стороны его портов. Проследить от команды до подтверждения одну полную отгрузку, включая промежуточный баланс и первое расхождение при обрыве. Отметить оставшиеся маршруты с настоящим UI и файлом в 0036–0041.
5. C5. Сверить независимый обход src и исполняемые входы, матрицу файлов, имён, вариантов, режимов и повторов с полученными событиями. Копия с двумя AX-01 вместо AX-01 и AX-02 должна дать расхождение. Проверить production в обоих способах запуска. Различать измеренное покрытие Node, браузера и Worker. Отсутствующие данные предъявить отдельно.

Записать пять отдельных исходов audit, ревизии, параметры, сырые журналы и ограничения в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства). Передать на независимое ревью и архитектурную приёмку по [TST-009](../../../docs/v2/testing/acceptance.md#tst-009).
