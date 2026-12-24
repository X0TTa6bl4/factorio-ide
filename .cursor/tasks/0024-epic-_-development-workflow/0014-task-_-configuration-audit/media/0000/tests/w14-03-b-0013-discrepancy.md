# W14-03-b. Расхождения доказательств 0013 шага 0300

История 0013 не исправлялась и не создавалась заново. Сверка по существующим файлам.

## Ссылки шага 0300 в тексте попытки 1

Файл [0300-boundary.md](../../../../0013-task-_-configuration-fix/0300-boundary.md) в разделе «Результат IMPLEMENTATION (попытка 1)» указывает:

- P(01): `p01-summary-attempt1.json`, `logs/p01-0300-attempt1.log`, **`p01-green.json`**
- P(13): `p13-summary-attempt1.json`, `logs/p13-0300-attempt1.log`, **`p13-green.json`**
- сводка шага: **`0300-green.json`**, `logs/0300-combined-attempt1.log`

## Фактическое поле attempt трёх GREEN

| Файл | Поле attempt | Лог внутри GREEN |
|---|---|---|
| `media/0000/implementation/p01-green.json` | **2** | `logs/p01-0300-attempt2.log` |
| `media/0000/implementation/p13-green.json` | **2** | `logs/p13-0300-attempt2.log` |
| `media/0000/implementation/0300-green.json` | **2** | `logs/0300-combined-attempt2.log` |

Шаг попытки 1 ссылается на GREEN попытки 2. Это и есть A6.

## Попытка 1 — существующие логи и сводки

| Артефакт | Путь | Поле attempt | Наличие |
|---|---|---|---|
| сводка P(01) | `p01-summary-attempt1.json` | 1 | есть |
| лог P(01) | `logs/p01-0300-attempt1.log` | — | есть, OK 6/6 |
| сводка P(13) | `p13-summary-attempt1.json` | 1 | есть |
| лог P(13) | `logs/p13-0300-attempt1.log` | — | есть |
| combined log | `logs/0300-combined-attempt1.log` | — | есть |
| GREEN P(01) попытки 1 | отдельный файл | — | **нет** |
| GREEN P(13) попытки 1 | отдельный файл | — | **нет** |
| GREEN шага 0300 попытки 1 | отдельный файл | — | **нет** |

Исходный GREEN попытки 1 утрачен: подтверждения `p01-green` / `p13-green` / `0300-green` с `attempt: 1` нет. Текущие файлы с этими именами относятся к попытке 2.

## Попытка 2 — существующие логи, сводки и GREEN

| Артефакт | Путь | Поле attempt | Наличие |
|---|---|---|---|
| сводка P(01) | `p01-summary-attempt2.json` | 2 | есть |
| лог P(01) | `logs/p01-0300-attempt2.log` | — | есть |
| GREEN P(01) | `p01-green.json` | 2 | есть |
| сводка P(13) | `p13-summary-attempt2.json` | 2 | есть |
| лог P(13) | `logs/p13-0300-attempt2.log` | — | есть |
| GREEN P(13) | `p13-green.json` | 2 | есть |
| GREEN шага | `0300-green.json` | 2 | есть |
| combined log | `logs/0300-combined-attempt2.log` | — | есть |

GREEN 0200 попытки 1 сохранены отдельно: `p01-green-0200-attempt1.json`, `p13-green-0200-attempt1.json`. Они не закрывают утрату GREEN 0300 попытки 1.
