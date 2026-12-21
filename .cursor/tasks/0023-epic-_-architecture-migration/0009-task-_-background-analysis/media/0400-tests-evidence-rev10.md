# 0400 — TESTS rev.10 (после Grok tests-09)

**Этап:** TESTS · **Основание:** [grok-0400-tests-09.md](./grok-0400-tests-09.md) (**T03** arbitrary tamper / grok-08 ловушка).  
**Предшественник:** [0400-tests-evidence-rev09.md](./0400-tests-evidence-rev09.md).  
**Остановка:** до Grok `grok-0400-tests-10.md`. **`preview` / `save` не выполнялись.**

## 1. T03 rev10 — снимки A/B и publication oracle

| Было (rev09) | Стало (rev10) |
|---|---|
| `tamper*DomStale` (STALE_INDEX, inject `red_1`, `Signal.STALE`) | **`captureDomConsumerSnapshots` / `restoreDomConsumerFromSnapshot`** — после GREEN B восстановление **одной** поверхности из снимка A |
| `assert.throws` без текста | **`assert.match` на подстроку** (`панель:`, `диагностика:`, `индекс:`, `подсказки:`) |
| `wire` из `#document`; подсказки только `signal_clock` | **Wire oracle:** имя сети в блоках `#live-signals`, согласование с `accepted` (+ cross-check текста); **checkRevision** ↔ `#editor-status[dataset.revision]` через `publicationMark` |
| grok-08: panel B + diag/hints A проходят при совпавших getter | **baseline B** (fingerprints публикации) проверяется **до** cross-check; statusRevision vs checkRevision |
| Индекс: jumps копировались с лишними связями | **`plannerFingerprint`**, badge на строке `Constant`, `domFingerprint`; jumps пересчёт по `panelWire` в `readConsumerSurfaces` |
| Подсказки: только `Signal.Signals` | **`probeCut0201HintsFingerprint`** = `red_output` + `signal_clock` composite fingerprint |

**Новые файлы:** `consumer-surface-snapshots.mjs`. **`waitConsumerSurfacesSettled`** — панель/accepted/текст/checkRevision.

## 2. Прогоны (T03 scope)

| Область | Исход | Лог |
|---|---|---|
| Unit surfaces + T05b | **10/10 PASS** | [analysis-worker-surfaces-unit-0400-tests-rev10.log](./analysis-worker-surfaces-unit-0400-tests-rev10.log) |
| Worker CUT-02 + T03 chromium ×4 | **9/9 PASS** | [analysis-worker-0400-tests-rev10.log](./analysis-worker-0400-tests-rev10.log) |
| analysis-ready (вместе с worker) | 14/15 (BG-READY.01 RED, продукт) | тот же прогон worker+log |

**T05b:** `isTopologyIdleSnapshot` — без изменений.

## 3. Diff (TESTS rev10)

- `test/fixtures/analysis-worker/consumer-surfaces-dom.mjs` — publication, panel wire, index planner/badge
- `test/fixtures/analysis-worker/consumer-surface-snapshots.mjs` — **новый**
- `test/fixtures/analysis-worker/harness.mjs` — baseline B, snapshots, `assertSurfacesAligned`, убраны tamper*
- `test/unit/analysis-worker-surfaces.test.mjs`
- `test/integration/analysis-worker.test.mjs` — 4 chromium negative через restore A

## 4. RED (продукт, вне T03)

BG-READY.01 timeout — без изменений ожиданий от rev09.

**T03 TESTS:** готов к **grok-0400-tests-10**.