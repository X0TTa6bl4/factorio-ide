---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js, src/engine/circuit.js, test/module/engine/circuit.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/architecture-import-boundaries.mjs
parent: ./0000-circuit.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Проверить Definition и собрать неизменяемую топологию

[Контракт](./0000-circuit.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Требуется принятая версия [0028](../../0028-epic-_-catalog/0000-catalog.md) с обоими профилями. После приёмки TESTS реализовать `src/engine/circuit.js`. Подготовить схему и чтение без изменяемых ссылок на входные DTO. Из одной схемы полей получать разрешённые режимы этой волны и проверять их. Не создавать экземпляр Simulation в этом шаге.

## Критерии приёмки

- [x] C1. EC-01–EC-04 — целостный вход из 0028 и отказ до создания при несовпадении профиля, версии или ID.
- [x] C2. EC-05–EC-09 — ссылки, порты, числа и режимы проверены по единой форме.
- [x] C3. EC-10–EC-12 — доступ к неизменяемой топологии, связям и диапазонам.

## Проверка

Выполнить [полную выборку шага](./0100-tests.md#обязательные-проверки-для-итогового-green) на итоговом коде. Сверить все варианты, отчёты и независимые наблюдения по ID в `media/0200/`. Если требуется изменить принятые проверки, сначала повторить их приёмку.
