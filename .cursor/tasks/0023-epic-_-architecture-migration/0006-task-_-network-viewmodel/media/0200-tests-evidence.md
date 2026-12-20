# 0200 — TESTS: schema, fixtures и цели (CT-01 … CT-03)

**Этап:** TESTS (остановка до ревью Grok `grok-0200-tests-01.md`).  
**Предшественник:** [0100 IMPLEMENTATION r02 PASS](./grok-0100-implementation-02.md).

## Покрытие ID

См. [tests-id-map-0200.md](./tests-id-map-0200.md).

## Публичный контракт (зафиксирован тестами)

- `src/modules/network-presentation/application/schema.mjs` (реэкспорт из `index.mjs`):
  - `validatePresentationSnapshot`
  - `validatePresentationPatch`
  - `validatePresentationNavigationTarget`
  - `PROJECTION_SCHEMA_STUB_MARKER` — заглушка до IMPLEMENTATION 0200
- `src/modules/network-presentation/fixtures/index.mjs` — `networkPanelFixture`, `NETWORK_PANEL_FIXTURE_NAMES` (10 наборов, browser-loadable, `structuredClone`).

Эталоны (независимы от продукта):

- `test/fixtures/projection/schema-oracle.mjs`
- `test/fixtures/projection/harness.mjs` — живые снимки section-run и config-editor через `buildNetworkPanelSnapshot`
- `test/fixtures/projection/targets.mjs` — фикстурные и живые цели CT-02

## Реестр 0002

`dev/runner-test-registry.mjs` — `test/contract/projection-schema.test.mjs` в `network-panel`.

## CLI

```sh
./dev/f-logic test:select --file test/contract/projection-schema.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/module/navigation.test.mjs \
  --file test/contract/navigation-targets.test.mjs --list
```

Список: 5 файлов, без дублей.

## RED (ожидаемая причина)

```sh
./dev/f-logic test:select --file test/contract/projection-schema.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/module/navigation.test.mjs \
  --file test/contract/navigation-targets.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **22 pass / 6 fail** (28 тестов) |
| CT-01.01 … CT-03.02 | `{ ok: false, code: 'stub', reason: PROJECTION_SCHEMA_STUB_MARKER }` вместо эталона |
| Журнал | [projection-schema-red.log](./projection-schema-red.log) |
| Регрессия 0100 + 0005 + publication-keys | **22/22** GREEN |
| RED-контроль заглушки schema | **pass** |

## Манифест review 1 — preview

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0006-task-_-network-viewmodel/0200-schema-fixtures.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/contract/projection-schema.test.mjs \
  --include test/fixtures/projection \
  --include src/modules/network-presentation/fixtures \
  --include src/modules/network-presentation/application/schema.mjs \
  --include src/modules/network-presentation/application/index.mjs \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `f58edcb594f22281d6eac6ef6a7520387c42f6061d394c581d5c40647958bef7` |
| Файлов | 9 |

**save** после `grok-0200-tests-01.md` PASS:

```sh
python3 -B .cursor/scripts/test_manifest.py save --task "$task" --review 1 \
  --include test/contract/projection-schema.test.mjs \
  --include test/fixtures/projection \
  --include src/modules/network-presentation/fixtures \
  --include src/modules/network-presentation/application/schema.mjs \
  --include src/modules/network-presentation/application/index.mjs \
  --include dev/runner-test-registry.mjs
```

Сейчас `save` не выполнен: нет сводки `grok-0200-tests-01.md`.