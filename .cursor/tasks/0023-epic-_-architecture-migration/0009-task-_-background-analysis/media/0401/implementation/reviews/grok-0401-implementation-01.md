Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание `0401-editor-verification.md` · IMPLEMENTATION · индекс 1 · полное · TESTS PASS review 5 SHA256=`c23652029f0bd00af6bcd74946e3cc6223ea6b48dffa18ce3719be91a5fecf5a` · check ok, changed=[].
Контракт [0400](../../../../0400-editor-worker.md)/[0401](../../../../0401-editor-verification.md). Предыдущей сводки IMPLEMENTATION нет.

I01 · `src/config-analysis-host.js:137-194`, `src/config-editor.js:963-968`
Критерий: таблица 0400, IMPLEMENTATION host/editor — убрать создание Worker и смену рабочего пути из-за тестового флага задержки; задержка на границе транспорта.
Факт: `ensureWorkerForDelayedCheck` создаёт Worker при `__configAnalysisDelayNextCheckMs > 0`; `usesAnalysisHostForCommit` переключает commit по тому же флагу; `post` по-прежнему передаёт `delayMs` в Worker.
Первый шаг: удалить создание Worker и смену пути по флагу задержки; сохранить отбрасывание чужого поколения.
Подтверждение: в host/editor нет `ensureWorkerForDelayedCheck` и ветки commit по `__configAnalysisDelayNextCheckMs`; CUT-03 и управляемый PAINT-04 GREEN.

I02 · `src/modules/analysis-editor-bridge/application/index.mjs:168-185,418-422,499-552`
Критерий: таблица 0400, bridge — исключить `deliverStaleForTest`, принудительный `markConsumers` и одну метку за всех потребителей; отброшенный ответ не меняет готовность.
Факт: `deliverStaleForTest` остаётся в публичном API; `noteLightPublication` и `bootstrapLightFromPage` вызывают `markConsumers` и ставят `ready` без применения срезов потребителями.
Первый шаг: удалить `deliverStaleForTest`; не помечать готовность всех потребителей из light/bootstrap.
Подтверждение: в bridge нет `deliverStaleForTest`; BG-READY.01 отклоняет A без смены потребителей; CUT-02.01 сохраняет единство ревизии.

I03 · `pages/configure/page.js:367-381,1156-1158,1848-1850,3348-3351,4019-4025,4044-4046`
Критерий: таблица 0400, page.js — убрать held-метки из `applyHeavyResult`, чтение текущего planner вместо источника вызова и повторный `sync` после публикации.
Факт: `applyHeavyResult` вызывает `rememberIndexHeldPublication` / `rememberDiagnosticsHeldPublication`; наблюдение diagnostics/hints/index и `bridge*SurfaceRevision` читают `topologyPlanner.current`; `onHeavyConsumersMarked` снова вызывает `topologyPlanner.sync`.
Первый шаг: фиксировать источник при создании среза и передавать его в вызов потребителя; не писать held-метки в `applyHeavyResult`; убрать fallback на planner и `sync` после mark.
Подтверждение: четыре T03 Chromium негатива отвергают A; CUT-02.01 наблюдает источник вызова; paint/render не делают `sync`.

I04 · `pages/configure/page.js:83-88,1587-1594,4059-4064`
Критерий: результат 0400 — контроллер на `/` и `/pages/configure/`; BG-READY — публикация через мост с настоящим Worker.
Факт: без восстановленного черновика путь `/` не ставит начальный heavy, вызывает `noteLightPublication` / `bootstrapLightFromPage` и помечает готовность без `inspect-project`.
Первый шаг: на `/` использовать тот же `bootstrapFromPage` и heavy-публикацию, что на configure.
Подтверждение: открытие `/` без черновика даёт Worker inspect и опубликованный граф до play; тест «корень показывает редактор…» GREEN.
