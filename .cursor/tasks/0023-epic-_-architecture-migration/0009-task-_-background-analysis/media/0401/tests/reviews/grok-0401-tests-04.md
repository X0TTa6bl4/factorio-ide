Verdict: CHANGES_REQUIRED
Executor: grok

Задание: `0401-editor-verification.md` · этап TESTS · индекс 4 · локальное по открытым T01/T02/T07/T09/T10 · preview SHA256=`e87bed40e99e7a0485c53d43c2244ce897c217667e3fb31ba41117aa69632d19` (35 файлов) · предыдущая: [grok-0401-tests-03.md](./grok-0401-tests-03.md).
Контракт: [0400](../../../../0400-editor-worker.md), допуск [0401](../../../../0401-editor-verification.md). `pages/` и `src/` без изменений. Доказательства: [id-results.md](../id-results.md), `contract/iter4-*`, `environment/iter4-*`, [iter4-stand.log](../measurements/iter4-stand.log), [manifest.json](../manifest.json).

## Блокеры

1. **0401-T01** · BG-READY.01, `openEditorEntry`, чужая фикстура · матрица BG-READY.01, допуск 0401  
   Replay A теперь доходит до inbound, отказ и потребители пишутся в лог. При этом [iter4-bg-ready-01.log](../contract/iter4-bg-ready-01.log) и [iter4-analysis-ready.log](../contract/iter4-analysis-ready.log) в `lastInspect.revision` и `acceptedRevision` содержат `CONFIGURATION_EXAMPLE` (`Constant` + `Decider`, `red_output: red_1`, раздел `s1`), не фикстуру `analysis-ready` (`green_output: green_1`/`green_2`, North/South). `openEditorEntry` не сверяет загруженную схему с черновиком; успех опирается на непустую панель примера. Заявленный PASS — ложный успех на чужой фикстуре. Подсказки сравниваются пустыми fingerprint при закрытом меню.  
   **Сначала:** после открытия утверждать точное совпадение `#document` с `baseDraft().scheme` и отказ при `Decider(` / `CONFIGURATION_EXAMPLE`; выяснить, почему ключ черновика не подхватился; повторить BG-READY.01 на своей фикстуре.  
   **Проверка:** лог открытия содержит схему фикстуры; hold B / replay A / release B идут на `green_1`→`green_9`, не на примере страницы.
