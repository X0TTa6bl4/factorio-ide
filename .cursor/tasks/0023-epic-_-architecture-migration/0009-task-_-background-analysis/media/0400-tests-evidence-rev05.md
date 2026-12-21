# 0400 — TESTS rev.05 (после Grok tests-04)

**Этап:** TESTS · **Основание:** [grok-0400-tests-04.md](./grok-0400-tests-04.md) (**T03, T04, T06, T05a**).  
**Предшественник:** [0400-tests-evidence-rev04.md](./0400-tests-evidence-rev04.md).  
**Остановка:** до Grok `grok-0400-tests-05.md` (файл ещё не создан). **`save` манифеста и коммит не выполнялись.**

## 1. Правки по блокерам tests-04

| ID | Изменение |
|---|---|
| **T03** | `probeCaretSuggestRevision`: caret в `Signal`, без дописки `Arith`, assert неизменности текста; `assertSurfacesAligned` сверяет accepted analysis с diagnostics/panel/index/getters и hint-ревизиями, без сравнения `sectionSourceKey` с `editorProjectToken` |
| **T04** | BG-READY.01: `editDocumentPort`, `waitFreshAcceptedPublication` (journal/since, `requireWorkerInspect: false`), configure раньше `/`, `assertNoForceReadyWithoutInspect`, timeout ожидания **150 s** |
| **T06** | I06: live `legacyProbe`/`metricsProbe`, `legacyHarnessPendingFromProbes` / `metricsHarnessPendingFromProbes`, ветка `simulated-divergence` с реальным сравнением harness |
| **T05a** | Импорт `./analysis-topology-readiness.mjs` сохранён; per-test timeout **180 s**; повторный обязательный `test:select` по файлу |

## 2. Прогоны (Docker)

### Integration 11

```sh
./dev/f-logic test:select \
  --file test/integration/analysis-ready.test.mjs \
  --file test/integration/analysis-worker.test.mjs
```

| Результат | Лог |
|---|---|
| **10/11 PASS**, **1 RED** | [analysis-ready-worker-0400-tests-rev05.log](./analysis-ready-worker-0400-tests-rev05.log) |

| Тест | Исход | Причина |
|---|---|---|
| **CUT-02.01** | **GREEN** | Поверхности и caret без мутации схемы, accepted согласован |
| **BG-READY.01** | **RED** | `waitFreshAcceptedPublication` timeout **150 s** после stale — нет новой accepted той же сессии по журналу моста (ожидаемый продуктовый RED) |
| **BG-READY.02**, **I06** ×2, **CUT-02.02/03** | PASS | |
| BG-READY.01 detail | | `page.waitForFunction` в [harness.mjs](../../../../../test/fixtures/analysis-ready/harness.mjs) `waitFreshAcceptedPublication` |

### `background-project-analysis.test.mjs` (T05a)

```sh
./dev/f-logic test:select --file test/browser/background-project-analysis.test.mjs
```

| Результат | Лог |
|---|---|
| **BG-01 PASS**; дочерний процесс файла **SIGKILL** ~15–17 s, BG-02–05 не стартуют в отчёте | [background-project-analysis-0400-tests-rev05.log](./background-project-analysis-0400-tests-rev05.log) |

Дополнительно (один контейнер, диагностика):

| Попытка | Исход | Лог |
|---|---|---|
| `node --test` + TAP на файл | `signal: 'SIGKILL'` на обёртке subprocess | [background-project-analysis-0400-tests-rev05-direct.log](./background-project-analysis-0400-tests-rev05-direct.log) |
| Цикл BG-01…05 отдельными `--test-name-pattern` в одном `docker run` | BG-01 PASS, BG-02 subprocess SIGKILL ~18 s | [background-project-analysis-0400-tests-rev05-loop.log](./background-project-analysis-0400-tests-rev05-loop.log) |
| `test:select` 12 файлов (как IMPLEMENTATION) | BG-01 PASS, тот же SIGKILL | [background-suite-0400-tests-rev05.log](./background-suite-0400-tests-rev05.log) |

Для сравнения: полный обязательный select **66/66** с BG-02–05 **GREEN** зафиксирован в IMPLEMENTATION [r05](./analysis-editor-green-0400-implementation-r05.log). На этом прогоне изолированный subprocess файла обрывается SIGKILL до BG-02; сигнал, контейнер `f-logic-dev:1.56.1`, `--ipc=host`, последний зафиксированный кейс **BG-01**.

### Стенд timing

```sh
F_LOGIC_TOPOLOGY_TIMING_OUTPUT=".cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/media/topology-debounce-timing.json" \
F_LOGIC_TOPOLOGY_TIMING_LOG=".cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/media/topology-debounce-timing-rev05-run.log" \
EDITOR_TIMING_REPS=2 \
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -e F_LOGIC_TOPOLOGY_TIMING_OUTPUT -e F_LOGIC_TOPOLOGY_TIMING_LOG -e EDITOR_TIMING_REPS \
  -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node test/browser/performance/editor-timing/topology-debounce-timing.mjs
```

| Результат | Артефакт |
|---|---|
| **RED** | [topology-debounce-timing-rev05-run.log](./topology-debounce-timing-rev05-run.log) — `topology-metrics-idle-timeout` (допустимый RED стенда TESTS) |

## 3. Манифест — preview review 2 (15 includes, без save)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/0400-editor-worker.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 2 \
  --include test/integration/analysis-worker.test.mjs \
  --include test/integration/analysis-ready.test.mjs \
  --include test/fixtures/analysis-worker \
  --include test/fixtures/analysis-ready \
  --include dev/runner-test-registry.mjs \
  --include src/modules/analysis-editor-bridge/application/index.mjs \
  --include test/browser/performance/editor-timing/topology-debounce-timing.mjs \
  --include test/browser/analysis-topology-readiness.mjs \
  --include test/browser/background-project-analysis.test.mjs \
  --include test/browser/configure-page.test.mjs \
  --include test/browser/incremental-editor-paint.test.mjs \
  --include test/browser/combinator-run-index.test.mjs \
  --include test/browser/shared-run-cleanup.test.mjs
```

| Поле | Значение |
|---|---|
| `count` | **15** |
| `sha256` | `f83806c7b4c52a065c64877ad2df55f232ffdd8154fde33cd93a4479c0c88f65` |
| vs rev04 | `effd4e28…` → harness CUT/BG, `analysis-ready.test.mjs`, `background-project-analysis.test.mjs` |

## 4. Статус

- **T03/T06:** критерии tests-04 закрыты на уровне тестов; CUT-02.01 **GREEN** в integration.  
- **T04:** BG-READY.01 остаётся **RED** (нет свежей accepted после stale); force-mark проверка не срабатывает в финале — упирание в отсутствие публикации.  
- **T05a:** select по файлу воспроизводимо до BG-01; BG-02–05 в этом subprocess не доведены — зафиксирован **SIGKILL**.  
- **Timing:** ожидаемый RED idle.  
- Следующий gate: **`grok-0400-tests-05.md`** (ещё не выдан).