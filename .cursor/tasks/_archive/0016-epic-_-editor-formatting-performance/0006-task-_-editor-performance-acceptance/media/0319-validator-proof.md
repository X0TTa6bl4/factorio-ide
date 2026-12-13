# Fix-up 0319 — проверка валидатора

HEAD отчёта: `fd4fe53cb013bf0319bbb8d5e8cdfc2660779b20` (рабочая копия с локальными правками 0319, без коммита).

Проверяемый код приёмки: `ff2425d2c4b28c6c5821f09b8296d2c5ff384084`. Исторический комплект 0314: `d90b210e0afa0324bf73fd4ad4e176db8eb7efa5`.

## Unit (Docker, exit 0)

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 --test-reporter=spec \
  test/unit/editor/acceptance-bundle-verify.test.mjs
```

Результат: **24/24 pass**, exit **0**.

## CLI

```sh
# Зелёный исторический manifest (без captureId — recordFile не требуется)
node test/browser/performance/editor-timing/verify-acceptance-bundle.mjs \
  .cursor/tasks/0016-epic-_-editor-formatting-performance/0006-task-_-editor-performance-acceptance/media/0314-acceptance-manifest.json
# → acceptance-bundle: ok (d90b210…), exit 0

# Тот же manifest, expectedSha = ff2425d… (несовпадение JSON стенда)
# → … SHA d90b210… не совпадает с ожидаемым ff2425d…, exit 1
```

Синтетический комплект из `writeBundle` в unit-тестах: `verifyAcceptanceBundle` → ok, exit **0** (через тот же модуль).

## Регрессии из таблицы задачи

| Вход (один изменённый фактор) | Проверка | Код | Сообщение / признак |
|---|---|---:|---|
| В `commands.profile` — полный зелёный unit-лог | unit «подмена unit-лога в профиль» | 1 (assert) | профиль / tests= |
| Профиль: `tests 0`, `pass 0` | unit «пустой профиль» | 1 | не выполняла тесты |
| test:full: семь базовых падений, exit **137** | unit «код 137» | 1 | прерванный прогон (код 137) |
| test:full: exit **143** | unit «статус 143» | 1 | прерванный прогон (код 143) |
| crude-oil: стек `:2405:` вместо `:2401:` | unit «другая фаза crude-oil» | 1 | неизвестное или неверное падение |
| crude-oil: сдвиг строки `:2410:` (та же фаза tick 1) | unit «другим номером строки той же фазы» | 0 | ok (альтернатива в `stackMarkerSets`) |
| `recordFile` профиля: чужой `appSha` | unit «запись capture с чужим appSha» | 1 | appSha записи не совпадает |
| `recordFile` профиля: `role: test` | unit «перенос записи capture между командами» | 1 | роль в записи |

Дополнительно: роли логов (`acceptance-command-roles.mjs`), связка `captureId` + `recordFile`, база из семи падений с `stackMarkerSets` для `configure-page` и `editor-revision` — прежние регрессии 0315 остаются зелёными.

Итоговый комплект с полным захватом команд (`captureId`, все `recordFile`) — в **0321**.