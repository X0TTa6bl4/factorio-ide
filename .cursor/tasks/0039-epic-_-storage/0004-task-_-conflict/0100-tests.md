---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/local.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/ui-component/ui/shell.test.mjs, test/unit/smoke.test.mjs, test/integration/storage/conflict.test.mjs, test/fixtures/storage, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-conflict.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Проверить конфликт и восстановление до подключения страниц

[Контракт и критерии](./0000-conflict.md) · [Входы и регрессия](../0000-storage.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/storage/conflict.test.mjs` (integration, default, Chromium). Все строки таблицы нужны в 0200.

Воспроизвести на одном origin клиентов A и B с разными writer. Ряд значений v=9,10,11 получить реальными транзакциями. В каждой пробе B сохраняет свою отдельную R с уникальным текстом. Управлять только доставкой уведомления, моментом действия и выбором тестового клиента. Подтвердить исход отдельным чтением, подпиской на Local и проверкой полномочий клиента.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `LR-01` | Прервать A до complete, затем выполнить успешную запись 9→10. Передать собственное, устаревшее, повторное и чужое другой области уведомления | У abort нет отправки. При commit одно сообщение только slot, v, writer. Игнорируются неподходящие сообщения. Нельзя заменить документ полями уведомления. |
| C1 | `LR-02` | Потерять сообщение от A. При возвращении B прочитать v. В отдельном опыте доставить v=10 после фактической записи 11 | Без уведомления обнаружена новая v. Во втором случае решение относится к 11. Отличающийся документ и местный ввод не заменяются автоматически. |
| C1 | `LR-03` | В A записать содержание текущей принятой B с другим происхождением. Повторить при другом порядке ключей. Затем оставить ещё непринятый ввод B | Обновлена доказанная база v. Нет лишних записей, спора и новой передачи Drive. В B подтверждается только её эквивалентная принятая R, местный остаток по-прежнему pending. |
| C1 | `LR-04` | Повторить при совпадении только с прошлой R и в отдельных копиях изменить один текст, порядок, ID, профиль, имя, версию или scope | Каждое действительное отличие выявлено. В B свой ввод, conflict и остановка спорной автоматической записи. Само уведомление не подтверждает загрузку. |
| C2 | `LR-05` | При показанной 10 выбрать keep. До нажатия изменить B. Отдельно вставить ещё одну чужую запись перед самой транзакцией и получить отказ носителя | Успех фиксирует последнее согласованное местное содержимое 10→11. При конкуренции показана новая база без затирания. При отказе ввод цел и успеха нет. |
| C2 | `LR-06` | Выбрать take для 10. Повторить с v=11 до решения и во время подготовки кандидата. Отдельно после выбора продолжить ввод | В исправной пробе новая S и r=0 для выбранной версии. При устаревании или новом вводе нет принятия устаревшей замены. Сохранились старая S и ввод, выбор обновлён. |
| C2 | `LR-07` | При действующем кандидате отказать decide(accept) после последней проверки базы. Отозвать кандидата и снова вызвать bootstrap | Подтверждён отказ через decide(false), прежняя S действует. Нет busy или смены полномочий. Следующая корректная попытка завершается. |
| C2 | `LR-08` | На v=10 выбрать download на обеих сторонах третьей записи v=11, затем отдельно получить отказ подготовки файла | При успехе точный актуальный местный документ. Нет записи слота либо снятия спора. При неуспехе никакого прежнего файла. |
| C3 | `LR-09` | Очистить v=9 другой вкладкой. Сопоставить отсутствие ключа с отметкой v=10. Для трёх действий повторить с изменением до 11 | У открытого документа возникает конфликт и при очистке. Только действительный take открывает стартовый вариант с актуальной базой. Keep требует свежую v, download сохраняет личный документ. |
| C3 | `LR-10` | Повредить доступный слот и запросить take. Затем сменить активный проект и передать старый ответ на выбор | Ни повреждение, ни чужой выбор не загружают пустое содержимое автоматически. У старой сессии отозваны подписки, обработчики и права на повтор. |

## До реализации

Внести путь тестового файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-storage.md#версии-и-проверки). `test-controls` — только LR-00. Показать, как независимая проверка выявляет различие только в events, смешение пустой v=10 с отсутствием, разрешение take по v=10 при записанной v=11 и лишний вызов при тождестве.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/storage/conflict.test.mjs --name LR-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 и корне выполнить все команды. Сопоставить все варианты с независимым наблюдением по действующей ревизии.

- `cases` — весь новый файл, 11 имён. LR-00, LR-01, LR-02, LR-03, LR-04, LR-05, LR-06, LR-07, LR-08, LR-09, LR-10.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/storage/conflict.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/contract/storage/codec.test.mjs --file test/integration/storage/transactions.test.mjs --file test/integration/storage/local.test.mjs --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/ui-component/ui/shell.test.mjs --file test/unit/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только LR-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
