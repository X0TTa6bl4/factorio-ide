# 0309 · сброс circuit через кнопку и API

## Итоговый SHA

`0093c5f237b890a09a0a74cc8884e9c9adc9dfa3`

## Новые сценарии

| Сценарий | Файл | Результат |
|---|---|---|
| Таймаут шага, диагностика `timeout` + блок + тик 0, UI жив | `circuit-page.test.mjs` | pass изолированно и в `test:full` на `0093c5f` |
| Сброс **кнопкой** `#reset` при `aria-busy=true`, без `__circuitPage.reset()` | тот же | pass |
| Сброс **API** `__circuitPage.reset()` синхронизирует DOM | тот же | pass |
| Поздний ответ отменённого шага не меняет тик/сигналы | тот же | pass |

## Команда

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 test/browser/circuit-page.test.mjs
```

На `0093c5f`: **5/5** pass.

## Ограничения

- Идентификатор прогона на демостенде circuit может не меняться после сброса; готовность нового Worker проверяется доступностью шага, статусом `ready` и отсутствием сигнала B.
- Под нагрузкой `test:full` статус после таймаута допускает `paused` или `failed` (если `revive` не успел); диагностика и тик 0 обязательны.