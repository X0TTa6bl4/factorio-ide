# 0400 — TESTS rev.06 (после Grok tests-05)

**Этап:** TESTS · **Основание:** [grok-0400-tests-05.md](./grok-0400-tests-05.md) (**T03, T05a**).  
**Предшественник:** [0400-tests-evidence-rev05.md](./0400-tests-evidence-rev05.md).  
**Остановка:** до Grok `grok-0400-tests-06.md` (файл ещё не создан). **`save` манифеста и коммит не выполнялись.**

## 1. Правки по блокерам tests-05

| ID | Изменение |
|---|---|
| **T03** | `assertSurfacesAligned`: сверка **DOM/observable** — `diagnostics.sourceRevision` vs `acceptedSourceRevision`, `panel.graphKey`, `index.builds`, подсказки (`menuRevision` обязателен, не пустой); `getter совпали с accepted, DOM…` при маскировке; `probeCaretSuggestRevision` — только DOM-поля подсказки; `surfaceFingerprints` без bridge getter |
| **T05a** | `waitTopologyIdle` в BG-файле: polling через `page.waitForFunction` (без длинного inner-loop в `waitTopologyMetricsIdle` → устранён subprocess **SIGKILL ~15 s** после BG-01); BG-04 после сломанного порта — ожидание `planner.pendingRevision` вместо полного idle; диагностика последнего wait в `lastWaitProbe` |

## 2. Прогоны (Docker)

### Integration 11

```sh
./dev/f-logic test:select \
  --file test/integration/analysis-ready.test.mjs \
  --file test/integration/analysis-worker.test.mjs
```

| Результат | Лог |
|---|---|
| **9/11 PASS**, **2 RED** | [analysis-ready-worker-0400-tests-rev06.log](./analysis-ready-worker-0400-tests-rev06.log) |

| Тест | Исход | Причина |
|---|---|---|
| **CUT-02.01** | **RED** | `диагностика sourceRevision ≠ accepted source` — DOM `sectionSourceKey` не совпадает с source-частью accepted (`editorProjectToken`); ожидаемый продуктовый RED по T03 |
| **BG-READY.01** | **RED** | timeout `waitFreshAcceptedPublication` 150 s (без изменений rev05) |
| Остальные 9 | PASS | |

### `background-project-analysis.test.mjs`

```sh
./dev/f-logic test:select --file test/browser/background-project-analysis.test.mjs
```

| Результат | Лог |
|---|---|
| **BG-01–BG-05 PASS** (~12 s) | [background-project-analysis-0400-tests-rev06.log](./background-project-analysis-0400-tests-rev06.log) |

**SIGKILL (rev05 → rev06):** до правки wait — TAP `signal: SIGKILL` на обёртке subprocess ~15 s, stderr `[BG-02] waitTopologyIdle start`, без OOM в `dmesg`. Причина: `waitTopologyMetricsIdle` (evaluate-цикл ~15 s) в дочернем процессе `node --test`. После замены wait — полный файл и `test:select` зелёные.

Паттерн `--name` в `runner-cli` — **полное** имя теста; для пошагового прогона в одном контейнере: `--test-name-pattern='BG-02:'` (см. [background-project-analysis-0400-tests-rev06-loop.log](./background-project-analysis-0400-tests-rev06-loop.log) до финальной правки wait).

### Стенд timing

```sh
F_LOGIC_TOPOLOGY_TIMING_OUTPUT="…/topology-debounce-timing.json" \
F_LOGIC_TOPOLOGY_TIMING_LOG="…/topology-debounce-timing-rev06-run.log" \
EDITOR_TIMING_REPS=2 \
docker run … node test/browser/performance/editor-timing/topology-debounce-timing.mjs
```

| Результат | Артефакт |
|---|---|
| **RED** (допустимо) | [topology-debounce-timing-rev06-run.log](./topology-debounce-timing-rev06-run.log) — `topology-metrics-idle-timeout` |

## 3. Манифест — preview review 2 (15 includes, без save)

```sh
python3 -B .cursor/scripts/test_manifest.py preview --task …/0400-editor-worker.md --review 2 \
  … (те же 15 includes, что rev05)
```

| Поле | Значение |
|---|---|
| `count` | **15** |
| `sha256` | `a17d8ce8937c98cbd217f8d183fd6095f45d3df3db0e2365e69eb1e8b8eb8aa6` |
| vs rev05 | `f83806c7…` → harness T03 + BG wait |

## 4. Статус

- **T05a:** обязательный select файла — **5/5 GREEN** с исходом каждого кейса в логе.  
- **T03:** тест ловит расхождение DOM source и accepted; **CUT-02.01 RED** на текущем продукте (не маскируется getter). Пустой `menuRevision` по-прежнему валит assert (до него не доходит при текущем RED source).  
- Следующий gate: **`grok-0400-tests-06.md`**.