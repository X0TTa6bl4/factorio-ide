---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry, catalog, timing, full, audit
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/ui, ui/index.html, ui/README.md, ui/components, ui/scripts, ui/styles, index.html, pages, test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/performance/ui/performance.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, test, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ./0000-performance.md
predecessor: ./0200-measure.md
created: 2026-12-26
updated: 2026-12-26
---

# 0300. Принять рабочие страницы до подключения носителей

[Контракт](./0000-performance.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Сопоставить текущие версии принятых 0001–0007 и [0037/0007](../../0037-epic-_-application/0007-task-_-memory/0000-memory.md) с каждым действующим входом. Повторить cases и regression целиком. Всего 57 файлов с 93 именами UI, включая контроли, и всеми проверками 49 файлов регрессии вне UI. Входы инспектировать на рабочем сайте и в каталоге раздельно.

## Приёмка страниц

В timing отдельно от c8, барьеров, счётчиков и отладки запустить один UZ-01 на проверенном [образе](../../../../dev/versions.env). Затем выполнить full и проверить фактический журнал.

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -v "$PWD:/workspace:ro" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s 3600s node --test test/fixtures/ui/p06.mjs
./dev/f-logic --timeout 3600 test:full
```

Для audit на обоих адресах открыть пример, сверить связи, шаг, раскрытие и рабочий переход. Пройти K06 и K09–10 с задержками и сменой сессии, SY-01–02, семь схем отладчика и оба отказа первого контура. Вернуться из руководства в текущий документ, сменить ширину, показать работу обеих панелей и композицию. Сопоставить с UT и UZ отдельно. Сверить полный фактический граф, UG-01–02, журнал RUN-F4, уровни и версии всех зависимостей. Удалить одно наблюдение из копии и подтвердить обнаружение пропуска.

После независимого ревью отдельно передать результат архитектору. В приёмке до носителей исключить утверждения о записи и открытии с диска.

## Критерии приёмки

- [ ] C3. Приняты проверяемые рабочие страницы в памяти с 0037/0007. Для UZ-01 и audit сохранены все исходные результаты.

## Проверка

Выполнить cases, regression, architecture, registry, catalog, timing, full, audit. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0300/`.
