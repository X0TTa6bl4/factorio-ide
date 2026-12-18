# Проверка 0008 (раунд Grok)

## Прогоны (2026-12-18, Grok r5)

- `global-sections-acceptance.test.mjs` — **2/2** (сквозной сценарий для `/` и `/factorio-ide/`).
- `./dev/f-logic test:full` — **1077 pass, 21 fail** / 1098.

## Правки Grok r5

- `pages/configure/page.js`: `engineHref` через `import.meta.url` (как в `circuit/page.js`), а не `/src/index.js` от корня origin — под префиксом `/factorio-ide/` сценарий и worker снова делят один `EventCombinator`; `launchProject` после `DISPATCH_FEED` меняет `#tick-value`.

## Прогоны (2026-12-18, Grok r4)

- Целевые browser-файлы в Docker: `global-sections-acceptance` 1/2 (сквозной — таймаут шага после `DISPATCH_FEED`), `trial-acceptance` 4/4, `starter-clock` 1/1, `workbench-ui-acceptance` 1/1.
- `./dev/f-logic test` — **816/816**; `test:full` — **1060 pass, 38 fail** / 1098.

## Правки Grok r4

- Тесты: `div.fl-network-block` для локальной `green_1`; `channel()` внутри полосы; `sourcesRowLocator` в `starter-clock`; padding/nowrap `.fl-live-signals__value`; подписи подключений по `blockLabel` (C1, D2, …).
- `topbar-menu.js`: восстановлены «Сохранить»/«Загрузить» и `[data-draft-file]`.
- Стили: `#signal-panel .fl-live-signals__value` — `padding: 4px 8px`, `white-space: nowrap`.

## Прогоны (2026-12-18, Grok r3)

- `./dev/f-logic test` — **816/816** pass.
- `./dev/f-logic test:full` — **1050 pass, 48 fail** / 1098 тестов.
- `signal-contributors.test.mjs` — **7/7** pass в Docker.

## Правки Grok r3

- `syncSignalNode`: `aria-controls` берётся с `[data-signal-disclosure]`, при пересборке `.fl-live-signals__sources` сохраняется `id` панели вкладов.
- Клавиатура toggle сигнала: Enter/Space вызывают тот же `flip`, без двойного переключения с `<summary>`.
- Тесты: селектор строк вкладов (`:scope > div` / вложенный `dl`); `openEditor` ждёт «Код проверен» в `#document-state` или `[data-event-edit-status]`.
- (из r3 launch) `engineHref` в мемо `inspectSections` / `config-analysis-*` — тик и прогон для основного draft.

## Прогоны (2026-12-18, r2)

- `./dev/f-logic test:full` — **1057 pass, 41 fail** / 1098 тестов.
- Браузер (цель r2): `editor-panels.test.mjs`, `global-section-ui.test.mjs` — **10/10** pass в Docker.
- `signal-contributors.test.mjs` — **1/7** pass (таймауты `reach`/`advance`, шаг симуляции).

## Правки Grok r2

- Тесты: `.fl-live-signals__value`, `data-quiet` → «——», padding summary `4px 6px` / empty `4px 6px 4px 22px`, `text-align: end`; селекторы `fl-network-block__links` вместо голого `details[data-network]`.
- `syncNetworkGroupBody` синхронизирует столбец сигналов и `data-quiet`; `ensureSignalsColumn` обновляет quiet при существующем empty.
- `scheduleTopologyHeavy`: после тяжёлой топологии вызывается `renderLines()` (подсветка `.net-global`).
- Браузерные хелперы: `__configAnalysisNoWorker`, `__topologyDebounceMs = 0`, ожидание `[data-quiet]` / топологии.

## Правки Grok r1

1. `handleSignalToggle` / `visibleDisclosure` — без автораскрытия `links`; фокус при закрытых подключениях.
2. Счётчик подключений справа (`small` последний в `summary`), `fl-wire-dot`, один chevron у сигнала (`::before` скрыт в `#signal-panel`).
3. Глобальное имя сети — `var(--fl-blue)`; точки green/red; `data-empty` на `.fl-network-block__empty`; селектор в configure-page.
4. Браузер: тест «подключения green_1 и signal-A…» в `signal-contributors.test.mjs`; `showSignals` не открывает `fl-network-panel__disclosure`.

## Статус

Задача **не** в `done` (ждёт повторный вердикт Grok).