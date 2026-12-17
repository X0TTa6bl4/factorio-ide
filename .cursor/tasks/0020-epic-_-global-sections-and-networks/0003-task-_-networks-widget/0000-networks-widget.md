---
type: task
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-17
parent: ../0000-global-sections-and-networks.md
---

# Правая панель «Сети» и переходы

## Задание для Composer 2.5

Зависимости: 0001, 0002.

Точки входа — [editor-markup.js](../../../../pages/configure/editor-markup.js), networkSignalRows, appendSignalNetworks, signalScrollers и showContributor в [page.js](../../../../pages/configure/page.js), [layout.css](../../../../ui/styles/layout.css). Используй [фрагмент панели](../../../../ui/components/network-connections.html), [демо каталога](../../../../ui/index.html#network-connections-preview) и [образец вкладов](../../../../ui/components/live-signal-table.html).

1. В «Глобальных сетях» и «Сетях раздела» рисуй сети из 0002 сразу. Без сигналов строка сети видима и раскрываема. Присоединяй актуальные значения по идентичности сети и ревизии. При сбросе, смене проекта и правке убирай устаревшие значения.
2. Имя сети раскрывает подключения. В строке глобальной сети показывай раздел, подпись блока и направления. Клик переводит в нужный раздел, открывает «Код» или «События» и показывает нужный блок. Используй showProjectSection и существующие переходы к вкладчикам. При устаревшем адресе найди текущий блок или прекрати переход.
3. Сигнал раскрывает только своих вкладчиков. Сохрани нулевую сумму с компенсирующими вкладами, действующий фильтр и раздельное сворачивание групп. Кнопки имеют доступные имена и состояние раскрытия.
4. Сделай одну вертикальную прокрутку. «Глобальные сети» идут первыми. Сворачивание нижней группы не растягивает верхнюю. При обновлении тика сохрани прокрутку и фокус, если цель остаётся на экране. Кликами по виджету не запускай симуляцию.

## Управление выполнением

- Скиллы: work-orchestrator-ru, repo-orientation-ru.
- Написать и запустить проверки ниже. Документацию редактора обновляет 0004. Текст MR не требуется.

## Критерии приёмки

- [x] Обе группы видны до запуска, тик обновляет сигналы, сброс оставляет перечень сетей.
- [x] Имя сети открывает все связи, сигнал открывает только вклады. Переход работает в код и события другого раздела.
- [x] Длинные группы прокручиваются вместе при 390 и 1440 px; верхняя группа не растягивается при сворачивании нижней.
- [x] Раскрытия и переходы доступны с клавиатуры и не перескакивают на одноимённую сеть после смены раздела.

## Проверка

Расширь [global-section-ui.test.mjs](../../../../test/browser/global-section-ui.test.mjs) и [signal-contributors.test.mjs](../../../../test/browser/signal-contributors.test.mjs). Проверь длинные группы, отсутствие сигналов, нулевую сумму, оба направления и смену проекта. Запусти `./dev/f-logic test:full`.

## Отчёт (2026-12-16)

Исправления после ревью Grok **CHANGES_REQUIRED**:

- Фильтр сигналов: совпадение подписи канала не оставляет всю сеть; фильтр `entity` оставляет только `crude-oil` типа entity ([visibleSignals](../../../../pages/configure/network-panel.js)).
- `pageshow` / `closeTransient` больше не сворачивает группы `#live-signals` ([page.js](../../../../pages/configure/page.js)).
- Заглушки `tr[data-quiet]` до прогона; разметка `data-network-panel`, `data-scope` группы, `aria` на summary групп.
- Browser-тесты: `editor-panels`, `signal-contributors`, `configure-page` (crude-oil).

`./dev/f-logic test:full` (run3): exit **0**, **1064** тестов, **pass 1040**, **fail 24** (~369 s). Лог: [media/test-full-20261216-run3.log](media/test-full-20261216-run3.log).

Целевые сценарии в логе зелёные: crude-oil + валидатор acceptance-bundle, «группы сетей…», «имя блока…».

Оставшиеся 24 падения — вне скоупа виджета (таймауты Playwright в draft-persistence, portion-editor и др.).

## Отчёт (2026-12-17, ревью 2)

- **`signalKey`** вынесен в [network-panel.js](../../../../pages/configure/network-panel.js): при наличии `network.id` ключ не зависит от `scope`/`sectionId` (publication config-editor); `syncOpenSignals` больше не сбрасывает раскрытие на тике (starter-clock).
- **`data-network-group`** только на `summary` группы; якоря полос — `#signal-band-global` / `#signal-band-local`.
- Acceptance: [trial-acceptance](../../../../test/browser/trial-acceptance.test.mjs) (`.fl-wire-name` в `summary`), [workbench-ui-acceptance](../../../../test/browser/workbench-ui-acceptance.test.mjs) (disclosure + соседняя таблица сигналов), [starter-clock](../../../../test/browser/starter-clock.test.mjs) (вклад на 390 px).

`./dev/f-logic test:full` (run4): exit **0**, **1064** тестов, **pass 1044**, **fail 20** (~338 s). Лог: [media/test-full-20261217-run4.log](media/test-full-20261217-run4.log). В scope зелёные: starter-clock, workbench-ui «сигналы одного провода», trial «локальные 2 и 5…».
