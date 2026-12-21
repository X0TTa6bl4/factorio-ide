# 0400 — исполнитель TESTS, цикл 03

**Этап:** TESTS · **Основание:** [grok-0400-tests-14.md](./grok-0400-tests-14.md) · **Задание:** [0400-editor-worker.md](../0400-editor-worker.md)  
**Статус:** `0400-editor-worker.md` и `0000-background-analysis.md` — `in-progress`.  
**`preview` / `save` / `check` не выполнялись.** Сводки `grok-0400-tests-*.md` не создавались.  
**IMPLEMENTATION продукта не выполнялась.**

## 1. Что изменено по grok-14

### T03

- Убран общий `appliedConsumerPublication`. У каждого потребителя своя held-публикация: diagnostics / hints / index. Панель пишет `graphKey` топологии этого `renderSignals`.
- `renderStatus` подтверждает публикацию только если диагностика этого вызова согласована с текущим source; иначе остаётся прежняя held-публикация.
- `editor.suggestions` подтверждает hints только для текущей `listed.revision`.
- Idle-индекс больше не читает `__topologyPlanner.current.combinatorIndex`. Успех idle: journal `activeCombinatorIndex` с `usedMap: false` и пустые badges по контракту `combinator-run-index`.
- CUT-02.01 больше не требует `afterFp.index !== beforeFp.index` через `paint.builds`.
- Unit: planner-карта B не подтверждает индекс A.

### T05 стенд

- После загрузки стенд ждёт `#document ===` схема фикстуры.
- ID узлов приведены к `sN` (`g1` отвергается `readNodeId(..., "s")`). То же для BG `multiDraft`.
- Контрольный docker-run выполнен.

## 2. Команды

Перед каждым запуском: `docker ps --no-trunc`. Один тестовый контейнер.

```sh
./dev/f-logic test:select --list \
  --file test/integration/analysis-worker.test.mjs \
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
  --file test/browser/shared-run-cleanup.test.mjs \
  --file test/unit/analysis-worker-surfaces.test.mjs
```

`--list`: 13 файлов, без дублей. Unit surfaces добавлен к обязательному select 0400.

Стенд:

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -e EDITOR_TIMING_REPS=1 -e EDITOR_TIMING_WARMUP=0 \
  -e F_LOGIC_TOPOLOGY_TIMING_OUTPUT=.../media/topology-debounce-timing-0400-exec-cycle-03.json \
  -e F_LOGIC_TOPOLOGY_TIMING_LOG=.../media/topology-debounce-timing-0400-exec-cycle-03.log \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node test/browser/performance/editor-timing/topology-debounce-timing.mjs
```

Прогон из рабочего дерева, не из изолированной копии задания. Исторические `timing.json` / `rev04-run.log` не перезаписывались.

## 3. Результаты

| Область | Исход | Лог |
|---|---|---|
| Unit T03 + T05b | **19/19 PASS** | [unit-0400-exec-cycle-03.log](./unit-0400-exec-cycle-03.log) |
| analysis-worker | **9/9 PASS** | [analysis-worker-0400-exec-cycle-03.log](./analysis-worker-0400-exec-cycle-03.log) |
| module/contract/host/transfer | **36/36 PASS** | [module-contract-0400-exec-cycle-03.log](./module-contract-0400-exec-cycle-03.log) |
| analysis-ready | **5/6**: BG-READY.01 RED | [analysis-ready-0400-exec-cycle-03.log](./analysis-ready-0400-exec-cycle-03.log) |
| BG-01–05 | **0/5**: timeout, `bridgeInstalled:false` | [background-project-analysis-0400-exec-cycle-03.log](./background-project-analysis-0400-exec-cycle-03.log) |
| combinator-run-index | **0/1**: timeout `waitEditorTopologyPublished` | [combinator-run-index-0400-exec-cycle-03.log](./combinator-run-index-0400-exec-cycle-03.log) |
| shared-run-cleanup | **2/3** | [shared-run-cleanup-0400-exec-cycle-03.log](./shared-run-cleanup-0400-exec-cycle-03.log) |
| configure-page | **0/29** (3 fail, 26 cancelled) | [configure-page-0400-exec-cycle-03.log](./configure-page-0400-exec-cycle-03.log) |
| incremental-editor-paint | **0/19** (10 fail, 9 cancelled) | [incremental-editor-paint-0400-exec-cycle-03.log](./incremental-editor-paint-0400-exec-cycle-03.log) |
| стенд REPS=1 | **RED**: схема фикстуры открылась; `topology-metrics-idle-timeout` | [topology-debounce-timing-0400-exec-cycle-03.log](./topology-debounce-timing-0400-exec-cycle-03.log) |

Worker 9/9 сохранён после правок T03.

## 4. Самопроверка grok-14

| Требование | Факт |
|---|---|
| Публикация per consumer, не общий apply-токен | held-публикации разделены; worker 9/9 |
| Idle index по combinator-run-index, не planner | snapshot не читает planner; idle без badge |
| Негатив индекса: карта/journal A | restore journal A; unit planner-B vs index-A PASS |
| Стенд: схема фикстуры + контрольный запуск | схема совпала; idle не наступил за 20 с |
| Worker 9/9 | да |

## 5. Пути для манифеста

Все файлы `--list` выше, плюс:

- `test/browser/analysis-topology-readiness.mjs`
- `test/fixtures/analysis-worker/`
- `test/fixtures/analysis-ready/`
- `test/browser/performance/editor-timing/topology-debounce-timing.mjs`
- `dev/runner-test-registry.mjs`
- `pages/configure/page.js` (`__flConsumerObserve`)
- `pages/caret-complete.js` (`__flConsumerObserve`)

## 6. Статусы

- `0400-editor-worker.md`: `in-progress`
- `0000-background-analysis.md`: `in-progress`
