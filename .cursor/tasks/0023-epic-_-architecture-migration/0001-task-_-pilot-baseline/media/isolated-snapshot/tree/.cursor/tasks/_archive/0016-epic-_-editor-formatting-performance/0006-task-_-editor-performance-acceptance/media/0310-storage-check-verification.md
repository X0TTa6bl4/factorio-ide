# 0310 · проверка событий при недоступном хранилище

## Итоговый SHA

`0093c5f237b890a09a0a74cc8884e9c9adc9dfa3`

## Что сделано

1. **`storage-access.test.mjs`** — сценарий «Проверить» + «Шаг» на `/pages/event/` при **открытой** вкладке основного редактора с уже запущенным Worker (до закрытия root).
2. **`event-page.test.mjs`** — задержка загрузки `event-worker.js` через `route`: до готовности `#step` отключена; после отказа Worker (abort) видна диагностика, busy снят, повторная проверка и шаг работают.

## Сравнение с выводом 0308

Вывод «доказанная гонка второй вкладки» **не подтверждён** как единственная причина: на `b303396` и `0093c5f` сценарий с открытым редактором проходит детерминированно. Исторический таймаут в полном прогоне на `7b76977` остаётся **неповторившимся** под нагрузкой (1 из N), а не установленным дефектом продукта.

## Команды

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 test/browser/storage-access.test.mjs

docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 test/browser/event-page.test.mjs
```

На `0093c5f`: `storage-access` **4/4**, `event-page` **19/19** (изолированно).

## `test:full`

На `0093c5f` файл `storage-access.test.mjs` — **pass** в полном наборе (см. лог `test-full-0093c5f….log`).