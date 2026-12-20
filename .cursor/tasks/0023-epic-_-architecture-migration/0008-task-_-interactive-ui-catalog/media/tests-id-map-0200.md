# 0200 — карта ID (CAT-02, CAT-03)

| ID | Файл | Имя теста | Что ловит |
|---|---|---|---|
| CAT-02.01 | `test/integration/network-catalog.test.mjs` | `CAT-02.01 — при 390 и 1440 px…` | `applyOneValuePatch` / `applyFullRefresh`; `readUiProbe`, якоря узлов, scroll, фокус вклада; тот же `instanceId` |
| CAT-02.02 | тот же | `CAT-02.02 — удалить вклад…` | `deleteActiveContribution` → фокус у сигнала; кнопка `add-remove` без перехвата `[data-network-catalog-external-focus]`; порядок `green_1`/`red_1` |
| CAT-03.01 | тот же | `CAT-03.01 — две привязки Enter и клик…` | Фикстура `dual-bindings`; payload без подписи; DOM-строки `expectedDualBindingJournalLinesWithLabel`; HTML как текст |
| CAT-03.02 | тот же | `CAT-03.02 — очистка журнала…` | `clear-journal` без смены панели; одно `readLayoutJournal` при сворачивании global; `reset` → overview + `FIXTURE_SESSION_NEXT` v1; одна navigate после reset |
| (регрессия) | тот же | CAT-01.01, CAT-01.02, реестр | Без изменений ожиданий 0100 |