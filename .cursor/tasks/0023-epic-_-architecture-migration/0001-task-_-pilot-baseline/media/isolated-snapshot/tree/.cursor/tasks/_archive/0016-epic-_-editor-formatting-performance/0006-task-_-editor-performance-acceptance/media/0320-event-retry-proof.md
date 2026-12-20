# Fix-up 0320 — перезагрузка и повторная проверка Worker

## До исправления

`addInitScript` заново выставлял `__eventPageSessionToken` после `reload()`, поэтому проверка «тот же документ» не ловила навигацию.

В копии пользовательского сценария (отказ Worker → `allowWorker = true` → `reload()` → второе «Проверить») фильтр `^шаг доступен только после завершения проверки$` давал **1 pass**, exit **0**, хотя повторная проверка шла в новом документе.

Отрицательный контроль «маркер после reload» с тем же `addInitScript` оставался зелёным и не доказывал смену документа (токен восстанавливался).

## После исправления

Одноразовый `window.__eventPageDocumentMarker` ставится через `page.evaluate` после первого `goto`; после `reload()` маркер пропадает или меняется. Тот же способ (`stampEventPageDocument` / `assertEventPageDocument`) используется в сценарии повторной проверки и в отдельных контролях.

| Сценарий | Ожидание |
| --- | --- |
| `перезагрузка сбрасывает одноразовый маркер документа event-page` | pass |
| `перезагрузка в копии сценария повторной проверки отклоняется сверкой документа` | pass (`assert.rejects` на сверке до второго «Проверить») |
| `шаг доступен только после завершения проверки` (без `reload`, отказ Worker → повтор) | pass |

Приложение не менялось.

## Docker

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec test/browser/event-page.test.mjs
```

- Код выхода: **0**
- Итог: **21** pass / **0** fail
- Полный лог: [0320-event-page-run.log](./0320-event-page-run.log)

Целевой фрагмент фильтра (вторая половина «шаг доступен…» и новый тест reload):

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  --test-name-pattern='перезагрузка|шаг доступен только после завершения проверки' \
  test/browser/event-page.test.mjs
```

- Код выхода: **0**, **3** pass (маркер, отклонение reload в копии сценария, повтор без навигации).