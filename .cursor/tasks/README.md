# Локальные задачи

Создавать задачи по запросу, используя `task-workflow-ru` и его шаблоны.

Формат: `NNNN-{epic|task|bug}-{jira|_}-{slug}/0000-<slug>.md`.
В эпике — директории дочерних задач с собственной нумерацией `0001+`.
В задаче шаги — `0100`, `0200`; fix-up — `0101`, `0201` и т. д.
`.task-sequence` хранит последний выданный номер верхнего уровня.

Артефакты задачи — в её `media/`. Архивировать только по поручению, номера не переиспользовать.

## Текущие эпики

- [Реализация f logic](0001-epic-_-f-logic-implementation/0000-f-logic-implementation.md) — эпик `done` (01.12.2026): задачи 0001–0023 выполнены, 0024 и 0025 отменены; контракт дополнительных средств — [future-tools.md](../docs/specs/future-tools.md).

- [Первый эпик правок: редактор кода](0002-epic-_-editor-first-revision/0000-editor-first-revision.md) — `done` (02.12.2026): задачи 0001–0007 завершены, в том числе [подсказки без учёта регистра](0002-epic-_-editor-first-revision/0007-task-_-case-insensitive-completion/0000-case-insensitive-completion.md).

- [Второй раунд правок: редактор и интерфейс](0003-epic-_-revision-backlog/0000-revision-backlog.md) — девять завершённых задач по 13 замечаниям. Задача документации перенесена в эпик 0004 под номером 0001; эпик 0003 — done.

- [Третий раунд: минимизация интерфейса и мобильная адаптация](0004-epic-_-ui-minimization-round/0000-ui-minimization-round.md) — **45** замечаний. Задачи 0001–0038 отмечены done. Приёмка 0020 остаётся завершённой; приёмка волны 31–34 — [0030](0004-epic-_-ui-minimization-round/0030-task-_-docs-implicit-networks-acceptance/media/verification.md); приёмка 38–45 — [0038](0004-epic-_-ui-minimization-round/0038-task-_-mobile-settings-acceptance/media/verification.md). Эпик `done`.

Дополнение к эпику 0004: [настройки и мобильная раскладка](0004-epic-_-ui-minimization-round/media/ui/mobile-settings-plan.md), требования 38–45. Задачи 0032–0038 выполнены.

- [Исправления самостоятельного ревью](0005-epic-_-review-correctness-performance/0000-review-correctness-performance.md) — эпик `done` (02.12.2026): задачи 0001–0009 выполнены. Совместная приёмка — [0009](0005-epic-_-review-correctness-performance/0009-task-_-review-integration-acceptance/media/verification.md). `./dev/f-logic test` прошёл; `test:full` завершился с одним таймаутом панелей, отдельно тот сценарий прошёл.

- [Событийные сценарии на проводах рабочей схемы](0006-epic-_-event-scenarios-on-scheme/0000-event-scenarios-on-scheme.md) — эпик `done` (02.12.2026): задачи 0001–0005 выполнены. Приёмка двух станций — [0005](0006-epic-_-event-scenarios-on-scheme/0005-task-_-two-stations-acceptance/media/verification.md).

- [Разделы проекта](0007-epic-_-project-sections/0000-project-sections.md) — экспериментальный эпик 0007 в ветке `codex/project-sections`. Задачи 0001–0005 выполнены, приёмка — [0004](0007-epic-_-project-sections/0004-task-_-trial-acceptance/media/verification.md). Задача 0006 ещё не сделана, эпик `planned`.

- [Компактные панели управления на телефоне](0008-task-_-mobile-control-layout/0000-mobile-control-layout.md) — задача 0008, `done` (02.12.2026). Пульт, видимость результатов шага и раскладка по итогам аудита; проверка — [media/verification.md](0008-task-_-mobile-control-layout/media/verification.md).

- [Правки workbench, дерева и настроек](0009-epic-_-workbench-ui-polish/0000-workbench-ui-polish.md) — эпик 0009, `planned`. Подготовлены 13 дочерних задач, включая событийные примеры в документации и сквозную приёмку. Исходный список правок — [media/review-2026-12-02.md](0009-epic-_-workbench-ui-polish/media/review-2026-12-02.md) (28 пунктов, обзор в Chrome 02.12.2026).
