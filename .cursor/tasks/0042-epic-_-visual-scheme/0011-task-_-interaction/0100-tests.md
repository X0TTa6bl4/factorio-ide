---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/e2e/visual-scheme/interaction.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/integration/visual-scheme/background.test.mjs, test/integration/visual-scheme/indication.test.mjs, test/ui-component/visual-scheme/canvas.test.mjs, test/ui-component/visual-scheme/inspector.test.mjs, test/e2e/visual-scheme/workspace.test.mjs, test/e2e/ui/layout.test.mjs, test/e2e/ui/local.test.mjs, test/e2e/ui/drive.test.mjs, test/module/editor/history.test.mjs, test/integration/application/playback.test.mjs, test/contract/storage/codec.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures, ui/tests
parent: ./0000-interaction.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0011/0100. TESTS — подключить перемещение, отмену и сохранение в редакторе

[Контракт и критерии](./0000-interaction.md) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Тест-кейсы

Написать `test/e2e/visual-scheme/interaction.test.mjs`. Сквозная проверка в Chromium. Каждый применимый сценарий повторить на обоих адресах в режимах atomic и cooperative. Для каждой строки завести один статический `test("ID", …)`. Для всех продуктовых сценариев первый обязательный GREEN на 0200. Все варианты строки обязательны. Контроль VM-00 проверяет чувствительность проверок на 0100 без рабочего экспорта.

| Критерий | Имя | Исходное состояние и действие | Наблюдаемый результат |
|---|---|---|---|
| C1 | `VM-01` | Открыть F с локальным Main и вторым локальным разделом ниже него. Во втором разместить отдельный Constant без связей с Main. На t1 при паузе перенести Src из (0,0) в (0,3). Удержать указатель на пути над несколькими промежуточными клетками. Отменить и повторить. | Граница Main выросла, второй раздел сдвинулся с зазором в одну строку. Его внутренние позиции прежние. Провод r.a приходит к новому порту Src. Отмена и повтор восстанавливают обе геометрии без изменения масштаба. Одно действие и один шаг истории. На всех стадиях сохранены текст, B=20, runId и возможность Back до t0. |
| C1 | `VM-02` | На телефоне коротко нажать событие. Провести одним пальцем без ожидания, затем после удержания навести на занятую дальнюю клетку и отпустить. Повторить на свободном месте. | По порядку видны выбор, сдвиг вида без переноса, красная подсветка и возврат, затем один принятый перенос 2×2. Щипок меняет масштаб без новой записи расположения. |
| C1 | `VM-03` | Переставить устройства в двух разделах. Подогнать вид и запустить автоматическую раскладку только первого раздела, затем всего проекта. Дважды отменить и повторить. | Подгонка не изменила клетки. Нет диалога. Два шага, по одному на команду. Сначала восстановлена ручная часть второго раздела, затем обоих. После повтора обе раскладки соответствуют автоматическим. |
| C2 | `VM-04` | В F на паузе после первого шага передвинуть Calc, добавить комментарий и дождаться анализа. Отменить текст, отменить перенос и повторить текст. Шагнуть назад пультом. Затем повторить перенос кнопкой схемы. Повторить сценарий с клавиатуры через значки ↶ и ↷, сверив доступные имена и подсказки. | Каждое действие меняет только соответствующую историю. После Back на t0 остаётся комментарий. Повтор расположения не отправляет Step или Play. Неактивные кнопки не вызывают команд. |
| C2 | `VM-05` | Перенести Calc и Src, отменить второй перенос. Переименовать Calc в Ready, затем добавить его копию Copy через код. Дождаться анализа. Переместить Copy, отменить этот перенос и сохранить проект. Открыть из файла в новой установке и из локального слота после перезагрузки. | После переименования обе кнопки доступны. После добавления Ready и Src сохранили места, Copy занял свободную клетку, `↶` и `↷` недоступны. Одна отмена нового переноса возвращает Copy на автоматически назначенное место, предыдущий перенос Ready недоступен для отмены. Файл имеет `formatVersion: 1`. Обе загрузки возвращают все три позиции без истории. Чужой вид из файла не переносится. |
| C2 | `VM-06` | На максимальной доступной скорости переместить событие S и выполнить повторную раскладку. Поставить на паузу, сравнить со вторым прогоном до того же тика и вернуться назад. | Нет скрытых Pause, Reset, лишнего шага и смены runId от размещения. Номера завершённых тиков непрерывны. Значения O, n и seen совпадают с независимым прогоном на том же тике. Back не меняет расположение. |

## До реализации

**VM-00.** Сначала принять заведомо правильный пример, затем изменить в его копии только указанный признак. В контрольной записи после одного перетаскивания указать два принятых изменения позиции при правильной конечной геометрии. Одной отменой должна восстанавливаться исходная клетка. Проверить конкретное расхождение. Тест не создаёт ожидаемый результат вместо продукта.

Добавить свой файл в [независимый список RUN-F4](../../../../test/fixtures/runner-acceptance/expected-cleaned-suite.mjs) и нужные проверки границы в [архитектурный набор](../../../../test/unit/architecture.test.mjs). Общие данные и помощники размещать в `test/fixtures/visual-scheme/`. Каталожные данные — в `ui/fixtures/visual-scheme/`. До изменения продукта выполнить `regression` и `registry` из следующего раздела, снять исходный результат `architecture` и каталога. Для `cases` отдельно сохранить расхождение по каждому ещё отсутствующему эффекту. Уже работавший сценарий зафиксировать как регрессию. Отсутствующий экспорт загружать только в зависимом кейсе. Сбой загрузки или стенда не считать доказательством ожидаемого RED.

Команда `test-controls` выполняет ровно VM-00.

```sh
./dev/f-logic --timeout 600 test:select --file test/e2e/visual-scheme/interaction.test.mjs --name "VM-00"
```

## Итоговый GREEN

- `cases` — весь новый файл, ровно 7 имён. VM-00, VM-01, VM-02, VM-03, VM-04, VM-05, VM-06.
- `regression` — целиком все 16 файлов второй команды, без исключения ранее принятых ID.
- `architecture` — полный контроль импортов с действующими точками входа.
- `registry` — ровно RUN-F4 со сверкой независимого перечня и журнала дочернего запуска.
- `catalog` — обе точки входа и все сценарии по [командам проверки каталога](../../0038-epic-_-ui/0000-ui.md#проверка-каталога). Отдельный каталог артефактов на каждый запуск.

```sh
./dev/f-logic --timeout 1800 test:select --file test/e2e/visual-scheme/interaction.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/contract/visual-scheme/scene.test.mjs --file test/module/visual-scheme/grid.test.mjs --file test/module/visual-scheme/wires.test.mjs --file test/module/visual-scheme/placement.test.mjs --file test/integration/visual-scheme/persistence.test.mjs --file test/integration/visual-scheme/background.test.mjs --file test/integration/visual-scheme/indication.test.mjs --file test/ui-component/visual-scheme/canvas.test.mjs --file test/ui-component/visual-scheme/inspector.test.mjs --file test/e2e/visual-scheme/workspace.test.mjs --file test/e2e/ui/layout.test.mjs --file test/e2e/ui/local.test.mjs --file test/e2e/ui/drive.test.mjs --file test/module/editor/history.test.mjs --file test/integration/application/playback.test.mjs --file test/contract/storage/codec.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] Контроль VM-00 прошёл, обнаружил заданную ошибку и не подменил продукт.
- [ ] Для каждого ID записаны исход и фактический состав. Продуктовые файлы не менялись. Результаты шага в `media/0100/`.
