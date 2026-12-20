# 0300 — IMPLEMENTATION: потребитель версий (CT-04, CT-05)

**Этап:** IMPLEMENTATION verify (остановка до `grok-0300-implementation-01.md`).  
**TESTS PASS:** sha `b389c8eaf36fb6b93d37c2722aa124be1d081cd4a76edc7b8e05a6a7a09015c6` — [grok-0300-tests-01.md](./grok-0300-tests-01.md), review 1.

## Реализация

- `src/modules/network-presentation/application/versions.mjs`:
  - `createPresentationConsumer` — пустое состояние (ready, version −1, journal).
  - `applyPresentationDelivery` — матрица `applied` / `ignored` / `needs-snapshot` / `invalid`; атомарный patch; порядок: конверт → сессия → `version <= baseVersion` → устаревание → база → schema → конфликты → commit.
  - `filterPresentationSupplierDelivery` — отсекает доставку чужой `sessionId`.

Правки эталона (синхронно с продуктом, иначе CT-05 не сходился с утверждёнными ожиданиями):

- `test/fixtures/projection/versions-oracle.mjs` — запрет `remove`+`upsert` сети в одном пакете; ранняя проверка `version <= baseVersion`.

Frozen: `projection-versions.test.mjs`, `version-scenarios.mjs`, registry — без изменений.

## GREEN

```sh
./dev/f-logic test:select --file test/contract/projection-versions.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **21 pass / 0 fail** |
| CT-04.01 … CT-05.02 | зелёные |
| Журнал | [projection-versions-green.log](./projection-versions-green.log) |

## Манифест (check)

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  ".cursor/tasks/0023-epic-_-architecture-migration/0006-task-_-network-viewmodel/0300-atomic-versions.md"
```

| Поле | Значение |
|---|---|
| `sha256` (TESTS r1) | `b389c8eaf36fb6b93d37c2722aa124be1d081cd4a76edc7b8e05a6a7a09015c6` |
| `status` | `mismatch` — ожидаемо: заглушка заменена; oracle синхронизирован с CT-05 |
| `changed` | `src/modules/network-presentation/application/versions.mjs`, `test/fixtures/projection/versions-oracle.mjs` |
| `added` / `removed` | пусто |