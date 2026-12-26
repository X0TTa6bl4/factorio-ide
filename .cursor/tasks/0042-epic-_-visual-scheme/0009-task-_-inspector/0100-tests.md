---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/ui-component/visual-scheme/inspector.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/integration/visual-scheme/background.test.mjs, test/integration/visual-scheme/indication.test.mjs, test/ui-component/visual-scheme/canvas.test.mjs, test/ui-component/ui/networks.test.mjs, test/integration/application/networks.test.mjs, test/viewmodel/ui/window.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures, ui/tests
parent: ./0000-inspector.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0009/0100. TESTS — переиспользовать панель сетей и показать свойства события

[Контракт и критерии](./0000-inspector.md) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Тест-кейсы

Написать `test/ui-component/visual-scheme/inspector.test.mjs`. Изолированный монтаж в Chromium и проверка каталога реальным виджетом. Для каждой строки завести один статический `test("ID", …)`. Для всех продуктовых сценариев первый обязательный GREEN на 0200. Все варианты строки обязательны. Контроль VN-00 проверяет чувствительность проверок на 0100 без рабочего экспорта.

| Критерий | Имя | Исходное состояние и действие | Наблюдаемый результат |
|---|---|---|---|
| C1 | `VN-01` | Дать выбранному Ready два входа stock и orders по 100 каналов. Начать до Play, передать Full, раскрыть оба счётчика и прокрутить вниз и обратно. | До Play только подключения. Затем оба списка свёрнуты. При раскрытии 200 строк доступны по порядку в общей прокрутке, размер панели прежний. Под поиском сначала закреплена stock, у границы её вытесняет orders, при возврате наоборот. |
| C1 | `VN-02` | Последовательно передать сети с 0, 1 и 2 сигналами. Нажать на имя и счётчик отдельно. Свернуть длинный список из закреплённой шапки. | Для 0 нет вымышленных строк, 1 виден сразу, 2 изначально свёрнуты. Имя управляет подключениями, число сигналов только их списком. После сворачивания видна своя шапка, соседняя сеть сохраняет состояние. |
| C1 | `VN-03` | Раскрыть канал со вкладами +12 и −12. Применить Delta +14 и −14. Ввести имя сети, затем часть имени сигнала. | Итог 0 отличим от отсутствия данных. Оба вклада обновились при прежнем итоге. По имени сети остаётся весь набор, иначе только совпавшие сигналы. Видны цвет, имя без префикса и оба счётчика. |
| C2 | `VN-04` | Открыть свойства Sender на t2, вернуть t1. Повторить на наследнике из VIT-05. Затем сбросить прогон. | Свойства и сети в одной панели относятся к одному тику. n меняется с 2 на 1. Унаследованные поля видны, 0, false и null различимы, unset отмечен прочерком. После сброса показаний нет. |
| C2 | `VN-05` | На телефоне потянуть за ручку вверх и вниз через три положения. Повторить стрелками. Провести пальцем по списку и по шапке сети. | Достижимы свёрнутое состояние, половина и весь экран. Ручка доступна всегда. Отдельных кнопок для этих действий нет. Список не сдвигает холст, шапка сети не меняет высоту. |
| C2 | `VN-06` | Во время просмотра второго устройства получить старую Delta первого, затем разрыв базы текущего и свежий Full. Смонтировать две копии, открыть скрытую и перемонтировать. | Чужая Delta проигнорирована, при разрыве один resync без частичной отрисовки, Full исправляет окно. Ключи, фокус и прокрутка сохранившихся строк стабильны. Нет влияния на другую копию или двойной отправки. |

## До реализации

**VN-00.** Сначала принять заведомо правильный пример, затем изменить в его копии только указанный признак. Сохранить правильные 200 строк, но сделать две прокрутки. Контроль одной области прокрутки должен обнаружить, что переход от последнего сигнала stock к orders перестал работать. Проверить конкретное расхождение. Тест не создаёт ожидаемый результат вместо продукта.

Добавить свой файл в [независимый список RUN-F4](../../../../test/fixtures/runner-acceptance/expected-cleaned-suite.mjs) и нужные проверки границы в [архитектурный набор](../../../../test/unit/architecture.test.mjs). Общие данные и помощники размещать в `test/fixtures/visual-scheme/`. Каталожные данные — в `ui/fixtures/visual-scheme/`. До изменения продукта выполнить `regression` и `registry` из следующего раздела, снять исходный результат `architecture` и каталога. Для `cases` отдельно сохранить расхождение по каждому ещё отсутствующему эффекту. Уже работавший сценарий зафиксировать как регрессию. Отсутствующий экспорт загружать только в зависимом кейсе. Сбой загрузки или стенда не считать доказательством ожидаемого RED.

Команда `test-controls` выполняет ровно VN-00.

```sh
./dev/f-logic --timeout 600 test:select --file test/ui-component/visual-scheme/inspector.test.mjs --name "VN-00"
```

## Итоговый GREEN

- `cases` — весь новый файл, ровно 7 имён. VN-00, VN-01, VN-02, VN-03, VN-04, VN-05, VN-06.
- `regression` — целиком все 11 файлов второй команды, без исключения ранее принятых ID.
- `architecture` — полный контроль импортов с действующими точками входа.
- `registry` — ровно RUN-F4 со сверкой независимого перечня и журнала дочернего запуска.
- `catalog` — обе точки входа и все сценарии по [командам проверки каталога](../../0038-epic-_-ui/0000-ui.md#проверка-каталога). Отдельный каталог артефактов на каждый запуск.

```sh
./dev/f-logic --timeout 1800 test:select --file test/ui-component/visual-scheme/inspector.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/contract/visual-scheme/scene.test.mjs --file test/module/visual-scheme/grid.test.mjs --file test/module/visual-scheme/wires.test.mjs --file test/module/visual-scheme/placement.test.mjs --file test/integration/visual-scheme/persistence.test.mjs --file test/integration/visual-scheme/background.test.mjs --file test/integration/visual-scheme/indication.test.mjs --file test/ui-component/visual-scheme/canvas.test.mjs --file test/ui-component/ui/networks.test.mjs --file test/integration/application/networks.test.mjs --file test/viewmodel/ui/window.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] Контроль VN-00 прошёл, обнаружил заданную ошибку и не подменил продукт.
- [ ] Для каждого ID записаны исход и фактический состав. Продуктовые файлы не менялись. Результаты шага в `media/0100/`.
