# 0300 — IMPLEMENTATION: подтверждение GREEN BASE-02.01, BASE-02.04

**Этап:** IMPLEMENTATION (TESTS PASS — [grok-0300-tests-03.md](./grok-0300-tests-03.md), [0300-tests-evidence.md](./0300-tests-evidence.md) rev.03).  
**Снимок:** `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`.

**Границы прогона:** продуктовый код не менялся; `test:full` и зачётные 30 reps не запускались. Утверждённая методика TESTS подтверждена повторным прогоном контролей и сверкой isolated probe/control.

Перед прогоном `docker ps --no-trunc`: активных `f-logic-dev` нет.

## Утверждённый перечень (IMPLEMENTATION)

| Элемент | Подтверждение |
|---|---|
| Isolated **probe** | [worker-mode-probe.json](./worker-mode-probe.json) `capturedAt` 2026-12-20T00:37:00.377Z, sha256 `a9d14084…a0fe`; корень прогона `media/isolated-snapshot/tree`; host = isolated `cmp` |
| Isolated **control** | [baseline-performance-protocol-control.json](./baseline-performance-protocol-control.json) `capturedAt` 2026-12-20T00:39:04.069Z, sha256 `6e17f59a…93ef`, `runContext: isolated-snapshot/tree`; host = isolated `cmp` |
| **8 случаев** | `visibleChangeJournal`: 4× `port-change` + 4× `space-input` (390/1440 × debounce 0/1000); `verify-port-space-control`: `eightCasesGreen: true`, `caseCount: 8` |
| Verify-скрипты | `verify-worker-mode-probe-control.mjs`, `verify-port-space-control.mjs`, `baseline-protocol-verify.mjs` — см. таблицу ID |
| Один контейнер | Один последовательный `docker run … f-logic-dev:1.56.1` для трёх verify (ниже) |

## Таблица по ID

| ID | Проверка | Результат | Артефакты |
|---|---|---|---|
| **BASE-02.01** | Production probe + preload; rail `inspectProject` после quiet; рабочий debounce ~1000 мс | **GREEN:** `productionGreen: true`; `workerCreated`, `documentEdited`, `usedInspectProject`, `revisionMatch`; `debounceWaitMs: 1009`, `publicationWaitMs: 26`; preload `workerCreated: false`, `noWorkerFlag: true`. RED: `detectsDisabledWorker`, `detectsBadRevision`, `detectsFastDebounce` (**2026-12-20T00:41:35Z**) | [worker-mode-probe.json](./worker-mode-probe.json), [verify-worker-mode-probe-control.json](./verify-worker-mode-probe-control.json), control `workerProduction` в [baseline-performance-protocol-control.json](./baseline-performance-protocol-control.json) |
| **BASE-02.04** | Порт `red_1→red_2`, связь; пробел без смены рёбер; раздельные `inputMs` / `debounceWaitMs` / `publicationWaitMs`; Worker в 8 строках | **GREEN:** `eightCasesGreen: true`; порт @1000: debounce ~1019–1021 мс, `publicationWaitMs` 19–20 мс, `heavyInvoked: true`; пробел: `heavyInvoked: false`, digest рёбер без изменений. RED: `detectsUnchangedPort`, `detectsMergedIntervals`, `detectsCollapsedPublication` (**00:41:35Z**) | Journal в control JSON; [verify-port-space-control.json](./verify-port-space-control.json), [baseline-protocol-validation.mjs](./baseline-protocol-validation.mjs) |
| *(сводка protocol)* | Control journal + worker rail в одном артефакте | **GREEN:** `baseline-protocol-verify.json`: `controlGreen.pass: true`, `sha256Match: true` (**00:41:35Z**) | [baseline-protocol-verify.json](./baseline-protocol-verify.json) |

### Восемь случаев (control journal, isolated)

| Случай | Ключевые наблюдения |
|---|---|
| port 390 / 1000 | `red_1→red_2`, `debounceWaitMs` 1019, `publicationWaitMs` 19, `workerCreated: true` |
| port 390 / 0 | `debounceWaitMs` 6, `publicationWaitMs` 26 |
| port 1440 / 1000 | `debounceWaitMs` 1021, `publicationWaitMs` 20 |
| port 1440 / 0 | `debounceWaitMs` 6, `publicationWaitMs` 45 |
| space 390 / 1000 | `graphUnchanged: true`, `heavyInvoked: false`, `debounceWaitMs: 0` |
| space 390 / 0 | то же |
| space 1440 / 1000 | то же |
| space 1440 / 0 | то же |

## Команда (один тестовый контейнер, IMPLEMENTATION)

```sh
docker ps --no-trunc
REL=".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media"
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 sh -c "
    node \"$REL/verify-worker-mode-probe-control.mjs\" &&
    node \"$REL/verify-port-space-control.mjs\" &&
    node \"$REL/baseline-protocol-verify.mjs\""
```

Исходные съёмки probe/control (TESTS) — из корня **isolated** (`BASELINE_ISOLATED_COPY=1`), см. [0300-tests-evidence.md](./0300-tests-evidence.md); пересъёмка на IMPLEMENTATION не выполнялась.

**Стоп** — ревью Grok IMPLEMENTATION → `grok-0300-implementation-01.md`.