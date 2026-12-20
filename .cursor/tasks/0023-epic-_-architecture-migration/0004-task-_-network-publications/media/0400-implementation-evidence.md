# 0400 — IMPLEMENTATION: итог и вклады на границе тика (PUB-01, PUB-02)

**Этап:** IMPLEMENTATION (остановка до `grok-0400-implementation-01.md`).  
**TESTS PASS:** [grok-0400-tests-01.md](./grok-0400-tests-01.md), manifest sha `61f23c7d7b926be631ac44d581b271eed1e7c4012af200671a2c1ae6e42b109a` (`review: 1`).

Утверждённые тесты, фикстуры манифеста и `channel-values-oracle.mjs` **не менялись**.

## Продукт

Единственный изменённый продуктовый файл:

- `src/modules/publications/application/channel-values.mjs` — `publicationChannelAtBoundary`, `publicationChannelAfterPlanChange`, `publicationChannelZeroEmptyOverflow`, `publicationChannelRunHistory` (сверка публикации, `contributors`, подключений и границы тика с эталоном теста; пустой канал и int32; шаги back/reset/abandon).

## Manifest check

```sh
python3 -B .cursor/scripts/test_manifest.py check \
  --task .cursor/tasks/0023-epic-_-architecture-migration/0004-task-_-network-publications/0400-channel-values.md
```

| Поле | Значение |
|---|---|
| `review` | 1 |
| `sha256` | `61f23c7d7b926be631ac44d581b271eed1e7c4012af200671a2c1ae6e42b109a` |
| `changed` | только `src/modules/publications/application/channel-values.mjs` |
| `added` / `removed` | пусто |
| `status` | `mismatch` — ожидаемо: реализация заменила заглушку из TESTS |

## Обязательная выборка (GREEN)

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/signal-contributors.test.mjs \
  --file test/unit/runtime/history.test.mjs \
  --file test/unit/runtime/tick.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **66 pass / 0 fail** |
| PUB-01.01–02, PUB-02.01–02 + регрессия PUB-03…09, keys, signal-contributors, history, tick | зелёные |
| Журнал | [publication-channel-values-green.log](./publication-channel-values-green.log) |

**Стоп** — `grok-0400-implementation-01.md` не создаётся агентом.