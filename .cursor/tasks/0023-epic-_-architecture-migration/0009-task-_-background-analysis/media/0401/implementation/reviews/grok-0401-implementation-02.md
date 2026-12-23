Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание `0401-editor-verification.md` · IMPLEMENTATION · индекс 2 · локальное I01–I04 · TESTS PASS review 5 SHA256=`c23652029f0bd00af6bcd74946e3cc6223ea6b48dffa18ce3719be91a5fecf5a` · check ok.
Контракт [0400](../../../../0400-editor-worker.md)/[0401](../../../../0401-editor-verification.md). Предыдущая [grok-0401-implementation-01.md](./grok-0401-implementation-01.md).

I03 · `pages/configure/page.js:325-346,1117-1126,1789-1797,3290-3292`
Критерий: таблица 0400 и наблюдение за применением — источник среза фиксировать при создании и передавать до чтения; один graphKey или повторное чтение последней публикации этого не доказывают; не присваивать одну метку всем потребителям.
Факт: `bridgeDiagnosticsSurfaceRevision` / `bridgePanelSurfaceRevision` / `bridgeIndexSurfaceRevision` возвращают один `bridgeSurfaceRevisionToken()` из `publishedProject*`; diagnostics и hints пишут `publishedConsumerPublication()`; индекс берёт `renderEditorTopo`, не источник выбранной карты.
Первый шаг: хранить источник вместе со срезом каждого потребителя и отдавать его в наблюдение и surface-getter этого потребителя.
Подтверждение: три getter различаются при подмене одного среза; T03 Chromium негативы отвергают A по источнику; CUT-02.01 сохраняет единство после реального применения.

I04 · `pages/configure/page.js:88-89,2848-2866,3958-3961`
Критерий: результат 0400 — панель получает согласованные данные публикации на `/`; готовность графа не ждёт play; I04 прошлого ревью — опубликованный граф на `/` без черновика до play.
Факт: `deferBareRootPanelPaint` пропускает `paintSignalTable` в `applyHeavyResult` на `/` без черновика; панель открывается только в `play`; I06 видит `networkCount === 0` при примере с `red_1`.
Первый шаг: после публикации рисовать панель на `/` так же, как на configure; не прятать сети до play.
Подтверждение: открытие `/` без черновика показывает сети примера до play; I06 по-прежнему не подхватывает чужой ключ; тест «корень показывает редактор…» GREEN.
