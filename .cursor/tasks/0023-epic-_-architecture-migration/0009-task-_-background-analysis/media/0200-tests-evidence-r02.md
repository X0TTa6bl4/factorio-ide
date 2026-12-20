# 0200 — TESTS rev.02 (0200-I01)

**Этап:** TESTS r02 (остановка до ревью Grok `grok-0200-tests-02.md`).  
**Причина:** [grok-0200-implementation-01.md](./grok-0200-implementation-01.md) **CHANGES_REQUIRED** — **0200-I01**: правки frozen `harness.mjs` / `worker-mock.mjs` на IMPLEMENTATION вне манифеста rev.1.  
**Предшественник rev.01:** sha `2cc72730b69d44c1ad9aa71f40cc7779e89658ba1a7a2d3ab8e96e84d4a94ca3` ([grok-0200-tests-01.md](./grok-0200-tests-01.md)).  
**Продукт:** **43/43 GREEN** — не откатывался ([0200-implementation-evidence.md](./0200-implementation-evidence.md)).

## Содержательные изменения (утверждаются в r02)

| Файл | Изменение |
|---|---|
| `test/fixtures/analysis-recovery/harness.mjs` | `worker: null` передаётся явно (`options.worker === undefined ? mock : options.worker`); иначе CUT-03.02 «без Worker» получал mock и `accepted` был `undefined`. |
| `test/fixtures/analysis-recovery/worker-mock.mjs` | Ответ Worker: `kind: "result"` **после** `...message` (контракт host). Синхронный `error` при `failWithError`. `recreate()` не очищает listeners (сценарий `worker.recreate()` между сбоем и `completeRecovery`). |

Без изменений относительно rev.1 (hash совпадают с манифестом rev.1):

- `test/integration/analysis-recovery.test.mjs`
- `test/unit/editor/config-analysis-host.test.mjs`
- `test/unit/editor/config-analysis-transfer.test.mjs`
- `test/fixtures/analysis-recovery/envelope.mjs`, `expected.mjs`
- `dev/runner-test-registry.mjs`

Интеграционные и unit-тесты **не менялись** в r02 — только фикстуры транспорта.

## Обоснование

### Harness (`worker: null`)

Интеграция **CUT-03.02** строит `createRecoveryHarness({ worker: null, productionMode: true })` и ждёт `{ accepted: false }`. Оператор `??` трактовал `null` как «нет значения» и подставлял controllable Worker — это дефект фикстуры, а не ослабление теста.

### Worker-mock (конверт и жизненный цикл)

1. **`kind`:** host принимает только `message.kind === "result"`. При `kind: "result", ...message` поле `inspect-project` из запроса перетирало kind; pending не снимался (ложный зависание в раннере).
2. **Синхронный error:** детерминированное завершение `requestInspect` при `failWithError` без гонки microtask в `node:test`.
3. **`recreate()`:** CUT-03.01 вызывает `worker.recreate()` после сбоя до `completeRecovery`; сброс listeners имитировал потерю host-подписок на том же объекте Worker.

## Покрытие ID

Без новых ID; [tests-id-map-0200.md](./tests-id-map-0200.md) — примечание r02 к фикстурам.

## CLI (GREEN)

```sh
./dev/f-logic test:select --file test/integration/analysis-recovery.test.mjs \
  --file test/module/analysis-controller.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/unit/editor/config-analysis-host.test.mjs \
  --file test/unit/editor/config-analysis-transfer.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **43/43 GREEN** |
| Журнал | [analysis-recovery-green-0200-tests-r02.log](./analysis-recovery-green-0200-tests-r02.log) |
| Регрессия | CUT-03 + CUT-01 + workspace + A3 host/transfer |

RED на r02 не предъявлялся: цель — закрыть **0200-I01** (frozen drift) при уже зелёном продукте.

## Манифест — preview review 2

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/0200-worker-recovery.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 2 \
  --include test/integration/analysis-recovery.test.mjs \
  --include test/fixtures/analysis-recovery \
  --include test/unit/editor/config-analysis-host.test.mjs \
  --include test/unit/editor/config-analysis-transfer.test.mjs \
  --include dev/runner-test-registry.mjs \
  --include src/modules/analysis-recovery/application/index.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `738251f89ab48f068719502e5f8ca6096b7ee2610315b004ac388d70de5d2d17` |
| Drift vs rev.1 | `harness.mjs`, `worker-mock.mjs`; `application/index.mjs` — stub→реализация (IMP r01, вне правок r02) |
| Файлов | 9 |
| `save` | После `grok-0200-tests-02.md` PASS — те же `--include`, `--review 2` |

### Per-file (rev.1 → r02, фикстуры)

| Файл | rev.1 | r02 |
|---|---|---|
| `harness.mjs` | `1d7b29acff84bb53d5022b36ac3e8e377b3477c089e32e97dc68af356ce7a1e3` | `721482b24816eaaba83d8347aa5d96e9f38691f8d0d76b5a3e3f2b305c9115d5` |
| `worker-mock.mjs` | `5be5542f1fdd7877abd866c5e7cb303fbb5085675bb261f8084e82b2eeb8ca86` | `3e52125d2491d68ffcf4340e214fc281835742df959c6fef41932b4cb45330d1` |

Коммит не выполнялся.