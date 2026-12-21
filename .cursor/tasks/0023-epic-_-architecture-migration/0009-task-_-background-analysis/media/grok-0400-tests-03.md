# Grok: TESTS 03 — 0023/0009/0400
- **Задание:** `0400-editor-worker.md` · **Этап:** tests · **Индекс:** 03 · **Вердикт:** CHANGES_REQUIRED · **Объём:** полное (после T01–T07)
- **Предыдущая сводка:** [grok-0400-tests-02.md](./grok-0400-tests-02.md) · preview review 2 sha256=`35d5f1cabebf75edd60c5b859d3998ff0a28ee3311ff106dd8b2fcb45d06f72f` (15 путей; `save` не подтверждается)
- **Доказательства:** [0400-tests-evidence-rev03.md](./0400-tests-evidence-rev03.md) · [analysis-ready-worker-green-0400-tests-rev03.log](./analysis-ready-worker-green-0400-tests-rev03.log) (11/11). Журнала стенда rev.03 в `media/` нет.

## Блокеры

1. **0400-T05a** · `test/browser/background-project-analysis.test.mjs:8` · BG-READY / обязательный select  
   Импорт `../analysis-topology-readiness.mjs` указывает на `test/analysis-topology-readiness.mjs`; файл лежит в `test/browser/`. Модуль не загрузится. Остальные потребители берут `./analysis-topology-readiness.mjs`. Rev.03 гонял только 11 integration-тестов, без BG.  
   **Сначала:** исправить путь импорта.  
   **Проверка:** `./dev/f-logic test:select --file test/browser/background-project-analysis.test.mjs` стартует и исполняет BG-01–05.

2. **0400-T03** · `CUT-02.01` · `readConsumerSurfaces` / `assertSurfacesAligned` · критерий CUT-02.01  
   Worker `inspect-project` и запрет heavy до +1000 мс теперь наблюдаются. Единство ревизии — нет: `#editor-status.dataset.revision` это `editor.revision`, панель — `planner.graphKey`, индекс — `paint.dataset.builds`. Тест требует лишь непустые разные токены и смену diag/panel относительно снимка до правки. Подсказки (`caretSuggestVisible`) читаются в probe и не утверждаются. `assertSurfacesAligned` по-прежнему требует равенства трёх getter моста одному `accepted`.  
   **Сначала:** читать фактическую принятую ревизию анализа у диагностики, подсказок, индекса и панели; падать при расхождении этих поверхностей.  
   **Проверка:** разные ревизии панели и диагностики валят CUT-02.01 даже при одинаковых getter; отсутствие подсказки/её ревизии тоже валит тест.

3. **0400-T04** · `BG-READY.01` · `deliverStaleForTest` · критерий BG-READY.01  
   Добавлены `accepted === false`, неизменность `acceptedRevision` и числа сетей. Хук по-прежнему сам ставит `ready=false` и через 80–240 мс делает `markConsumers(..., { force: true })`. `waitFreshBridgeReady` ждёт любой новый `acceptedRevision` и `isReady`, без свежего Worker/`inspect-project` и без сверки `sessionId`. Пробел может не сменить граф; GREEN 17 с совместим с force-reassert. Сеть shared-run-cleanup после фильтра green не утверждается непустой: `waitEditorTopologyPublished` пропускает `bridge.isReady` или `blocks > 0`, baseline может быть пустым.  
   **Сначала:** после stale ждать свежую публикацию той же сессии по журналу/Worker, не по force-mark; в cleanup утвердить непустую сеть.  
   **Проверка:** если stale или force-mark завершает ожидание без нового inspect, BG-READY.01 падает; пустая сеть после green валит cleanup.

4. **0400-T05b** · стенд `topology-debounce-timing.mjs` · BG-READY.02 / совместимость стенда  
   Idle timeout теперь бросает `topology-metrics-idle-timeout` — это правильная отбраковка. На TESTS RED стенда допустим как продуктовый пробел публикации portChange, но только с журналом: в `media/` нет лога rev.03, JSON остаётся rev.02 (`handlerMs` ~13688). `portPublished` истинен при любом `acceptedRevision`, в том числе начальном, поэтому отсутствие новой публикации не ловится. `pendingTopology()` на странице всё ещё возвращает `planner.pendingRevision()`. Команда evidence монтирует `$PWD`, не корень изолированной копии. BG-02 по-прежнему считает готовность серии через `recalcCount`.  
   **Сначала:** сохранить лог RED/GREEN стенда в `media/` 0400; считать публикацию portChange по новой принятой ревизии/сети, не по старому `acceptedRevision`; убрать planner из источника idle; запуск из изолированной копии.  
   **Проверка:** лог содержит `topology-metrics-idle-timeout` либо GREEN с `portPublished` по новой ревизии; повтор без новой публикации валит стенд.

5. **0400-T06** · `BG-READY.I06 — контроль pending` · чувствительность I06  
   Контроль draftKey на `/` наблюдаем (`networkCount === 0`, нет mark схемы). Контроль pending утверждает `legacyOnlyProbe === false` на согласованном состоянии и не показывает промах старого probe. Пока metrics включают `planner.pendingRevision()`, расхождение «planner pending / metrics false» на живой странице не воспроизводится.  
   **Сначала:** контрольный пример, где legacy-only probe даёт иной исход, чем текущие metrics; не менять продукт ради RED.  
   **Проверка:** журнал, где старый probe ошибается, а текущие утверждения BG-READY это ловят.
