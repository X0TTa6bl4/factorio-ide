# 0100 — TESTS: ARC-01 (граф импортов)

**Этап:** TESTS (остановка до IMPLEMENTATION и ревью Grok).  
**Предшественник:** [0002](../../0002-task-_-test-contours/0000-test-contours.md) done; команды раннера — [runner-commands-0003-0012.md](../../0002-task-_-test-contours/media/runner-commands-0003-0012.md).

## Покрытие ID

См. [tests-id-map.md](./tests-id-map.md).

## Вход API (зафиксирован тестами, без логики)

- `dev/architecture-import-boundaries.mjs` — заглушки: `loadPilotImportPolicy`, `analyzeImportGraph`, `verifyIsolatedPublicEntries` (бросают до IMPLEMENTATION).
- Контракт ожиданий и путей пилота: `test/fixtures/architecture/expected.mjs`.
- Мини-графы нарушений: `test/fixtures/architecture/samples/**`.

### Политика пилота (ожидание тестов)

| Элемент | Значение |
|---|---|
| Публичные входы | `pages/configure/page.js`, `network-panel.js`, `editor-markup.js`, `project-tree.js`, корневой и configure `index.html` |
| Legacy-ребро | `ui/scripts/docs.js` → `pages/settings-screen.js`; владелец `docs-settings-bridge`; снятие после выноса `parseSettingsHash` без импорта UI из `pages` |
| Вычисляемый dynamic | `pages/configure/page.js` — движок через `new URL` / нестатический import (запись в `computedDynamicImports`) |
| Изолированные входы | `pages/configure/editor-markup.js`, `pages/boundary-notice.js` |

## Реестр 0002 (`network-panel`)

Тест `реестр 0002 — …` требует области `network-panel` для:

- `test/unit/architecture.test.mjs`
- `test/unit/editor/editor-entry.test.mjs` (регрессия шага, файл не менялся)

Реализация на IMPLEMENTATION: расширить `dev/runner-test-registry.mjs` (или согласованный источник областей).

## CLI / состав обязательного прогона шага

```sh
./dev/f-logic test:select --file test/unit/architecture.test.mjs \
  --file test/unit/editor/editor-entry.test.mjs --list
```

На TESTS (2026-12-20): в списке ровно два файла, дублей нет. `editor-entry` — существующие 3 теста; новые ARC — только в `architecture.test.mjs` (4 теста).

## RED (ожидаемая причина)

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 test/unit/architecture.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | `pass 0`, `fail 4` |
| Причины | (1) область `network-panel` пуста в реестре; (2–4) `architecture-import-boundaries не реализован (этап IMPLEMENTATION 0003/0100)` |
| Журнал | [architecture-import-red.log](./architecture-import-red.log) |
| Docker перед запуском | посторонних контейнеров `f-logic-dev` не было; сервер `app` на :80 допустим |

## Манифест (preview)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0003-task-_-workspace-boundaries/0100-import-boundaries.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/unit/architecture.test.mjs \
  --include test/fixtures/architecture \
  --include dev/architecture-import-boundaries.mjs
```

`sha256` preview: `29b44c24e0f38b1fd1ffe4286cf498d25e0bc9de68516bb65df54d6d701ea270` (15 файлов).

Продуктовый код к реализации на IMPLEMENTATION (вне утверждённого манифеста TESTS, кроме замены заглушки тем же путём): разбор реального графа `pages/configure`, политика слоёв пилота, регистрация областей в раннере.

## ARC-01.04 — ручная проверка (протокол для GREEN)

| Шаг | Действие | Ожидание |
|---|---|---|
| 1 | Открыть `/` (корневой редактор, старая панель сетей) | Страница без ошибок в консоли |
| 2 | Ввести допустимый текст схемы (пример из редактора) | Текст отображается |
| 3 | Выполнить один шаг прогона (кнопка шага / play по сценарию страницы) | Номер тика и таблица сигналов обновились без ошибки |
| 4 | Визуально | Новый виджет `ui/widgets/…` ещё не подключён — прежняя панель `network-panel.js` |

Результат GREEN фиксировать в `media/` с датой и скриншотом при необходимости; на этапе TESTS выполнение не требуется.

## Согласованность

- `test/unit/editor/editor-entry.test.mjs` не изменялся; пересечения входов с ARC-01 нет.
- Следующие шаги (WS-01 и далее) в этот манифест не входят.

**Стоп** — передача на ревью Grok → `media/grok-0100-tests-01.md` (создаёт Grok).