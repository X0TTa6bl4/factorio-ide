# 0100 — IMPLEMENTATION: network presentation snapshot (VM-01, VM-02)

**Этап:** IMPLEMENTATION (остановка до `grok-0100-implementation-01.md`).  
**TESTS SHA:** `560a408f7f443b8d023436519677c931e71c15d12e96062106287b0fa510acd2`

## Реализация

- `src/modules/network-presentation/application/snapshot.mjs` — `projectNetworkPanelSnapshot`: partition сетей, `bundleNetwork`, подписи через `annotateChannels`, вклады, подключения по топологии, ключи A1 через `networkKeyId`.
- `src/modules/network-presentation/application/index.mjs` — `buildNetworkPanelSnapshot` валидирует вход; неполный `{}` → `NETWORK_PRESENTATION_STUB_MARKER` (RED-контроль).

Эталон `snapshot-oracle.mjs` и ядро сценариев без изменения алгоритма. Мелкие правки после первого GREEN (см. манифест):

- `test/viewmodel/network-viewmodel.test.mjs` — доп. assertions читают `filterTerms`/`snapshotSummary`; mux in/out на `red_1`+`green_1` (топология по networkId).
- `test/fixtures/viewmodel/scenarios.mjs` — `vm01DualDirectionRenamedSnapshot` синхронизирует `scheme` и узел `s2`.

## GREEN (обязательная выборка)

```sh
./dev/f-logic test:select --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs --list
```

3 файла, **24** теста.

```sh
./dev/f-logic test:select --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **24 pass / 0 fail** |
| VM-01.01, VM-01.02, VM-02.01, VM-02.02 | зелёные |
| Регрессия | publications + publication-keys **18/18** |
| Журнал | [network-viewmodel-green.log](./network-viewmodel-green.log) |

## Манифест (check)

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  ".cursor/tasks/0023-epic-_-architecture-migration/0006-task-_-network-viewmodel/0100-snapshot.md"
```

| Поле | Значение |
|---|---|
| `sha256` | `560a408f7f443b8d023436519677c931e71c15d12e96062106287b0fa510acd2` (TESTS) |
| `status` | `mismatch` — ожидаемо на IMPLEMENTATION |
| `changed` | `src/modules/network-presentation/application/index.mjs`, `test/viewmodel/network-viewmodel.test.mjs`, `test/fixtures/viewmodel/scenarios.mjs` |
| Вне манифеста (новый продукт) | `src/modules/network-presentation/application/snapshot.mjs` |

Входы манифеста TESTS (oracle, harness, registry, тестовый файл) без изменений хэша кроме перечисленных.