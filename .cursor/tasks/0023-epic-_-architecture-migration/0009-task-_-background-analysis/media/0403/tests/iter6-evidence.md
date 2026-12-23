# 0403 TESTS — итерация 6

Этап TESTS. `dev/` и `manifest.json` не менялись. `pinRunnerStepDisabledInitScript` снят: снимок читает нативный `#step.disabled`.

## Контрпример F5-STEP

После снятия pin `waitRunnerBridgeReady` на валидном черновике завершается с живым `stepDisabled: false`. Проверка `stepDisabled: true` падает.

Хронология живого DOM: [iter6-f5-step-timeline.json](./iter6-f5-step-timeline.json). С 3 мс `#step` уже включена; к 82 мс мост готов, pending снят, кнопка остаётся включённой.

Черновик с `SSignal` держит `#step` выключенной, но `shouldPublishHeavy` не публикует граф: `bridgeReady: false`, `acceptedRevision: null`, ожидание истекает за 30 с.

Состояния, где приложение само выключает `#step` при пустой диагностике (`#play`, `checking`, `playback.mode === "failed"`), ревью отклоняло либо они требуют запуска. Подмена getter/setter снята.

## Прогон

Команда: `./dev/f-logic --timeout 600 test:select --file test/integration/runner-browser.test.mjs --file test/integration/analysis-ready.test.mjs`

Лимит 600 с, факт ~18 с. Журнал: [iter6-runner-browser-analysis-ready.log](./iter6-runner-browser-analysis-ready.log).

| ID | Исход |
|---|---|
| RUN-04.01 | GREEN |
| RUN-04.02 | GREEN |
| RUN-F5 | FAIL: живой снимок `stepDisabled === false` |
| RUN-F6 | GREEN |
| analysis-ready | GREEN 7/7 |

Нужно решение управляющего: принять живой снимок с включённой `#step` (кнопка не входит в успех ожидания) либо изменить критерий F5-STEP. Продукт не менялся.
