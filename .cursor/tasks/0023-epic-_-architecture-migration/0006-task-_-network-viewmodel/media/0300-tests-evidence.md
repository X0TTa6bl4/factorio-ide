# 0300 — TESTS: атомарность и версии (CT-04, CT-05)

**Этап:** TESTS (остановка до ревью Grok `grok-0300-tests-01.md`).  
**Предшественник:** [0200 IMPLEMENTATION PASS](./grok-0200-implementation-01.md).

## Покрытие ID

См. [tests-id-map-0300.md](./tests-id-map-0300.md).

## Публичный контракт (зафиксирован тестами)

- `src/modules/network-presentation/application/versions.mjs` (реэкспорт из `index.mjs`):
  - `createPresentationConsumer`
  - `applyPresentationDelivery`
  - `filterPresentationSupplierDelivery`
  - `PROJECTION_VERSIONS_STUB_MARKER` — заглушка до IMPLEMENTATION 0300

Эталоны (независимы от продукта):

- `test/fixtures/projection/versions-oracle.mjs` — матрица applied / ignored / needs-snapshot / invalid
- `test/fixtures/projection/version-scenarios.mjs` — сессии A/B, снимки v10–v13 и конфликтные patch

## Реестр 0002

`dev/runner-test-registry.mjs` — `test/contract/projection-versions.test.mjs` в `network-panel`.

## CLI

```sh
./dev/f-logic test:select --file test/contract/projection-versions.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs --list
```

Список: 3 файла, без дублей.

## RED (ожидаемая причина)

```sh
./dev/f-logic test:select --file test/contract/projection-versions.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **16 pass / 5 fail** (21 тест) |
| CT-04.01 … CT-05.02 | `status: 'stub'` вместо эталона |
| Журнал | [projection-versions-red.log](./projection-versions-red.log) |
| Регрессия schema + viewmodel | **14/14** GREEN |
| RED-контроль versions | **pass** |

## Манифест review 1 — preview

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0006-task-_-network-viewmodel/0300-atomic-versions.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/contract/projection-versions.test.mjs \
  --include test/fixtures/projection/versions-oracle.mjs \
  --include test/fixtures/projection/version-scenarios.mjs \
  --include test/fixtures/projection/expected.mjs \
  --include src/modules/network-presentation/application/versions.mjs \
  --include src/modules/network-presentation/application/index.mjs \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `b389c8eaf36fb6b93d37c2722aa124be1d081cd4a76edc7b8e05a6a7a09015c6` |
| Файлов | 7 |

**save** после `grok-0300-tests-01.md` PASS — по образцу [0200-tests-evidence.md](./0200-tests-evidence.md).