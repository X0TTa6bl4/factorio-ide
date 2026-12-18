# Приёмка 0020/0006 (после CHANGES_REQUIRED Grok, r3)

## Блокеры

| Тема | Статус |
| --- | --- |
| `adoptCheckedTextEdit`: сдвиг только между токенами; перенос `items`/`structure`; `validatedCheck` без stale adopted | закрыто |
| Эквивалентность дерева и диагностики | `config-incremental.test.mjs` |
| `config-analysis-host`: mock Worker (dispose/reset, generation, stale, comma/bracket) | `config-analysis-host.test.mjs` |
| Замеры median/p95 (space-input, line-before-declaration) | [timing.json](./timing.json) |
| **r2:** `sectionBundleCache` — ключ не только `scheme`, а `sourceRecords` (scenario, book, networks) + `profile` + `type` | `sectionBundleCacheKey` в `section-compile.js` |
| **r2:** мемо `inspectSections` — layout дерева (`treeSectionLayoutKey`: id, name, path) при неизменном `sectionSourceKey` | закрыто |
| **r3:** `sectionBundleCacheKey` + мемо включают `sectionPath` и `sectionName`; `sectionSourceKey` не расширяли | тест переименования раздела/папки |
| **UI:** `pages/configure/page.js` — `activeNetworkIssues` / `refreshProjectIssues` кэшируют `sectionSourceKey` + `treeSectionLayoutKey` | `treeSectionLayoutKey` экспортирован |

## Замеры

См. [timing.json](./timing.json) (`incremental-project-timing.mjs`, reps=7).

## Проверки (образ `f-logic-dev:1.56.1`, 2026-12-17)

| Команда | Результат |
| --- | --- |
| `node --test test/unit/runtime/train-events.test.mjs` | **5/5** pass (r3) |
| `section-compile.test.mjs` — переименование раздела/папки, тот же `sectionSourceKey` | индекс + topology со 2–3-го снимка |
| `node --test test/unit/runtime/event-run-acceptance.test.mjs` | **3/3** pass |
| `node --test test/unit/editor/config-incremental.test.mjs` | **9/9** pass (в т.ч. сценарий без смены scheme) |
| `node --test test/unit/editor/config-analysis-host.test.mjs` | pass |
| `./dev/f-logic test` | **exit 0** (unit, r3) |
| `./dev/f-logic test:full` | **exit 1** — несколько browser-тестов (таймауты Playwright ~30s, configure/projects/draft); unit+покрытие c8 в прогоне проходят до browser-фазы |

Статус задачи: **in-progress** (done — оркестратор).

## Ограничения

- `sectionSourceKey` по-прежнему отражает **содержимое** разделов (для редактора/проводов); порядок дерева вынесен в ключ мемо `inspectSections`, не в публичный `sectionSourceKey`.
- Worker + хост; configure остаётся синхронным до 0007.