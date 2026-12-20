# 0300 — TESTS: браузерный эффект (NAV-04)

**Этап:** TESTS (остановка до ревью Grok `grok-0300-tests-01.md`).  
**Предшественник:** [0200 IMPLEMENTATION PASS](./grok-0200-implementation-01.md).

## Покрытие ID

См. [tests-id-map-0300.md](./tests-id-map-0300.md).

## Публичный контракт (зафиксирован тестами)

- `src/modules/navigation/infrastructure/browser-open-port.mjs` — `createBrowserNavigationOpenPort(host)`:
  - `openPort(plan)` — откладывает эффект через `scheduleAnimationFrame`, если `plan.sectionId` ≠ активный раздел;
  - `restoreEditorFocus(plan)` — повторное восстановление без лишнего переключения (ожидание IMPLEMENTATION).
- Связка с `runNavigationIntent` и журнал `showProjectSection` / `views.show` / выделение на симуляторе хоста.

Фикстуры:

- `test/fixtures/navigation/browser-host.mjs` — управляемый rAF и снимок UI;
- `test/fixtures/navigation/browser-oracle.mjs` — эталон плана и сравнение снимков.

## Реестр 0002

`dev/runner-test-registry.mjs` — область `network-panel` и профиль `browser` для `test/integration/navigation-browser.test.mjs`.

## CLI

```sh
./dev/f-logic test:select --file test/integration/navigation-browser.test.mjs \
  --file test/module/navigation.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/browser/section-navigation.test.mjs --list
```

Список: **5 файлов**, без дублей.

## RED (ожидаемая причина)

```sh
./dev/f-logic test:select --file test/integration/navigation-browser.test.mjs \
  --file test/module/navigation.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/browser/section-navigation.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **29 pass / 2 fail** (31 тест в выборке) |
| NAV-04.01 | отложенный эффект A применяется к сессии B (`selectionStart`/`scrollTop` меняются) |
| NAV-04.02 | `showSectionCalls` **3** вместо **1** после двойного `restoreEditorFocus` |
| Контроль | **pass** — переход в том же разделе выделяет green `A1` |
| Регрессия 0100–0200 | module/contract NAV + workspace pass |
| Регрессия | `section-navigation` 7/7 pass |
| Журнал | [navigation-browser-red.log](./navigation-browser-red.log) |

## Манифест (preview)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0005-task-_-network-navigation/0300-browser-effect.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/integration/navigation-browser.test.mjs \
  --include test/fixtures/navigation \
  --include src/modules/navigation/infrastructure/browser-open-port.mjs \
  --include src/modules/navigation/application/index.mjs \
  --include dev/runner-test-registry.mjs
```

`sha256` preview: `5429497f4a19f01b4ead5b613584327ee504ae8db4cfb6e6aec1da2bd1fc3c60` (12 файлов). Сохранение JSON после `grok-0300-tests-01.md` PASS.

## Пути для манифеста

- `test/integration/navigation-browser.test.mjs`
- `test/fixtures/navigation/browser-host.mjs`
- `test/fixtures/navigation/browser-oracle.mjs`
- `test/fixtures/navigation/expected.mjs`
- `test/fixtures/navigation/harness.mjs`
- `test/fixtures/navigation/ranges-oracle.mjs`
- `test/fixtures/navigation/scenarios.mjs`
- `src/modules/navigation/infrastructure/browser-open-port.mjs`
- `src/modules/navigation/application/index.mjs`
- `dev/runner-test-registry.mjs`

IMPLEMENTATION: защита сессии перед отложенным эффектом, идемпотентный `restoreEditorFocus`, wiring к `showProjectSection` / `views.show` на странице configure.