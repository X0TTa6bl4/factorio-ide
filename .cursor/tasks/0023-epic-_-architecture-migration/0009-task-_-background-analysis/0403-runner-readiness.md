---
type: fix-up
status: done
priority: high
created: 2026-12-22
updated: 2026-12-22
parent: ./0000-background-analysis.md
predecessor: ./0402-runner-evidence.md
---

# 0403. Готовность RUN-04 без старого планировщика

[Контракт](./0000-background-analysis.md) · [Предшественник](./0402-runner-evidence.md)

Самостоятельная приёмка после 0402, до 0500. В dev/runner-browser-env.mjs ожидание current старого planner вместе с доступным #step блокирует снятие прежнего пути. Источник условий — [готовность 0400](./0400-editor-worker.md). Реальное приложение оставь неизменным.

## TESTS и критерии

В test/integration/runner-browser.test.mjs сохрани RUN-04.01 и RUN-04.02, их изоляцию и очистку ресурсов.

- [x] `RUN-F5 — рабочая готовность без planner`. Открой штатный URL с настоящим Worker и debounce 1000 после fast в другом контексте. Докажи готовность моста для ожидаемой ревизии, факт принятия ответа, отсутствие pendingTopology, чужого ключа и утечки fast. Доступ к legacy planner из ожидания запрещён, поставь контроль чтения на границе помощника. В fast не требуй Worker. → **GREEN** iter 7, [iter7-evidence.md](./media/0403/tests/iter7-evidence.md), [журнал](./media/0403/tests/iter7-runner-browser-analysis-ready.log). Успех `waitRunnerBridgeReady` по мосту; `stepDisabled: false` на валидном черновике — штатный продукт; T05b отдельно через `#play` + `playback`.
- [x] `RUN-F6 — прежняя панель не подтверждает готовность`. Доступная кнопка и старая непустая панель при pending, чужой ревизии или отсутствующем после инициализации мосте по отдельности не дают успеха. Затем свежий ответ даёт готовность. Прерывание и повтор на новом порту оставляют чистый контекст. → **GREEN** iter 7, тот же журнал.

## IMPLEMENTATION

Замени условие в dev/runner-browser-env.mjs через действующий публичный контракт. Не добавляй фальшивый planner, опрос 240 с или принудительную готовность. Бюджеты ожиданий из [0401](./0401-editor-verification.md#1-окружение). В манифесте закрепи тесты и независимые входы, реализацию исправляемого ожидания исключи. Два последовательных открытия в независимых контекстах, лог профилей и завершения обязательны.

## Допуск к реализации

- [x] Для RUN-F5–F6, RUN-04.01/04.02 и регрессии предъявлены тест, утверждение, исход и контроль. Манифест review 8; `test_manifest.py check` — ok. `dev/runner-browser-env.mjs` вне манифеста TESTS.
- [x] TESTS PASS — [grok-0403-tests-08.md](./media/0403/tests/reviews/grok-0403-tests-08.md), SHA256=`f741a6417f9602468bc21e0191fbe689468908be863078b90c536fbee551efb9`.

## Обязательный GREEN

Все случаи перечисленных файлов, включая прежние проверки. Имена новых случаев указаны выше после ID вместе с самим ID. Сверь фактическое исполнение по [протоколу эпика](../0000-architecture-migration.md#доказательство-запуска).

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/runner-browser.test.mjs \
  --file test/integration/analysis-ready.test.mjs
```

- [x] Приложены версия, фактический исход по каждому ID, контроль отказа и ссылка на журнал. [evidence](./media/0403/implementation/evidence.md) · [id-results TESTS](./media/0403/tests/id-results.json) · [id-results IMPLEMENTATION](./media/0403/implementation/id-results.json) · [green.log](./media/0403/implementation/green.log)
- [x] RUN-04.01, RUN-04.02, RUN-F5, RUN-F6 и регрессия analysis-ready 7/7 — **GREEN** (runner-browser 4/4, код 0). `waitForConfigureReady` по мосту без planner и `#step`, бюджет 30 с.
- [x] IMPLEMENTATION PASS — [grok-0403-implementation-01.md](./media/0403/implementation/reviews/grok-0403-implementation-01.md), manifest review 8, check ok, SHA256=`f741a6417f9602468bc21e0191fbe689468908be863078b90c536fbee551efb9`. Изменён только `dev/runner-browser-env.mjs`; `src/` и `pages/` не трогались.

## Результаты

- TESTS iter 7 (закрыт F5-STEP по критерию 0400) — [iter7-evidence.md](./media/0403/tests/iter7-evidence.md), [id-results.json](./media/0403/tests/id-results.json), [iter7-runner-browser-analysis-ready.log](./media/0403/tests/iter7-runner-browser-analysis-ready.log). Манифест [manifest.json](./media/0403/tests/manifest.json), review 8, count=20.
- IMPLEMENTATION iter 1 — предикат `pageRunnerBridgeReady(false)`; обязательный GREEN 11/11 в двух файлах.
- Приёмка 0403 подтверждена управляющим после двух PASS. TESTS: [grok-0403-tests-08.md](./media/0403/tests/reviews/grok-0403-tests-08.md), SHA256=`f741a6417f9602468bc21e0191fbe689468908be863078b90c536fbee551efb9`. IMPLEMENTATION: [grok-0403-implementation-01.md](./media/0403/implementation/reviews/grok-0403-implementation-01.md). Корень 0009 остаётся в работе; следующий шаг — [0500](./0500-tests.md).