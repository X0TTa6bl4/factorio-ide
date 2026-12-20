# 0200 — карта ID → тесты

| ID | Файл | Имя теста | Утверждение |
|---|---|---|---|
| (реестр) | `test/contract/navigation-targets.test.mjs` | `реестр 0002 — navigation-targets…` | Область `network-panel` |
| NAV-03 | `test/module/navigation.test.mjs` | `NAV-03.01 — PUB-03 named Bravo…` | Заголовок `named` в `events` без `wireId`; привязки `b_out`/`b_in` по `bindingId`; диапазон объявления ≠ диапазон привязки |
| NAV-03 | `test/module/navigation.test.mjs` | `NAV-03.02 — сессия B: stale-session…` | `stale-session` для callback A; несовместимый цвет `b_in` без `openPort` |
| NAV-05 | `test/contract/navigation-targets.test.mjs` | `NAV-05.01 — dual-port до и после соседа…` | Команда без `range`; подключение без `port`; выходы `out`+цвет; один `openPort` до/после вставки соседа |
| NAV-05 | `test/contract/navigation-targets.test.mjs` | `NAV-05.02 — удалённый ключ, ambiguous-target…` | `missing-target` / `ambiguous-target` / успех только для нового `targetKey` |

## Перенос из signal-contributors

| Исходный кейс | Новый ID | Судьба |
|---|---|---|
| [имя блока и сдвиг](../../../test/browser/signal-contributors.test.mjs#L704) | NAV-02 (0100), контекст событий — NAV-03 | Адресация в module; события/привязки PUB-03 |
| [одноимённые блоки и два цвета](../../../test/browser/signal-contributors.test.mjs#L767) | NAV-01 (0100) | Module |
| [два цвета одного комбинатора](../../../test/browser/signal-contributors.test.mjs#L830) | NAV-05.01 | Contract dual-port + валидатор команды |

Регрессия 0100: NAV-01.01–NAV-02.02 остаются в `test/module/navigation.test.mjs`.