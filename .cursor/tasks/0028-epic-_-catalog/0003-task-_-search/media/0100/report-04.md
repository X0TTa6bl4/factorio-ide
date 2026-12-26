# TESTS попытка 04 — пакет 43257e0 (ARCH-008 + иерархия поиска в CS-08)

Изменён только `test/contract/catalog/search.test.mjs`. Продукт, Markdown, статусы не трогались.

## Context после правок

| ID | Поле | Значение |
|----|------|----------|
| 0028/0003 | testsRevision | `bce7336f1f12534015cfb86873ab7dd1e759715b6969acb98eff081523809c6c` |
| 0028/0003/0100 | revision | `4891d52502d08832479f19b7a7092be206c2ba0bf422a6caae2dc939ef2bd772` |

## Прогоны (docker ps пуст, `f-logic-dev:1.56.1`, `run-log-04.sh`)

| Запуск | Команда (суть) | Исход |
|--------|----------------|--------|
| test-controls | `test:select … --name CS-00` | exit **0**, 1/1 |
| cases-full | `test:select … search.test.mjs` | exit **1**, **6 pass / 5 fail** |
| чувствительность | CS-00 с `barrels.length === 3` | exit **1**, 2 !== 3; ожидание восстановлено на 2 |

Журналы: `test-controls-04.log`, `cases-full-04.log`, `sensitivity-red-04.log`; `implementation/test-controls-04.log`, `implementation/green.json` (test-controls).

## Исходы CS-00–CS-10 (полный файл)

| ID | Исход |
|----|--------|
| CS-00 | PASS |
| CS-01 | FAIL — `getById`/`has`/`getLabel` без `ok: true` (ARCH-008) |
| CS-02 | FAIL — `getByKey`/`get` без Result |
| CS-03 | PASS |
| CS-04 | PASS |
| CS-05 | PASS |
| CS-06 | PASS |
| CS-07 | PASS |
| CS-08 | FAIL — `groups()` без Result (до проверок barrel/platform) |
| CS-09 | FAIL — `search` invalid-input без `error.retryable` |
| CS-10 | FAIL — `getByKey` без Result |

Ожидаемый дальнейший RED на 0200: иерархия поиска (barrel recipes, platform hub vs wube) после внедрения Result в CS-08.