---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/ui-component/ui/shell.test.mjs, test/unit/smoke.test.mjs, test/contract/storage/codec.test.mjs, test/fixtures/storage, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-codec.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Подготовить документ и проверить кандидата

[Контракт и критерии](./0000-codec.md) · [Входы и регрессия](../0000-storage.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/contract/storage/codec.test.mjs` (contract, default, Chromium). В 0200 нужны LC-01–06, в 0300 весь файл.

Подготовить минимальный файл [STO-002](../../../docs/v2/modules/storage/README.md#sto-002), вложенную папку с двумя разделами и разными scope, профили base и space-age, пустые и незавершённые configuration и events. Составить ожидаемый объект по исходным текстам. Разобрать фактический UTF-8 и все поля независимо от Storage. Для приёма кандидата открыть в Project действующую S и удерживать её при проверке. Для полных файлов станций использовать принятое [соответствие 0035](../../0035-epic-_-analyzer/0007-task-_-stations/0100-tests.md#полный-состав).

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `LC-01` | К реальной R получить полный Snapshot и кодировать. Прочитать Prepared и сам файл независимым читателем | Prepared содержит исходную R и Uint8Array. В JSON ровно format=f-logic-project, formatVersion=1 и project. Нет документов D, v, sessionId, истории, UI, авторизации, привязки и результатов. |
| C1 | `LC-02` | Вставить в оба текста кавычки, пробелы, CRLF, LF, кириллицу, 😀 и незавершённый код. Сменить порядок ключей, отдельно оставить текст пустым | Сохранены точные строки, порядок узлов, имена, UUID, ID, scope, профиль и factorioVersion. Нет trim или форматирования. Перестановка ключей не меняет Content. |
| C1 | `LC-03` | По одному повредить UTF-8, JSON, format, тип версии, обязательное поле, тип events, узел последнего раздела. Добавить лишнее поле на каждом уровне, отдельно sessionId. Подать документ V1 | Каждый дефект структуры даёт invalid-file. Корректно типизированная неизвестная версия в остальном верного заголовка даёт unsupported-version. Нет частичного успеха. |
| C1 | `LC-04` | Изменить projectId у Snapshot относительно Content.id. После подготовки изменить доступный вызывающему исходник и отдельный выданный буфер | Невалидный внутренний вход отклонён целиком как invalid-input. Согласованный подготовленный снимок хранит исходную R и прежние байты, внешняя мутация их не меняет. |
| C1 | `LC-05` | Собрать внешние файлы R41 original, R41 messages и R146. Сверить все разделы с принятыми текстами и эталоном AR-01,04, затем декодировать и закодировать | Идентичны роли, порядок и тексты четырёх и шести разделов, подключения и фактические 41 и 146 устройств. Метка варианта вне DocumentFile. Проверены все три входа для UF-11,12. |
| C1 | `LC-06` | В одном из файлов поменять только связь при том же составе, во втором потерять часть последнего текста, в третьем перепутать метку варианта | Независимое сравнение указывает первое расхождение по роли, полю и секции. Валидное изменение не объявлено ошибкой кодека. |
| C2 | `LC-07` | Передать отдельный точный ArrayBuffer с байтами проекта через bootstrap decode. Затем принять отдельную передачу готовых байтов в бинарном Reply | В обе стороны передающий буфер отсоединён. Совпали длина и каждый байт, чужих байтов от подмассива нет. Источник всё ещё доступен в фоне. |
| C2 | `LC-08` | Повторить WP-01–02,11–12. Подать буфер в open и create, общий буфер, лишний порт, функцию, оторванный буфер и неверный payload decode | Нарушение протокола версии даёт unsupported-version. Иные запрещённые формы дают invalid-input. Транспортный WP-01 проходит, предметный decode с одним name отклонён. |
| C2 | `LC-09` | У обеих сторон заменить ответ decode голой R, ответ open или create обёрткой, подать чужой q, неверную v, лишнее поле или недействительный UUID | Несовместимый ответ не даёт полномочий. Не принято решение от другого q. Прежние open и create с точной R проходят, следующий обмен свободен. |
| C2 | `LC-10` | Подать ответы чтения слота с v=0 и null, v=11 и null, v=10 с кандидатом, затем v=0 с кандидатом. Отдельно вернуть null-кандидата при чтении байтов | Для двух пустых слотов нет decide и смены S, следующий bootstrap доступен. Непустой ожидает решения. Сочетания, невозможные для предъявленного источника, не приняты. |
| C3 | `LC-11` | Вызвать реальный decode. Отдельно повторить ID узла, оставить корректную ветвь папок без раздела, запретить загрузку действующего каталога. Затем открыть допустимую другую factorioVersion и отменить выбор | Проверка заголовка файла пройдена. У Project соответственно duplicate-id и invalid-input по PD-05, у Catalog свой catalog-load-failed. Версия игры информационна. После отказа и отмены исходная S и чтение доступны. |
| C3 | `LC-12` | После WL-04 принять проверенный проект с тем же UUID и новой сессией. Прочитать configuration и events, доставить просроченный ответ прежней S | Один активный ProjectWorker. Только после решения доступна новая R с r=0. Тексты идентичны, нет команды запуска события и выдачи всего дерева через страницу. |

В TESTS создать три эталонных документа в `test/fixtures/storage/stations/` независимо от encode по реально принятым данным 0035. Отдельно зафиксировать соответствие варианту, исходной ревизии, точному содержимому и ожидаемому поведению. Проверять по адресам и ролям, включая три служебных блока R146 без main. Не переносить старый формат или метку варианта в проект.

LG-01 проверяет отдельный публичный вход и транзитивные зависимости Storage. LG-02 проверяет действительную сборку ProjectWorker и старые ограничения транспорта. В копиях ввести по одному импорт внутреннего Project, зависимость Storage от UI, Drive или Engine, импорт кодека транспортом и обратное ребро из чистого Project. Должен обнаружиться каждый запрещённый путь.

## До реализации

Внести путь тестового файла в `EXPECTED_CONTRACT_TESTS` по [правилу RUN-F4](../0000-storage.md#версии-и-проверки). `test-controls` — только LC-00. На независимом файле выявить исчезновение events, вложенный лишний ключ, необоснованный отказ незавершённому тексту и повреждение последнего байта. На MessageChannel обнаружить копирование вместо transfer и проверить сохранность источника.

```sh
./dev/f-logic --timeout 300 test:select --file test/contract/storage/codec.test.mjs --name LC-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 выполнить только приведённые здесь cases и полную regression. Дочерний прогон RUN-F4 включает архитектурную проверку, требующую правил нового входа из 0300. В 0300 и на корне выполнить все команды.

```sh
./dev/f-logic --timeout 900 test:select --file test/contract/storage/codec.test.mjs --name LC-00 --name LC-01 --name LC-02 --name LC-03 --name LC-04 --name LC-05 --name LC-06
```

- `cases` — весь новый файл, 13 имён. LC-00, LC-01, LC-02, LC-03, LC-04, LC-05, LC-06, LC-07, LC-08, LC-09, LC-10, LC-11, LC-12.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/contract/storage/codec.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/ui-component/ui/shell.test.mjs --file test/unit/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только LC-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
