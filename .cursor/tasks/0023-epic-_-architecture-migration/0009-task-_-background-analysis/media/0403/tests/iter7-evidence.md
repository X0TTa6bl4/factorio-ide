# 0403 TESTS iter 7

Этап TESTS. `dev/` и `manifest.json` не менялись.

## Контракт F5-STEP (решение 0400 / iter 7)

- **RUN-F5:** успех `waitRunnerBridgeReady` — мост, `pendingTopology` снят, ревизия `red_1`, пустой журнал planner. **Не** требует `stepDisabled: true` на валидном черновике в паузе (`stepDisabled: false` — штатный продукт).
- **T05b / `liveStepDisabledReady`:** отдельная вкладка, клик `#play` при доступной кнопке, ожидание `pageRunnerBridgeReadyWhenStepDisabled` (мост готов + нативно выключенная `#step` через `playback` / `stepSettling`). Без pin/`defineProperty`.
- **`enabledStepRefused`:** `attemptRunnerBridgeReady` с `requireEnabledStep: true` на T05b-вкладке (кнопка выключена при готовом мосте) — отказ за 2.5 с.
- **F5-GUARD / F6-REV:** без изменений семантики; зелёные.

## Изменения

- `test/fixtures/runner-browser/readiness.mjs`: `captureLiveStepDisabledReady`, вторая вкладка для T05b.
- `test/integration/runner-browser.test.mjs`: RUN-F5 проверяет включённую `#step` на основном снимке; T05b — выключенную.

## Прогон

Журнал: [iter7-runner-browser-analysis-ready.log](./iter7-runner-browser-analysis-ready.log)

| ID | Итог |
|----|------|
| RUN-04.01 | GREEN |
| RUN-04.02 | GREEN |
| RUN-F5 | GREEN |
| RUN-F6 | GREEN |
| analysis-ready (7) | GREEN |