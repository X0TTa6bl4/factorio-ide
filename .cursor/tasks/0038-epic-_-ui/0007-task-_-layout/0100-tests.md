---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/e2e/ui/layout.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-layout.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Сохранить доступ к панелям и фокус при смене ширины

[Контракт и критерии](./0000-layout.md) · [Входы и регрессия](../0000-ui.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/e2e/ui/layout.test.mjs` (e2e, default, Chromium). Все строки таблицы нужны в 0200.

Открыть оба адреса на ширинах 320, 390, 768, 899, 900, 901, 1024, 1440 при высотах 600 и 900. Проверить широкую раскладку по умолчанию без раскрытого поверх дерева. Отдельно 390×700 с touch, 844×390 после поворота, увеличение до 200% с записью фактической ширины CSS. Ввести длинную строку, длинные имена и заполненные списки. Снять видимые границы, фокус и доступные имена после каждого перехода.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `UL-01` | На каждой ширине переключить все рабочие области. Проверить габариты страницы, попытаться прокрутить её по обеим осям | У оболочки scrollWidth и scrollHeight не более clientWidth и clientHeight плюс 1 px. Позиция наружной прокрутки не меняется. Внутренние области реально прокручиваются до последней строки. |
| C1 | `UL-02` | При ширине до 900 включительно пройти Код → Сети → События → Сети → Код. Из каждой области открыть дерево, закрыть и вернуться | Одно основное содержимое. Заголовок и управление доступны. Дерево и сети достижимы из каждой области, после закрытия восстановлены прежние Doc и фокус. |
| C1 | `UL-03` | При 901, 1024, 1440 раскрыть код и сети рядом, скрыть и вернуть сети, повторить с длинными подписями | В исходной широкой раскладке редактор шире 1,5 ширины инспектора, инспектор не уже 16rem. После скрытия место доступно редактору. Нет перекрытия кнопок или обрезания действий. |
| C1 | `UL-04` | Для каждой видимой кнопки панели, дерева, меню и пульта на узком экране, в альбомном виде и при увеличении проверить центр и выполнить действие | Центр внутри видимой области. elementFromPoint попадает в контроль или потомка. Касание вызывает одно верное действие, повторный click не добавляет вызов. |
| C2 | `UL-05` | Обойти skip link, группу панелей, дерево, диалог, настройки и пульт клавиатурой, вернуться Shift+Tab и Esc | Логический порядок, видимый фокус, русские имена, aria-expanded и aria-controls соответствуют факту. Скрытые элементы не фокусируются и не объявляют обновления. |
| C2 | `UL-06` | Изменить 1440 → 390 → 1280 с кареткой за пределами начального окна. Повторить с выделением в фильтре и раскрытым вкладом | Сохранились документ, направление выделения, прокрутка и фокус активного вида. Скрытая часть получает актуальное состояние перед показом. Нет второго монтажа или дублированного ввода. |
| C2 | `UL-07` | В режиме 390×700 уменьшить visualViewport до 390×300 при offsetTop=100. Ввести символ в нижней строке, раскрыть подсказку, посетить сети и дерево, затем вернуть размер | Видны каретка и текущая подсказка. До элементов переключения и кнопки закрытия можно дойти и нажать. Клавиатура не закрывает активное действие. После возврата нет лишней высоты или сдвига. |
| C2 | `UL-08` | На обоих адресах повторить [EB-03,04](../../0036-epic-_-editor/0005-task-_-browser/0100-tests.md#композиция-и-устройства), затем выбор касанием EB-05 | Зафиксированы реальные события композиции. A日本B с caret=3 и один Undo до AB. При отмене 0 изменений. У выбора один эффект. |
| C3 | `UL-09` | Запомнить вид, раскрытые папки и группы, сети и диагностику. Сменить документ, вернуться, затем удалить один ключ на стороне владельца | Через обработчик возвращено применимое состояние. Отсутствующий ключ не воскрешён по подписи. Узкая раскладка всегда выбирает одну основную область. |
| C3 | `UL-10` | На скрытом виде задержать навигацию, изменить раздел и открыть другую панель. Доставить старый ответ, закрыть диалог. Повторить на обоих адресах | Поздний переход не отбирает фокус. Работает текущий контрол. Положение панелей не меняет R, не запускает анализ и не переносится в файл проекта. |

Для UL-01–07 приложить таблицу фактических размеров и прямоугольники элементов, включая область при экранной клавиатуре. Для увеличения проверить доступность тех же действий. В [порядке испытаний](../../../docs/v2/testing/performance.md#методика-сравнения) отметить непроверенные реальные устройства отдельно.

## До реализации

Внести путь тестового файла в `EXPECTED_E2E_TESTS` по [правилу RUN-F4](../0000-ui.md#версии-и-проверки). `test-controls` — только UL-00. На испытательных элементах реально измерить перекрытую кнопку, наружную прокрутку, неподвижную при попытке прокрутки внутреннюю область и скрытый фокусируемый элемент. Проверить причину каждого отказа.

```sh
./dev/f-logic --timeout 300 test:select --file test/e2e/ui/layout.test.mjs --name UL-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Отдельно зафиксировать прежние проверки каталога. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 и корне выполнить все команды. Каждый вариант подтвердить отдельно по действиям, состоянию владельца и наблюдаемому результату.

- `cases` — весь новый файл, 11 имён. UL-00, UL-01, UL-02, UL-03, UL-04, UL-05, UL-06, UL-07, UL-08, UL-09, UL-10.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `catalog` — [обязательная проверка каталога](../0000-ui.md#проверка-каталога).

```sh
./dev/f-logic --timeout 1800 test:select --file test/e2e/ui/layout.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/ui-component/ui/shell.test.mjs --file test/viewmodel/ui/window.test.mjs --file test/ui-component/ui/networks.test.mjs --file test/ui-component/ui/workbench.test.mjs --file test/e2e/ui/pages.test.mjs --file test/e2e/ui/routes.test.mjs --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/unit/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только UL-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
