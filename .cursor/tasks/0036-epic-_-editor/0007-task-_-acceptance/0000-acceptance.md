---
type: task
status: planned
priority: medium
workflow: STANDARD
checks: suite, architecture, registry, catalog, timing, full, audit
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/project/contract.md, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles, ui/README.md, ui/tests, ui/fixtures/editor, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/fixtures/analyzer, data/v1-control, test, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ../0000-editor.md
predecessor: ../0006-task-_-performance/0000-performance.md
created: 2026-12-26
updated: 2026-12-26
---

# 0036/0007. Сверить результат Editor и доступные входы

## Контракт

После [0006](../0006-task-_-performance/0000-performance.md) сверить все [входы эпика](../0000-editor.md#входы-и-порядок) по CLI, включая ревизии общих файлов, согласованные формы Project и Workers, UI-сервер, каталог, тестовую инфраструктуру и состав RUN-F4. В этом шаге не менять код и проверки. Если версия расходится с ранее принятой, сначала восстановить приёмку соответствующего входа, не переписывая историю.

## Критерии приёмки

- [ ] C1. K01. Нативный ввод, композиция, история, View, один неподтверждённый префикс и независимое продолжение проверены через реальные публичные входы.
- [ ] C2. K04. Меню, вставка, форматирование и переходы относятся к актуальной версии во всех проверенных способах управления.
- [ ] C3. K14 и C01–07. Подтверждены обе длины ввода, отдельные бюджеты и сырые измерения P02 и P05 на тех же входах.
- [ ] C4. Граф, каталог, реальный компонент, очистка ресурсов и исчерпывающий состав проверок приняты на одной версии. Границы реального применения обозначены.

## Проверка

| Критерий | Все обязательные случаи | Предъявить независимо |
|---|---|---|
| C1 | [EH-00–12](../0001-task-_-history/0100-tests.md#тест-кейсы) | Начальные значения, два вида, глубина, прямые и обратные правки, сохранённый View |
| C1, C4 | [EI-00–13](../0002-task-_-window/0100-tests.md#тест-кейсы) | Обычный и длинный фрагменты, доступность, два экземпляра и повторный монтаж |
| C1 | [ED-00–14](../0003-task-_-sync/0100-tests.md#тест-кейсы) | Решения Project и обоих зеркал, ошибка до передачи, потеря после применения и продолжение при длинном Undo |
| C2 | [EM-00–14](../0004-task-_-assistance/0100-tests.md#тест-кейсы) | Точный диапазон и каретка, выбор из допустимых операций, устаревшие и ошибочные ответы |
| C1, C2, C4 | [EB-00–11](../0005-task-_-browser/0100-tests.md#тест-кейсы) | Действительная композиция в Chromium, буфер, клавиши, касание, reload и фокус |
| C3 | [EO-00–10](../0006-task-_-performance/0100-tests.md#структурные-проверки), [EZ-01–02](../0006-task-_-performance/0100-tests.md#независимые-измерения) | Тексты, префиксы, стоимость обмена, прохождение отмены и реакция занятого исполнителя |
| C4 | [EG-01](../0001-task-_-history/0100-tests.md#граф), [EG-02](../0002-task-_-window/0100-tests.md#граф), [EG-03](../0003-task-_-sync/0100-tests.md#граф-и-передача), RUN-F4 | Оба входа Editor, компоненты, граф с контрольными нарушениями и фактические исполнения |

По [TST-008](../../../docs/v2/testing/acceptance.md#tst-008) последовательно выполнить suite, architecture, registry, catalog, timing и full. В suite 42 целых файла, из них 6 Editor с 80 статическими именами включая шесть контролей, 35 файлов из 0035 и действующий browser/smoke. В architecture весь файл, включая EG-01–03 и неизменные предыдущие границы. В registry только RUN-F4 с независимой сверкой и дочерним прогоном. В catalog [отдельная проверка UI](../0000-editor.md#проверка-каталога) с уникальным UI_CHECK_DIR. В timing обе отдельные серии EZ. В full весь зарегистрированный состав и политика покрытия. Повторить принятую проверку профилей, таймеров и production при preload.

```sh
./dev/f-logic --timeout 3600 test:select --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
docker build -t f-logic-ui-check:1.56.1 -f ui/tests/Dockerfile ui/tests
docker run --rm --ipc=host -v "$PWD:/workspace:ro" -v "$UI_CHECK_DIR:/artifacts" f-logic-ui-check:1.56.1 timeout --verbose --kill-after=10s 900s node ui/tests/check.mjs
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -v "$PWD:/workspace:ro" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s 14400s node --test test/fixtures/editor/timing.mjs
./dev/f-logic --timeout 3600 test:full
```

### Ручная проверка audit

1. C1. Проследить одну замену от клавиатуры до Project.read и возвращения в оба зеркала. У m проверить зафиксированный префикс через prepared, отдельные ID pending и settle, ноль повторов после сбоя и правильный короткий ответ. В тождественном случае доказать отсутствие change. Отдельно проверить конфликт, продолжение после Undo до получения окна и фактический отказ до передачи.
2. C2. В одном документе с неизменной D сравнить предложения для разных операций. Выбрать мышью, клавиатурой и касанием, проверить origin и одну группу Undo. Проследить выдачу прежнего диапазона и доказать, что она действительно доставлена и не принята. Сопоставить обе формы форматирования и восстановленные координаты.
3. C3. Из сырых входов восстановить тексты после 1000 и 10 000 изменений, последнее положение, применение подсказки и интервалы P02. У P05 подтвердить занятость до сигнала, число блоков после него и готовность к следующей работе. Отвергнуть лишнее полное чтение и скрытый расчёт. Указать проверенные среды и отсутствие подтверждения с телефона, если физического прогона не было.
4. C4. Сверить импорт одного и того же модуля в изоляции, каталоге и подключении. Сопоставить два префикса с реальными наблюдениями, изменение параметров текста и повторный монтаж без команд от отрисовки. По отдельным средам указать фактическое покрытие и недоступные данные. Сравнить все назначенные имена, варианты, режимы и повторы с исполнением. Копия с двумя EB-03 вместо EB-03 и EB-04 должна обнаруживаться.

Записать четыре исхода audit, команды, журналы, ревизии и ограничения в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства). Передать на независимое ревью и архитектурную приёмку по [TST-009](../../../docs/v2/testing/acceptance.md#tst-009). Для подключения на обеих страницах сохранить перечень непроверенных маршрутов 0037–0041.
