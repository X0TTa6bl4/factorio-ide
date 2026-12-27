---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/ui-component/visual-scheme/canvas.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/integration/visual-scheme/background.test.mjs, test/integration/visual-scheme/indication.test.mjs, test/ui-component/ui/shell.test.mjs, test/ui-component/ui/workbench.test.mjs, test/viewmodel/ui/window.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures, ui/tests
parent: ./0000-canvas.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0008/0100. TESTS — отрисовать схему и управление видом в каталоге ui

[Контракт и критерии](./0000-canvas.md) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Тест-кейсы

Написать `test/ui-component/visual-scheme/canvas.test.mjs`. Изолированный монтаж в Chromium и проверка каталога реальным виджетом. Для каждой строки завести один статический `test("ID", …)`. Для всех продуктовых сценариев первый обязательный GREEN на 0200. Все варианты строки обязательны. Контроль VC-00 проверяет чувствительность проверок на 0100 без рабочего экспорта.

| Критерий | Имя | Исходное состояние и действие | Наблюдаемый результат |
|---|---|---|---|
| C1 | `VC-01` | Открыть крупный масштаб на C, Arithmetic MUL, Decider с первым GTE и вторым LT, Selector COUNT и конкретном событии. | Видны латинская C, ×, только ≥ и знак COUNT. Красный 1×1, светло-синий, оранжевый и зелёный 1×2. Полосатое серое событие 2×2 с именем класса. Нет имён и чисел на комбинаторах. Порты видны и без проводов. |
| C1 | `VC-02` | В двух разделах выбрать сравнивающий из образца, затем провод и снять выделение. Сверить доступное состояние и снимки отрисовки. | Белая рамка, все ветви обеих сетей вместе с продолжением во втором разделе выше прочих. При выборе провода подсвечена одна сеть. Легенда под холстом. Маркеры видны поверх собственных ветвей. |
| C1 | `VC-03` | По русским доступным именам найти кнопки со значками +, − и показа всей схемы. Проверить подсказки. Выполнить масштабирование, перетаскивание фона и показ всей схемы. Повторить команды кнопок с клавиатуры. Передать дальний, средний и ближний размеры, включая обе стороны и точку каждого принятого порога. | У каждой кнопки есть видимый значок, имя и подсказка по действию. Одна активация даёт одну команду. Пределы обзора содержат весь проект после подгонки. Порядок детализации соответствует контракту. Линия с концами за разными краями окна видна внутри. Выбор сохраняется, клеточные позиции неизменны. |
| C2 | `VC-04` | Установить 150 %, сменить кадр F с t1 на t2 и вернуться на t1. Для проверки лампочек повторить переходы вблизи и передать кадр Play с последним тиком t4 из VIT-04. Сопоставить положения, подсветку и число монтажей по кадрам. | На ближнем масштабе у Calc на t1 лампочка горит, на t2 погашена, при возврате на t1 горит. На t4 погашена. Вид и выделение прежние. Нет второй раскладки, перемонтажа и вызовов команд пользователя при обновлении. |
| C2 | `VC-05` | Смонтировать два экземпляра. Выбрать в первом, обновить скрытый второй, открыть, удалить выбранную цель и выполнить dispose с повторным монтажом. | Первый выбор не затрагивает второй. Во втором актуальная сцена без старой цели. Фокус остаётся доступен. После dispose нет вызовов, после повторного монтажа одно действие даёт один вызов. Строка с разметкой в подписи отображена текстом. |

## До реализации

**VC-00.** Сначала принять заведомо правильный пример, затем изменить в его копии только указанный признак. Подменить в ожидаемом ряду только латинскую C на кириллическую С. Проверка точного обозначения должна упасть при тех же размерах и цвете. Проверить конкретное расхождение. Тест не создаёт ожидаемый результат вместо продукта.

Добавить свой файл в [независимый список RUN-F4](../../../../test/fixtures/runner-acceptance/expected-cleaned-suite.mjs) и нужные проверки границы в [архитектурный набор](../../../../test/unit/architecture.test.mjs). Общие данные и помощники размещать в `test/fixtures/visual-scheme/`. Каталожные данные — в `ui/fixtures/visual-scheme/`. До изменения продукта выполнить `regression` и `registry` из следующего раздела, снять исходный результат `architecture` и каталога. Для `cases` отдельно сохранить расхождение по каждому ещё отсутствующему эффекту. Уже работавший сценарий зафиксировать как регрессию. Отсутствующий экспорт загружать только в зависимом кейсе. Сбой загрузки или стенда не считать доказательством ожидаемого RED.

Команда `test-controls` выполняет ровно VC-00.

```sh
./dev/f-logic --timeout 600 test:select --file test/ui-component/visual-scheme/canvas.test.mjs --name "VC-00"
```

## Итоговый GREEN

- `cases` — весь новый файл, ровно 6 имён. VC-00, VC-01, VC-02, VC-03, VC-04, VC-05.
- `regression` — целиком все 10 файлов второй команды, без исключения ранее принятых ID.
- `architecture` — полный контроль импортов с действующими точками входа.
- `registry` — ровно RUN-F4 со сверкой независимого перечня и журнала дочернего запуска.
- `catalog` — обе точки входа и все сценарии по [командам проверки каталога](../../0038-epic-_-ui/0000-ui.md#проверка-каталога). Отдельный каталог артефактов на каждый запуск.

```sh
./dev/f-logic --timeout 1800 test:select --file test/ui-component/visual-scheme/canvas.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/contract/visual-scheme/scene.test.mjs --file test/module/visual-scheme/grid.test.mjs --file test/module/visual-scheme/wires.test.mjs --file test/module/visual-scheme/placement.test.mjs --file test/integration/visual-scheme/persistence.test.mjs --file test/integration/visual-scheme/background.test.mjs --file test/integration/visual-scheme/indication.test.mjs --file test/ui-component/ui/shell.test.mjs --file test/ui-component/ui/workbench.test.mjs --file test/viewmodel/ui/window.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] Контроль VC-00 прошёл, обнаружил заданную ошибку и не подменил продукт.
- [ ] Для каждого ID записаны исход и фактический состав. Продуктовые файлы не менялись. Результаты шага в `media/0100/`.
