# 0400 — TESTS rev.03 (amendment T01–T07)

**Этап:** TESTS · **Основание:** [grok-0400-tests-02.md](./grok-0400-tests-02.md) блокеры **0400-T01 … T07**.  
**Предшественник:** [0400-tests-evidence-rev02.md](./0400-tests-evidence-rev02.md).  
**Остановка:** до Grok `grok-0400-tests-03.md`. **`save` манифеста и коммит не выполнялись.**

## 1. Закрытие блокеров Grok tests-02

| ID | Что сделано |
|---|---|
| **T01** | Worker harness: `fixIncompleteRedOutput` / `readRedOutputFragment` для `red_` без цифры; CUT-02.02 проверяет текст; `installWorkerMessageProbe`; ожидание готовности без `planner.current` |
| **T02** | CUT-02.03 повторяет PAINT-04: вторая `fill` до задержки первой, ожидание stale в log, caret/текст/разметка |
| **T03** | CUT-02.01: probe Worker `inspect-project` id in/out; `assertInspectProjectNotBeforeDebounce` (только после `editAt`); `readConsumerSurfaces` + `panelMatchesAccepted`; `waitHeavyGraphSettled` только мост/metrics |
| **T04** | BG-READY.01: `stale.accepted === false`; панель/`accepted` не от stale; `waitFreshBridgeReady` после правки, не `waitBridgeReady` по force-mark |
| **T05** | `test/browser/analysis-topology-readiness.mjs`; потребители BG/PAINT/configure/index/cleanup на `pendingTopology`/мост; timing: idle throw, `portPublished`, handler guard |
| **T06** | `BG-READY.I06` контроль `legacyPlannerPendingOnly`; `openEditorEntryWrongDraftKey` + пустая панель |
| **T07** | Preview review **2**, **15** путей (см. §5) |

## 2. Прогоны (Docker)

### Target integration (CUT + BG-READY)

```sh
./dev/f-logic test:select \
  --file test/integration/analysis-ready.test.mjs \
  --file test/integration/analysis-worker.test.mjs
```

| Результат | Лог |
|---|---|
| **11/11 PASS** (~103 s) | [analysis-ready-worker-green-0400-tests-rev03.log](./analysis-ready-worker-green-0400-tests-rev03.log) |

На **текущем продукте** с `mergeHarnessRedOutputFix` в `pages/configure/page.js` CUT-02.02 **GREEN** без дописи regex в harness. После **0400-I01** (снятие product co-fix) ожидается **RED** на CUT-02.02, пока сценарий не чинит `red_` только через `fixIncompleteRedOutput`.

### Стенд timing (I06 / T05)

Изолированная копия вывода (mount репозитория, отдельный `F_LOGIC_TOPOLOGY_TIMING_OUTPUT`):

```sh
F_LOGIC_TOPOLOGY_TIMING_OUTPUT=".cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/media/topology-debounce-timing.json" \
EDITOR_TIMING_REPS=2 \
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -e F_LOGIC_TOPOLOGY_TIMING_OUTPUT -e EDITOR_TIMING_REPS \
  -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node test/browser/performance/editor-timing/topology-debounce-timing.mjs
```

| Результат | Причина |
|---|---|
| **RED** (`topology-metrics-idle-timeout` в `page.evaluate`) | При debounce 1000 и реальном мосте `pendingTopology()` не успевает false за 12 s на серии portChange; совпадает с rev02 (handler ~12–13 s, `topologyRecalc` 0 в логах). **Planner gaps:** публикация portChange не наблюдается по recalc/blocks в срок. |

Ожидаемый GREEN стенда — после IMPLEMENTATION: публикация в пределах idle, `portPublished`, median handler &lt; 11.5 s.

### Чувствительность I06 (контрольные)

| Прогон | Ожидание |
|---|---|
| `BG-READY.I06 — контроль pending` | **PASS** при согласованных metrics и planner |
| `BG-READY.I06 — корень: без draftKey` | **PASS** (`networkCount === 0`, схема без mark) |

Гипотеза rev02 подтверждена отдельными тестами, не только текстом evidence.

## 3. Ожидаемый RED / planner gaps (продукт не подгонялся)

| Область | Поведение сейчас | Что поймают новые тесты |
|---|---|---|
| `mergeHarnessRedOutputFix` | Авто `red_`→`red_3` в configure | CUT-02.02 без harness `fixIncompleteRedOutput` стал бы маскировать баг; после снятия co-fix — **RED** |
| `deliverStaleForTest` + `markConsumers(..., { force: true })` | `isReady` может восстановиться без Worker | BG-READY.01: `mid.ready === false`, `stale.accepted === false`; force без свежего inspect всё ещё риск для строгого gate |
| Единый `consumerRevision` на getters | `readConsumerSurfaces` требует `panelMatchesAccepted` | Расхождение graphKey панели и accepted — **RED** в CUT-02.01/03 |
| `pendingTopology` → `planner.pendingRevision()` | Metrics могут быть false при planner pending | Контроль `legacyPlannerPendingOnly`; откат probe в rev02 ловится BG-READY |
| Тяжёлый portChange + debounce 1 s | Долгий pending, нет наблюдаемой публикации | Timing **RED**; BG потребители ждут metrics, не `recalcCount` |

## 4. Изменённые пути (TESTS-only)

- `test/fixtures/analysis-worker/harness.mjs` — T01, T03  
- `test/fixtures/analysis-ready/harness.mjs` — T04–T06  
- `test/integration/analysis-worker.test.mjs` — T02–T03  
- `test/integration/analysis-ready.test.mjs` — T04, T06  
- `test/browser/analysis-topology-readiness.mjs` — **новый**, T05  
- `test/browser/background-project-analysis.test.mjs`, `configure-page.test.mjs`, `incremental-editor-paint.test.mjs`, `combinator-run-index.test.mjs`, `shared-run-cleanup.test.mjs` — T05  
- `test/browser/performance/editor-timing/topology-debounce-timing.mjs` — T05–T06  

## 5. Манифест — preview review 2 (без save)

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
| `review` | **2** |
| `count` | **15** |
| `sha256` (preview) | `35d5f1cabebf75edd60c5b859d3998ff0a28ee3311ff106dd8b2fcb45d06f72f` |
| vs rev02 preview (`3c5193ca…`) | +7 путей (стенд, readiness helper, пять browser-потребителей) |

## 6. Статус

- Integration target: **GREEN 11/11** на дереве с product co-fix.  
- Timing стенд: **RED** (idle/pубликация) — документировано, не блокирует фиксацию TESTS-артефактов до Grok tests-03.  
- Следующий gate: **`grok-0400-tests-03.md`**; `save --review 2` — только после PASS управляющего.