---
type: task
status: planned
priority: medium
workflow: STRICT
checks: controls, probes, registry, inventory, freeze
files: src, ui, pages, index.html, data/signal-catalog/2.1.24, data/v1-control, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, .cursor/docs/v2/testing, .cursor/docs/v2/compatibility.md, .cursor/docs/v2/publication.md, .cursor/docs/v2/stage-2.md, .cursor/docs/v2/stage-6-review.md, dev/Dockerfile, dev/architecture-import-boundaries.mjs, dev/browser-test-profile.mjs, dev/check-coverage.mjs, dev/commands.mjs, dev/entrypoint.sh, dev/f-logic, dev/package-lock.json, dev/package.json, dev/run-targeted-browser.mjs, dev/runner-acceptance.mjs, dev/runner-browser-env.mjs, dev/runner-cli.mjs, dev/runner-selection.mjs, dev/runner-test-registry.mjs, dev/server.mjs, dev/test-execution-reporter.mjs, dev/test-execution.mjs, dev/test-plan-cli.mjs, dev/test-plan.mjs, dev/test-select.mjs, dev/versions.env, dev/sample, dev/smoke, test/fixtures/acceptance/run
tests: test/unit, test/browser, test/module, test/viewmodel, test/contract, test/ui-component, test/integration, test/e2e, test/performance, test/fixtures/storage, test/fixtures/drive, test/fixtures/application, test/fixtures/ui, test/fixtures/project, test/fixtures/workers, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, test/fixtures/editor, test/fixtures/architecture, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/fixtures/acceptance/oracle, test/fixtures/runner-browser, test/fixtures/runner-cli
parent: ../0000-acceptance.md
created: 2026-12-26
updated: 2026-12-27
---

# 0041/0001. Зафиксировать состав и единую проверяемую версию

## Контракт

Проверить приёмку [всех входных эпиков](../../../docs/v2/stage-13.md) от каталога до облачных проектов. Сверить архитектурную приёмку 0028–0040 и [исправлений 0043](../../0043-epic-_-engine-corrections/0000-engine-corrections.md#критерии-приёмки). Для изменённых случаев 0030 брать результаты 0043 на версии поставки. Сверить версии контрактов, реализации, тестовых входов, решения и реально подключённых потребителей. Подготовить исполняемые проверки для 0002–0011, включая команды вне полного запуска. Не менять продукт, раннер, принятую историю или внешнюю среду. Если у принятого модуля отсутствует обещанная функциональная проверка, предъявить конкретный разрыв владельцу по [ARCH-013](../../../docs/v2/architecture/principles.md#arch-013).

Сложная часть здесь — независимость ожиданий, чувствительность наблюдения и привязка к одной версии. Для неё нужен STRICT. Сначала зафиксировать самостоятельный эталон и негативные контроли. После независимого PASS подготовить подключение к фактическим модулям. Дальнейшие задачи STANDARD применяют готовые проверки. Новое поведение, способ измерения или исправление требуют возврата к ответственному этапу.

## Критерии приёмки

- [ ] C1. Проверены независимость эталонов, чувствительность всех средств наблюдения и состав запусков. VI-01–10, шаги 0100 и 0200.
- [ ] C2. До начала 0002 готовы все новые входы, доказаны реальные действия и обнаружение нарушений на них. VF-01–06, шаг 0200.
- [ ] C3. Подтверждены входные допуски, карта переноса, ожидаемый состав и неизменность версии. Выделена база проверки решений владельца. VI-01–03, VI-09–10 и ведомость 0300.

## План

- [ ] [0100. TESTS — проверка способов наблюдения](./0100-tests.md)
- [ ] [0200. Подготовить все входы сквозной проверки](./0200-probes.md)
- [ ] [0300. Сверить допуски и зафиксировать ведомость](./0300-freeze.md)

## Проверка

Применить [итоговый GREEN](./0100-tests.md#итоговый-green) для controls, probes, registry, inventory и freeze. Пройти назначенные выборки по шагам. До закрытия сравнить итоговый состав с исходными критериями [эпика](../0000-acceptance.md#критерии-приёмки). Проверить, что открытый вопрос не блокирует технические испытания. После фиксации входов передать одну версию и доступ к первичным доказательствам в [0002](../0002-task-_-engine/0000-engine.md).
