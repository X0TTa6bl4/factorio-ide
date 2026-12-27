---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, src/application, src/workers, dev/architecture-import-boundaries.mjs, test/integration/engine/event-runtime.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/fixtures/workers, test/fixtures/engine-events, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/versions.env, test/browser/playwright-test-setup.mjs
parent: ./0000-event-runtime.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-27
---

# 0200. Запустить подготовленный модуль в изолированном EventWorker

[Контракт](./0000-event-runtime.md) · [Сценарии](./0100-tests.md#тест-кейсы)

## Результат и границы

После приёмки TESTS и подтверждения входа задачи реализовать один безопасный маршрут подготовленного исполнения и проверку результатов по [решению эпика](../0000-engine-events.md#граница-исполнения). Подключить отдельный исполнитель к разрешённому каналу. Сохранить инертный стенд WE для регрессии 0031. Реальное исполнение EW подключать отдельно по [списку ресурсов второго origin](./0000-event-runtime.md#ресурсы-второго-origin). В dev/architecture-import-boundaries.mjs расширить политику только для event-worker.js по [EA-01](./0100-tests.md#политика-графа-ea-01). Числа испытательного профиля не назначать настройками приложения.

Ограничить ожидание завершения канала на доверенной стороне. Сохранить применённое решение при потере подтверждения отзыва и проверить реальную остановку экземпляра по [EW-04](./0100-tests.md#завершение-канала-ew-04).

## Критерии приёмки

- [x] C1. EW-01–EW-04 показывают нативное исполнение и разделение подтверждённых и временных полей.
- [x] C2. EW-05–EW-10 проверяют обе границы бюджета, черновик и запреты контекста.
- [x] C3. EW-11–EW-14 и EA-01 подтверждают [одну загрузку и отзыв при обоих исходах](./0000-event-runtime.md#допуск-и-загрузка), происхождение, фактические ограничения Worker и невозможность запуска при неподтверждённой изоляции.

## Проверка

Выполнить [cases, regression, architecture, registry](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить положительные и отрицательные варианты по фактическим завершениям. Пропуск обязательного результата не допускается. Материалы шага — `media/0200/`.
