# Fix-up 0323 — связка захвата, фазы таймаутов, обязательный captureId

Проверяемая рабочая копия на ветке `codex/editor-formatting-performance` после правок валидатора.

## До исправления (HEAD `8c57e27`, по таблице задачи)

| Контроль | Факт на ревью | Ожидание 0323 |
|---|---|---|
| Unit-лог под именем профиля, запись профиля без смены SHA | CLI/unit принимали по роли лога или суффиксу пути | отказ по `logSha256` / роли |
| Комплект без `captureId` / `recordFile` | CLI принимал (исторический и «итоговый») | отказ для итогового комплекта |
| Таймаут crude-oil на строке **2410** (колонка сетей) | принимался как альтернатива **2401** | отказ по фазе |
| Сдвиг той же фазы на **2402** внутри `waitForFunction` tick 1 | — | **ok** |

## После исправления

### Unit (Docker, без `dev/artifacts` JSON)

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 --test-reporter=spec \
  test/unit/editor/acceptance-bundle-verify.test.mjs
```

| Прогон | pass/fail | exit |
|---|---|---:|
| полный файл | **27/27** | **0** |

Новые/уточнённые регрессии в unit: отказ без `captureId`, `logSha256` при подмене профиля, отмена в `test:full`, фаза **2410**, сдвиг **2402** той же фазы.

### CLI (Docker)

```sh
# Исторический 0314 (без captureId)
node test/browser/performance/editor-timing/verify-acceptance-bundle.mjs \
  .cursor/tasks/.../media/0314-acceptance-manifest.json
# → acceptance-bundle: ok (d90b210…) [исторический комплект без подтверждения захвата], exit 0

# Подмена unit-лога в profile (0321 bad-substitution)
node test/browser/performance/editor-timing/verify-acceptance-bundle.mjs \
  .cursor/tasks/.../media/0321-acceptance-manifest-bad-substitution.json
# → profile: logFile записи не совпадает с …/0321-test-run.log, exit 1

# Закрывающий комплект 0321 (attempt2, cancelled=1 в логе)
node test/browser/performance/editor-timing/verify-acceptance-bundle.mjs \
  .cursor/tasks/.../media/0321-acceptance-manifest.json
# → commands.testFull: отменённые тесты (cancelled=1) не входят в согласованный набор приёмки, exit 1
```

В записи захвата 0321 добавлены `exitFile`, `logSha256`, `exitSha256` (формат 0323); зелёный CLI для полного комплекта 0321 — после повторного `test:full` без отмены в **0324**.

## Изменённые модули

- `acceptance-timeout-phase.mjs` — сопоставление stack line с телом `waitForFunction` в исходнике.
- `acceptance-baseline.mjs` — фазы crude-oil и editor-revision по маркерам выражения, без `2410` в базе.
- `acceptance-command-roles.mjs` — точные имена лог/`exit`, SHA-256 содержимого записи.
- `verify-acceptance-bundle.mjs` — обязательный `captureId` для итогового комплекта, отказ при `cancelled>0`, исторический режим без захвата.