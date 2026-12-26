---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-worker.md
predecessor: ./0200-worker.md
created: 2026-12-26
updated: 2026-12-26
---

# 0300. Доставить изменения и остановить потерянную сессию

[Контракт](./0000-worker.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После локального GREEN [0200](./0200-worker.md) связать [прямые порты](./0000-worker.md#прямые-получатели) в той же точке `src/application/project-worker.js`. При разрыве восстановить конкретного адресата. Сохранить фактические operationId, ограничить обмен при правке, подтвердить поведение на потере Project по 0031. Не реализовывать отсутствующих владельцев или дублирующую логику транспорта.

## Критерии приёмки

- [ ] C3. PW-08–12 подтверждают пригодность первичной базы, изменений и восстановления для обоих адресатов.
- [ ] C4. PW-13 отличает реальное применение от клиентского подтверждения и отклоняет поздний ответ.
- [ ] C1–C2. Результаты PW-00–07 и PA-02 сохранены.

## Проверка

Выполнить полные cases (PW-00–13) в обоих режимах, regression, architecture и registry. Сверить [независимые наблюдения](./0100-tests.md#наблюдение-доставки). [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0300/`.
