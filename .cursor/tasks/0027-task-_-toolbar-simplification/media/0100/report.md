# 0027/0100 — отчёт исполнителя TESTS

## Контекст (после правок тестов)

| ID | revision | testsRevision | greenSha256 |
|---|---|---|---|
| 0027/0100 | `05d9581c2ca6acfa8a5e15874b394ba20027e48768c9120ffca47cc53b11f2c9` | — | — |
| 0027 | `cc175effe914dc7f3453b22254a34be25d8eff245822e53eca481dbee03c4eb8` | `78de46ccab50b38caf86e7b7789ff89596b085cd6cfd892cbc2f31131bc4447c` | — |

Образ: `f-logic-ui-check:1.56.1` (id `f58155f91218`), пересборка не выполнялась.

## Команды

Перед каждым запуском: `docker ps --no-trunc` — активных тестовых контейнеров нет.

### GREEN test-controls

```sh
docker run --rm --ipc=host -v "$PWD:/workspace:ro" f-logic-ui-check:1.56.1 \
  timeout --verbose --kill-after=10s 300s node ui/tests/simulation-toolbar.mjs --controls
```

- Код выхода: **0**
- Журнал: [implementation/test-controls.log](implementation/test-controls.log)
- sha256: `845eb87dae596ca0a42afbcdd8028fee895f9376e8b6a9cb865120e0515180b7`
- Доказательство: [implementation/green.json](implementation/green.json)

### RED продукта (toolbar)

```sh
docker run --rm --ipc=host -v "$PWD:/workspace:ro" f-logic-ui-check:1.56.1 \
  timeout --verbose --kill-after=10s 300s node ui/tests/simulation-toolbar.mjs
```

- Код выхода: **1**
- Журнал: [red-toolbar.log](red-toolbar.log)
- sha256: `f5a5d900ed661eaffe6f7348f13cbfb9beedff4933e45cdf6c79ef40973240d2`

## Исходы по ID

| ID | Исход | Комментарий |
|---|---|---|
| TB-00 | PASS | Стенд и контроль расхождения тика |
| TB-01 | PASS | Регрессия |
| TB-02 | PASS | Регрессия |
| TB-03 | PASS | Регрессия |
| TB-04 | PASS | Регрессия |
| TB-05 | PASS | Регрессия |
| TB-06 | PASS | Регрессия |
| TB-07 | PASS | Регрессия |
| TB-08 | PASS | Регрессия |
| TB-09 | **FAIL** | Дубли id: `compact-speed-name`, `compact-speed`, `compact-speed-value`, `compact-speed-menu` при двух копиях фрагмента без подмены |
| TB-10 | PASS | Регрессия + уточнённые проверки фокуса |
| TB-11 | PASS | Регрессия |
| TB-12 | **FAIL** | До ответа обработчика видимая скорость **2**, ожидание **10** (поле и выбранный пункт согласно утверждению) |
| TB-13 | PASS | Новые проверки внешнего фокуса |
| TB-14 | **FAIL** | При `version:3` с тем же тиком 11 — **17** записей MutationObserver (кнопки, список скорости, атрибуты), ожидание **0** вне смены тика |

## Причины RED (продукт, база до 0200)

1. **TB-09 / C2:** общие DOM-id в двух экземплярах `compact-toolbar.html`; тест больше не переименовывает id.
2. **TB-12 / C1:** при выборе 2 UI показывает 2 до завершения Promise обработчика; контракт 0027 требует индикацию подтверждённой 10.
3. **TB-14 / C4:** `update` с изменением только версии при том же тике перерисовывает кнопки и список скорости, а не только текст тика.

## Изменения в тестах (кратко)

- Убраны ручное `dataset.simulationToolbarReady` в стенде и `replaceAll` id в TB-09.
- TB-09: два исходных фрагмента, аудит id и ARIA, dispose/повторный mount на том же корне.
- TB-10: сравнение `document.activeElement` с узлами; отдельно accessible name.
- Добавлены TB-12 (задержка speed), TB-13 (внешний фокус), TB-14 (MutationObserver).

## Критерии 0100

- Первый пункт (**TB-00 + чувствительность TB-09/12/14**): выполнен по журналам выше; отметку в `0100-tests.md` оставляю управляющему (граница правок — только `media/0100` и тест).
- Второй пункт (независимое ревью TESTS): **открыт**.

## Ограничения

- Продуктовые файлы не менялись.
- 0200, `compact.mjs`, `check.mjs`, статусы CLI, коммиты — не выполнялись.
- Оставшиеся риски: TB-12 подопыты resolve/reject и снимок до завершения handler стоит сверить ревьюеру на стабильность тайминга; TB-14 чувствителен к составу записей observer (список типов в логе).

---

## Попытка 2 (ответ на ревью №01)

### Исправления по замечаниям

| ID | Что сделано |
|---|---|
| **TB09-STALE** | Добавлены `readToolbarDisplay(root)` и чтение живого DOM второго пульта после Step (`second.root`), без кэша `audit` монтажа. |
| **TB12-REJECT** | Второй опыт: `reject(new Error('speed-denied'))` и `await promise.catch(() => {})` вместо `resolve({ ok: false })`. |
| **TB12-AFTER** | `assertSpeedIndicatorsAll` сверяет видимое число, поле и выбранный пункт после ok без снимка и после reject. |
| **TB14-FIRST** | `classify()` по батчам observer: допускаются только `characterData`/`childList` в поддереве тика; любая запись атрибута или узла вне тика валит тест. |

### Контекст (после правок попытки 2)

| ID | revision | testsRevision | greenSha256 |
|---|---|---|---|
| 0027/0100 | `2fdf9a0658856fc01c872dc3efde66d7fe9fdb7515f5c80d17175ebf1b6903df` | — | `28a0bcbbd57a669c24f5a7388b085eb9a045c246d73c68e85c4488bd2a1751a4` (файл green.json) |
| 0027 | `85c1fad9e09c2aab157cee13161bfe7a3dd4444e6ff32b2a9ef245a7e928e97b` | `54ed73ca7945e5209e88832e21aece473086e8e4bd5bc2134582f7bba1be58f2` | — |

### Команды попытки 2

Перед запуском: `docker ps --no-trunc` — пусто.

**test-controls** — exit **0**; журнал [implementation/test-controls.log](implementation/test-controls.log), sha256 `845eb87dae596ca0a42afbcdd8028fee895f9376e8b6a9cb865120e0515180b7`; [implementation/green.json](implementation/green.json) revision `2fdf9a0658856fc01c872dc3efde66d7fe9fdb7515f5c80d17175ebf1b6903df`.

**toolbar** — exit **1**; журнал [red-toolbar-02.log](red-toolbar-02.log), sha256 `fca45e387153e8a6c63be1a5b08c7db0c4c4b994e6bbc21b9a6e67a5856ea14f`. Попытка 1: [red-toolbar.log](red-toolbar.log), sha256 `f5a5d900ed661eaffe6f7348f13cbfb9beedff4933e45cdf6c79ef40973240d2`.

### Исходы попытки 2

| ID | Исход | Комментарий |
|---|---|---|
| TB-00 | PASS | без изменений |
| TB-01–08 | PASS | регрессия |
| TB-09 | **FAIL** | дубли id (как в попытке 1) |
| TB-10–11 | PASS | регрессия |
| TB-12 | **FAIL** | видимое `2` вместо `10` до ответа (подопыты reject/after не достигнуты из‑за раннего FAIL) |
| TB-13 | PASS | |
| TB-14 | **FAIL** | **первый** update 10→11: 16 запрещённых записей (кнопки, список скорости, `aria-selected`, `hidden` и т.д.); второй update не дошёл до отдельной проверки |

### Причины RED (попытка 2)

1. **TB-09:** те же дубли id.
2. **TB-12:** преждевременная индикация 2 (C1).
3. **TB-14:** при смене тика продукт переписывает не только текст тика, а кнопки и список скорости (C4); ужесточение TB14-FIRST ловит RED уже на первом update.

### Критерии

- Первый пункт 0100: TB-00 GREEN, чувствительность TB-09/12/14 на продукте подтверждена журналами попытки 1 и 2.
- Второй пункт: ждёт повторного ревью после устранения замечаний TB09-STALE, TB12-REJECT, TB12-AFTER, TB14-FIRST в коде тестов.

### Ограничения

Продукт, статусы CLI, `01.json` ревью, commit/push не менялись.

---

## Возврат TESTS (попытка 3) — исправление TB-14 / Playwright

### Причина

После 0200 TB-14 падал на «ссылки на узлы сохранены»: узлы возвращались из `page.evaluate` и передавались обратно аргументом `saved`. Playwright 1.56.1 сериализует их, `===` с живыми `HTMLElement` всегда ложно.

### Исправление в тесте

- Ссылки Step / Play / Reset / кнопка скорости / тик сохраняются в `window.__tb14Refs` в той же страничной сессии до observer.
- Финальная сверка `===` выполняется в отдельном `page.evaluate()` без передачи узлов через границу.
- Классификация MutationObserver, фокус на Reset, скорость 10, ноль команд — без ослабления.

### Продукт в этой попытке

Файлы пульта (`simulation-toolbar.js`, `widgets.js`, `compact-toolbar.html`, …) **не правились** исполнителем возврата TESTS; текущее дерево включает изменения **0200**.

### Контекст

| ID | revision | testsRevision |
|---|---|---|
| 0027/0100 | `b3dd07cb32afc8b53c51985d904caf13cd6ef6296a1054b94e298d43545ab72d` | — |
| 0027 | `d8d847c94a357b7052970cb97bc66f1b7422713db61427f1be686c62abd00c9d` | `4f7910e4f14c19dbaf952fea32ae650ec75f23fb1451ef722790faf0d7e9c6b4` |

`green.json` sha256: `ce7227860ef62ec85f5a829138e11ad26ceb38ac64bb64a28ff6fbf12b473609`.

### Команды

Перед запуском: `docker ps --no-trunc` — пусто.

| Команда | Exit | Журнал | sha256 |
|---|---|---|---|
| `--controls` | **0** | [implementation/test-controls.log](implementation/test-controls.log) | `845eb87dae596ca0a42afbcdd8028fee895f9376e8b6a9cb865120e0515180b7` |
| полный toolbar | **0** | [toolbar-after-tb14-fix.log](toolbar-after-tb14-fix.log) | `1515d3f4e0fad4cad420748b7ed0bfd821a84f6bce0403b201255b703f72218f` |

### Исходы TB (продукт после 0200)

| ID | Исход |
|---|---|
| TB-00 | PASS |
| TB-01–14 | PASS |

Исторический RED на базе **0026** (до 0200) сохранён в [red-toolbar.log](red-toolbar.log) и [red-toolbar-02.log](red-toolbar-02.log); текущий GREEN toolbar относится к **исправленному продукту 0200**, не заменяет доказательство исходного RED.

### Ограничения

Критерии 0100 не отмечались. Статусы CLI, сводки ревью `01.json`/`02.json`, commit/push — не выполнялись.

---

## Повторное открытие TESTS — уточнения по замечаниям архитектора

### Изменения в `simulation-toolbar.mjs`

| Область | Что сделано |
|---|---|
| **TB-13** | Внешний текст — обычный `<p>` без `tabindex`; клик Playwright по `#external-text` после фокуса на Step; `focusOutsideToolbar()` проверяет, что фокус не в пульте после клика и после `pending` v2. Сценарий внешней кнопки и playing/Reset/скорость сохранены. |
| **TB-12** | `speedSelectionState()` считает все `aria-selected="true"`; на каждом этапе TB-12 требуется ровно один выбранный пункт и нужное значение. |
| **TB-14** | Добавлены `runTB14VersionOnly` для **pending** и **error**: повторная подача тех же данных с ростом только `version`, ожидание **0** записей observer. Сценарий P/тик/ссылки/`classify` сохранён. |
| **Очистка** | Удалены неиспользуемые API стенда: `activeId`, `activeIsToolbar`, `toolbarFocused`, `toolbarRegionFocused`. |

Продукт в этой попытке **не менялся** (состояние от незакрытого 0200).

### Контекст

| ID | revision | testsRevision |
|---|---|---|
| 0027/0100 | `0bd6b7a1f78077f749cce76e982f348003b71e642230d2f5fabf7c10b3ecbdd5` | — |
| 0027 | `d8d847c94a357b7052970cb97bc66f1b7422713db61427f1be686c62abd00c9d` | `4f7910e4f14c19dbaf952fea32ae650ec75f23fb1451ef722790faf0d7e9c6b4` |

`green.json` sha256: `552c2f0f528c323fa09b2a47870e9bc6b88329cb358ea6efbbf345669e621f59`.

### Команды

Перед запуском: `docker ps --no-trunc` — пусто.

| Команда | Exit | Журнал | sha256 |
|---|---|---|---|
| `--controls` | **0** | [implementation/test-controls.log](implementation/test-controls.log) | `845eb87dae596ca0a42afbcdd8028fee895f9376e8b6a9cb865120e0515180b7` |
| полный toolbar | **1** | [red-toolbar-03.log](red-toolbar-03.log) | `a4e8e53f9d18b5ad77ada04da917d273792fa6c70314ccb3fc7c285faf2264c2` |

Исторический RED базы 0026: [red-toolbar.log](red-toolbar.log), [red-toolbar-02.log](red-toolbar-02.log). GREEN на продукте 0200 до этих правок: [toolbar-after-tb14-fix.log](toolbar-after-tb14-fix.log) — **не** подменяет исходный RED.

### Исходы TB (текущий продукт 0200 + новые проверки)

| ID | Исход |
|---|---|
| TB-00 | PASS |
| TB-01–12 | PASS |
| TB-13 | **FAIL** | после `pending` фокус уходит на пульт (`focusOutsideToolbar` ложно) |
| TB-14 | **FAIL** | **pending** version-only: **1** лишняя запись observer (ожидание 0); вариант **error** не достигнут из‑за падения на pending |

### Ограничения

Критерии 0100 не отмечались. Сводки ревью, статусы CLI, commit/push — не выполнялись.