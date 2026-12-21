# 0400 — TESTS rev.04 (после Grok tests-03)

**Этап:** TESTS · **Основание:** [grok-0400-tests-03.md](./grok-0400-tests-03.md) (**T05a, T03, T04, T05b, T06**).  
**Предшественник:** [0400-tests-evidence-rev03.md](./0400-tests-evidence-rev03.md).  
**Остановка:** до Grok `grok-0400-tests-04.md`. **`save` манифеста и коммит не выполнялись.**

## 1. Правки по блокерам tests-03

| ID | Изменение |
|---|---|
| **T05a** | `background-project-analysis.test.mjs`: импорт `./analysis-topology-readiness.mjs` (был `../…`) |
| **T03** | `readConsumerSurfaces` + `assertSurfacesAligned`: `sectionSourceKey` из DOM-снимка, сверка diag/panel/index; caret-probe для подсказок; падение при расхождении поверхностей даже при совпадающих getter |
| **T04** | BG-READY.01: `assertNoForceReadyWithoutInspect`, `waitFreshWorkerInspectPublication` (inspect-project + journal), `readProjectSessionId`; cleanup: `requireNetworkBlocks` после green |
| **T05b** | Timing: `acceptedBefore`/`acceptedAfter`, `portPublished` только при **новой** accepted + смене panel/blocks; лог в `topology-debounce-timing-rev04-run.log`; idle только `pendingTopology()` |
| **T06** | `BG-READY.I06 — журнал контроль pending`: live + synthetic control-synthetic в assert |

## 2. Прогоны (Docker)

### Integration 11

```sh
./dev/f-logic test:select \
  --file test/integration/analysis-ready.test.mjs \
  --file test/integration/analysis-worker.test.mjs
```

| Результат | Лог |
|---|---|
| **9/11 PASS**, **2 RED** | [analysis-ready-worker-0400-tests-rev04.log](./analysis-ready-worker-0400-tests-rev04.log) |

| Тест | Исход | Причина (продукт / ожидаемый RED) |
|---|---|---|
| BG-READY.01 | **RED** | `force-mark без inspect-project` после `deliverStaleForTest` — `markConsumers(..., { force: true })` поднимает `accepted` без нового `inspect-project` (T04) |
| CUT-02.01 | **RED** | `диагностика sourceRevision ≠ accepted`: DOM `sectionSourceKey` ≠ токен моста (`editorProjectToken` в `acceptedSourceRevision`) при тех же getter |
| Остальные 9 | PASS | в т.ч. BG-READY.02, I06, CUT-02.02/03 |

### `background-project-analysis.test.mjs`

```sh
./dev/f-logic test:select --file test/browser/background-project-analysis.test.mjs
```

| Результат | Лог |
|---|---|
| **BG-01 PASS**; файл завершён **SIGKILL** раннером (~15–31 s) | [background-project-analysis-0400-tests-rev04.log](./background-project-analysis-0400-tests-rev04.log) |

Импорт T05a исправлен (BG-01 выполняется). Полный BG-01–05 в select требует большего лимита времени раннера / отдельных `--file` на кейс — не блокер T05a.

### Стенд timing (изолированный mount + log)

Корень — **копия репозитория в контейнере** (`-v "$PWD:/workspace"`), вывод и лог — только в `media/` 0400:

```sh
F_LOGIC_TOPOLOGY_TIMING_OUTPUT=".cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/media/topology-debounce-timing.json" \
F_LOGIC_TOPOLOGY_TIMING_LOG=".cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/media/topology-debounce-timing-rev04-run.log" \
EDITOR_TIMING_REPS=2 \
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -e F_LOGIC_TOPOLOGY_TIMING_OUTPUT -e F_LOGIC_TOPOLOGY_TIMING_LOG -e EDITOR_TIMING_REPS \
  -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node test/browser/performance/editor-timing/topology-debounce-timing.mjs
```

| Результат | Артефакт |
|---|---|
| **RED** | [topology-debounce-timing-rev04-run.log](./topology-debounce-timing-rev04-run.log) — `topology-metrics-idle-timeout` |
| JSON | Обновление `topology-debounce-timing.json` **не** зафиксировано (прогон упал до записи payload) |

`portPublished` по новой `acceptedRevision` на текущем продукте не достигается — idle истекает раньше публикации portChange (как rev03).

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
| `sha256` | `effd4e285f6bdac714809e76f78cff8cdf8acecb2191021a0c051dbaa6ee82c7` |
| vs rev03 | `effd4e28…` (harness + timing + readiness + потребители) |

## 4. Статус

- Тесты усилены по Grok tests-03; целевые **RED** на текущем продукте: **BG-READY.01** (force без inspect), **CUT-02.01** (расхождение DOM-ревизий потребителей), **timing** (idle).  
- Следующий gate: **`grok-0400-tests-04.md`**; IMPLEMENTATION должен закрыть force-stale и единую ревизию на поверхностях, затем повтор прогонов.