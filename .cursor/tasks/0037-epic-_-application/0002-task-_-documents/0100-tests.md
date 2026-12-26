---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/application/workspace.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/documents.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-documents.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Выбрать документ и принять правку

[Контракт и критерии](./0000-documents.md) · [Входы и регрессия](../0000-application.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/application/documents.test.mjs` (integration, default, Chromium). Все строки таблицы нужны в 0200.

Открыть F2 и добавить раздел West перед East в отдельной папке. Запомнить фактический обход Main, West, East. По настоящим children и Project.read проверить результаты в каждом документе. Операции вида и ввода проводить через установленное поле. Цели получать из реального Circuit и сопоставлять с исходником, в 0006 повторить на выдаче панели.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `SD-01` | Переключить configuration и events в Main, затем West и обратно. Сохранить обратное выделение и прокрутку | Ни одной новой r, D и команды analyze из-за переключения. Вид и история каждого документа свои. |
| C1 | `SD-02` | Задержать принятие AC после замены B в AB. Допечатать D и запросить переход | До подтверждения не потерян остаток. Принято ACD один раз со всеми последовательностями. После возврата виден весь текст и сохранённая позиция. |
| C1 | `SD-03` | Подготовить пересечение изменений по ED-08. Запросить другой документ до разрешения | Не затёрт местный текст и не выдан успех перехода на несогласованной базе. Доступны конфликт и выход после явного решения. |
| C1 | `SD-04` | Получить адрес входа Calc в F, затем выход Src. Сверить реальный путь resolve и координату документа | В каждом случае активна configuration Main. Каретка установлена после открытия, по соответствующему r.a с правильным направлением. |
| C1 | `SD-05` | Удержать разрешение цели. Перейти в другой вид, сменить D, принять иную публикацию или открыть тот же P заново | В каждом варианте предыдущий ответ не перехватывает фокус. Для неверного текущего ID unknown-id, для прежней публикации stale. |
| C2 | `SD-06` | Создать папку, переместить West, скопировать East с незавершёнными текстами, прочитать дерево частями | Порядок совпадает с явно заданными индексами. Фактические ID и имя по решению Project, оба текста копии точны, без переноса исходной истории. |
| C2 | `SD-07` | В исходном порядке выбрать West.events и удалить West. Отдельно удалить активный последний East | Выбор следующего уцелевшего East, при удалении последнего в порядке — предыдущего West. Старые ответы удалённого вида не попадают в новый. |
| C2 | `SD-08` | Отдельно попытаться удалить последний раздел, непустую папку и переместить папку внутрь себя | Отказы Project по соответствующему правилу, прежние r, дерево, активный Doc и позиция. |
| C2 | `SD-09` | Переименовать папку и проект без изменения порядка. Затем сменить область сети через setScope | Сохранена идентичность неизменных текстов. При смене области после принятия немедленная проверка связей. Устаревшее решение не выдаётся за текущее. |
| C2 | `SD-10` | При структурном изменении задержать ответ и повторить ту же доставку. Затем подменить операцию с тем же operationId | В дереве один эффект. Порядок r и видимых правок не удвоился, подмена invalid-input. Повреждение метки в потребителе выявляется отдельным сравнением. |

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-application.md#версии-и-проверки). `test-controls` — только SD-00. Через настоящие ED-02 и Project.read различить принятую и видимую версии. Отвергнуть один повтор текста и сдвиг позиции на единицу при правильном названии раздела.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/application/documents.test.mjs --name SD-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 и на корне выполнить все команды. Каждый вариант подтвердить отдельно по фактическим сообщениям и состоянию у владельца.

- `cases` — весь новый файл, 11 имён. SD-00, SD-01, SD-02, SD-03, SD-04, SD-05, SD-06, SD-07, SD-08, SD-09, SD-10.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/application/documents.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/integration/application/workspace.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только SD-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
