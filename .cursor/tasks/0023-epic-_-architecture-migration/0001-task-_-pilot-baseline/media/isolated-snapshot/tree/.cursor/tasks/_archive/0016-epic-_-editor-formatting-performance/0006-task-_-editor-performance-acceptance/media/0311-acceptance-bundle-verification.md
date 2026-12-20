# 0311 · артефакты приёмки на одном SHA

## Итоговый SHA кода и тестов

**`0093c5f237b890a09a0a74cc8884e9c9adc9dfa3`**

## Исправление подписей 0308

JSON `run-2026-12-10T08-31-11-454Z.json` и `run-2026-12-10T08-32-01-681Z.json` — **исторические замеры** с `appSha=fb1c387`, не с `b303396`. В [0308-full-suite-verification.md](./0308-full-suite-verification.md) и [final-verification.md](./final-verification.md) ссылки на эти файлы отнесены к фактическому `appSha` внутри JSON.

## Автовалидация

Модуль: `test/browser/performance/editor-timing/verify-acceptance-bundle.mjs`  
Unit: `test/unit/editor/acceptance-bundle-verify.test.mjs` (входит в `./dev/f-logic test`).

## Прогоны на `0093c5f`

| Команда | exit | Артефакт |
|:---|---:|:---|
| `./dev/f-logic test` | **0** | [test-0093c5f….log](./test-0093c5f237b890a09a0a74cc8884e9c9adc9dfa3.log), [test-0093c5f….exit](./test-0093c5f237b890a09a0a74cc8884e9c9adc9dfa3.exit) — **633** pass |
| Профиль эпика (10 файлов) | **0** | [profile-0093c5f….log](./profile-0093c5f237b890a09a0a74cc8884e9c9adc9dfa3.log) |
| `test:editor-timing` code | **0** | [timing-code log](./timing-code-0093c5f237b890a09a0a74cc8884e9c9adc9dfa3.log) → `dev/artifacts/editor-timing/run-2026-12-10T11-13-33-343Z.json` (`appSha` = `0093c5f…`) |
| `test:editor-timing` events | **0** | [timing-events log](./timing-events-0093c5f237b890a09a0a74cc8884e9c9adc9dfa3.log) → `dev/artifacts/editor-timing/run-2026-12-10T11-13-47-250Z.json` |
| `./dev/f-logic test:full` | **1** | [test-full-0093c5f….log](./test-full-0093c5f237b890a09a0a74cc8884e9c9adc9dfa3.log), [exit](./test-full-0093c5f237b890a09a0a74cc8884e9c9adc9dfa3.exit) — **858** pass / **11** fail |

### Падения `test:full` (файлы)

`case-completion`, `configure-page`, `docs-implicit-acceptance`, `editor-revision`, `event-page`, `global-section-ui`, `editor-timing/smoke`, `revision-acceptance`, `screen-layout`, `starter-clock`.

База round 4 (`407ed8b`): **7** подтверждённых файлов/сценариев. На `0093c5f` **4 лишних** падения относительно базы; критерий «≤7 известных» **не закрыт** на этом прогоне. `circuit-page` и `storage-access` — **pass**.

### Валидатор комплекта

Манифест с базовыми семью падениями на логе с 11 fail **отклоняется** (ожидаемо). Синтетический комплект в unit-тестах: положительный и регрессия смешения SHA — **pass**.

## Готовность к слиянию

- Код 0309–0311 и регрессии: **готово**.
- Строгий gate `test:full` ≤7 на одном SHA: **открыт** до стабильного полного прогона или классификации новых 4 падений.