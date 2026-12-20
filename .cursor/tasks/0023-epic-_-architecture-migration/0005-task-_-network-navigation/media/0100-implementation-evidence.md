# 0100 — IMPLEMENTATION: resolve-target (NAV-01, NAV-02)

**Этап:** IMPLEMENTATION (остановка до `grok-0100-implementation-01.md`).  
**TESTS SHA:** `88b0022dc4408f6b1df0fcd9f4fb7c762bbda55430343a56af18c510b98f8607`

## Реализация

- `src/modules/navigation/application/index.mjs` — `runNavigationIntent`:
  - сверка `documentRevision` с `acceptedIndexRevision` → `pending-index` без вызова `openPort`;
  - `resolvePublicationTarget` (0004) → `missing-target` при retire/отсутствии цели;
  - план открытия по актуальному `context.compiled` и `sourceIndex`: объявление (`combinatorIndex.range`) или поле выхода (`editorTopology.ports` по цвету и направлению);
  - при успехе ровно один вызов `openPort` с `{ sectionId, view, range, port }`.

Тесты, фикстуры и `ranges-oracle.mjs` не менялись.

## GREEN (обязательная выборка)

```sh
./dev/f-logic test:select --file test/module/navigation.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/editor/config-blocks.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **28 pass / 0 fail** |
| NAV-01.01, NAV-01.02, NAV-02.01, NAV-02.02 | зелёные |
| Регрессия | publication-keys, workspace, config-blocks зелёные |
| Журнал | [navigation-green.log](./navigation-green.log) |

## Манифест (check)

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  ".cursor/tasks/0023-epic-_-architecture-migration/0005-task-_-network-navigation/0100-resolve-target.md"
```

| Поле | Значение |
|---|---|
| `sha256` | `88b0022dc4408f6b1df0fcd9f4fb7c762bbda55430343a56af18c510b98f8607` |
| `changed` | только `src/modules/navigation/application/index.mjs` |
| `added` / `removed` | пусто |

Ожидаемое расхождение манифеста TESTS: продуктовый файл шага, входы проверок без изменений.