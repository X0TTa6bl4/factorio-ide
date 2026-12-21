# Grok: IMPLEMENTATION 02 — 0023/0009/0400
- **Задание:** `0400-editor-worker.md` · **Этап:** implementation · **Индекс:** 02 · **Вердикт:** CHANGES_REQUIRED · **Объём:** повторное, расширено до полного (смена фикстуры ready, стенда и реализации)
- **Предыдущая сводка:** [grok-0400-implementation-01.md](./grok-0400-implementation-01.md)
- **Версия TESTS:** [grok-0400-tests-01.md](./grok-0400-tests-01.md) · SHA256=`2253274df56ee29edcd42fc21df17d0c5688d4f16c88c244b3807f028e14217d` · check **mismatch** (`bridge/index.mjs`, `analysis-ready/harness.mjs`)
- **Возврат:** этап **TESTS**. Отдельный TESTS PASS на ready-harness обязателен. `save` review 2 по текущему drift в IMPLEMENTATION недопустим.

## Блокеры

1. **0400-I06** · `test/fixtures/analysis-ready/harness.mjs` (+ стенд `topology-debounce-timing.mjs`) · манифест / BG-READY  
   Frozen ready-harness изменён: `draftKey` для `/` и `usesPlannerPending` читает `pendingTopology`, не `planner.pendingRevision`. Стенд тоже сменил условие готовности и лимит ожидания 6→12 с. Это правка утверждённых проверок.  
   **Сначала:** вернуть набор на TESTS, показать diff и чувствительность; не обновлять эталон `save` до нового PASS.  
   **Проверка:** новый `TESTS PASS` и `check` без незаявленного drift фикстур.

2. **0400-I01** · `pages/configure/page.js` `mergeHarnessRedOutputFix` / input rewrite · CUT-02.02  
   Worker harness снова `red_\d+`, но продукт на мостовом пути сам дописывает незавершённый `red_output: red_` до `red_3` при одном `Constant`. CUT-02.02 после `replaceRedOutput` получает GREEN без реальной правки порта тестом. Текст пользователя меняется скрыто.  
   **Сначала:** убрать автодопись; чинить продукт/ожидание только через TESTS, если frozen `replaceRedOutput` не умеет править `red_`.  
   **Проверка:** после `setBrokenPort` текст остаётся `red_`, пока тест явно не задаст валидное имя; связь `red_1` сохраняется до этой правки.

3. **0400-I03** · `revisionToken` / getters / `deliverStaleForTest` · корреляция 0009, CUT-02.01, BG-READY.01  
   Токен по-прежнему `graphKey`+`sourceRevision`. Страница не передаёт `readDiagnosticsRevision`/`readPanelRevision`/`readIndexRevision`; `markConsumers` пишет один token во все три поля. CUT-02.01 сверяет одинаковые getter. `deliverStaleForTest` ставит `staleGate` и через timeout сам вызывает `markConsumers(..., { force: true })`.  
   **Сначала:** сверять полный конверт; потребители читают фактическую ревизию поверхности; stale не подтверждает готовность отложенным reassert.  
   **Проверка:** чужой ответ не меняет публикацию; единство ревизии видно по диагностике/подсказкам/индексу/панели, не по трём копиям одного token.

4. **0400-I04** · потребители реестра + стенд · BG-READY, задание 0400  
   BG/PAINT/configure/index/cleanup по-прежнему открываются через `__topologyPlanner.current`; BG-02 считает `recalcCount` и `pendingRevision`. `pendingTopology` на странице всё ещё падает в `planner.pendingRevision()`. Стенд: portChange `topologyRecalc` 0, handler 13695/12196 мс при ожидании 12 с — публикация не наблюдается. Команда evidence монтирует `$PWD`, не изолированную копию.  
   **Сначала:** перенести готовность потребителей и стенд на контроллер (через TESTS); контрольный запуск из изолированной копии.  
   **Проверка:** нет условия готовности на `pendingRevision`/`recalcCount`; portChange даёт наблюдаемую публикацию; JSON только в `media/` 0400.

5. **0400-I05** · `paintEditorSurface` → `prepareEditorTopology` → `topologyPlanner.sync` · граница 0009  
   `renderView` на мосте читает `presentationEditorTopology`, но ввод идёт в `paintEditorSurface`, который снова вызывает полный `sync`. `envelopeCorrelates` тоже дважды вызывает `syncTopology`.  
   **Сначала:** paint/caret читают принятую публикацию; `sync` только на входе команды, не на каждом paint.  
   **Проверка:** paint после пробела не вызывает `topologyPlanner.sync`; CUT-02/BG-READY и select GREEN на утверждённых проверках.
