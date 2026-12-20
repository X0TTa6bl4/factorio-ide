# Раннер: команды после 0002 (для 0003–0012)

| Команда | Назначение |
|---|---|
| `./dev/f-logic test` | Быстрый набор: unit/module/viewmodel/contract без browser, performance-smoke, isolated |
| `./dev/f-logic test:select --file … [--level …] [--area …] [--changed …] [--list]` | Целевой набор по реестру `dev/runner-test-registry.mjs` + `dev/runner-selection.mjs` |
| `./dev/f-logic test:full` | Полный детерминированный набор + browser + c8 (`dev/artifacts/coverage/`) |
| `./dev/f-logic test <пути>` | Прямой выбор файлов (legacy `test-select.mjs`), без реестра уровней |

Профили браузера: `dev/browser-test-profile.mjs` + `dev/runner-browser-env.mjs` для изолированных прогонов; legacy preload — `test/browser/playwright-test-setup.mjs` → `applyLegacyPlaywrightPreload`.

Охрана после полного прогона: `node dev/check-coverage.mjs`, UI — `docker run … f-logic-ui-check:1.56.1` ([ui/README.md](../../../../ui/README.md)).

Аудит discovery/охраны: `dev/runner-acceptance.mjs` (`auditRunnerDiscovery`, `auditRunnerGuards`).