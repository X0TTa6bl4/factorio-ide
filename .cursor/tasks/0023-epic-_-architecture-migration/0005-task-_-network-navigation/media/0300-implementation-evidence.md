# 0300 — IMPLEMENTATION: браузерный эффект (NAV-04)

**Этап:** IMPLEMENTATION (остановка до `grok-0300-implementation-01.md`).  
**TESTS SHA:** `5429497f4a19f01b4ead5b613584327ee504ae8db4cfb6e6aec1da2bd1fc3c60`

## Реализация

- `src/modules/navigation/infrastructure/browser-open-port.mjs`:
  - `createBrowserNavigationOpenPort` — отложенный rAF при смене раздела; перед эффектом сверка `getSessionId()` с снимком на момент планирования.
  - `restoreEditorFocus` — повторный вызов только обновляет выделение, без повторного `showProjectSection` / `views.show`.
  - `createConfigurePageNavigationHost` + `createConfigureNavigationOpenPort` — адаптер к `showProjectSection`, `views.show`, `revealPlace`.
- `pages/configure/page.js` — `document.flNavigationBrowser` (`openPort`, `restoreEditorFocus`), сессия по `workbenchRevision`.

Frozen тесты/фикстуры манифеста не менялись.

## GREEN (обязательная выборка)

```sh
./dev/f-logic test:select --file test/integration/navigation-browser.test.mjs \
  --file test/module/navigation.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/browser/section-navigation.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **31 pass / 0 fail** |
| NAV-04.01, NAV-04.02, контроль | зелёные |
| Регрессия 0100–0200 + `section-navigation` | pass |
| Журнал | [navigation-browser-green.log](./navigation-browser-green.log) |

## Манифест (check)

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  ".cursor/tasks/0023-epic-_-architecture-migration/0005-task-_-network-navigation/0300-browser-effect.md"
```

```json
{"changed": ["src/modules/navigation/infrastructure/browser-open-port.mjs"], "sha256": "5429497f4a19f01b4ead5b613584327ee504ae8db4cfb6e6aec1da2bd1fc3c60"}
```

`pages/configure/page.js` — wiring вне frozen-манифеста 0300.