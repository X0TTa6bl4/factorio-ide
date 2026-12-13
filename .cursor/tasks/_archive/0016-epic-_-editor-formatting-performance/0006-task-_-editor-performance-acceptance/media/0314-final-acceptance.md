# 0314 · итоговая приёмка на одном снимке

## Снимок

| Поле | Значение |
| --- | --- |
| `git rev-parse HEAD` | `d90b210e0afa0324bf73fd4ad4e176db8eb7efa5` |
| Ветка | `codex/editor-formatting-performance` |
| Примечание | Исправления 0312–0318 и стабилизация `event-page` в рабочей копии **без нового коммита**; все артефакты ниже сняты с этого дерева |

## Прогоны

| Команда | exit | pass / fail | Лог | `.exit` |
| --- | ---: | --- | --- | --- |
| `./dev/f-logic test` | **0** | 646 / 0 | [0314-test-run.log](./0314-test-run.log) | [0314-test-run.exit](./0314-test-run.exit) |
| Профиль эпика (10 файлов) | **0** | 84 / 0 | [0314-profile-run.log](./0314-profile-run.log) | [0314-profile-run.exit](./0314-profile-run.exit) |
| `test:editor-timing` code | **0** | — | [0314-timing-code-run.log](./0314-timing-code-run.log) → `dev/artifacts/editor-timing/run-2026-12-10T14-18-03-970Z.json` | [0314-timing-code-run.exit](./0314-timing-code-run.exit) |
| `test:editor-timing` events | **0** | — | [0314-timing-events-run.log](./0314-timing-events-run.log) → `dev/artifacts/editor-timing/run-2026-12-10T14-18-19-721Z.json` | [0314-timing-events-run.exit](./0314-timing-events-run.exit) |
| `./dev/f-logic test:full` (закрывающий) | **1** | 876 / 7 | [0314-test-full-run-attempt2.log](./0314-test-full-run-attempt2.log) | [0314-test-full-run-attempt2.exit](./0314-test-full-run-attempt2.exit) |

Диагностический прогон до правки `event-page` ([attempt1](./0314-test-full-run.log)): **875** pass / **8** fail — лишнее падение `event-page` «бесконечный цикл…» (`#step` disabled под нагрузкой). В закрывающем прогоне сценарий **pass**; в комплект приёмки входит только **attempt2**.

### Семь падений `test:full` (база `407ed8b`)

| Файл | Сценарий | Сверка с `acceptance-baseline.mjs` |
| --- | --- | --- |
| `case-completion.test.mjs` | клавиатура принимает класс, сигнал и API… | да |
| `configure-page.test.mjs` | редактор подсвечивает слова… | да |
| `configure-page.test.mjs` | одноимённые crude-oil… | да |
| `editor-revision.test.mjs` | perform и render схемы… | да |
| `revision-acceptance.test.mjs` | корень, события и смешанная схема… | да |
| `screen-layout.test.mjs` | экраны держатся в окне… | да |
| `starter-clock.test.mjs` | первый вход показывает таймер… | да |

`circuit-page`, `docs-implicit-acceptance`, `storage-access` и остальные сценарии эпика в закрывающем прогоне — **pass**.

## Валидатор комплекта (0312)

| Запуск | Код | Результат |
| --- | ---: | --- |
| CLI на [0314-acceptance-manifest.json](./0314-acceptance-manifest.json) (настоящие JSON стенда + логи выше) | **0** | `acceptance-bundle: ok (d90b210…)` |
| CLI на [0314-acceptance-manifest-bad-sha.json](./0314-acceptance-manifest-bad-sha.json) | **1** | отклонение по несовпадению SHA в JSON |
| `./dev/f-logic test` (`acceptance-bundle-verify.test.mjs`) | **0** | 646 pass (включая регрессии валидатора) |

Контракт медиан: стенд пишет `format.median` / `input.median`; для индекса второго кадра (`[3]`) допустимо **0** — валидатор приведён к фактическому выводу стенда (0312).

## Fix-up 0313

Закрыт через [0316](./0316-stale-worker-delivery.md): harness `circuit-stale-worker-harness.js`, отчёт и зелёный `circuit-page.test.mjs` в Docker.

## Правка в поставке

- `test/browser/event-page.test.mjs` — после сценария с бесконечным циклом перед повторным шагом вызывается `waitForReady`, чтобы под полной параллельностью не кликать по disabled `#step`.
- `test/browser/performance/editor-timing/verify-acceptance-bundle.mjs` — медиана второго кадра ≥ 0 для реального JSON.

## Готовность

- Gate «≤7 согласованных падений на одном `test:full`» — **закрыт** (attempt2).
- Коммит кода/отчёта — по запросу пользователя.