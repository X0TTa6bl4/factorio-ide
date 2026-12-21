# Grok: IMPLEMENTATION 01 — 0023/0009/0400
- **Задание:** `0400-editor-worker.md` · **Этап:** implementation · **Индекс:** 01 · **Вердикт:** CHANGES_REQUIRED · **Объём:** полное
- **Версия TESTS:** [grok-0400-tests-01.md](./grok-0400-tests-01.md) · SHA256=`2253274df56ee29edcd42fc21df17d0c5688d4f16c88c244b3807f028e14217d` · манифест `media/0400-tests-manifest.json` review 1 · check **mismatch**
- **Возврат:** этап **TESTS** (счётчики сохранить). Правка frozen-фикстуры без нового TESTS PASS недопустима.

## Блокеры

1. **0400-I01** · `test/fixtures/analysis-worker/harness.mjs` `replaceRedOutput` · манифест / CUT-02.02  
   Frozen regex `red_output: red_\d+` заменён на `red_\d*`. r01: CUT-02.02 FAIL; после правки фикстуры r02/r03 GREEN. Это изменение утверждённого входа, не продуктовый stub→мост.  
   **Сначала:** откатить harness к манифесту **или** явно вернуть набор на TESTS, показать diff и чувствительность CUT-02.02 на `red_` без подгонки regex под GREEN.  
   **Проверка:** `check` без drift фикстур; новый `TESTS PASS` при любом оставленном изменении harness.

2. **0400-I02** · `prepareEditorTopology` + `notifyTopologySync({ alwaysDebounce: true })` · контракт 0009 / A3 / CUT-02  
   При `lightSync` и `needsHeavy === false` страница всё равно шлёт heavy через мост. Пробел и paint планируют inspect, хотя связи не менялись.  
   **Сначала:** heavy только при реальной смене графа; light-публикация без `inspectProject`.  
   **Проверка:** пробел после готового графа не увеличивает журнал heavy / `recalcCount`; CUT-02.01 по-прежнему ждёт ≥1000 мс после смены порта.

3. **0400-I03** · `executeHeavy` / `graphPort.acceptWorkerPublication` / `revisionToken` · корреляция ревизии 0009, BG-READY.01, CUT-02  
   Перед публикацией нет сверки `sessionId`, `requestId`, `treeRevision`, `dependencyRevision`. Токен = `graphKey` + `sourceRevision`. `acceptWorkerPublication` пишет порт до проверки актуальности в `applyHeavyResult`; при раннем `return` `markConsumers` всё равно может принять старый конверт. `deliverStaleForTest` сам вызывает `acceptWorkerPublication` и возвращает `accepted: false`. `readDiagnosticsRevision` / `readPanelRevision` / `readIndexRevision` отдают один `consumerRevision`.  
   **Сначала:** отвергать чужой/устаревший ответ до любой записи; потребители читают фактическую принятую ревизию, не общий ярлык.  
   **Проверка:** stale не меняет публикацию порта и панель; CUT-02.01 видит одну ревизию у диагностики, подсказок, индекса и панели по наблюдаемому состоянию, не по трём одинаковым getter.

4. **0400-I04** · шесть потребителей реестра + `topology-debounce-timing.mjs` · BG-READY, задание 0400  
   Готовность стенда и BG/PAINT/configure/index/cleanup по-прежнему читают `__topologyPlanner.pendingRevision` / `recalcCount` / `current`. Стенд не переведён на контроллер. Прогон записан в исторический `0020/.../0007/.../media/timing.json` (`captured` 2026-12-20T14:01:51Z): у portChange `topologyRecalc` 0 и handler ~6–7 с при лимите ожидания 6 с. Журнала стенда в `media/` 0400 нет. Задание: изолированная копия, без записи в исторические media, новый источник готовности.  
   **Сначала:** адаптировать ожидания потребителей и стенд (это состав проверок → TESTS); контрольный запуск только из изолированной копии.  
   **Проверка:** нет условия готовности на `pendingRevision`/`recalcCount`; стенд видит публикацию актуальной ревизии; рабочее дерево 0020 не перезаписывается.

5. **0400-I05** · `paintEditorSurface` / `renderView` → `topologyPlanner.sync` · граница 0009 «render читает подготовленное»  
   Отрисовка по-прежнему вызывает полный `sync` (`probeSectionBundles` + `wireGraphKey`) на каждый paint. Мост — надстройка над planner, не единственный вход.  
   **Сначала:** ввод/history/format/открытие уведомляют контроллер; render читает принятую публикацию; planner остаётся временным адаптером DOM до 0010.  
   **Проверка:** paint/caret не запускают `sync` planner; CUT-02/BG-READY и регрессия select остаются GREEN на утверждённых проверках.
