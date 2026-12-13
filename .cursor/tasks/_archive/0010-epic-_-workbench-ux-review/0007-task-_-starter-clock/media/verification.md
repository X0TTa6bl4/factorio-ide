# Проверка 0007

Дата прогона: 2026-12-04. Образ `f-logic-dev:1.56.1`, Node из образа. Команды выполнены в Docker от пользователя хоста, каталог смонтирован в `/workspace`. Коммит не создавался.

Пустой проект открывает «Основную схему» с таймером `Constant` и `Decider` на `red_1` и сигналом `Signal.Signals.signal_clock`. «Новый раздел» создаётся пустым. Уже записанный черновик сохраняет свой исходник. На `red_1` значение `signal-clock` проходит `60 → 61 → 1`.

## Прогоны

| Команда | Результат |
|---|---|
| `node dev/commands.mjs test` | 542 прошло, 0 падений, `duration_ms` 11976. В том числе переход таймера и пустой новый раздел |
| `node --test` для `starter-clock.test.mjs`, `configure-page.test.mjs`, `section-navigation.test.mjs`, `draft-persistence.test.mjs`, `topbar-menu.test.mjs`, `storage-access.test.mjs`, `docs-page.test.mjs`, `docs-implicit-acceptance.test.mjs`, `format-preferences.test.mjs`, `editor-panels.test.mjs`, `editor-revision.test.mjs`, `minimization-acceptance-round2.test.mjs` | 80 прошло, 0 падений, `duration_ms` 125070. Первый вход, пошаговый переход, пустой раздел «Цех» и сохранённый исходник |

Полный `test:full` не запускался.

## Что подтверждено

- Новый проект показывает «Основную схему» с постоянным и сравнивающим комбинаторами. В тексте есть `signal_clock` и `red_1`. Арифметического, выбирающего и событийного блока в стартовом тексте нет.
- В браузере и в `createConfigurationEditor` на `red_1` граница 59 равна 60, следующая — 61, затем значение возвращается к 1.
- «Новый раздел» с именем «Цех» открывается пустым. Возврат в «Основную схему» снова показывает таймер.
- Черновик со своим `Constant` на `red_kept` открывается этим текстом и остаётся им после перезагрузки. `signal_clock` в него не подставляется.
- Правило записано в `.cursor/docs/specs/editor.md`, коротко в `.cursor/docs/specs/api.md` и в руководстве редактора.
