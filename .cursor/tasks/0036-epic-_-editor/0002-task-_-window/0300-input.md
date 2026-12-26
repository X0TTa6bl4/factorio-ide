---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, ui/index.html, ui/components, ui/scripts, ui/styles, ui/README.md, test/module/editor/history.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/browser/smoke.test.mjs, test/ui-component/editor/window.test.mjs, test/fixtures/editor, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, ui/tests, ui/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-window.md
predecessor: ./0200-window.md
created: 2026-12-26
updated: 2026-12-26
---

# 0300. Передать правку нативного поля

[Контракт](./0000-window.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Обеспечить [ввод и смену View](./0000-window.md#окно) в ограниченном фрагменте. Сохранить нативную композицию. Обработать локальные и абсолютные позиции и направление выделения. Ограничить получение фрагмента и при длинной строке. Не вводить отдельный механизм виртуализации до измерений.

## Критерии приёмки

- [ ] C2. EI-08–13 пройдены с наблюдением настоящего поля, точных журналов и контрольных границ.

## Проверка

Выполнить полные cases, regression, architecture, registry и catalog. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0300/`.
