---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, test/module/visual-scheme/placement.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/contract/analyzer/topology.test.mjs, test/module/editor/history.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ./0000-placement.md
predecessor: ./0100-tests.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0004/0200. Сохранить ручные позиции и историю раскладки

[Контракт](./0000-placement.md) · [Общий план TESTS](./0100-tests.md#тест-кейсы)

## Результат и границы

Вход после принятия TESTS задачи 0042/0004. Реализовать операции размещения и отдельные отмену и повтор. Результат проверять на реальном входе 0001–0003. Не писать в текст, Engine или файл. В VP-06 подтвердить очистку обеих сторон истории именно при добавлении блока и возможность отменить следующий перенос.

## Критерии приёмки

- [ ] C1. Перемещение, занятость и повторная раскладка подтверждены на шаге 0200. Проверки VP-01, VP-02, VP-03.
- [ ] C2. Сохранение позиций и сброс отмены и повтора при добавлении блока подтверждены на шаге 0200. Проверки VP-04, VP-05, VP-06.

## Проверка

Обязательна [итоговая выборка](./0100-tests.md#итоговый-green) без отбора удобных вариантов. Приложить результаты VP-00, VP-01, VP-02, VP-03, VP-04, VP-05, VP-06, обязательную регрессию и журналы команд для этой версии в `media/0200/implementation/`. При изменении проверки повторить приёмку затронутых тестов.
