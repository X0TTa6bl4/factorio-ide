# 0100 — карта ID → тесты

| ID | Файл | Имя теста | Утверждение |
|---|---|---|---|
| (реестр) | `test/module/navigation.test.mjs` | `реестр 0002 — navigation.test.mjs…` | Файл в области `network-panel` |
| NAV-01.01 | `test/module/navigation.test.mjs` | `NAV-01.01 — при A1 в двух разделах red и green…` | Два вызова `openPort`; раздел `s2`, вид `code`; непересекающиеся диапазоны `red_output` и `green_output` по эталону топологии |
| NAV-01.02 | `test/module/navigation.test.mjs` | `NAV-01.02 — цель подключения без порта…` | Один вызов; `port` отсутствует; диапазон объявления, не поле выхода |
| NAV-02.01 | `test/module/navigation.test.mjs` | `NAV-02.01 — вставка строки сверху…` | До принятия r2: `pending-index`, 0 вызовов; после r2: один вызов с диапазоном, сдвинутым на длину `// shift\n` |
| NAV-02.02 | `test/module/navigation.test.mjs` | `NAV-02.02 — после удаления A1 и r3…` | `missing-target`; 0 вызовов; `documentState` и выделение не меняются |

## Перенос из реестра пилота

| Исходный кейс | Новый ID | Судьба |
|---|---|---|
| [signal-contributors: одноимённые блоки](../../../test/browser/signal-contributors.test.mjs#L767) | NAV-01.01 (раздел), NAV-01.02 (объявление) | Module без DOM; ключи из `buildSourceTargetIndex` |
| [signal-contributors: имя блока и сдвиг](../../../test/browser/signal-contributors.test.mjs#L704) | NAV-02.01, NAV-02.02 | Module; стабильный `targetKey` и отказ при утрате цели |
| [signal-contributors: два цвета выхода](../../../test/browser/signal-contributors.test.mjs#L830) | NAV-01.01 | Объединён с разными разделами в одну фикстуру `nav01DualSectionSnapshot` |

Браузерные сценарии остаются до адаптации в 0010; здесь только разрешение адреса и журнал порта открытия.