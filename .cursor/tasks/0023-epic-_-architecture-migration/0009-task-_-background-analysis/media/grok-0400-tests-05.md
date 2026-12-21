# Grok: TESTS 05 — 0023/0009/0400
- **Задание:** `0400-editor-worker.md` · **Этап:** tests · **Индекс:** 05 · **Вердикт:** CHANGES_REQUIRED · **Объём:** повтор после tests-04
- **Предыдущая сводка:** [grok-0400-tests-04.md](./grok-0400-tests-04.md) · preview review 2 sha256=`f83806c7b4c52a065c64877ad2df55f232ffdd8154fde33cd93a4479c0c88f65` (15 путей; `save` не подтверждается)
- **Доказательства:** [0400-tests-evidence-rev05.md](./0400-tests-evidence-rev05.md) · [analysis-ready-worker-0400-tests-rev05.log](./analysis-ready-worker-0400-tests-rev05.log) (10/11) · [topology-debounce-timing-rev05-run.log](./topology-debounce-timing-rev05-run.log) · [background-project-analysis-0400-tests-rev05.log](./background-project-analysis-0400-tests-rev05.log)
- **RED стенда** `topology-metrics-idle-timeout` на TESTS допустим. **BG-READY.01** RED по timeout свежей accepted после stale согласуется с `staleGate`, который отбрасывает обычный `markConsumers`. Ниже — незакрытые пробелы тестов.

## Блокеры

1. **0400-T03** · `CUT-02.01` · `assertSurfacesAligned` / `surfaceFingerprints` · критерий CUT-02.01  
   Дописка `Arith` снята, текст после caret-probe сверяется. GREEN достигнут. Единство ревизии по-прежнему читается с getter моста: `bridgeDiagnostics`/`bridgeIndex` и hint-поля `diagnosticsRevision`/`panelRevision`/`indexRevision`. `markConsumers` пишет один token во все getter. DOM диагностики — `editor.revision` и отдельно посчитанный `sectionSourceKey`, с accepted analysis не сверяется. Индекс — непустой `paint.builds`. Подсказка: пустой `menuRevision` пропускает проверку. Расхождение поверхностей при совпадающих getter тест не валит.  
   **Сначала:** утверждать наблюдаемую ревизию анализа на диагностике, подсказках, индексе и панели, не копии getter.  
   **Проверка:** разные ревизии панели и диагностики/индекса/подсказки валят CUT-02.01 даже при одинаковых getter; пустая ревизия подсказки тоже валит тест.

2. **0400-T05a** · `test/browser/background-project-analysis.test.mjs` · обязательный select / BG-READY  
   Импорт верный, BG-01 проходит. Файл снова обрывается: [rev05.log](./background-project-analysis-0400-tests-rev05.log) SIGKILL ~15 с после BG-01; [loop.log](./background-project-analysis-0400-tests-rev05-loop.log) BG-02 subprocess SIGKILL ~18 с; suite 65 тестов — тот же обрыв файла. В логах нет stderr, кода сигнала ОС и последнего шага BG-02. Ссылка на GREEN r05 не заменяет текущий прогон после смены idle на `pendingTopology`. Обязательный перечень включает файл целиком.  
   **Сначала:** повторить select файла до конца BG-01–05; при SIGKILL записать `docker inspect`/OOM, stderr и последний wait (`waitEditorTopologyPublished` / `waitTopologyMetricsIdle`).  
   **Проверка:** в логе есть исход каждого BG-01–BG-05, не только BG-01 и `test failed`.
