# 0028/0002/0100 — TESTS попытка 4 (после 0001 @ 858725b)

Повторное открытие STRICT TESTS / шага 0100. `channels.test.mjs` не менялся (кроме краткой подмены для чувствительности с восстановлением `iron-plate`). Продукт `profile.js` / `channels.js` / `index.js` не трогались.

## Context (после обновления `green.json`)

| ID | revision | greenSha256 |
|---|---|---|
| 0028/0002/0100 | `db0383e1f754e69dfb150d887215a4b8b9e3267483f33ff3a1cb91b0071b9adf` | `af4ac837e6d426832568c6eefbd3189e86788a679ae1f51de01e0308351e55cc` |
| 0028/0002 (корень) | `650523c738ed8ebad3a4db573fd9198c2a5aba21ff8c3a767e324d3659e9c68a` | testsRevision `7c058442f2d26c6618d6a9da33be186278b5a75164a072297233c05ba2e3dc87` |

## Прогоны

Перед каждым: `docker ps --no-trunc` пуст.

| что | команда | exit | исход |
|---|---|---:|---|
| test-controls | `./dev/f-logic --timeout 180 test:select --file test/module/catalog/channels.test.mjs --name CC-00` | 0 | 1/1 |
| cases | `./dev/f-logic --timeout 180 test:select --file test/module/catalog/channels.test.mjs` | 0 | **9/9** |
| чувствительность | CC-00 с `gameName: iron-plates` | 1 | RED → восстановлено |
| green | `hash-log.mjs` → `implementation/green.json` | — | log `test-controls-r4.log` |

Журналы: [test-controls-r4.log](test-controls-r4.log), [cases-r4.log](cases-r4.log), [sensitivity-red-04.log](sensitivity-red-04.log), [implementation/test-controls-r4.log](implementation/test-controls-r4.log).

`workflow.py check 0028/0002/0100` → «Нет актуального PASS implementation» после `green()`.