# 0200 — IMPLEMENTATION: schema validators (CT-01 … CT-03)

**Этап:** IMPLEMENTATION verify (остановка до `grok-0200-implementation-01.md`).  
**TESTS PASS:** sha `f58edcb594f22281d6eac6ef6a7520387c42f6061d394c581d5c40647958bef7` — [grok-0200-tests-01.md](./grok-0200-tests-01.md), review 1.

## Реализация

- `src/modules/network-presentation/application/schema.mjs` — `validatePresentationSnapshot`, `validatePresentationPatch`, `validatePresentationNavigationTarget`; пустой `{}` по-прежнему → `PROJECTION_SCHEMA_STUB_MARKER`.
- `src/modules/network-presentation/application/index.mjs` — только реэкспорт (без изменения логики снимка).

Frozen из манифеста TESTS **не менялись**: тесты, `test/fixtures/projection/*`, `src/modules/network-presentation/fixtures/*`, registry.

## GREEN

```sh
./dev/f-logic test:select --file test/contract/projection-schema.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/module/navigation.test.mjs \
  --file test/contract/navigation-targets.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **28 pass / 0 fail** |
| CT-01.01 … CT-03.02 | зелёные |
| Регрессия VM + navigation + keys | зелёная |
| RED-контроль schema (пустой ввод) | pass |
| Журнал | [projection-schema-green.log](./projection-schema-green.log) |

## Манифест (check)

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  ".cursor/tasks/0023-epic-_-architecture-migration/0006-task-_-network-viewmodel/0200-schema-fixtures.md"
```

| Поле | Значение |
|---|---|
| `sha256` (TESTS r1) | `f58edcb594f22281d6eac6ef6a7520387c42f6061d394c581d5c40647958bef7` |
| `status` | `mismatch` — ожидаемо: заглушка заменена валидатором |
| `changed` | **только** `src/modules/network-presentation/application/schema.mjs` |
| `added` / `removed` | пусто |