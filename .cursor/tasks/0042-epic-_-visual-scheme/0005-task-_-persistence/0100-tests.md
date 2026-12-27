---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/visual-scheme/persistence.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/module/project/document.test.mjs, test/contract/project/tree.test.mjs, test/integration/project/worker.test.mjs, test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/conflict.test.mjs, test/integration/application/local.test.mjs, test/integration/application/cloud.test.mjs, test/contract/drive/upload.test.mjs, test/e2e/ui/local.test.mjs, test/e2e/ui/drive.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ./0000-persistence.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0005/0100. TESTS — переносить раскладку вместе с проектом

[Контракт и критерии](./0000-persistence.md) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Тест-кейсы

Написать `test/integration/visual-scheme/persistence.test.mjs`. Интеграция с реальными исполнителями в Chromium в режимах atomic и cooperative. Для каждой строки завести один статический `test("ID", …)`. Для всех продуктовых сценариев первый обязательный GREEN на 0200. Все варианты строки обязательны. Контроль VFL-00 проверяет чувствительность проверок на 0100 без рабочего экспорта.

| Критерий | Имя | Исходное состояние и действие | Наблюдаемый результат |
|---|---|---|---|
| C1 | `VFL-01` | Открыть F без `project.visualization`, изменить масштаб и экспортировать. Перенести Calc в (3,4), сохранить, независимо прочитать JSON и открыть файл в другой сессии. | Сначала авторазмещение, в первом экспорте секция отсутствует. В обоих файлах `formatVersion: 1`. Во втором файле `project.visualization.blocks` содержит Calc с (3,4), при открытии блок в этой клетке. UUID и исходные тексты сохранены, нет sessionId, runId, фокуса, масштаба и истории. |
| C1 | `VFL-02` | Сохранить два раздела с одноимёнными блоками, событие и два одинаковых безымянных в неизменённом документе. Поменять порядок полей JSON и открыть снова. | Восстановлены именно свои позиции по разделам и экземплярам. Имена и сессионные ID по отдельности не используются как ключ. При неразрешимой привязке после редактирования отсутствует переход к чужому блоку. |
| C1 | `VFL-03` | На базе валидного файла с раскладкой по одному проверить отсутствие `blocks` внутри секции, `blocks: null`, x=0.5, повтор ключа блока, неизвестный раздел s999 и лишнее поле на каждом уровне. Отдельно заменить только `formatVersion` на 2 и на 99. Повторить через открытие файла и Drive. | Каждое нарушение структуры даёт `invalid-file`, обе неизвестные версии дают `unsupported-version`. Отказ до активации кандидата. Исходные тексты, расположение и подтверждённый локальный слот неизменны. Исправленный файл открывается. |
| C2 | `VFL-04` | Из программы F на t1 записать перенос. Повторить operationId с теми же данными, затем отправить другую команду на старой базе. | Только одно изменение проектной ревизии. Повтор без второго эффекта. Старая база отклонена с base-mismatch. Те же D, schemeId, runId, B=20 и рабочий Back до t0. |
| C2 | `VFL-05` | Удержать подтверждение записи позиции A, принять перемещение B, завершить A и затем B. Сверить экспорт, данные из IndexedDB и тело запроса к имитатору Drive после B. В новой сессии с пустым локальным хранилищем открыть проект через Drive из байтов этой записи. | Подтверждение A не снимает ожидание B. В конечных байтах трёх потребителей `formatVersion: 1` и позиция B в `project.visualization.blocks`. Повторное открытие из слота и отдельно через Drive возвращает B с исходными текстами и привязками. Ответ об успехе при возврате байтов A не проходит сверку позиции. При конфликте второго писателя нет молчаливого затирания первой записи. |
| C2 | `VFL-06` | Сохранить F с незавершённой правкой после переноса, открыть файл и затем исправить текст. | Оба исходных документа сохранены без исправлений. Пока анализ неуспешен, нет подставленного актуального Circuit. После исправления блок однозначно возвращён в прежнюю клетку. |

## До реализации

**VFL-00.** Сначала принять заведомо правильный пример, затем изменить в его копии только указанный признак. В копии ожидаемого файла F с раскладкой потерять только позицию Calc. Текст и UUID совпадают, проверка декодированных координат и второго открытия должна выявить потерю. Проверить конкретное расхождение. Тест не создаёт ожидаемый результат вместо продукта.

Добавить свой файл в [независимый список RUN-F4](../../../../test/fixtures/runner-acceptance/expected-cleaned-suite.mjs) и нужные проверки границы в [архитектурный набор](../../../../test/unit/architecture.test.mjs). Общие данные и помощники размещать в `test/fixtures/visual-scheme/`. До изменения продукта выполнить `regression` и `registry` из следующего раздела, снять исходный результат `architecture`. Для `cases` отдельно сохранить расхождение по каждому ещё отсутствующему эффекту. Уже работавший сценарий зафиксировать как регрессию. Отсутствующий экспорт загружать только в зависимом кейсе. Сбой загрузки или стенда не считать доказательством ожидаемого RED.

Команда `test-controls` выполняет ровно VFL-00.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/visual-scheme/persistence.test.mjs --name "VFL-00"
```

## Итоговый GREEN

- `cases` — весь новый файл, ровно 7 имён. VFL-00, VFL-01, VFL-02, VFL-03, VFL-04, VFL-05, VFL-06.
- `regression` — целиком все 15 файлов второй команды, без исключения ранее принятых ID.
- `architecture` — полный контроль импортов с действующими точками входа.
- `registry` — ровно RUN-F4 со сверкой независимого перечня и журнала дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/visual-scheme/persistence.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/contract/visual-scheme/scene.test.mjs --file test/module/visual-scheme/grid.test.mjs --file test/module/visual-scheme/wires.test.mjs --file test/module/visual-scheme/placement.test.mjs --file test/module/project/document.test.mjs --file test/contract/project/tree.test.mjs --file test/integration/project/worker.test.mjs --file test/contract/storage/codec.test.mjs --file test/integration/storage/transactions.test.mjs --file test/integration/storage/conflict.test.mjs --file test/integration/application/local.test.mjs --file test/integration/application/cloud.test.mjs --file test/contract/drive/upload.test.mjs --file test/e2e/ui/local.test.mjs --file test/e2e/ui/drive.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] Контроль VFL-00 прошёл, обнаружил заданную ошибку и не подменил продукт.
- [ ] Для каждого ID записаны исход и фактический состав. Продуктовые файлы не менялись. Результаты шага в `media/0100/`.
