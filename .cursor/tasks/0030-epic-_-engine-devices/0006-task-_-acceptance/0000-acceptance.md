---
type: task
status: planned
priority: medium
workflow: STANDARD
checks: suite, architecture, registry, full, audit
files: src/catalog, src/engine, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24, test/unit/signal-catalog, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18, test/browser/playwright-test-setup.mjs, dev/check-coverage.mjs
parent: ../0000-engine-devices.md
predecessor: ../0005-task-_-random-time/0000-random-time.md
created: 2026-12-26
updated: 2026-12-26
---

# 0030/0006. Приёмка стандартных комбинаторов

[Границы эпика](../0000-engine-devices.md) · [Матрица V2](../../../docs/v2/testing/cases.md) · [Команды](../../../../dev/README.md#выборочный-запуск)

## Контракт

После [0005](../0005-task-_-random-time/0000-random-time.md) на проверенной версии. Единая приёмка фактической версии. Новые тесты и продуктовые правки выполняют владельцы своих задач. Сверить актуальность context всех дочерних ID, провести повторные проверки затронутых входов по [порядку эпика](../0000-engine-devices.md#приёмка-версии).

## Критерии приёмки

- [ ] A1. Секции и операции подтверждены на реальной схеме.
- [ ] A2. Decider и Selector покрыты по формам, профилям, ошибкам и времени.
- [ ] A3. Проверена целостность API, регрессия и границы совместимости.

## Проверка

- `suite` — `./dev/f-logic --timeout 1800 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/unit/signal-catalog/chooser-review.test.mjs --file test/unit/signal-catalog/contract.test.mjs --file test/unit/signal-catalog/errors.test.mjs --file test/unit/signal-catalog/format.test.mjs --file test/unit/signal-catalog/runtime-evidence.test.mjs --file test/unit/signal-catalog/snapshot.test.mjs`
- `architecture` — `./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs`
- `registry` — `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"`
- `full` — `./dev/f-logic --timeout 1800 test:full`

В suite обязательны все имена всех выбранных файлов, включая контроли. Сверить с планами ниже и принятыми наборами 0028–0029. Архитектура и RUN-F4 идут отдельными командами. Полный прогон обязателен на конечной версии, без пропусков, отмен и скрытых повторов.

- [0001. Constant](../0001-task-_-constant/0100-tests.md#итоговый-green)
- [0002. Arithmetic](../0002-task-_-arithmetic/0100-tests.md#итоговый-green)
- [0003. Decider](../0003-task-_-decider/0100-tests.md#итоговый-green)
- [0004. Selector](../0004-task-_-selector/0100-tests.md#итоговый-green)
- [0005. RANDOM и TIME](../0005-task-_-random-time/0100-tests.md#итоговый-green)

### Ручная проверка audit

- A1. Повторить KC-01–08, KA-01–09, EC-08. На 0,5×10 виден 5, 10 SUB 2 даёт 8 только через тик. ADD отвергается. Во всех ошибках вычисления видна предыдущая граница.
- A2. Сверить DC-01–08, KS-01–10, KT-01–08. Выходы считывать через read, getSignals и getContributions, сравнить с вручную заданными входами. Проверить один обязательный контрпример на каждую операцию.
- A3. Сверить четыре типа и 11/6/9 операций с описаниями. Значения для среза 0029 должны сохраниться при обоих порядках. Указать способ проверки спорных ветвей, отчёт c8 по исходникам, какие случаи ждут проверки в игре. RNG после восстановления относится к 0033, текстовые формы к 0035.

По одному результату на пункт audit с указанием входа, наблюдения, контрпримера, версии и основания вывода. Привязать замеры и отчёты к ревизии, приложить перечень фактически исполненных тестов и журнал каждого запуска в `media/0000/`. Предъявить независимому ревью и затем архитектору. Непроверенное явно отметить.
