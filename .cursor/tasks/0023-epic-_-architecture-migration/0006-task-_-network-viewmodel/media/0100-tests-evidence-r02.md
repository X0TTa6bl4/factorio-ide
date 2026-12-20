# 0100 — TESTS rev.02 (0100-I01)

**Этап:** TESTS r02 (остановка до ревью Grok `grok-0100-tests-02.md`).  
**Причина:** [grok-0100-implementation-01.md](./grok-0100-implementation-01.md) CHANGES_REQUIRED — правки frozen tests/fixtures вынесены в TESTS.  
**Предшественник rev.01:** sha `560a408f7f443b8d023436519677c931e71c15d12e96062106287b0fa510acd2` ([grok-0100-tests-01.md](./grok-0100-tests-01.md)).

## Содержательные изменения (утверждаются в r02)

| Файл | Изменение |
|---|---|
| `test/viewmodel/network-viewmodel.test.mjs` | Доп. assertions через `filterTerms` (не `name` в `snapshotSummary`); mux/mixer: вход `red_1` global + выход `green_1` local |
| `test/fixtures/viewmodel/scenarios.mjs` | `vm01DualDirectionRenamedSnapshot`: замена в `tree.s2` **и** корневом `scheme` при `active === "s2"` |

`test/fixtures/viewmodel/snapshot-oracle.mjs` — без изменений алгоритма.  
`src/modules/network-presentation/application/index.mjs` — снова **заглушка** (как rev.01 манифеста).  
Черновик `snapshot.mjs` остаётся в репозитории **вне манифеста** для следующего IMPLEMENTATION (не подключается из `index.mjs`).

## Публичный контракт

- `buildNetworkPanelSnapshot` → `NETWORK_PRESENTATION_STUB_MARKER` до IMPLEMENTATION r02.

## RED (обязательная выборка)

```sh
./dev/f-logic test:select --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **20 pass / 4 fail** |
| VM-01.01 … VM-02.02 | `network presentation snapshot не реализован (этап IMPLEMENTATION 0006/0100)` |
| Журнал | [network-viewmodel-red-r02.log](./network-viewmodel-red-r02.log) |
| Регрессия | publications + publication-keys **18/18** |
| RED-контроль заглушки | **pass** |

## Манифест rev.02 — preview

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0006-task-_-network-viewmodel/0100-snapshot.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 2 \
  --include test/viewmodel/network-viewmodel.test.mjs \
  --include test/fixtures/viewmodel \
  --include src/modules/network-presentation/application/index.mjs \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `7314828fd3a55cb83fb570db0fbdd3993e272898736bbbafd3ab4ccf62cac9bc` |
| Файлов | 7 (те же пути, что rev.01) |

**save** после `grok-0100-tests-02.md` PASS:

```sh
python3 -B .cursor/scripts/test_manifest.py save --task "$task" --review 2 \
  --include test/viewmodel/network-viewmodel.test.mjs \
  --include test/fixtures/viewmodel \
  --include src/modules/network-presentation/application/index.mjs \
  --include dev/runner-test-registry.mjs
```

(Сейчас `save` отклонён: нет сводки `grok-0100-tests-02.md`.)

## Пути для манифеста управляющего

- `test/viewmodel/network-viewmodel.test.mjs`
- `test/fixtures/viewmodel/expected.mjs`
- `test/fixtures/viewmodel/harness.mjs`
- `test/fixtures/viewmodel/scenarios.mjs`
- `test/fixtures/viewmodel/snapshot-oracle.mjs`
- `src/modules/network-presentation/application/index.mjs`
- `dev/runner-test-registry.mjs`

IMPLEMENTATION r02 (после TESTS PASS): только подключить `snapshot.mjs` из `index.mjs`; `check` не должен менять файлы выше.