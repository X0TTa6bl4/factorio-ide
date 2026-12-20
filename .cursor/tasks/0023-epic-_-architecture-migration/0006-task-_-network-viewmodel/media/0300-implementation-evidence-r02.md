# 0300 — IMPLEMENTATION rev.02 (после 0300-I01)

**Этап:** IMPLEMENTATION verify r02 (остановка до `grok-0300-implementation-02.md`).  
**TESTS PASS:** sha `dd6a9f94f49a666157056a4ed821eaa299aea0ed715789108d5f925ffd96ec1f` — [grok-0300-tests-02.md](./grok-0300-tests-02.md), review 2.

## Реализация

- `src/modules/network-presentation/application/versions.mjs` — реэкспорт из `./versions.impl.mjs` (заглушка заменена подключением).
- `src/modules/network-presentation/application/versions.impl.mjs` — логика `createPresentationConsumer`, `applyPresentationDelivery`, `filterPresentationSupplierDelivery` (без изменений алгоритма от черновика IMP I01).

Frozen из манифеста TESTS r02 **не менялись**: `projection-versions.test.mjs`, `versions-oracle.mjs`, `version-scenarios.mjs`, registry.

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
| Журнал | [projection-versions-green-r02.log](./projection-versions-green-r02.log) |

## Манифест (check)

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  ".cursor/tasks/0023-epic-_-architecture-migration/0006-task-_-network-viewmodel/0300-atomic-versions.md"
```

| Поле | Значение |
|---|---|
| `sha256` (TESTS r2) | `dd6a9f94f49a666157056a4ed821eaa299aea0ed715789108d5f925ffd96ec1f` |
| `status` | `mismatch` — ожидаемо: только `versions.mjs` (реэкспорт вместо заглушки) |
| `changed` | **только** `src/modules/network-presentation/application/versions.mjs` |
| `added` / `removed` | пусто |
| Вне манифеста | `versions.impl.mjs` (логика; хэш не в check) |