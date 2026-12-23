Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание `0401-editor-verification.md` · IMPLEMENTATION · индекс 3 · локальное I03/I04 и конфликт I06 · TESTS PASS review 5 SHA256=`c23652029f0bd00af6bcd74946e3cc6223ea6b48dffa18ce3719be91a5fecf5a` · check ok.
Контракт [0400](../../../../0400-editor-worker.md)/[0401](../../../../0401-editor-verification.md). Предыдущая [grok-0401-implementation-02.md](./grok-0401-implementation-02.md).

E01 · `test/integration/analysis-ready.test.mjs:315` и `pages/configure/page.js` `applyHeavyResult`
Критерий: конфликт результата 0400 и I04 (панель `/` показывает опубликованный граф примера до play) с утверждённым I06 «без черновика панель пуста» (`networkCount === 0`).
Факт: `deferBareRootPanelPaint` снят, `paintSignalTable` идёт сразу; I06 падает `actual: 1, expected: 0` в [iter17b-portion-B-ids.log](../contract/iter17b-portion-B-ids.log). Утверждение про чужой ключ (строка 310) не падает. `CONFIGURATION_EXAMPLE` содержит `red_1`, поэтому пустая панель и видимая сеть примера несовместимы. Тесты не менялись.
Эскалация старшему архитектору: оставить пустую панель на `/` без черновика и отменить I04, либо снять `networkCount === 0` и вернуть задание на TESTS с прежними счётчиками, сохранив проверку чужого ключа. До решения исполнитель не прячет панель и не меняет тесты.
Подтверждение: решение архитектора в контракте; затем либо GREEN I06 на прежнем утверждении, либо новый TESTS PASS без требования пустой панели.
