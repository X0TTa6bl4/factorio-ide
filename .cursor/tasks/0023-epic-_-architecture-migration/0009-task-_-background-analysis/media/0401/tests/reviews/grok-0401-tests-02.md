Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `0401-editor-verification.md` · этап TESTS · индекс 2 · локальное по T01–T08, расширено до полного: сменились методика гонок, наблюдение индекса и состав манифеста · preview SHA256=`459c2108a9a97fc5c77b6d4004015c77880ccc8de6a7f9f50bbd0c0e342b0d8c` (35 файлов) · предыдущая: [grok-0401-tests-01.md](./grok-0401-tests-01.md).
Контракт: [0400](../../../../0400-editor-worker.md), допуск [0401](../../../../0401-editor-verification.md). `pages/` и `src/` без изменений. Доказательства: [id-results.md](../id-results.md), `*/iter2-*`, [manifest.json](../manifest.json).

## Блокеры

1. **0401-T01** · BG-READY.01, `injectStaleBridgeResponse`, `transport-gate.mjs` · матрица BG-READY.01, 0401 §2  
   Ответ inspect-project имеет вид `{ kind: "result", revision, inspected }` без `revision.graphKey` / `publication` / `outcome`. Удержание `holdInspectProjectResults` такие сообщения не перехватывает: B не удерживается. Сценарий по-прежнему зовёт `deliverStaleForTest`, который всегда ставит `ready=false` и через 80–240 мс может вызвать `markConsumers`. Сравнение панели идёт с `networksBefore` до правки, не с `afterEdit`. [iter2-bg-ready-01.log](../contract/iter2-bg-ready-01.log): `панель не меняется от stale`, `2 !== 1`, без heldCount, afterEdit и состава сетей. RED «stale меняет панель» не доказан.  
   **Сначала:** удерживать фактический `result` inspect-project; доставить настоящий A при удержанном B; сравнивать панель с состоянием после правки и до инъекции; отказаться от `deliverStaleForTest`; в отказе печатать probe.  
   **Проверка:** лог показывает held B, отказ A, неизменную панель/потребителей и принятие только после `releaseHeld`, либо локализованный продуктовый отказ на этих полях.

2. **0401-T02** · CUT-02.01, `consumer-surfaces-dom.mjs`, idle `assertSurfacesAligned` · наблюдение индекса  
   [iter2-cut-02-01.log](../contract/iter2-cut-02-01.log): метка `C1` есть, `badgeLine: 0`, `constLine: 1`. Gutter в разметке — текст/`<br>`, без `.fl-editor__line` и `.fl-gutter-line`, поэтому строка всегда 0. Это дефект проверки, не доказанный RED продукта. Idle по-прежнему допускает пустой `idleCombinatorFingerprint`. Chromium-негатив индекса откатывает idle без карты A. Нет отказа неверной строки при версии B и проверки допустимого переиспользования. Эталон подсказок по-прежнему берёт наблюдаемый fingerprint. Лога T03 chromium и unit итерации 2 нет. `id-results.md` пишет «T03 chromium index negative PASS» и «unit 20/20» без этих логов.  
   **Сначала:** считать видимую строку по фактической разметке gutter/paint; idle сверять с картой чтения; негатив индекса оставлять карту A; добавить недостающие контрпримеры; эталон hints задать из фикстуры до вызова; приложить логи.  
   **Проверка:** при видимой `C1` на строке Constant шаг проходит сопоставление строки; иначе RED называет отсутствие метки или чужую карту, не `badgeLine: 0` при живой метке.

3. **0401-T03** · CUT-02.03, PAINT-04 managed, `paint04-race.mjs` · матрица CUT-02.03, ложный успех отчёта  
   Transport-gate удерживает один `check-section` и отпускает его после «Код проверен»: порядок fresh→stale в логе есть. [iter2-cut-02-03.log](../contract/iter2-cut-02-03.log) и [iter2-paint04.log](../contract/iter2-paint04.log): оба RED, `kind: "checking"` после stale. [id-results.md](../id-results.md) записывает оба как PASS. Заявленный GREEN ложный. Сам RED после рабочего gate может быть продуктовым, но допуск требует верный исход в отчёте.  
   **Сначала:** привести отчёт к фактическим логам; не объявлять PASS.  
   **Проверка:** отчёт и логи совпадают; повтор показывает тот же RED с `@@PAINT04@@` либо GREEN с `kind: "ok"` и `errs: 0`.

4. **0401-T06** · BG-01 · окружение 0401, ложный успех отчёта  
   Локатор C1 больше не даёт strict mode. [iter2-bg-01.log](../environment/iter2-bg-01.log): `11 !== 3` на строке 240. Отчёт пишет PASS ~8.8s.  
   **Сначала:** зафиксировать фактический RED или GREEN и имя счётчика; не писать PASS при падении.  
   **Проверка:** лог и отчёт совпадают; при RED указаны ожидаемое и фактическое значения счётчика.

5. **0401-T07** · стенд, `main().catch` пишет только stack · контроль стенда 0401  
   Probe локализует `port@1000`, `pending: true`, accepted без смены порта. В [iter2-stand.log](../measurements/iter2-stand.log) и `topology.7oKK2rDx/run.log` нет `pwd=` и строк `scenario … ok`: при ошибке `logChunks` не сохраняются. Копия и прохождение space-режимов по журналу не подтверждены.  
   **Сначала:** при любом исходе писать `pwd`, сценарии и probe в тот же лог.  
   **Проверка:** журнал содержит `pwd` изолированной копии, исход space 1000/0 и локализованный RED `port@1000`.

6. **0401-T09** · CUT-02.02 `readWireOwner`, BG-04, неперепрогнанные ID · CUT-02.02, согласованность, повтор после смены помощников  
   `readWireOwner` при наличии блока возвращает `dataset.scope`, не владельца связи; иначе считает `previewSectionWires` на главном потоке. BG-04 больше не сверяет владельца. CUT-02.02, BG-04 и BG-READY.02 в итерации 2 не запускались после смены harness/бюджета; в отчёте оставлен PASS итерации 1. Общий `waitEditorTopologyPublished` и `readWireOwner` изменились.  
   **Сначала:** наблюдать подтверждённого владельца и связь без planner и без полного preview на main; повторить затронутые ID.  
   **Проверка:** CUT-02.02 и BG-04 падают, если незавершённый `red_` снимает владельца `red_1`; логи итерации 2 есть для всех изменённых ID.
