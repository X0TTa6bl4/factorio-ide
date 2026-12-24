# Приложение. Сохраняемые тесты и контрольные данные

Классификация привязана к коммиту `d993a27`. Обычный прогон после очистки включает только перечисленные ниже `*.test.mjs` вне `test/fixtures/`.

Ожидаемый состав: 18 файлов — 14 unit, 3 integration, 1 browser.

## Unit — 14

- `test/unit/architecture.test.mjs` — ADAPT
- `test/unit/coverage-sample.test.mjs` — KEEP
- `test/unit/editor/editor-line-viewport.test.mjs` — KEEP
- `test/unit/editor/visible-viewport.test.mjs` — KEEP
- `test/unit/runner-selection.test.mjs` — ADAPT
- `test/unit/server.test.mjs` — ADAPT
- `test/unit/signal-catalog/chooser-review.test.mjs` — KEEP
- `test/unit/signal-catalog/contract.test.mjs` — KEEP
- `test/unit/signal-catalog/errors.test.mjs` — KEEP
- `test/unit/signal-catalog/format.test.mjs` — KEEP
- `test/unit/signal-catalog/runtime-evidence.test.mjs` — KEEP
- `test/unit/signal-catalog/snapshot.test.mjs` — KEEP
- `test/unit/smoke.test.mjs` — ADAPT
- `test/unit/test-select.test.mjs` — KEEP

`test/unit/signal-catalog/support.mjs` сохраняется как помощник, не как тест-файл.

## Integration — 3

- `test/integration/runner-acceptance.test.mjs` — ADAPT
- `test/integration/runner-browser.test.mjs` — ADAPT
- `test/integration/runner-cli.test.mjs` — ADAPT

## Browser — 1

- `test/browser/smoke.test.mjs` — ADAPT

`test/browser/playwright-test-setup.mjs` сохраняется как preload, не как тест-файл.

## UI-проверки вне `test:full`

- `ui/tests/check.mjs` — ADAPT к статическому макету панели
- `ui/tests/compact.mjs` — KEEP: зависит только от `/ui/`
- `ui/tests/server.mjs` — ADAPT: убрать маршруты `/src/` и `/pages/`

Эти проверки запускаются отдельно через Docker-окружение `ui/tests`.

## Отрицательные контроли

Сохранить и оставить вне обычного discovery:

- пропущенный уровень тестирования;
- неверный профиль исполнения;
- исключённый обязательный файл;
- дублирование файла;
- включение служебной фикстуры;
- расхождение реестра и фактического состава прогона;
- `test/fixtures/runner-cli/fail.test.mjs`;
- `dev/sample/unexecuted.js`;
- architecture samples с ожидаемым отказом;
- временный `test/unit/intentional-fail.test.mjs` внутри `verify`.

Проверки отсутствующих продуктовых уровней выполняются на изолированных фикстурах с известным составом, не на живом дереве очищенного репозитория.
