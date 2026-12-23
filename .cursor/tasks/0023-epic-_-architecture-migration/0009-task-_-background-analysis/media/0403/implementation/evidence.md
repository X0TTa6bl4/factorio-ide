# 0403 IMPLEMENTATION — готовность RUN-04 без legacy planner

Контракт: [0403](../../0403-runner-readiness.md) · TESTS PASS [grok-0403-tests-08.md](../tests/reviews/grok-0403-tests-08.md) SHA256=`f741a6417f9602468bc21e0191fbe689468908be863078b90c536fbee551efb9`.

## Изменение продукта

| Файл | Что сделано |
|---|---|
| `dev/runner-browser-env.mjs` | `waitForConfigureReady` ждёт мост (`isReady`, нет `pendingTopology`, принятая ревизия совпадает с `#document`), бюджет 30 с. Убраны `#step`, `document.__topologyPlanner?.current` и тайм-аут 240 с. |

SHA256 `dev/runner-browser-env.mjs`: `1220f1ed5b324c0b741c2b4db9998e7f4f871399691b46af4c2a389d18602e15`.

Предикат совпадает с `pageRunnerBridgeReady(false)` в [readiness.mjs](../../../../../test/fixtures/runner-browser/readiness.mjs). RUN-F5/F6 по-прежнему идут через `waitRunnerBridgeReady`; RUN-04.01 использует исправленный помощник раннера.

## Манифест

- Утверждённые проверки: [../tests/manifest.json](../tests/manifest.json), review 8, `test_manifest.py check` — **ok**, без изменений.
- `dev/runner-browser-env.mjs` **вне** манифеста TESTS; зафиксирован в [manifest.json](./manifest.json) как единственный файл IMPLEMENTATION.

## Обязательный GREEN

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/runner-browser.test.mjs \
  --file test/integration/analysis-ready.test.mjs
```

| ID | Исход | Контроль |
|---|---|---|
| RUN-04.01 | GREEN | fast → production, Worker, debounce 1000, ответ анализа; ожидание без planner |
| RUN-04.02 | GREEN | abort + чистый второй контекст |
| RUN-F5 | GREEN | мост, planner guard, T05b, черновик red_1 |
| RUN-F6 | GREEN | живые отказы + recovery |
| analysis-ready (7) | GREEN | BG-READY.01/02, I06 |

Журнал: [green.log](./green.log). Карта ID: [id-results.json](./id-results.json).

## Ограничения

- Утверждённые тесты не менялись.
- Приложение (`src/`, `pages/`) не трогалось.
- Коммит не создавался.