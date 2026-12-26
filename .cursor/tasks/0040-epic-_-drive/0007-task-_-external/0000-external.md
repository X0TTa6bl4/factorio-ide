---
type: task
status: planned
priority: medium
workflow: STANDARD
checks: environment, identity, effects, isolation, audit
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/storage, .cursor/docs/v2/modules/drive, .cursor/docs/v2/modules/workers/protocol.md, .cursor/docs/v2/modules/project, .cursor/docs/v2/modules/application, ui/index.html, ui/components, ui/scripts, ui/styles, index.html, pages, test/integration/drive/access.test.mjs, test/integration/drive/open.test.mjs, test/contract/drive/upload.test.mjs, test/integration/drive/cloud.test.mjs, test/e2e/drive/pages.test.mjs, test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/local.test.mjs, test/integration/storage/conflict.test.mjs, test/e2e/storage/files.test.mjs, test/e2e/storage/tabs.test.mjs, test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/performance/ui/performance.test.mjs, test/e2e/ui/local.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/integration/application/local.test.mjs, test/e2e/ui/drive.test.mjs, test/integration/application/cloud.test.mjs, test/fixtures/storage, test/fixtures/drive, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, test, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ../0000-drive.md
predecessor: ../0006-task-_-pages/0000-pages.md
created: 2026-12-26
updated: 2026-12-26
---

# 0040/0007. Проверить разрешённую внешнюю среду

## Контракт

Эта ручная проверка доступна только при наличии выделенной владельцем среды и явного разрешения на конкретные действия. Сама постановка не даёт доступа или права внешней записи. При отсутствии условий зафиксировать BLOCKED с перечнем недостающих подтверждений, не запускать внешний сценарий и не закрывать задачу. Автоматические проверки 0001–0006 остаются локальными. Не использовать личные файлы, действующую папку проектов или данные V1. Не изменять настройки внешних сервисов, не публиковать и не удалять файлы в ходе проверки.

Проверяется реальная совместимость [ограничений доступа](../0000-drive.md#разрешения-и-границы), браузерного входа, запросов и [изоляции событий](../../0035-epic-_-analyzer/0006-task-_-execution/0000-execution.md#происхождение-program) на уже подготовленной владельцем среде. Отдельные свойства требуют подходящего объёма разрешений. Наличие аккаунта само по себе не означает разрешения на создание, изменение или намеренную гонку.

## Критерии приёмки

- [ ] C1. Подтверждены точная среда и область разрешённых действий. При реальном выборе доступны только выделенные элементы, проверены отмена, повторный вход и недоступный для изменения файл.
- [ ] C2. Подтверждены создание и повторное чтение обычного JSON, обновление и проверка изменения другим клиентом. Известен фактический исход и предел обнаружения гонки. Не выполнены посторонние эффекты.
- [ ] C3. В реальной конфигурации проверены заголовки и право на OAuth, Picker и запуск станции с другого origin. Подтверждено отсутствие исполнения при чтении, утечки данных и ослабления запретов.

## Проверка

### environment

До любого обращения сопоставить [условия испытаний](../../../docs/v2/testing/cases.md), владельца, подтверждённую область проверки, разрешённые действия, действующую ревизию и адреса размещения. Требуются выделенные тестовые данные, согласованные личности двух клиентов, папка только для испытаний, определённые места чтения и изменения и подготовленные условия отказа в записи. Отдельно проверить готовность зарегистрированных origin, OAuth, Picker, Drive, профиля и защищённого исполнителя. Значения ключей и учётные данные не переносить в задачу. Для каждой операции записать разрешённость и предел ожидания до начала опыта. При отсутствии прав на часть не заменять этот опыт другим адресом или более широким доступом.

### identity

На разрешённой странице до подключения проверить отсутствие обращений к провайдеру. По явному действию пройти реальное согласие, проверить фактические scopes и подтверждение личности без публикации идентификатора. По очереди отменить и подтвердить выбор папки. Сверить данные доступных файлов и выбор заранее выделенного существующего JSON через Picker. Проверить право чтения и ограничение изменения. Вернуться из повторного входа, сменить личность и дождаться прежнего ответа. После reload доступ к файлам возможен только после нового действия. Не показывать и не сохранять токены, полные URL авторизации и параметры возврата.

### effects

Раздельно учитывать время решения владельца и время завершения сетевого вызова. По достижении согласованного предела остановить попытку, отметить последнюю подтверждённую фазу и возможный неизвестный исход. Не повторять внешнюю запись ради получения журнала.

Выполнить следующие действия на искусственных документах только в пределах выделенных полномочий.

1. В собственной пустой тестовой области получить один [ID](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/generateIds) для обычного JSON. Выдать одну согласованную команду создания. Независимым клиентом перечитать файл, имя, родительскую папку, метаданные и байты. Проверить идентичность проекта и повторное открытие. Для согласованной пробы потери ответа удержать только получение результата клиентом после эффекта. Повтор начинает со сверки того же ID. Нового файла не создавать.
2. В пределах разрешения на изменение этого же тестового файла подтвердить обычный PATCH и независимое чтение. Изменить тестовую версию вторым клиентом до проверки первого. У первого до решения нет записи, доступен конфликт.
3. Только при отдельном допуске этой гонки в выделенном опыте выполнить изменение второго клиента после проверки первым и до его PATCH. Записать фактическую последовательность и последние байты через независимое чтение. Нельзя обещать недоказанное предотвращение перезаписи. При невозможности наблюдать требуемое окно отметить блокировку, не засчитывать обычную последовательную запись.

### isolation

Сопоставить действительные COOP, COEP, CSP, доступ к разрешённым источникам, открытие и возврат из выбора и реальный режим crossOriginIsolated на основном адресе и в Worker. Проверить также конфигурацию без общей памяти при сохранённой изоляции событий. Повторить DP-10 для тестовой станции. Только явный запуск создаёт выполнение в защищённом окружении. Отказ popup или ограничения загрузки не устранять отключением политики. Для неподдерживаемого режима назвать отказ и доступность локальных функций. Не заменять реальное подтверждение тестовой страницей провайдера.

### audit

Составить по каждому опыту отдельную строку с разрешённой границей, проверяемой версией, ожидаемым и действительным состоянием клиента, наблюдением сервиса и выводом. Идентификаторы внешних объектов представлять условными метками, сопоставление выполнить в разрешённой среде. Сохранить только безопасные результаты в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства). Исключить секреты, сетевые дампы, персональные данные и реальные документы. Проверить перечень состоявшихся эффектов и отсутствие автоматического продолжения по завершении. Недостаток доступа, фактический отказ продукта и успешно выполненный опыт фиксировать отдельно. Потеря обязательного наблюдения оставляет задачу открытой.
