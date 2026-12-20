# 0500 — IMPLEMENTATION: дельта тика и стоимость чтения (PUB-05, PUB-08)

**Этап:** IMPLEMENTATION (остановка до `grok-0500-implementation-01.md`).  
**TESTS PASS:** [grok-0500-tests-01.md](./grok-0500-tests-01.md), manifest sha `5f021478150e9d957b529538d80e2a50486dccba8ccfb61bff580d7c02ecdc76` (`review: 1`).

Утверждённые тесты, фикстуры манифеста и oracle **не менялись**.

## Продукт

| Путь | Назначение |
|---|---|
| `src/modules/publications/application/publication-delta.mjs` | Подготовка границы публикации, кеш вкладов подписчиков, `current`/order, 5 функций PUB-05/08 |
| `src/modules/publications/application/publication-metrics.mjs` | Счётчики на `Simulation` и хуки `note*` |
| `src/section-compile.js` | `run.simulation`, `publicationCaptureView` / prepare после `step`, `historySnapshot` в `contributors`, `publicationAfterBack` |
| `src/runtime.js` | `runtimeCapture` / `historyCaptures` на `#recordCommit` |

## Manifest check

```sh
python3 -B .cursor/scripts/test_manifest.py check \
  --task .cursor/tasks/0023-epic-_-architecture-migration/0004-task-_-network-publications/0500-publication-delta.md
```

| Поле | Значение |
|---|---|
| `review` | 1 |
| `sha256` (frozen) | `5f021478150e9d957b529538d80e2a50486dccba8ccfb61bff580d7c02ecdc76` |
| `changed` | `publication-delta.mjs`, `publication-metrics.mjs`, `section-compile.js` (+ `runtime.js` вне frozen) |
| `status` | `mismatch` — ожидаемо: заглушки заменены реализацией |

## Обязательная выборка (GREEN)

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/performance/publication-budget.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/incremental-topology.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/signal-contributors.test.mjs \
  --file test/unit/project/wire-scope.test.mjs \
  --file test/unit/runtime/history.test.mjs \
  --file test/unit/runtime/tick.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **133 pass / 0 fail** |
| PUB-05.01–05.02, PUB-08.01–08.03 + регрессия 0400 и перечень 0500 | зелёные |
| Журнал | [publication-delta-green.log](./publication-delta-green.log) |

**Стоп** — `grok-0500-implementation-01.md` не создаётся агентом.