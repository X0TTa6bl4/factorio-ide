Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `0401-editor-verification.md` · этап TESTS · индекс 1 · полное ревью · preview SHA256=`f310e390570a95ecf62aa0aafe0c0ce636e9fce3020771ecc3022aa95d04b6d5` (23 файла) · предыдущей сводки 0401 нет.
Контракт: [0400](../../../../0400-editor-worker.md) матрица/наблюдение, допуск [0401](../../../../0401-editor-verification.md). Diff: только TESTS-файлы; `pages/` и `src/` без изменений. Доказательства: [id-results.md](../id-results.md), логи `environment/` `contract/` `measurements/`, [manifest.json](../manifest.json).

## Блокеры

1. **0401-T01** · `test/integration/analysis-ready.test.mjs` BG-READY.01, `test/fixtures/analysis-ready/harness.mjs` · матрица BG-READY.01, 0401 §2, бюджет ожидания  
   Сценарий по-прежнему вызывает `deliverStaleForTest`, не удерживает ответ B до отказа A и ждёт рост журнала. Лог [bg-ready-01.log](../contract/bg-ready-01.log): `waitFreshAcceptedPublication` 150000 ms без URL, профиля, session/revision, requestId, pending, моста, кнопки и числа сетей. 150 с вне бюджета 10/30 с. Это тайм-аут без локализации, не доказанный RED продукта.  
   **Сначала:** удержать B на границе транспорта, доставить настоящий A, проверить отказ A при открытом ожидании B; на срыве сразу печатать обязательный probe; уложить ожидание свежего ответа в 10/30 с.  
   **Проверка:** лог показывает отказ A, открытое ожидание B и принятие только B либо диагностический срыв с probe без 150 с.

2. **0401-T02** · CUT-02.01 / T03, `assertSurfacesAligned`, `recordDiagnosticsObserve`, idle-индекс · «Наблюдение за применением», допуск 0401  
   [cut-02-01.log](../contract/cut-02-01.log) и [t03-chromium-negatives.log](../contract/t03-chromium-negatives.log) зелёные. Успех индекса: `journal.index.graphKey`, `usedMap === false`, пустые badges; штатный шаг после B нет. Idle-ветка не читает карту/`activeCombinatorIndex` в точке потребления. Unit «planner-карта B не подтверждает индекс A» падает из‑за `journal.graphKey = A`; поле `idleCombinatorFingerprint` assert не использует. При одинаковом `ok||Код проверен` отказ диагностики A опирается на journal, который `applyHeavyResult` штампует до чтения. Chromium-негатив индекса откатывает пустые idle-badge. GREEN при таком наблюдении — ложный успех.  
   **Сначала:** связать успех с публикацией данных этого вызова `renderStatus`, подсказок, `renderSignals` и `activeCombinatorIndex`; idle сверять с картой/строкой чтения; после B запустить шаг и проверить активную карту, устройство, anchor, номер и строку; негатив индекса оставлять карту A; добавить отказ неверной строки при версии B, одинаковую пустую диагностику A/B и допустимое переиспользование. Эталон подсказок брать из фикстуры до вызова.  
   **Проверка:** CUT-02.01 RED, если диагностика на данных A при панели/hints B; idle не проходит при карте A и принятой B; Chromium-негатив индекса падает на карте A, не только на ключе journal. Если наблюдение ещё не подключено — RED с входом, ожиданием, фактом и зелёным контролем тех же правил, без объявления GREEN.

3. **0401-T03** · CUT-02.03, PAINT-04 управляемый, `__configAnalysisDelayNextCheckMs` · 0401 профили, матрица CUT-02.03  
   Гонка идёт через продуктовый флаг задержки `check-section`, не через задержку доставки на границе транспорта. [paint-04-pair.log](../contract/paint-04-pair.log): `stale дошёл после fresh path`, expected true, actual false, без журнала `at`/`revision`. [cut-02-03-integration.log](../contract/cut-02-03-integration.log) того же порядка зелёный: нет проверки `stale` после `freshOkAt`. Причина RED не подтверждена; возможен ложный GREEN интеграции, если устаревший ответ пришёл до UI OK.  
   **Сначала:** удерживать доставку первого ответа на транспорте до проверки второго; в обоих файлах требовать один порядок fresh→stale; при отказе печатать лог с метками времени.  
   **Проверка:** оба сценария наблюдают stale после fresh path и сохраняют текст, caret, PAINT и диагностику второй правки; иначе RED с этими полями.

4. **0401-T04** · ожидания `__topologyPlanner` в TESTS-файлах выборки · 0400 разбор снимка, BG-READY  
   CUT-02.02 и BG-04 читают `document.__topologyPlanner.current.networks`. BG-01/02 считают `recalcCount`. I06 читает `pendingRevision`. BG-READY.02 сверяет `plannerRecalc`. Стенд берёт `planner.current.graphKey`. Контракт требует убрать эти обращения, включая `current`, `pendingRevision`, `recalcCount`. I06 не перенесён на мост; в логах 0401 его нет.  
   **Сначала:** наблюдать владельца/связь, pending и публикацию через мост, metrics и DOM панели.  
   **Проверка:** в перечисленных файлах нет чтения planner; I06 падает на расхождении моста и metrics, не planner.

5. **0401-T05** · `waitEditorTopologyPublished`, analysis-ready open, стенд, BG-READY.01 · бюджет 0401 §1  
   Неверный профиль (`__configAnalysisNoWorker` без моста) диагностируется только после истечения `waitForFunction`. Отдельного короткого контроля нет. `openConfigureRealWorker` ждёт 240 с, analysis-ready harness — 90–120 с, `waitFreshBridgeReady` — 60 с. Нет проверки, что старая непустая панель при доступной кнопке не считается готовностью.  
   **Сначала:** до долгого ожидания отвергать неверный профиль и отсутствие моста после инициализации; бюджет открытия/свежего ответа 10 с, тяжёлой фикстуры 30 с; добавить отрицательный контроль старой панели.  
   **Проверка:** неверный профиль и старая панель падают сразу с probe; успешное открытие выборки §1 укладывается в бюджет.

6. **0401-T06** · BG-01 `openJumpToBlock` · окружение 0401, допуск RED  
   [03-bg-01.log](../environment/03-bg-01.log): strict mode, три `C1` в `red_1`. Исполнитель записал продуктовый RED. Локатор без уникального `aria-label`/пункта; открытие и счётчики уже прошли. Это дефект проверки после production-профиля.  
   **Сначала:** выбрать один переход C1 (кнопка «C1, Выход» нужного пункта) и повторить BG-01.  
   **Проверка:** BG-01 доходит до каретки первого Constant либо даёт локализованный отказ продукта, не strict locator.

7. **0401-T07** · стенд `topology-debounce-timing.mjs` · контроль стенда 0401  
   [topology-retry-run.log](../measurements/topology-retry-run.log) и повтор: `topology-metrics-idle-timeout` без сценария (space/port, 1000/0), pending, моста, accepted и схемы. `pwd` копии и сверка входов в журналах нет. При падении до второго режима нет отдельного контроля его настройки. Падение до `spaceDebounced`/`spaceImmediate`/`port*` не видно. Повтор того же idle без разбора.  
   **Сначала:** один прогон из корня изолированной копии; при idle-timeout печатать режим, шаг, probe; если первый режим не дошёл до второго — отдельно проверить настройку 0 мс.  
   **Проверка:** лог содержит `pwd` копии, схему фикстуры, оба режима либо локализованный RED первого режима и контроль второго.

8. **0401-T08** · `media/0401/tests/manifest.json` · полнота манифеста, реестр  
   Preview совпал с 23 путями исполнителя. Входы не покрывают итоговую выборку GREEN: нет `test/unit/runner-selection.test.mjs`, `test/module/analysis-controller.test.mjs`, `test/integration/analysis-recovery.test.mjs`, `test/contract/analysis-graph.test.mjs`, `test/unit/editor/config-analysis-host.test.mjs`, `test/unit/editor/config-analysis-transfer.test.mjs`. Нет используемых `test/browser/performance/editor-timing/stats.mjs`, `fixtures.mjs`, `test/fixtures/runner-browser/`. `test/unit/analysis-worker-surfaces.test.mjs` нет в `network-panel` реестра.  
   **Сначала:** включить все файлы итоговой выборки, стендовые модули, фикстуры RUN-04 и зарегистрировать новые проверки.  
   **Проверка:** preview TESTS содержит этот состав; `--list`/`network-panel` видит `analysis-worker-surfaces`.
