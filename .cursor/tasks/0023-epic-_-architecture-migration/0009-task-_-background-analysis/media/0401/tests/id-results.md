# 0401 TESTS — возврат I04/I06, 22 декабря 2026

Сводка после решения архитектора по [стартовому примеру на `/`](../../../0400-editor-worker.md#стартовый-пример-на--и-чужой-ключ-черновика). Прежний TESTS PASS review 5 и манифест `c23652029f0bd00af6bcd74946e3cc6223ea6b48dffa18ce3719be91a5fecf5a` утратили силу. `pages/` и `src/` на этом этапе не менялись.

Предыдущая карта iter5: этот файл сохраняет ссылки на неизменённые GREEN ниже. Новые логи не перезаписывают iter5.

## Контрпример до правки тестов

| ID | Исход | Лог |
|---|---|---|
| **I06** `BG-READY.I06 — корень: без draftKey pathname схема не подхватывается` | **RED** `networkCount` actual 1, expected 0; `waitForTimeout(1500)` | [contract/iter6-i06-before.log](./contract/iter6-i06-before.log) · лимит 300 с · 4 с · код 1 |

Совпадает с IMPLEMENTATION [iter17b-portion-B-ids.log](../implementation/contract/iter17b-portion-B-ids.log).

## I04 и I06 после правки проверок

Профиль: production, Worker включён, debounce 1000 мс. Наблюдение панели до Play.

| ID | Файл и имя | Утверждение | Исход | Лог |
|---|---|---|---|---|
| **I06 контроль** | `test/integration/analysis-ready.test.mjs` · `BG-READY.I06 — контроль панели примера: пусто, фикстура, red_1` | Предикат отвергает пустую панель и `green_1`/`green_2`, принимает `red_1` | **GREEN** | [contract/iter6-i06.log](./contract/iter6-i06.log) |
| **I06** | тот же файл · `BG-READY.I06 — корень: без draftKey pathname схема не подхватывается` | Шесть пунктов 0400: нет своего черновика, чужой ключ с фикстурой, текст фикстуры не в редакторе, `CONFIGURATION_EXAMPLE`, готовность моста, до Play видна сеть `red_1` | **GREEN** | [contract/iter6-i06.log](./contract/iter6-i06.log) · лимит 300 с · 2 с · код 0 |
| **I04** | `test/browser/configure-page.test.mjs` · `корень показывает редактор, прогон и две сети одного сигнала` | На `/` и `/factorio-ide/` без своего черновика после анализа и до Play панель показывает `red_1` | **GREEN** | [contract/iter6-i04.log](./contract/iter6-i04.log) · лимит 300 с · 4 с · код 0 |

`--list`: [contract/iter6-list.log](./contract/iter6-list.log) · лимит 120 с · 1 с · код 0. Файлы `analysis-ready.test.mjs` и `configure-page.test.mjs`.

Согласованность: [evidence/iter6-i04-i06.md](./evidence/iter6-i04-i06.md).

## Пять ID — прежние GREEN, входы сценариев не перезапускались

Повторный прогон только изменённой группы I04/I06. `openEditorEntry` и `waitEditorTopologyPublished` по телу не менялись; в помощники добавлены наблюдения панели примера и `rejectWrongBrowserProfile` у открытия с чужим ключом.

| ID | Исход | Лог |
|---|---|---|
| CUT-02.01 | **PASS** iter4 | `contract/iter4-cut-02-01.log` |
| CUT-02.02 | iter3 PASS | |
| CUT-02.03 | **PASS** iter4 | `contract/iter4-cut-02-03.log` |
| BG-READY.01 | **PASS** iter5, свой черновик фикстуры | `contract/iter5-bg-ready-01.log` |
| BG-READY.02 | **PASS** iter5 | `contract/iter5-analysis-ready.log` |

Выборка §1, T03, стенд — без повторного прогона, логи iter4/iter3.

## Ограничения

- Продуктовый RED стенда iter4: `port@1000` не доходит до idle. Допустимо на TESTS.
- Полный файл `configure-page` и `analysis-ready` целиком в этом возврате не гонялись.
- Манифест review 5 больше не действует; новый preview делает управляющий после этого отчёта.
