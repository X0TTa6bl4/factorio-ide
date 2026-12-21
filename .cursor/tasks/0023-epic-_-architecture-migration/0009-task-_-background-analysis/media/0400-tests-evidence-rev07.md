# 0400 — TESTS rev.07 (после Grok tests-06)

**Этап:** TESTS · **Основание:** [grok-0400-tests-06.md](./grok-0400-tests-06.md) (**T03, T05b**).  
**Предшественник:** [0400-tests-evidence-rev06.md](./0400-tests-evidence-rev06.md).  
**Остановка:** до Grok `grok-0400-tests-07.md` (файл ещё не создан). **`save` манифеста и коммит не выполнялись.**

## 1. Правки по блокерам tests-06

| ID | Изменение |
|---|---|
| **T03** | Убраны `sectionSourceKey` в тесте и `menu.dataset.revision`; `observableAnalysisRevisions()` — DOM: `#editor-status` revision, `planner.graphKey`, `paint.builds`, подсказки = тот же editor revision при меню (`caret-complete.js` не пишет revision на меню); маскировка getter vs DOM |
| **T05b** | `waitTopologyIdle`: только `!pendingTopology()` + при наличии моста `isReady`/`isGraphSettled`; **без** `planner.pendingRevision`; BG-04 после сломанного порта — `requireStep: false`; polling `waitForFunction` (без SIGKILL) |

## 2. Прогоны (Docker)

### Integration 11

```sh
./dev/f-logic test:select \
  --file test/integration/analysis-ready.test.mjs \
  --file test/integration/analysis-worker.test.mjs
```

| Результат | Лог |
|---|---|
| **10/11 PASS**, **1 RED** | [analysis-ready-worker-0400-tests-rev07.log](./analysis-ready-worker-0400-tests-rev07.log) |

| Тест | Исход |
|---|---|
| **CUT-02.01** | **GREEN** — четыре DOM-поверхности согласованы с `acceptedGraphKey` / editor revision |
| **BG-READY.01** | **RED** — timeout 150 s `waitFreshAcceptedPublication` |
| Остальные | PASS |

### `background-project-analysis.test.mjs`

```sh
./dev/f-logic test:select --file test/browser/background-project-analysis.test.mjs
```

| Результат | Лог |
|---|---|
| **2/5 PASS**, **3 RED**, **без SIGKILL** (~190 s) | [background-project-analysis-0400-tests-rev07.log](./background-project-analysis-0400-tests-rev07.log) |

| Кейс | Исход | Probe (последний wait) |
|---|---|---|
| BG-01, BG-05 | PASS | — |
| BG-02, BG-03 | RED | `pending:true`, `bridgeReady:null`, blocks>0 |
| BG-04 | RED | после валидной правки: `pending:true` (T05b: не idle при metrics pending) |

Ожидание публикации контроллера без planner-fallback; GREEN за ~12 s с откатом на `pendingRevision` больше не считается доказательством (grok tests-06).

### Стенд timing

| Результат | Артефакт |
|---|---|
| **RED** (допустимо) | [topology-debounce-timing-rev07-run.log](./topology-debounce-timing-rev07-run.log) |

## 3. Манифест — preview review 2 (15 includes, без save)

| Поле | Значение |
|---|---|
| `count` | **15** |
| `sha256` | `5c8c701cb2c15d528b01df6bafd91f6af35b0b3dd670651f9a7165e785c582ed` |
| vs rev06 | `a17d8ce8…` → harness T03 + BG `waitTopologyIdle` T05b |

## 4. Статус

- **T03:** критерий tests-06 закрыт на уровне тестов; CUT-02.01 **GREEN** на текущем срезе DOM.  
- **T05b:** строгий idle зафиксирован; BG-02/03/04 **RED** по `pendingTopology` при отсутствии готового моста — ожидаемо до IMPLEMENTATION; subprocess **SIGKILL нет**.  
- Следующий gate: **`grok-0400-tests-07.md`**.