# Grok: TESTS 02 — 0023/0009/0400
- **Задание:** `0400-editor-worker.md` · **Этап:** tests · **Индекс:** 02 · **Вердикт:** CHANGES_REQUIRED · **Объём:** полное (amendment I06)
- **Предыдущая сводка:** [grok-0400-tests-01.md](./grok-0400-tests-01.md) · preview review 2 sha256=`3c5193ca5ae46cfa2995d52151899e414cb68ea5aca711f7296df47773ace26a` (8 путей; `save` не подтверждается)
- **Согласованность с review 1:** CUT-02 файлы и worker-фикстуры без diff; ослабления утверждений CUT-02 в rev.02 нет. Текущий GREEN BG-READY 4/4 и select 66/66 не закрывает пробелы ниже.

## Блокеры

1. **0400-T01** · `test/fixtures/analysis-worker/harness.mjs` `replaceRedOutput` / `CUT-02.02` · критерий CUT-02.02  
   После `setBrokenPort` текст `red_output: red_`. Frozen regex `red_output: red_\d+` это имя не заменяет, шаг «затем исправить» тест не выполняет. Тест не проверяет, что в поле остаётся `red_` и что валидное имя задал сам сценарий. GREEN CUT-02.02 совместим с продуктовой дописью `red_`→`red_3`.  
   **Сначала:** дать harness явную правку незавершённого `red_` и утверждения текста до/после этой правки; не подгонять продукт под regex.  
   **Проверка:** без правки теста текст остаётся `red_`; после явного `red_3` связь обновляется; откат дописи в продукте не делает тест зелёным сам по себе.

2. **0400-T02** · `test/integration/analysis-worker.test.mjs` CUT-02.03 · критерий CUT-02.03 / PAINT-04  
   Сценарий ждёт ошибку первой правки (`#editor-status` error) и только потом делает вторую `fill`. Гонка «ответ первой правки после второй» не воспроизводится. Каретка читается и не утверждается; сверка с эталоном PAINT-04 (`incremental-editor-paint.test.mjs`, ожидание stale после fresh) отсутствует.  
   **Сначала:** повторить порядок PAINT-04: вторая правка до истечения задержки первой, затем stale после fresh; утвердить текст, caret, разметку и диагностику.  
   **Проверка:** тест падает, если поздний ответ первой правки откатывает текст/caret/ошибки; RED/контроль на текущем продукте без ожидания первой ошибки.

3. **0400-T03** · `test/integration/analysis-worker.test.mjs` CUT-02.01 · `readRevisionUnity` · критерий CUT-02.01  
   Таблица требует наблюдать создание Worker, отправку и ответ с ID и временем и запрет тяжёлого запроса раньше `lastEdit+1000`. Тест меряет `Date.now()` после `waitHeavyGraphSettled`, который сам ждёт ~1000 мс, поэтому ранний heavy не ловится. Worker/ID сообщений не читаются. Единство ревизии — три getter моста с запасным `readConsumerRevision`, не диагностика/подсказки/индекс/панель. `waitHeavyGraphSettled` принимает idle по `planner.pendingRevision` и `#document-state`. Подсказки в пробе нет.  
   **Сначала:** наблюдать рабочий Worker и конверт; дедлайн heavy отдельно от ожидания helper; ревизию читать с поверхностей потребителей.  
   **Проверка:** немедленный heavy после правки порта валит тест; расхождение ревизии панели и диагностики валит тест даже при одинаковых getter.

4. **0400-T04** · `test/integration/analysis-ready.test.mjs` BG-READY.01 · `deliverStaleForTest` · критерий BG-READY.01  
   Хук сам ставит `ready=false`/`staleGate`; `mid.ready === false` следует из хука, не из отказа чужого ответа. Тест не проверяет `accepted === false`, неизменность публикации/панели, сессию и ревизию. `waitBridgeReady` может завершиться отложенным `markConsumers(..., { force: true })` без свежего принятого ответа. Открытие ждёт `__topologyPlanner.current`. Исходный RED — только `no-bridge`.  
   **Сначала:** доставлять чужой ответ так, чтобы готовность зависела от корреляции; утвердить отказ публикации и продолжение ожидания до нужной сессии и ревизии.  
   **Проверка:** если stale завершает `isReady` или меняет панель, BG-READY.01 падает; контроль без моста недостаточен.

5. **0400-T05** · BG-READY.02, шесть потребителей реестра, `topology-debounce-timing.mjs` · критерии BG-READY / задание 0400  
   BG-READY.02 отличает режимы ярлыком `journal.mode` конструктора, журнал к `acceptedRevision` не привязывает, `recalcCount`/`pendingRevision` как условие готовности не проверяет. `usesPlannerPending` читает `pendingTopology()`, а страница всё ещё возвращает `topologyPlanner.pendingRevision()`. Потребители BG/PAINT/configure/index/cleanup по-прежнему открываются через `__topologyPlanner.current`; BG-02 считает `recalcCount` и `pendingRevision`. Стенд: `waitTopologyIdle` 12 с, возврат `false` не валит прогон; [topology-debounce-timing-rev02-run.log](./topology-debounce-timing-rev02-run.log) portChange handler ~13688/12188 мс, `topologyRecalc` 0 — публикация не наблюдается, `delayRule` не утверждается. Команда evidence монтирует `$PWD`, не изолированную копию.  
   **Сначала:** перенести готовность потребителей и стенд на контроллер/принятую ревизию; отвергать таймаут idle; контрольный запуск из изолированной копии; в BG-READY.02 связать журнал с ревизией и показать, что planner pending/recalc не условие готовности.  
   **Проверка:** нет открытия/idle по `current`/`pendingRevision`/`recalcCount`; portChange даёт наблюдаемую публикацию; JSON только в `media/` 0400; откат потребителя на planner валит соответствующий тест.

6. **0400-T06** · `test/fixtures/analysis-ready/harness.mjs` · чувствительность amendment I06  
   [0400-tests-evidence-rev02.md](./0400-tests-evidence-rev02.md) описывает откат probe только гипотетически: отдельный контроль не запускался. Текущий GREEN не показывает, что новый `pendingTopology` ловит зависание моста и что `draftKey` для `/` обязателен (`networkCount > 0` не сверяет загруженную схему). Пока `pendingTopology` включает `planner.pendingRevision()`, утверждение `usesPlannerPending === false` не доказывает отсутствие planner.  
   **Сначала:** контрольный пример: расхождение planner pending и моста; отдельно — `/` без ключа черновика корня. Не менять продукт ради RED.  
   **Проверка:** журнал контроля, где старый probe и отсутствие `draftKey` дают наблюдаемый промах, а текущие утверждения его ловят.

7. **0400-T07** · preview review 2 · манифест TESTS  
   Стенд `test/browser/performance/editor-timing/topology-debounce-timing.mjs` изменён в amendment и входит в обязательную совместимость BG-READY, но в 8 путей preview не включён. После переноса ожиданий потребителей их файлы тоже должны войти в состав.  
   **Сначала:** добавить в include стенд и изменённые входы потребителей/хелперов готовности; повторить preview.  
   **Проверка:** preview покрывает все утверждаемые тесты, фикстуры и скрипт стенда; без SHA в этой сводке.
