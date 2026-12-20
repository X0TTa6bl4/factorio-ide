# Проверка 0020/0005 — сквозная приёмка сетей и глобальных разделов

Дата: 2026-12-17 (Grok r2–r3).

## Версия дерева

См. [tree-head.txt](./tree-head.txt).

## Изменения по ревью Grok r2

| Требование | Реализация |
| --- | --- |
| `#diagnostics-list`: «Глобальная сеть green_1 не объявлена» после снятия объявления и reload; отсутствие после `DISPATCH_FEED`; raw `localStorage.networks` до/после; без пропуска при «N ошибок» | [global-sections-acceptance.test.mjs](../../../../test/browser/global-sections-acceptance.test.mjs): безусловные `assertDiagnosticNotice`, `peekRawDraft` / `waitForStoredNetworkRecord`; [page.js](../../../../pages/configure/page.js) `activeNetworkIssues` / `projectDiagnostics` для `undeclared-global-network` на активном разделе |
| После `data-connection-jump` к `link` — сразу Station и видимый `#events-view` | Тест: клик по jump с «link» и «Вход»; [network-panel.js](../../../../pages/configure/network-panel.js) `resolveJumpTarget` для событий вне combinator index |
| Переход к событию | Обязательный клик `[data-connection-jump]`; без fallback на вкладку «События» |

## Grok r3 — регрессия trial-acceptance

**Симптом:** после retype `Dispatch` → global `green_1` / `signal-A` в панели показывала **0** вместо **7** (`trial-acceptance.test.mjs`).

**Причина:** отложенный `flush` черновика (`packWorkbench` + `stabilizeNetworkRecords`) через `reportDraft` подменял `tree` и менял `sectionSourceKey` (поле `networks`) уже при активном `projectRun`. Топология панели «Сети» расходилась с публикацией тика; строки глобального провода исчезали или шли без `data-value` → `channel(..., "global")` давал 0.

**Исправление в [page.js](../../../../pages/configure/page.js):**

- при живом прогоне разделов не перезаписывать `sections.tree` из ответа `flush`;
- `signalPanelTopology` — рисовать сети из публикации, если редакторская топология временно недоступна.

Зелёные в `test:full`: `global-sections-acceptance` (оба URL), **trial «локальные 2 и 5…»**.

## Прогоны

```text
./dev/f-logic test
./dev/f-logic test:full
```

| Команда | Результат | Лог |
| --- | --- | --- |
| `test` | **786 / 0** | [test-run.log](./test-run.log) |
| `test:full` | **1049 pass, 18 fail** | [test-full-run.log](./test-full-run.log) |

Скриншоты (r2): `networks-390*.png`, `networks-1440*.png`.

## Ограничения

- Коммит и `done` не выполнялись — оркестратор.
- В `test:full` остаются **18** посторонних падений (не в scope 0005); полный зелёный suite не достигнут.
- На узком 390px проверки прокрутки панели сетей условные; на 1440px — `assertSignalScrollPersistence`.