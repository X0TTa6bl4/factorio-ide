---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture
tests: test/module/visual-scheme/wires.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/contract/analyzer/topology.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ../0000-visual-scheme.md
predecessor: ../0002-task-_-grid/0000-grid.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0003. Проложить провода и выделить сети целиком

[Эпик](../0000-visual-scheme.md) · [Сети, маршруты и порядок слоёв](../../../docs/v2/deferred/visual-representation.md#сети-маршруты-и-порядок-слоёв) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Контракт

Вход после приёмки [0042/0002](../0002-task-_-grid/0000-grid.md) на актуальной версии.

Из сцены и готовой сетки построить магистрали, отводы, местные ветви, порты и узлы с ID сети. Провода поверх корпусов и рамок. Маркеры каждой сети выше её проводов. Для выбора брать все сегменты по ID, включая другие разделы. Структура соединений задаётся портами, а не пересечениями кривых.

По [D3](../0000-visual-scheme.md#решения-для-проверки) провести одну магистраль в выделенном сеткой месте крайнего правого из участвующих глобальных разделов. К остальным участвующим глобальным разделам и каждому подключённому локальному разделу провести по одному прямому отводу. Пересчитать маршруты при изменении состава или положения разделов. Обычный source может быть в West, он не задаёт положение магистрали. При равных допустимых путях использовать стабильный порядок раздела, блока и порта. Изменение выбора влияет только на порядок и подсветку.

## Критерии приёмки

- [ ] C1. Геометрия, ветвление и пересечения подтверждены на шаге 0200. Проверки VW-01, VW-02, VW-03.
- [ ] C2. Порядок слоёв и единственная магистраль справа среди участников сети подтверждены на шаге 0200. Проверки VW-04, VW-05.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Проложить провода и выделить сети целиком](./0200-wires.md)

## Проверка

До изменения продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Для 0200 и корня обязательна вся [итоговая выборка](./0100-tests.md#итоговый-green). Зафиксировать исполнения по ID и версиям в `media/0000/implementation/`. При изменении контракта обновить его документацию в том же шаге.
