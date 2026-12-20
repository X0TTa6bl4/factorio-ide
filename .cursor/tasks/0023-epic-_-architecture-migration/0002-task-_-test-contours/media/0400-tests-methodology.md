# 0400 — методика быстрый / целевой / полный

**Этап TESTS:** полный `./dev/f-logic test:full` **не** запускается; IMPLEMENTATION подтверждает рубеж один раз.

## Быстрый (RUN-01)

```sh
./dev/f-logic test
```

Ожидание: все зарегистрированные быстрые Node-тесты (уровни unit/module/viewmodel/contract без browser / performance-smoke / isolated).

## Целевой (обязательный перечень шага)

```sh
./dev/f-logic test:select --list --list-format json \
  --file test/unit/runner-selection.test.mjs \
  --file test/integration/runner-cli.test.mjs \
  --file test/integration/runner-browser.test.mjs \
  --file test/integration/runner-acceptance.test.mjs
```

Перед запуском сверить состав без дублей (`--list`). Выполнение:

```sh
./dev/f-logic test:select --file test/unit/runner-selection.test.mjs \
  --file test/integration/runner-cli.test.mjs \
  --file test/integration/runner-browser.test.mjs \
  --file test/integration/runner-acceptance.test.mjs
```

## Полный (только IMPLEMENTATION)

```sh
./dev/f-logic test:full
```

Включает browser, c8 (`dev/check-coverage.mjs`), performance smoke. Сверка имён с [discovery 0001](../../0001-task-_-pilot-baseline/media/discovery-registry-isolated-snapshot.json) и [executable](../../0001-task-_-pilot-baseline/media/discovery-executable.json).

## Verify на TESTS (без полного прогона)

```sh
node .cursor/tasks/0023-epic-_-architecture-migration/0002-task-_-test-contours/media/verify-runner-acceptance-discovery-control.mjs
node .cursor/tasks/0023-epic-_-architecture-migration/0002-task-_-test-contours/media/verify-runner-acceptance-guard-control.mjs
```

Источники охраны: `dev/check-coverage.mjs`, `ui/tests/check.mjs` (на IMPLEMENTATION — по фактическим артефактам после `test:full` / UI check).