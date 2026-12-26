---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/workspace.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-workspace.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Принять кандидата и открыть единую сессию

[Контракт и критерии](./0000-workspace.md) · [Входы и регрессия](../0000-application.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/application/workspace.test.mjs` (integration, default, Chromium). Все строки таблицы нужны в 0200.

Через настоящий менеджер подключить Project, Editor, Analysis и Simulation в [стенде](../0000-application.md#действующие-входы). Заранее назначить точные ожидаемые поля Workspace. Получать модель непосредственным чтением и через подписку. Перед открытием кандидата фиксировать модель и текст текущей сессии. Проверять состояние реального владельца после каждого решения.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `SW-01` | Вызвать create с допустимым именем до первого open. Попробовать перед этим выполнить выбор активного документа | До открытия not-ready. Новый UUID проекта, новая сессия, r=0, Main s1.configuration, playback=idle, runId, tick и failedTick равны null. Нет старого анализа. |
| C1 | `SW-02` | В F2 первый раздел вложить в папку. Передать доступный прежний Doc, затем несуществующий и отсутствующий | Выбран прежний Doc либо первый в обходе, configuration. При получении children совпали фактические ID, нет создания нового документа от выбора. |
| C1 | `SW-03` | Отдельно открыть F, S и текст с оборванным Arithmetic( | F и S доступны для анализа. У S ноль prepare и constructor до запуска. Незавершённый текст открывается с прежними символами и актуальной диагностикой. |
| C1 | `SW-04` | При активной F подготовить дерево с повтором ID, неправильным именем, отсутствующим разделом и недопустимым профилем | Каждый кандидат отклонён владельцем до смены прав. У F все поля, текст и открытый документ сохранены. |
| C2 | `SW-05` | Подготовить замену после ввода. Отменить диалог. Затем при удержанном ответе на замену ввести ещё символ | Отмена не открывает кандидат. Прежнее решение не поглощает новый ввод. Требуется решение для фактического остатка или безопасная отмена. |
| C2 | `SW-06` | Удержать ответ кандидата B и завершить более новую команду замены после окончания предыдущего выбора. Доставить устаревший ответ | Сохранены права только принятого Scope. Выбор на устаревшей базе не применяется. Один активный владелец без смешения двух проектов. |
| C2 | `SW-07` | Переоткрыть тот же UUID при r=0, доставить старый ответ чтения, отключить одну из двух подписок | Другой sessionId и эпохи подключения. Старая выдача не применена. Обновляется один оставшийся подписчик. Изменение его копии модели не меняет владельца. |
| C2 | `SW-08` | Закрыть и снова создать проект 20 раз, включая отказ кандидата и двойную отписку. Отдельно среда без Worker | Таймеры, права, порты и подписки завершённого Scope отозваны. При отсутствии Worker unsupported-browser и нет тяжёлого пути на main. |
| C2 | `SW-09` | Потерять Project при ещё не подтверждённом изменении. Затем попытаться начать другое изменение и закрытие | Отдельные outcome-unknown для начатой записи и worker-lost роли. Непринятый ввод виден, автоматической записи и бесспорного закрытия нет. |

### Импорты

В test/unit/architecture.test.mjs добавить GX-01. Проверить всю действующую сборку, входы Worker и публичный API клиента. Сохранять все предыдущие ограничения. Запретить в копиях обход index через внутренние файлы владельцев, попадание вычислителя или гостевого загрузчика в клиент, обратную зависимость Engine и Editor от Workspace, чтение тестовых фикстур из продукта и скрытый переэкспорт. Каждое нарушение должно отклоняться с конкретным путём.

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-application.md#версии-и-проверки). `test-controls` — только SW-00. По существующему bootstrap 0034 проверить действительное принятие и отмену кандидата. При сохранении UUID подменить sessionId, активную цель и число подписчиков. Каждое нарушение должно отличаться от реального принятия.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/application/workspace.test.mjs --name SW-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 требуются cases и regression, в 0300 и на корне все команды.

- `cases` — весь новый файл, 10 имён. SW-00, SW-01, SW-02, SW-03, SW-04, SW-05, SW-06, SW-07, SW-08, SW-09.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/application/workspace.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только SW-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
