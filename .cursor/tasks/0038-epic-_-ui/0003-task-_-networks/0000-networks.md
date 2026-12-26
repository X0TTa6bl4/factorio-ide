---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/ui, ui/index.html, ui/README.md, ui/components, ui/scripts, ui/styles
tests: test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/ui-component/ui/networks.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-ui.md
predecessor: ../0002-task-_-window/0000-window.md
created: 2026-12-26
updated: 2026-12-26
---

# 0038/0003. Показать связи, каналы и вклады

## Контракт

Собрать панель по [UI-009–016](../../../docs/v2/modules/ui/networks.md#ui-009) непосредственно с [потребителем](../0002-task-_-window/0000-window.md) и [каталогом](../../../../ui/index.html). Обработчики получают Query либо точную цель из подтверждённой строки. Для ↔ переход по умолчанию ведёт на вход, для вклада на выход. Вызовы Application и проверка открытого текста относятся к 0005.

На каждый допустимый пакет обновлять только затронутые ключи, текст, атрибуты и разрешения. Даже при равной сумме сравнивать вклады. Не вычислять на странице граф, сигналы, значения, адреса, независимый порядок сетей или полнотекстовый фильтр. Избежать второго экземпляра для малой ширины.

## Критерии приёмки

- [ ] C1. UN-01–04 проверяют состав, порядок, направления, доступность и суммы. Шаг 0200.
- [ ] C2. UN-05–08 подтверждают точечное обновление, фильтр, окно и фокус. Шаг 0200.
- [ ] C3. UN-09–11 проверяют поведение DOM, отказы и независимость экземпляров. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Связать окно с реальными строками](./0200-networks.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
