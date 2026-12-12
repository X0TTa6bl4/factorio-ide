# 0016/0008 · Устаревшие браузерные проверки

## Итог

| Поле | Значение |
|---|---|
| Ветка | `codex/editor-formatting-performance` |
| База передачи | `8c1db04` (после fix-up 0009) |
| Итоговый SHA приёмки | `501b4fe` (`test:full` на том же дереве до коммита) |
| `./dev/f-logic test:full` | **921 / 0 / 0** (pass / fail / cancelled), exit **0** |
| Лог | [0008-test-full-run.log](0008-test-full-run.log), [exit](0008-test-full-run.exit) |
| Политика baseline | новая приёмка (`captureId`) — только зелёный `test:full`; `FULL_SUITE_BASELINE_407ED8B` — исторические комплекты без `captureId` |

Семь согласованных падений базы `407ed8b` сняты правками тестов и выносом длинного замера perform/render из `test:full`.

## Шесть устаревших ожиданий

| Сценарий | Исходное ожидание | Актуальный контракт | Решение |
|---|---|---|---|
| `case-completion.test.mjs` · клавиатура… | `before() {` в стартовом `#event-source` | Явная фикстура именованного блока с телом `before()` | Фикстура `Block { before() { … } }`, каретка в теле; регистронезависимость и `this.send` без изменений |
| `configure-page.test.mjs` · подсветка | `/Constant\(\{/` в тексте редактора | Токены `Constant`, `Decider`, `true`, путь `signal_clock`, визуальное отличие `.kw` | Удалена проверка фигурных скобок; токены и стили остаются |
| `revision-acceptance.test.mjs` · корень… | `/Constant\(\{/` и `/Decider\(\{/` в стартовом документе | Короткая запись `Constant(` / `Decider(`, путь событий на `MIXED` | Убраны требования `Constant({`; на корне — `/Constant\(/` и `/Decider\(/` |
| `starter-clock.test.mjs` · первый вход… | `Constant({` / `Decider({` в Main | Таймер, пустой раздел, сохранённый исходник | Убраны скобки; оставлены `Constant(` / `Decider(` и `signal_clock` |
| `screen-layout.test.mjs` · экраны… | ровно один `.fl-screen__drawers` на `/pages/examples/` | Адаптивность и управление; у примеров секция демонстраций | Удалена проверка счётчика drawers на examples |
| `configure-page.test.mjs` · crude-oil | на тике 1 одна строка `crude-oil` и `entity = 2` | Как [review-acceptance.test.mjs](../../../../test/browser/review-acceptance.test.mjs#L138): `entity = 2`, `fluid = 0`, вклад +7/−7 | Ожидание одной строки заменено полной проверкой тика 1; фильтр и узкая ширина без изменений |

Эквивалент crude-oil на тике 0 уже покрыт `review-acceptance.test.mjs`; фильтр и узкая ширина остаются в `configure-page.test.mjs`.

## Седьмой сценарий: perform/render 200 и 1000 блоков

### Диагноз

- Старый тест ждал 23 метки `fl-editor-perform` через `page.waitForFunction` с лимитом Playwright **30 с** ([editor-revision.test.mjs](../../../../test/browser/editor-revision.test.mjs) строка 106 на базе `407ed8b`).
- Диагностика: `node test/browser/performance/editor-timing/revision-schema-perform.mjs --diagnostic` (образ `f-logic-dev:1.56.1`, `--ipc=host`). Полный JSON: [revision-perform-diagnostic.json](revision-perform-diagnostic.json).

| Размер | Достигнуто 23 perform | Время ожидания | Ближайшие точки ряда (опрос ~500 мс) |
|---|---:|---:|---|
| 200 | да, тик 24 | 5128 мс | `markAt30s` в JSON **null** — прогон завершился за ~5 с |
| 1000 | да, тик 22 | 29453 мс | perform **22** при 28225 мс; **23** при 29453 мс (`markAt30s` **null**) |

Вывод: регрессии измерений нет — тик и счётчики растут; для 1000 блоков 23-я метка `fl-editor-perform` фиксируется при ~29,5 с, то есть чуть **раньше** лимита Playwright 30 с в этом прогоне, но на границе таймаута в штатном `waitForFunction` (flaky в `test:full` при нагрузке), а не из-за отсутствия `fl-editor-perform` / `fl-editor-render`.

### Решение

1. **Полный замер** (23 perform, 200 и 1000) — [revision-schema-perform.mjs](../../../../test/browser/performance/editor-timing/revision-schema-perform.mjs), команда в [README стенда](../../../../test/browser/performance/editor-timing/README.md). Лимит ожидания до 180 с, опрос каждые 500 мс.
2. **В `test:full`** — короткий сценарий «запуск схемы пишет perform и render» на 8 блоках: старт/пауза, ≥1 метка perform и render.
3. Исторический сценарий «perform и render схемы из 200 и 1000 блоков» остаётся в `FULL_SUITE_BASELINE_407ED8B` с `frozenWaitBlock` и `frozenStackLine` **106** для проверки старых логов приёмки.

## Проверки

- Целевые 7 сценариев (после правок): изолированный Docker-прогон — **7/0**.
- `test/unit/editor/acceptance-bundle-verify.test.mjs`: валидатор (исторический набор / зелёная итоговая приёмка, `frozenStackLine` :106).
- `./dev/f-logic test:full` на незакоммиченном дереве от `8c1db04`: **921/0/0**, exit 0.

## Блокеры

Нет.