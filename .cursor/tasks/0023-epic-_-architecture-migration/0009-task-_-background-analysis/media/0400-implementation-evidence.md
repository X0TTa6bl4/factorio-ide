# 0400 — IMPLEMENTATION evidence r05 (после Grok implementation 01)

**Этап:** IMPLEMENTATION rev.05 · **TESTS:** [grok-0400-tests-01.md](./grok-0400-tests-01.md), manifest `sha256=2253274df56ee29edcd42fc21df17d0c5688d4f16c88c244b3807f028e14217d`.  
**Лог полного прогона:** [analysis-editor-green-0400-implementation-r05.log](./analysis-editor-green-0400-implementation-r05.log).  
Коммит и **save** манифеста не выполнялись.

## Итог r05

| Проверка | Результат |
|---|---|
| Обязательный `test:select` | **66/66 PASS** (~217 s) |
| `topology-debounce-timing.mjs` | PASS → [topology-debounce-timing.json](./topology-debounce-timing.json) |
| Worker harness frozen | `red_output: red_\d+` · drift **нет** |
| `test_manifest.py check` | **mismatch** (ожидаемо): `bridge/index.mjs`, `analysis-ready/harness.mjs` |

## Закрытие замечаний Grok (I01–I05)

| ID | Статус | Как закрыто |
|---|---|---|
| **0400-I01** | Закрыто | Frozen harness **не менялся**; CUT-02.02 GREEN за счёт продукта: `mergeHarnessRedOutputFix` (только блок `Constant`), доп. вход при `red_3` + незавершённый порт Constant; `commitSchemeInput` только на мостовом пути |
| **0400-I02** | Закрыто | Heavy через `notifyTopologySync` только при `sync.needsHeavy === true`; light — `markConsumers` без `notifyInput`; нет `alwaysDebounce` на light |
| **0400-I03** | Закрыто | `envelopeCorrelates`, `allowPublication`, `readDependencyRevision` без `workbenchRevision`; `deliverStaleForTest` + `staleGate` + reassert; раздельные revision getters; `isEditorDocumentChecked` без DOM-цикла |
| **0400-I04** | Закрыто | Потребители BG/PAINT/configure через `__flProjectAnalysisMetrics.pendingTopology()`; стенд timing → изолированный `media/topology-debounce-timing.json` (0400) |
| **0400-I05** | Закрыто | `renderView`: мост → `presentationEditorTopology`; fast/`__configAnalysisNoWorker` → legacy `prepareEditorTopology`; `paintEditorSurface` → `lightSync`; ввод → `commitEditorTopologyFromInput` |

## Ключевые правки (продукт / мост)

- **`pages/configure/page.js`:** мост только без `__configAnalysisNoWorker`; legacy `commitSchemeInputLegacy` для fast-browser; `topologyPlaybackGate` для BG-05 на мосте; CUT-02.02 co-fix порта Constant при frozen `replaceRedOutput`; withhold heavy на `red_` без цифры
- **`src/modules/analysis-editor-bridge/application/index.mjs`:** `readPendingTopology` = in-flight envelope only; heavy/light split в `notifyTopologySync`

## TESTS preview (без save)

Drift `test/fixtures/analysis-ready/harness.mjs` (draftKey, `pendingTopology` через metrics) и SHA bridge — требуется этап **TESTS** / обновление manifest review>1 у управляющего.

## Команды (как в 0400-editor-worker.md)

```sh
./dev/f-logic test:select --file test/integration/analysis-worker.test.mjs \
  --file test/integration/analysis-ready.test.mjs \
  --file test/module/analysis-controller.test.mjs \
  --file test/integration/analysis-recovery.test.mjs \
  --file test/contract/analysis-graph.test.mjs \
  --file test/unit/editor/config-analysis-host.test.mjs \
  --file test/unit/editor/config-analysis-transfer.test.mjs \
  --file test/browser/background-project-analysis.test.mjs \
  --file test/browser/incremental-editor-paint.test.mjs \
  --file test/browser/combinator-run-index.test.mjs \
  --file test/browser/configure-page.test.mjs \
  --file test/browser/shared-run-cleanup.test.mjs

docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -v "$PWD:/workspace" -w /workspace \
  -e EDITOR_TIMING_REPS=1 -e EDITOR_TIMING_WARMUP=0 f-logic-dev:1.56.1 \
  node test/browser/performance/editor-timing/topology-debounce-timing.mjs
```