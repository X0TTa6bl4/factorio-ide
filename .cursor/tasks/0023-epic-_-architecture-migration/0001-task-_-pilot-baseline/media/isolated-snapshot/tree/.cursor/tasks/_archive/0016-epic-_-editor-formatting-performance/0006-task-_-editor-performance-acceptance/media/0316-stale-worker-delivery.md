# 0316 — наблюдаемая доставка позднего ответа Worker (circuit-page)

| Поле | Значение |
| --- | --- |
| Снимок | `d90b210e0afa0324bf73fd4ad4e176db8eb7efa5` (рабочая копия, без нового коммита) |
| Ветка | `codex/editor-formatting-performance` |
| scope | fix-up 0316; prod-хуки в `pages/circuit/page.js` отсутствуют |

## Команда и результат

```bash
docker run --rm --init --user "$(id -u):$(id -g)" --ipc=host \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 --test-reporter=spec \
  test/browser/circuit-page.test.mjs
```

- Код выхода: **0**
- Итог: **6** pass / **0** fail (≈5,4 с)
- Целевой сценарий: `поздний ответ старого Worker не публикует сигнал после сброса кнопкой` — **pass** (≈0,84 с)

Полный лог успешного прогона: [0316-circuit-page-run.log](./0316-circuit-page-run.log) (последний зелёный запуск после правки).

## Что изменилось

1. **Harness** [`test/browser/circuit-stale-worker-harness.js`](../../../../test/browser/circuit-stale-worker-harness.js): подключается через Playwright `addInitScript` до `goto`; перехватывает `prepare` фазы `step`, удерживает копию запроса, доставляет валидный `result` на старый экземпляр Worker через `dispatchEvent`, фиксирует вход в обработчик (`observedResultId`), для следующего шага после сброса — `respondNextStep` без смены пресета `spin`.
2. **Тест** [`test/browser/circuit-page.test.mjs`](../../../../test/browser/circuit-page.test.mjs): убраны `flWorkerStaleTest` и `deliverStaleMainForTest`; синхронизация по `stalePrepare`, числу Worker, `observedResultId`, сравнению `view()` до/после доставки, затем шаг с управляемым ответом нового Worker.

## Журнал последовательности (целевой тест)

| # | Событие | Наблюдаемый признак |
| --- | --- | --- |
| 1 | Пресет `spin`, `step()` | `#toolbar[aria-busy=true]`, в harness есть `stalePrepare.message.id` |
| 2 | Клик `#reset` | `run-status=ready`, `preset-active=spin`, число Worker выросло |
| 3 | `__flCircuitStaleDeliver()` | `observedResultId === messageId` (обработчик result увидел id) |
| 4 | Завершение старого `step()` | `worker-stopped` или `timeout` |
| 5 | Сравнение снимков | tick 0, статус `ready`, `eventState` без `staleHarnessMarker`, зелёная сеть без `signal-B` |
| 6 | `respondNextStep`, клик `#step` | tick 1, `signal-B` на зелёной сети (новый прогон, пресет не меняли) |

`runId` в запросе и после сброса может совпадать (1); различие старого и нового прогона фиксируется по **экземплярам Worker**, не по числу `runId`.

## Отрицательные контроли (временные копии, не в поставке)

### A. Без доставки позднего ответа

Удалены строки вызова `__flCircuitStaleDeliver`, таймаут теста 8 с. Ожидание `observedResultId` не наступает.

- Результат: **падение** (`test timed out after 8000ms`, cancelled 1)
- Вывод: тест чувствителен к пропуску доставки.

### B. Ожидание подмены состояния нового прогона

После доставки проверка `afterStale.tick === 1` вместо `=== afterReset.tick` (фактически 0).

- Результат: **падение** `AssertionError` (actual **0**, expected **1**)
- Вывод: при корректном игнорировании позднего ответа тик нового прогона не сдвигается; контроль ловит ложную публикацию.

## Примечания

- Отдельный сценарий «сброс кнопкой во время незавершённого шага» по-прежнему проверяет реальную отмену зависшего `spin` без harness-доставки.
- 0317 / 0318 (`event-page`) в этом заходе не трогались.