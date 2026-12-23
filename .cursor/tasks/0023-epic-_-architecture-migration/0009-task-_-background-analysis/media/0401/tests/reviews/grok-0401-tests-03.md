Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `0401-editor-verification.md` · этап TESTS · индекс 3 · полное ревью · preview SHA256=`8934898b4bf66411bb11c7d664881bea30ff221fd28b29ed6e425e24732993a8` (35 файлов) · предыдущая: [grok-0401-tests-02.md](./grok-0401-tests-02.md).
Контракт: [0400](../../../../0400-editor-worker.md), допуск [0401](../../../../0401-editor-verification.md). `pages/` и `src/` без изменений. Доказательства: [id-results.md](../id-results.md), `contract/iter3-*`, `environment/iter3-background-analysis.log`, `measurements/iter3-stand.log`, [manifest.json](../manifest.json).

## Блокеры

1. **0401-T01** · BG-READY.01 `replayLastInspectResult` · матрица BG-READY.01  
   Удержание `result` с `inspected` и сравнение панели с `afterEdit` сделаны; `deliverStaleForTest` снят. [iter3-analysis-ready.log](../contract/iter3-analysis-ready.log) зелёный (~40 с), без probe replay. `refused` истинно при неизменном accepted и `ready !== true`. Пока B удерживается, `ready` уже false, поэтому no-op replay тоже даёт `refused: true`. Тест не проверяет inbound/`payloadId` повторно доставленного A и не сверяет диагностику, подсказки и индекс.  
   **Сначала:** после replay убедиться, что A реально дошёл до обработчика (`inbound`/id), отказ виден на мосте, потребители не изменились; при отказе печатать probe.  
   **Проверка:** лог показывает held B, доставку A, отказ A и принятие только после `releaseHeld`.

2. **0401-T02** · CUT-02.01 `assertCut0201IndexObservationAfterStep`, idle-снимок, T03 индекс · наблюдение индекса, тайм-аут без локализации  
   [iter3-analysis-worker.log](../contract/iter3-analysis-worker.log): `Timeout 120000ms` на `harness.mjs:794` без tick, badges, pending и моста. `waitForFunction(fn, { timeout: 30_000 })` передаёт объект как arg, лимит остаётся 120 с. Idle `idleCombinatorFingerprint` принудительно пуст при `!running && !usedMap`, карта в idle не наблюдается. Chromium-негатив индекса по-прежнему откатывает idle без карты A. Нет unit-отказа неверной строки при версии B и проверки допустимого переиспользования. CUT-02.01 вызывает `readRevisionUnity(page)` без `CUT0201_HINTS_FINGERPRINT_B`.  
   **Сначала:** передать timeout третьим аргументом; на срыве печатать probe; наблюдать карту индекса в idle в точке чтения; негатив оставлять карту A; добавить недостающие контрпримеры; передать эталон hints в положительный CUT-02.01.  
   **Проверка:** RED называет отсутствие метки/карты/чужую строку либо timeout с probe; idle падает при карте A и принятой B.

3. **0401-T07** · стенд `EDITOR_TIMING_REPS` · контроль стенда 0401  
   Команда задания задаёт `EDITOR_TIMING_REPS=1`. [iter3-stand.log](../measurements/iter3-stand.log): `pwd=/workspace`, space 1000/0 ok, RED `port@1000` с probe. При этом `ok reps=9` — выполнен не контрольный повтор задания. Host-`pwd` копии в журнале нет.  
   **Сначала:** повторить docker-run с `EDITOR_TIMING_REPS=1` из корня изолированной копии и сохранить лог.  
   **Проверка:** журнал содержит `reps=1`, `pwd` копии/контейнера, исход space и локализованный RED `port@1000`.

4. **0401-T09** · обязательные прогоны после смены gate/paint · 0401 §1–2  
   `readWireOwner` и BG-04 теперь читают `sectionId` и jump; CUT-02.02 и BG-04 в логах PASS. После правки `transport-gate` (`checked`/`inspected`) нет лога PAINT-04 browser (managed и настоящий Worker). Минимальная выборка §1 в iter3 есть только для BG-01; нет повторных логов configure-page, combinator-run-index, shared-run-cleanup, runner-browser.  
   **Сначала:** прогнать указанные команды 0401 и приложить логи.  
   **Проверка:** в `media/0401/tests/` есть исходы этих имён на текущих входах.

5. **0401-T10** · BG-03 `background-project-analysis.test.mjs` · согласованность ожиданий  
   [iter3-background-analysis.log](../environment/iter3-background-analysis.log): `pubWires: ["red_1","red_9"]`, `fullWires: ["red:red_1","red:red_9"]`. Панель отдаёт `data-network`, oracle склеивает `color:name`. Проверка не может пройти даже при совпадении публикации. BG-02 в том же логе: timeout 45 с, `pending: true` — это отдельно; BG-03 ломается на формате ключа. Файл входит в манифест и итоговый GREEN.  
   **Сначала:** сравнивать одно пространство имён сетей.  
   **Проверка:** BG-03 проходит при совпадении имён либо падает на реальном расхождении публикации, не на `red_1` vs `red:red_1`.
