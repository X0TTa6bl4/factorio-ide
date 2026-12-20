# 0007 network-widget — закрытие по шагам (эпик 0023)

**Дата сводки:** 2026-12-20 (управляющий чат очереди).  
**Статус YAML / git:** не менялись (по политике эпика до явного поручения).

## Итог

Все шаги **0100–0500** прошли **TESTS** и **IMPLEMENTATION** с независимыми сводками Grok в `media/grok-<шаг>-<этап>-NN.md`.

| Шаг | TESTS | IMP | Инциденты |
|-----|-------|-----|-----------|
| 0100 mount-layout | r02 PASS `7d67b5c8…` | r02 PASS | **0100-I01** frozen на IMP → TESTS r02 |
| 0200 patch-session | r02 PASS `5ed600b2…` | r02 PASS | **0200-I01** `isolated.html` → TESTS r02 |
| 0300 events-lifecycle | 01 PASS `f65acd1e…` | 01 PASS | — |
| 0400 filter-focus | 01 PASS `cab3278c…` | 01 PASS | — |
| 0500 dom-budget | r02 PASS `a43e4ed3…` | r02 PASS | **0500-I01** oracle/harness/isolated → TESTS r02 |

## Финальная обязательная выборка (0500)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs
```

**50/50 GREEN** — [network-widget-green-0500-implementation-r02.log](./network-widget-green-0500-implementation-r02.log).

## Продукт

`ui/widgets/network-panel/` — изолированный виджет: монтаж, patch/session, события, фильтр/фокус, DOM-бюджет на 1000 сетей.

## Дальше по эпику 0023

**0008** interactive-ui-catalog → **0009** background-analysis → **0010** cutover → **0011** retire → **0012** приёмка (стоп архитектора).