---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, test/integration/visual-scheme/persistence.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/module/project/document.test.mjs, test/contract/project/tree.test.mjs, test/integration/project/worker.test.mjs, test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/conflict.test.mjs, test/integration/application/local.test.mjs, test/integration/application/cloud.test.mjs, test/contract/drive/upload.test.mjs, test/e2e/ui/local.test.mjs, test/e2e/ui/drive.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ./0000-persistence.md
predecessor: ./0100-tests.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0005/0200. Переносить раскладку вместе с проектом

[Контракт](./0000-persistence.md) · [Общий план TESTS](./0100-tests.md#тест-кейсы)

## Результат и границы

Вход после принятия TESTS задачи 0042/0005. До расширения схемы документа обязателен [допуск D1](../0000-visual-scheme.md#доступ-к-интеграции). Синхронно расширить чтение и запись необязательной секции формата 1. Провести изменение координат через проект до кодека, реальной локальной записи, экспорта и границы адаптера Drive. Обновить контракты и затронутые проверки формата.

## Критерии приёмки

- [ ] C1. Чтение и запись формата 1 с раскладкой и без неё, сопоставление и отказ до открытия подтверждены на шаге 0200. Проверки VFL-01, VFL-02, VFL-03.
- [ ] C2. Ревизии, поздняя запись, байты носителей и незавершённый ввод подтверждены на шаге 0200. Проверки VFL-04, VFL-05, VFL-06.

## Проверка

Обязательна [итоговая выборка](./0100-tests.md#итоговый-green) без отбора удобных вариантов. Приложить результаты VFL-00, VFL-01, VFL-02, VFL-03, VFL-04, VFL-05, VFL-06, обязательную регрессию и журналы команд для этой версии в `media/0200/implementation/`. При изменении проверки повторить приёмку затронутых тестов.
