# 0318 — повторная проверка Worker в той же сессии (event-page)

| Поле | Значение |
| --- | --- |
| Снимок | `d90b210e0afa0324bf73fd4ad4e176db8eb7efa5` (рабочая копия, без нового коммита) |
| Ветка | `codex/editor-formatting-performance` |
| Изменения | `test/browser/event-page.test.mjs` (сценарий внутри «шаг доступен только после завершения проверки») |

## Было

После отказа первой загрузки `event-worker.js` тест снимал перехват и делал `broken.reload()`, из‑за чего повторное «Проверить» шло уже в новом документе и не доказывало восстановление той же сессии.

## Стало

1. Перед `goto` — `addInitScript` с `window.__eventPageSessionToken` (маркер документа).
2. В редакторе — отличимый сценарий `MARK`; первая попытка: `route` с `abort` на первый запрос worker.
3. После `failed`: снять блокировку (`allowWorker = true`), **без reload** второй клик «Проверить».
4. Ожидание только `ready` через `waitForReady` (не `failed` / `paused`).
5. Проверки: тот же `__eventPageSessionToken`, `workerLoads >= 2`, исходник в textarea, пустая диагностика, один клик «Шаг» → tick 1.

## Команда и результат

```bash
docker run --rm --init --user "$(id -u):$(id -g)" --ipc=host \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 --test-reporter=spec \
  test/browser/event-page.test.mjs
```

- Код выхода: **0**
- Итог: **19** pass / **0** fail (≈14 с)
- Полный лог: [0318-event-page-run.log](./0318-event-page-run.log)

## Последовательность статусов (вторая половина теста)

| Попытка | Действие | `#run-status` | Прочее |
| --- | --- | --- | --- |
| 1 | «Проверить», worker abort | `failed` | step disabled, check enabled, diagnostic не пуст |
| 2 | «Проверить», worker разрешён | `ready` | aria-busy false, step enabled, diagnostic очищен |
| — | «Шаг» | `ready` | tick 1 |

`storage-access.test.mjs` в этом заходе не менялся; отдельный прогон не требовался.

## Целевой комплект (0315–0318, без test:full)

| Проверка | Команда | Exit |
| --- | --- | --- |
| 0315 валидатор | `test/unit/editor/acceptance-bundle-verify.test.mjs` | 0 |
| 0316 circuit-page | `test/browser/circuit-page.test.mjs` | 0 |
| 0317 unit | `test/unit/runtime/event-script.test.mjs` | 0 |
| 0317–0318 event-page | `test/browser/event-page.test.mjs` | 0 |
| docs-implicit | `test/browser/docs-implicit-acceptance.test.mjs` | 0 |

`test:full` (0314) намеренно не запускался.