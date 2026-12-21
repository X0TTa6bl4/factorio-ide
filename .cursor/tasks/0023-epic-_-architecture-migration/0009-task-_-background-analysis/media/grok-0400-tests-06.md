# Grok: TESTS 06 — 0023/0009/0400
- **Задание:** `0400-editor-worker.md` · **Этап:** tests · **Индекс:** 06 · **Вердикт:** CHANGES_REQUIRED · **Объём:** повтор после tests-05
- **Предыдущая сводка:** [grok-0400-tests-05.md](./grok-0400-tests-05.md) · preview review 2 sha256=`a17d8ce8937c98cbd217f8d183fd6095f45d3df3db0e2365e69eb1e8b8eb8aa6` (15 путей; `save` не подтверждается)
- **Доказательства:** [0400-tests-evidence-rev06.md](./0400-tests-evidence-rev06.md) · [analysis-ready-worker-0400-tests-rev06.log](./analysis-ready-worker-0400-tests-rev06.log) (9/11) · [background-project-analysis-0400-tests-rev06.log](./background-project-analysis-0400-tests-rev06.log) (BG-01–05 PASS) · [topology-debounce-timing-rev06-run.log](./topology-debounce-timing-rev06-run.log)
- SIGKILL файла BG снят, исход BG-01–05 есть. RED стенда и BG-READY.01 на продукте допустимы. К TESTS PASS review 2 набор не готов.

## Блокеры

1. **0400-T03** · `CUT-02.01` · `assertSurfacesAligned` / `probeCaretSuggestRevision` · критерий CUT-02.01  
   Текущий RED сравнивает пересчитанный тестом `sectionSourceKey` с хвостом accepted. Это не поле поверхности диагностики: DOM диагностики по-прежнему `editor.revision`. Лог: accepted source = `editorProjectToken` (`2\0s1\0…`). Подсказка: `menu.dataset.revision` у `[data-suggest='caret']` продукт не пишет (`caret-complete.js` ставит только `suggest`/`closeReason`). Assert требует непустой `menuRevision` и равенство `editor.revision`. После выравнивания source тест упрётся в пустой `menuRevision` либо в editor-ревизию, не в ревизию анализа. Индекс — непустой `paint.builds`.  
   **Сначала:** читать наблюдаемую ревизию анализа на диагностике, подсказках, индексе и панели; не требовать атрибут, которого нет в DOM; не подменять поверхность пересчётом ключа.  
   **Проверка:** CUT-02.01 GREEN достижим без нового `dataset.revision` на меню; расхождение ревизии анализа на любой из четырёх поверхностей валит тест.

2. **0400-T05b** · `test/browser/background-project-analysis.test.mjs` `waitTopologyIdle` / BG-04 · BG-READY  
   Чтобы убрать SIGKILL, idle снова принимает `!planner.pendingRevision()` при непустых блоках, даже если `pendingTopology` true или мост не готов. BG-04 после сломанного порта ждёт только `!pendingRevision`. BG-READY: `pendingRevision`/`recalcCount` не условие готовности; реестр требует заменить чтения planner у BG. GREEN BG-01–05 за ~12 с не доказывает ожидание публикации контроллера.  
   **Сначала:** idle и BG-04 ждать metrics/мост/`isReady` без fallback на `pendingRevision`; SIGKILL чинить способом ожидания, не откатом условия.  
   **Проверка:** при `pendingTopology === true` и пустом `pendingRevision` BG-02/04 не считают топологию idle; файл BG-01–05 завершается без SIGKILL.
