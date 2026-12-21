# 0400 — TESTS rev.02 (amendment после Grok implementation 01–02)

**Этап:** TESTS · **Основание:** [grok-0400-implementation-02.md](./grok-0400-implementation-02.md) блокер **0400-I06**.  
**Предшественник:** [0400-tests-evidence.md](./0400-tests-evidence.md) (review 1).  
**Остановка:** до Grok `grok-0400-tests-02.md`. **`save` манифеста и коммит не выполнялись.**

Задача [0400-editor-worker.md](../0400-editor-worker.md): `status: in-progress` (актуально).

## 1. Изменения относительно TESTS review 1

### `test/fixtures/analysis-ready/harness.mjs`

| Изменение | Зачем |
|---|---|
| **`draftKey`** — `draftStorageKey(pathname)` для `/`, для configure — `draftStorageKey("/factorio-ide/pages/configure/")` | Review 1 всегда писал черновик в ключ **configure**, даже при открытии **`/`**. BG-READY.01 проверяет оба входа; без разделения ключей корневой маршрут не получал согласованный draft/localStorage. |
| **`usesPlannerPending`** в `readReadinessProbe` — `Boolean(document.__flProjectAnalysisMetrics?.pendingTopology?.())` вместо `planner.pendingRevision()` | После моста 0009 ожидание тяжёлой топологии и debounce живут в **метриках страницы** (`pendingTopology` → мост + `heavyDueAt`), не в legacy `__topologyPlanner.pendingRevision`. BG-READY.01/02 требуют `usesPlannerPending === false` после `isReady()`, когда публикация актуальна. |

Остальное в harness без смены контракта: `openEditorEntry`, `deliverStaleBridgeResponse`, `waitBridgeReady`, `filterLiveSignals`, `editDocumentSpace`.

### `test/browser/performance/editor-timing/topology-debounce-timing.mjs`

| Изменение | Зачем |
|---|---|
| Стартовое ожидание DOM: `!pendingTopology()` + блоки в `#live-signals` | Тот же источник готовности, что у потребителей BG (I04), вместо `planner.pendingRevision()`. |
| `waitTopologyIdle`: **6 s → 12 s**, цикл по `pendingTopology()` | С реальным Worker и debounce 1 s публикация portChange иногда укладывалась в 6 s только по planner; 12 s даёт наблюдаемое завершение без ложного «idle» при ещё висящем мосте. |
| Вывод по умолчанию в `0009/.../media/topology-debounce-timing.json`; legacy `0020/0007/.../timing.json` только при `F_LOGIC_TOPOLOGY_TIMING_WRITE_LEGACY=1` | Не перезаписывать исторический media 0020 из рабочего дерева (требование 0400). |

Стенд **вне** include манифеста review 1/2 (как и раньше); фиксируется здесь как сопутствующая правка I06/I04.

## 2. Контракт probe (rev.02)

`readReadinessProbe().usesPlannerPending` — **не** «planner что-то считает», а «страница сообщает незавершённую топологию через `__flProjectAnalysisMetrics.pendingTopology`».

Связанные утверждения в тестах:

- **BG-READY.01:** после stale `mid.ready === false`; после актуальной публикации `after.ready === true` и **`after.usesPlannerPending === false`**.
- **BG-READY.02:** для debounce 1000 и 0 — `usesPlannerPending === false` при готовом мосте; журналы различают режим debounce.

## 3. Чувствительность (контроль регрессии probe)

**Если вернуть в `readReadinessProbe` только legacy:**

```javascript
usesPlannerPending: typeof planner?.pendingRevision === "function"
  && Boolean(planner.pendingRevision()),
```

ожидаемое поведение на **текущей** реализации:

1. **Ложное «pending» после готовности моста** — planner может держать token/pendingRevision в light-sync, пока `bridge.isReady()` уже true и `pendingTopology()` false → **BG-READY.01/02 падают** на `usesPlannerPending === false`.
2. **Пропуск зависшего моста** — если продукт снова начнёт чистить только `planner.pendingRevision()`, но `pendingTopology()` останется true (heavy in flight / `heavyDueAt`), старый probe покажет «не pending», новый — pending; стенд timing снова уйдёт в прежний 6 s лимит и может не дождаться публикации portChange.

Иными словами: **откат probe без отката моста** ловится BG-READY; **откат метрик без обновления probe** ловится timing + BG-READY при включённом `pendingTopology`.

Отдельный прогон с откатом probe в этом шаге **не фиксировался** (достаточно контракта и падения утверждений выше).

## 4. Прогоны (только затронутое)

```sh
./dev/f-logic test:select --file test/integration/analysis-ready.test.mjs
```

| Результат | Детали |
|---|---|
| **4/4 PASS** (~35 s) | [analysis-ready-tests-rev02.log](./analysis-ready-tests-rev02.log) |

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -v "$PWD:/workspace" -w /workspace \
  -e EDITOR_TIMING_REPS=1 -e EDITOR_TIMING_WARMUP=0 f-logic-dev:1.56.1 \
  node test/browser/performance/editor-timing/topology-debounce-timing.mjs
```

| Результат | Детали |
|---|---|
| **PASS** (~63 s) | [topology-debounce-timing-rev02-run.log](./topology-debounce-timing-rev02-run.log); JSON обновлён в [topology-debounce-timing.json](./topology-debounce-timing.json) |

Полный `test:select` (66) на этапе TESTS **не обязателен**; фактический GREEN 66/66 — в IMPLEMENTATION [r05](./analysis-editor-green-0400-implementation-r05.log).

## 5. Манифест — preview review 2 (без save)

Тот же **include-набор**, что review 1 (8 путей):

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/0400-editor-worker.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 2 \
  --include test/integration/analysis-worker.test.mjs \
  --include test/integration/analysis-ready.test.mjs \
  --include test/fixtures/analysis-worker \
  --include test/fixtures/analysis-ready \
  --include dev/runner-test-registry.mjs \
  --include src/modules/analysis-editor-bridge/application/index.mjs
```

| Поле | Значение |
|---|---|
| `review` | **2** |
| `count` | **8** |
| `sha256` (preview) | `3c5193ca5ae46cfa2995d52151899e414cb68ea5aca711f7296df47773ace26a` |
| `files` | `dev/runner-test-registry.mjs`, `src/modules/analysis-editor-bridge/application/index.mjs`, `test/fixtures/analysis-ready/expected.mjs`, `test/fixtures/analysis-ready/harness.mjs`, `test/fixtures/analysis-worker/expected.mjs`, `test/fixtures/analysis-worker/harness.mjs`, `test/integration/analysis-ready.test.mjs`, `test/integration/analysis-worker.test.mjs` |
| Отличие от **сохранённого** review 1 в `0400-tests-manifest.json` | Изменены хеши **`analysis-ready/harness.mjs`** и **`bridge/index.mjs`** (implementation drift); worker fixtures без изменения vs review 1. |

`check` до save по-прежнему **mismatch** — ожидаемо до `grok-0400-tests-02.md` PASS и явного `save --review 2`.

## 6. Связь с IMPLEMENTATION (не в scope TESTS)

- **0400-I06** закрывается formal TESTS PASS + этим evidence; продукт на TESTS **не откатывать**.
- **0400-I01** (Grok impl 02): на этапе **IMPLEMENTATION после TESTS** нужно **убрать** `mergeHarnessRedOutputFix` / скрытую допись `red_`→`red_3` в `pages/configure/page.js` и чинить CUT-02.02 без автоподмены текста пользователя; frozen worker harness `red_\d+` остаётся. На TESTS это **только зафиксировано**, код страницы не менялся.

## 7. Статус шага

- `task_status.py in-progress` для 0400: уже **in-progress**.
- Следующий gate: ревью Grok **`grok-0400-tests-02.md`**, затем при PASS — `test_manifest.py save --review 2` (управляющий).