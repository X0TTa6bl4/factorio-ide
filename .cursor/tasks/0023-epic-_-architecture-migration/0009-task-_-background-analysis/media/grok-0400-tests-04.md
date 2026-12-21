# Grok: TESTS 04 — 0023/0009/0400
- **Задание:** `0400-editor-worker.md` · **Этап:** tests · **Индекс:** 04 · **Вердикт:** CHANGES_REQUIRED · **Объём:** повтор после tests-03, расширено до полного (правки CUT/BG/стенд/потребители)
- **Предыдущая сводка:** [grok-0400-tests-03.md](./grok-0400-tests-03.md) · preview review 2 sha256=`effd4e285f6bdac714809e76f78cff8cdf8acecb2191021a0c051dbaa6ee82c7` (15 путей; `save` не подтверждается)
- **Доказательства:** [0400-tests-evidence-rev04.md](./0400-tests-evidence-rev04.md) · [analysis-ready-worker-0400-tests-rev04.log](./analysis-ready-worker-0400-tests-rev04.log) (9/11) · [topology-debounce-timing-rev04-run.log](./topology-debounce-timing-rev04-run.log) · [background-project-analysis-0400-tests-rev04.log](./background-project-analysis-0400-tests-rev04.log)
- **RED стенда** `topology-metrics-idle-timeout` на TESTS допустим: журнал rev.04 есть, idle отвергает невалидный повтор. Остальные RED ниже не все являются продуктовым пробелом.

## Блокеры

1. **0400-T03** · `CUT-02.01` · `probeCaretSuggestRevision` / `assertSurfacesAligned` · критерий CUT-02.01  
   Текущий RED `диагностика sourceRevision ≠ accepted` сравнивает независимое `sectionSourceKey` с хвостом токена моста. После правки порта лог показывает `acceptedSourceRevision` вида `editorProjectToken` (`2\0s1\0…`), то есть light-токен. Это ловит принятие light после смены порта. Дальше тест сам дописывает `Arith` в `#document`, если хвост не содержит `Arith` (схема CUT-02.01 — `Constant` без `Arith`). Затем требует `hints.editorRevisionAtMenu === diagnostics.editorRevision`, где diagnostics сняты **до** правки. Индекс проверяется только как непустой `paint.builds`; `menuRevision` подсказки не сверяется с принятой ревизией анализа.  
   **Сначала:** открывать подсказку без изменения схемы; читать принятую ревизию анализа у диагностики, подсказок, индекса и панели; не мутировать документ внутри проверки единства.  
   **Проверка:** CUT-02.01 не меняет текст порта/`Arith`; расхождение ревизии индекса или подсказки с панелью валит тест; GREEN достижим без побочной правки `Arith`.

2. **0400-T04** · `BG-READY.01` · `waitFreshWorkerInspectPublication` · критерий BG-READY.01  
   RED `force-mark без inspect-project` корректен: хук поднимает `accepted` без нового inspect. Следующий шаг теста требует `inspect-project` и `result` после stale. Правка в сценарии — пробел, граф обычно не меняется, heavy/`inspect-project` может не быть. После снятия force-mark ожидание свежей публикации может не завершиться даже при верной light-ревизии той же сессии.  
   **Сначала:** после stale ждать свежую принятую ревизию той же сессии по журналу моста; `inspect-project` требовать только если правка меняет граф, либо править порт, а не пробел.  
   **Проверка:** без force-mark BG-READY.01 доходит до новой ревизии после пробела или явной смены порта; force без новой публикации по-прежнему валит тест.

3. **0400-T06** · `BG-READY.I06 — журнал контроль pending` · чувствительность I06  
   Фаза `control-synthetic` записывает константы `oldHarnessWouldSayPending: true` и `newHarnessSaysPending: false` и утверждает их же. Старый и новый probe на этом входе не вызываются. Ветка live-divergence срабатывает только если planner и metrics уже разошлись; на текущей странице `pendingTopology()` всё ещё включает `planner.pendingRevision()`. Контроль draftKey на `/` остаётся наблюдаемым.  
   **Сначала:** прогнать legacy-only условие и текущий `usesPlannerPending` на одном синтетическом или живом расхождении; не менять продукт ради RED.  
   **Проверка:** журнал показывает разный исход двух probe на одном входе, а не заранее записанные флаги.

4. **0400-T05a** · `test/browser/background-project-analysis.test.mjs` · обязательный select / BG-READY  
   Импорт исправлен, BG-01 прошёл. Файл оборван SIGKILL (~17 с): BG-02–05 не исполнены. Лог не показывает причину остановки. Обязательный перечень 0400 включает этот файл целиком.  
   **Сначала:** повторить `./dev/f-logic test:select --file test/browser/background-project-analysis.test.mjs` до завершения файла; при обрыве зафиксировать сигнал, контейнер и последний кейс.  
   **Проверка:** в логе есть исход BG-01–BG-05, не только BG-01 и `test failed`.
