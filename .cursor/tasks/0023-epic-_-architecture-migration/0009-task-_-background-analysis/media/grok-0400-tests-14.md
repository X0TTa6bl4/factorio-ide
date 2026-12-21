# Grok: TESTS 14 — 0023/0009/0400
- **Задание:** `0400-editor-worker.md` · **Этап:** tests · **Индекс:** 14 · **Вердикт:** CHANGES_REQUIRED · **Объём:** полное после cycle-02
- **Предыдущая сводка:** [grok-0400-tests-13.md](./grok-0400-tests-13.md) · SHA256 preview review=14 к этому вердикту не применяется
- **Доказательства:** [grok-exec-0400-cycle-02.md](./grok-exec-0400-cycle-02.md) · unit 18/18 · [analysis-worker-0400-exec-cycle-02.log](./analysis-worker-0400-exec-cycle-02.log) 9/9 · BG-READY.01 RED · стенд в cycle-02 не запускался

## Блокеры

1. **0400-T03** · `CUT-02.01` · `analysisCallPublication` / `rememberAppliedConsumerPublication` / `readConsumerDomSnapshot` idle-карта / Chromium-негативы · критерий CUT-02.01 и «Наблюдение за применением»  
   T08 для worker закрыт: валидный черновик, `#document` = фикстура, idle без run-only badge. Остаётся наблюдение. `recordDiagnosticsObserve` и hints штампуют общий `appliedConsumerPublication` (fallback `publishedProjectGraphKey` / `topologyPlanner.current`), не публикацию данных этого вызова `renderStatus` / `editor.suggestions`. Для валидных A и B набор диагностики одинаков (`ok||Код проверен`); общий токен apply снова пропускает контрпример «диагностика A, панель/hints B». Задача запрещает четыре копии одного токена. Idle-индекс читает `__topologyPlanner.current.combinatorIndex`, не карту вызова `activeCombinatorIndex` / `renderSignals`. Для Constant `red_1`→`red_9` idle-отпечаток C1 на строке может совпасть у A и B; `assert.notEqual(afterFp.index, beforeFp.index)` проходит за счёт `paint.builds`. Chromium-негатив индекса восстанавливает пустые idle-badge и journal A: отказ `/индекс:/` идёт от `journal graphKey ≠ accepted`, live planner-карта остаётся B. Негатив диагностики при одинаковом `ok` так же опирается на откат journal, не на данные `renderStatus`.  
   **Сначала:** писать в journal публикацию, которую взял этот вызов потребителя; idle-карту брать из точки потребления, не из planner; негатив индекса оставлять карту A до чтения.  
   **Проверка:** CUT-02.01 падает, если только диагностика на данных A при панели/hints B и том же `ok||Код проверен`; idle-успех индекса невозможен при карте A и актуальным planner B; Chromium-негатив индекса падает на карте/journal A, не только на откате ключа.

2. **0400-T05** · стенд `topology-debounce-timing.mjs` · BG-READY.02 / совместимость стенда  
   Черновик стенда получил `revision`/`scenario`, но контрольный запуск из задания в cycle-02 не выполнялся. Открытие стенда не сверяет `#document` со схемой фикстуры (в отличие от `openConfigureRealWorker` и BG `openDraft`). Без прогона нельзя принять адаптированную готовность 1000/0 на старом DOM.  
   **Сначала:** после загрузки стенда утвердить схему фикстуры; выполнить контрольный docker-run стенда (`EDITOR_TIMING_REPS=1`) и приложить лог.  
   **Проверка:** стенд открывает заданную схему, не `CONFIGURATION_EXAMPLE`; в логе есть исход idle/публикации, не отсутствие команды.
