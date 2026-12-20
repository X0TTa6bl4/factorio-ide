# 0300 — TESTS rev.02 (0300-I01)

**Этап:** TESTS r02 (остановка до ревью Grok `grok-0300-tests-02.md`).  
**Причина:** [grok-0300-implementation-01.md](./grok-0300-implementation-01.md) CHANGES_REQUIRED — правки frozen `versions-oracle.mjs` вынесены из IMP в TESTS.  
**Предшественник rev.01:** sha `b389c8eaf36fb6b93d37c2722aa124be1d081cd4a76edc7b8e05a6a7a09015c6` ([grok-0300-tests-01.md](./grok-0300-tests-01.md)).

## Содержательные изменения (утверждаются в r02)

| Файл | Изменение |
|---|---|
| `test/fixtures/projection/versions-oracle.mjs` | CT-05: запрет `remove`+`upsert` сети в одном пакете (`field: operations`); ранняя проверка `version <= baseVersion` до `ignored` |
| `src/modules/network-presentation/application/versions.mjs` | снова **заглушка** (как rev.01 манифеста) |

`test/contract/projection-versions.test.mjs`, `version-scenarios.mjs`, registry — без изменений.  
Черновик IMP: `src/modules/network-presentation/application/versions.impl.mjs` — **вне манифеста** (не импортируется из `index.mjs`).

## Публичный контракт

- `createPresentationConsumer` / `applyPresentationDelivery` / `filterPresentationSupplierDelivery` → `PROJECTION_VERSIONS_STUB_MARKER` до IMPLEMENTATION r02.

## RED (обязательная выборка)

```sh
./dev/f-logic test:select --file test/contract/projection-versions.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **16 pass / 5 fail** (21 тест) |
| CT-04.01 … CT-05.02 | `status: 'stub'` |
| Журнал | [projection-versions-red-r02.log](./projection-versions-red-r02.log) |
| Регрессия schema + viewmodel | **14/14** |
| RED-контроль versions | **pass** |

## Манифест rev.02 — preview

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0006-task-_-network-viewmodel/0300-atomic-versions.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 2 \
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
| `sha256` preview | `dd6a9f94f49a666157056a4ed821eaa299aea0ed715789108d5f925ffd96ec1f` |
| Файлов | 7 |

**save** после `grok-0300-tests-02.md` PASS:

```sh
python3 -B .cursor/scripts/test_manifest.py save --task "$task" --review 2 \
  --include test/contract/projection-versions.test.mjs \
  --include test/fixtures/projection/versions-oracle.mjs \
  --include test/fixtures/projection/version-scenarios.mjs \
  --include test/fixtures/projection/expected.mjs \
  --include src/modules/network-presentation/application/versions.mjs \
  --include src/modules/network-presentation/application/index.mjs \
  --include dev/runner-test-registry.mjs
```

Сейчас `save` отклонён: нет сводки `grok-0300-tests-02.md`.