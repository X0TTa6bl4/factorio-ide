# 0100 — IMPLEMENTATION: отбор по реестру

**Этап:** IMPLEMENTATION (остановка до ревью Grok).  
**TESTS PASS:** `grok-0100-tests-01.md`, манифест `06973213f460142e6ee02e29ccfdd4bf8ffe2d9cc6ea9e4a54451a486b3596dc`.

## Изменения

| Путь | Суть |
|---|---|
| `dev/runner-selection.mjs` | `createRunnerRegistry`, `validateRunnerRegistry`, `selectRunnerTests` |

Утверждённые тесты и манифест не менялись. `dev/commands.mjs` — без правок (`test` / `test:full` как прежде; `test:select` по реестру — шаг 0200).

## Результаты по ID

| ID | Команда | Исход |
|---|---|---|
| RUN-01.01 | Docker `node --test --test-concurrency=1 test/unit/runner-selection.test.mjs` | GREEN |
| RUN-01.02 | тот же | GREEN |
| RUN-01.03 | тот же | GREEN |
| RUN-02.01 | тот же | GREEN |
| RUN-02.02 | тот же | GREEN |

**Прогон:** `pass 5`, `fail 0` — [runner-selection-green.log](./runner-selection-green.log).

## Манифест

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  .cursor/tasks/0023-epic-_-architecture-migration/0002-task-_-test-contours/0100-selection.md
```

`status: ok`, `sha256` совпадает с TESTS PASS.

**Стоп** — ревью Grok → `media/grok-0100-implementation-01.md`.