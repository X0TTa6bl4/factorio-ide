# 0400 — TESTS rev.07b (после Grok tests-06)

**Этап:** TESTS · **Основание:** [grok-0400-tests-06.md](./grok-0400-tests-06.md) (**T03, T05b**).  
**Предшественник:** [0400-tests-evidence-rev07.md](./0400-tests-evidence-rev07.md).  
**Остановка:** до Grok `grok-0400-tests-07.md`. **`save` / `preview` / `check` не выполнялись** (пути для управляющего — §5).

## 1. Правки по блокерам tests-06

| ID | Изменение | Доказательство |
|---|---|---|
| **T03** | `assertSurfacesAligned`: согласованность **DOM** — `panel.graphKey` / `index.graphKey` с `acceptedGraphKey`; диагностика через `#editor-status` `editor.revision` ↔ подсказки при открытом caret-меню (без `dataset.revision` на меню, без сравнения с хвостом `sourceRevision` токена); ловушка getter≠DOM; экспорт `splitAcceptedToken` | `test/fixtures/analysis-worker/harness.mjs` ~243–360; unit §2 |
| **T03 негативные контроли** | Новый `test/unit/analysis-worker-surfaces.test.mjs`: позитив B + 4 независимых отказа (diag / panel / index / hints на A при B) + маскировка getter | [analysis-worker-surfaces-unit-0400-tests-rev07b.log](./analysis-worker-surfaces-unit-0400-tests-rev07b.log) **9/9 PASS** |
| **T05b** | `isTopologyIdleSnapshot` без `planner.pendingRevision`; unit на `pendingTopology === true` → не idle | `test/browser/analysis-topology-readiness.mjs` ~5–18; unit log выше |
| **impl-02 (TESTS)** | ready-harness / timing / BG idle — без отката на `pendingRevision` в `waitTopologyIdle` (unchanged strict predicate) | BG log: probe `pending:true`, без SIGKILL |

## 2. Самопроверка блокеров

### T03 — единство ревизий на поверхностях

| Требование tests-06 | Статус | Доказательство |
|---|---|---|
| Не getter / не пересчёт ключей в тесте | **Закрыто в проверке** | integration CUT-02.01 снова читает DOM в `readConsumerSurfaces` (`harness.mjs` ~165–199); assert не сверяет `sectionSourceKey` |
| Не `menu.dataset.revision` | **Закрыто** | `probeCaretSuggestRevision` — только `#editor-status` revision при меню (`harness.mjs` ~201–230) |
| Четыре негативных контроля на синтетике | **Закрыто** | unit: 4 теста + позитив; строки 52–93 `analysis-worker-surfaces.test.mjs` |
| Chromium CUT-02.01 | **GREEN** | [analysis-worker-0400-tests-rev07b.log](./analysis-worker-0400-tests-rev07b.log) 5/5 |

**Ограничение:** в Chromium `index.graphKey` читается из того же `planner.current`, что и панель — изолированный устаревший **только индекс** на реальном DOM пока не наблюдаем без IMPLEMENTATION; контроль логики индекса — unit + согласованность `hints.indexBuilds` / `paint.builds`.

### T05b — waitTopologyIdle / BG-04

| Требование tests-06 | Статус | Доказательство |
|---|---|---|
| Без `planner.pendingRevision` fallback | **Закрыто** | `waitTopologyIdle` (`background-project-analysis.test.mjs` ~124–137): только `pendingTopology()` + мост |
| `pendingTopology true` → не idle | **Закрыто (unit)** | `isTopologyIdleSnapshot` + unit T05b; BG probe `pending:true` при timeout |
| Без SIGKILL | **Закрыто** | [background-project-analysis-0400-tests-rev07b.log](./background-project-analysis-0400-tests-rev07b.log) exit 0, ~189 s, 3 RED по timeout |

## 3. Прогоны (Docker, один контейнер f-logic за запуск)

```sh
./dev/f-logic test:select --file test/unit/analysis-worker-surfaces.test.mjs
./dev/f-logic test:select --file test/integration/analysis-worker.test.mjs
./dev/f-logic test:select --file test/integration/analysis-ready.test.mjs
./dev/f-logic test:select --file test/browser/background-project-analysis.test.mjs
docker run --rm ... f-logic-dev:1.56.1 node test/browser/performance/editor-timing/topology-debounce-timing.mjs
```

| ID / область | Исход | Лог |
|---|---|---|
| **Unit T03/T05b** | **9/9 PASS** | [analysis-worker-surfaces-unit-0400-tests-rev07b.log](./analysis-worker-surfaces-unit-0400-tests-rev07b.log) |
| **CUT-02.01–03** | **5/5 PASS** | [analysis-worker-0400-tests-rev07b.log](./analysis-worker-0400-tests-rev07b.log) |
| **BG-READY.01** | **RED** (продукт) | [analysis-ready-0400-tests-rev07b.log](./analysis-ready-0400-tests-rev07b.log) — `waitFreshAcceptedPublication` 150 s |
| **BG-READY.02**, I06 | PASS | тот же лог 5/6 |
| **BG-01–05** | **2/5 PASS** | [background-project-analysis-0400-tests-rev07b.log](./background-project-analysis-0400-tests-rev07b.log) |
| **Стенд timing** | **RED** (допустимо) | [topology-debounce-timing-rev07b-run.log](./topology-debounce-timing-rev07b-run.log) |

## 4. RED: продукт vs проверка

| RED | Причина |
|---|---|
| BG-READY.01 | Нет штатной свежей accepted после stale — **продукт / мост** (`analysis-ready/harness.mjs` ожидание корректно не завершается таймером) |
| BG-02, BG-03, BG-04 | `pendingTopology` остаётся true, `bridgeReady: null` — **продукт**; проверка не ослаблена (нет fallback на `pendingRevision`) |
| timing стенд | `topology-metrics-idle-timeout` — **продукт / готовность публикации** (ожидаемо до IMPLEMENTATION I04) |

## 5. Diff путей (TESTS, эта итерация)

- `test/fixtures/analysis-worker/harness.mjs` — T03 assert/observable/index.graphKey
- `test/browser/analysis-topology-readiness.mjs` — `isTopologyIdleSnapshot`
- `test/unit/analysis-worker-surfaces.test.mjs` — **новый**, негативные контроли + T05b unit

**Для манифеста review 2 (управляющий):** к списку из rev05 добавить  
`test/unit/analysis-worker-surfaces.test.mjs`,  
`test/browser/analysis-topology-readiness.mjs`  
(прочие 15 includes без изменения состава).

## 6. Готовность к Grok tests-07

- T03: критерий tests-06 на уровне **логики проверки** закрыт (unit 4×neg + CUT-02.01 GREEN).  
- T05b: строгий idle + unit + BG без SIGKILL; product RED BG-02–04 зафиксирован с probe.  
- Следующий gate: **`grok-0400-tests-07.md`**.