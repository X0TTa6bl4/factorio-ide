---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture
tests: test/integration/visual-scheme/persistence.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/module/project/document.test.mjs, test/contract/project/tree.test.mjs, test/integration/project/worker.test.mjs, test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/conflict.test.mjs, test/integration/application/local.test.mjs, test/integration/application/cloud.test.mjs, test/contract/drive/upload.test.mjs, test/e2e/ui/local.test.mjs, test/e2e/ui/drive.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ../0000-visual-scheme.md
predecessor: ../0004-task-_-placement/0000-placement.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0005. Переносить раскладку вместе с проектом

[Эпик](../0000-visual-scheme.md) · [Что сохраняется](../../../docs/v2/deferred/visual-representation.md#что-сохраняется) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Контракт

Вход после приёмки [0042/0004](../0004-task-_-placement/0000-placement.md) на актуальной версии. До расширения схемы документа обязателен [допуск D1](../0000-visual-scheme.md#доступ-к-интеграции).

Согласованно расширить [Project](../../../docs/v2/modules/project/contract.md), [Storage](../../../docs/v2/modules/storage/README.md#sto-002) и путь Application → ProjectWorker → Prepared. Вход из 0004, запись только принятой раскладки. См. [решение D1](../0000-visual-scheme.md#решения-для-проверки). В обоих случаях `DocumentFile` сохраняет `formatVersion: 1`. В необязательной секции `project.visualization` обязателен массив `blocks`. Каждая запись содержит `sectionId`, `kind`, уникальную в разделе привязку и целые `x`, `y` в клетках. Для именованных устройств привязка по имени внутри типа. Для безымянных использовать структурную подпись и порядковое вхождение в неизменённом тексте, сверять однозначность после правки. Не сериализовать внутренние ID Analyzer. Файл формата 1 без секции открывается с автоматической раскладкой. Старые файлы приложения V1 вне задачи.

Сохранить [LC-01–03](../../0039-epic-_-storage/0001-task-_-codec/0100-tests.md#тест-кейсы) на прежнем входе. Без данных раскладки опускать секцию `visualization`. Простой просмотр, выбор и масштаб её не создают. Расширить разрешённые поля только по указанной схеме. Контрольная запись именованного блока из F — `{"sectionId":"s1","kind":"arithmetic","name":"Calc","x":3,"y":4}`. Для безымянного вместо name записывать `signature` и `occurrence` с отсчётом от 0. При загрузке отделить проверку формы и принадлежности разделу от привязки к устройству после успешного анализа. Синтаксическая ошибка в тексте допустима. Для отрицательного случая «неизвестная версия» использовать 2 и 99 по отдельности и проверить тот же отказ у загрузки файла и Drive. Изменённые ожидания проверок потребителей внести в 0100.

Изменение расположения — отдельная операция проекта с проверкой текущей базы и operationId. Обновляет ревизию сохранения, не изменяет D и не посылает ввод в Editor. Привязать актуальную модель к принятой ревизии, сохранив текущий прогон. Одинаковые входы дают те же байты, локальное хранение, экспорт и передача Drive получают один Prepared. Старый ответ записи не подтверждает более свежую правку. Подключить к действующим механизмам конфликта и повторов, не добавлять отдельное хранилище координат.

## Критерии приёмки

- [ ] C1. Чтение и запись формата 1 с раскладкой и без неё, сопоставление и отказ до открытия подтверждены на шаге 0200. Проверки VFL-01, VFL-02, VFL-03.
- [ ] C2. Ревизии, поздняя запись, байты носителей и незавершённый ввод подтверждены на шаге 0200. Проверки VFL-04, VFL-05, VFL-06.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Переносить раскладку вместе с проектом](./0200-persistence.md)

## Проверка

До изменения продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Для 0200 и корня обязательна вся [итоговая выборка](./0100-tests.md#итоговый-green). Зафиксировать исполнения по ID и версиям в `media/0000/implementation/`. При изменении контракта обновить его документацию в том же шаге.
