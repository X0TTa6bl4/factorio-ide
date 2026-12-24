# W14-03-b. Сверка доказательств 0013 (IMPLEMENTATION 0014)

История 0013 не исправлялась и не создавалась заново. Этот файл фиксирует ту же сверку, что и [TESTS W14-03-b](../tests/w14-03-b-0013-discrepancy.md), плюс ссылки текущего запуска 0200.

## 0013 шаг 0300, попытка 1 в тексте шага

[0300-boundary.md](../../../../0013-task-_-configuration-fix/0300-boundary.md) в разделе попытки 1 ссылается на `p01-green.json`, `p13-green.json` и `0300-green.json`.

## Фактическое поле attempt трёх GREEN 0013

| Файл | attempt | Лог |
|---|---|---|
| `0013/.../implementation/p01-green.json` | 2 | `logs/p01-0300-attempt2.log` |
| `0013/.../implementation/p13-green.json` | 2 | `logs/p13-0300-attempt2.log` |
| `0013/.../implementation/0300-green.json` | 2 | `logs/0300-combined-attempt2.log` |

Шаг 0300 попытки 1 ссылается на GREEN попытки 2.

## 0013 попытка 1: существующие логи и сводки

- Есть: `p01-summary-attempt1.json`, `p13-summary-attempt1.json`, `logs/p01-0300-attempt1.log`, `logs/p13-0300-attempt1.log`, `logs/0300-combined-attempt1.log`
- Нет отдельного GREEN попытки 1 для P(01), P(13) и шага 0300. Текущие `p01-green.json` / `p13-green.json` / `0300-green.json` относятся к попытке 2.

## 0013 попытка 2

Есть сводки `*-attempt2.json`, логи `*-attempt2.log` и GREEN с `attempt: 2`.

## 0014 IMPLEMENTATION 0200 attempt 1

Ссылки шага совпадают с фактическими файлами этой попытки:

- P(01): [1-p01/p01-green.json](runs/0200/1-p01/p01-green.json), [1-p01/p01.log](runs/0200/1-p01/p01.log), attempt 1, runId `p01`
- P(13): [1-p13/p13-green.json](runs/0200/1-p13/p13-green.json), [1-p13/p13.log](runs/0200/1-p13/p13.log), attempt 1, runId `p13`
- P(14): [1-p14/p14-green.json](runs/0200/1-p14/p14-green.json), [1-p14/p14.log](runs/0200/1-p14/p14.log), attempt 1, runId `p14`
- итог: [0200-green.json](0200-green.json), [combined.log](runs/0200/1-combined/combined.log)

Подмены attempt/runId/пути на стенде W14-03-a остаются в P(14).
