# Локальные задачи

Создавать задачи по запросу, используя `task-workflow-ru` и его шаблоны.

Формат: `NNNN-{epic|task|bug}-{jira|_}-{slug}/0000-<slug>.md`.
В эпике — директории дочерних задач с собственной нумерацией `0001+`.
В задаче шаги — `0100`, `0200`; fix-up — `0101`, `0201` и т. д.
`.task-sequence` хранит последний выданный номер верхнего уровня.

Артефакты задачи — в её `media/`. Закрытые эпики и задачи — в [`_archive/`](_archive/). Номера не переиспользовать.

## Текущие эпики и задачи

- [Проекты в Google Drive](0018-epic-_-google-drive-projects/0000-google-drive-projects.md) — эпик 0018, `planned`. Запланирована [переработка работы с файлами](0018-epic-_-google-drive-projects/0010-task-_-drive-project-files/0000-drive-project-files.md). [Результаты 0006](0018-epic-_-google-drive-projects/0006-task-_-drive-acceptance/media/epic-verification.md).

- [Железнодорожная диспетчеризация на обычных комбинаторах](0019-epic-_-rail-dispatch-combinators/0000-rail-dispatch-combinators.md) — эпик 0019, `planned`, исполнитель Composer.

- [Глобальные разделы и панель сетей](0020-epic-_-global-sections-and-networks/0000-global-sections-and-networks.md) — эпик 0020, `planned`. Закрыты 0009–0010. [0011](0020-epic-_-global-sections-and-networks/0011-task-_-incremental-editor-paint/0000-incremental-editor-paint.md) — виртуализация и PAINT, `in-progress`. [0012](0020-epic-_-global-sections-and-networks/0012-task-_-real-project-input-latency/0000-real-project-input-latency.md) — замеры и оптимизация задержки на реальном проекте, `planned`. Приёмка 0001–0008: [0005](0020-epic-_-global-sections-and-networks/0005-task-_-acceptance/media/verification.md), [0008](0020-epic-_-global-sections-and-networks/0008-task-_-network-panel-layout/media/verification.md).

- [Подготовка симуляции при открытии редактора](0021-epic-_-simulation-preparation/0000-simulation-preparation.md) — эпик 0021, `planned`. Фоновый запуск Worker, автоматические повторы и прогресс рядом с управлением симуляцией.

- [Визуальное представление схемы](0022-epic-_-visual-representation/0000-visual-representation.md) — эпик 0022, `planned`, исполнитель Cursor Composer 2.5.

- [Модульная архитектура, независимый UI и новая система тестирования](0023-epic-_-architecture-migration/0000-architecture-migration.md) — эпик 0023, `planned`. Подготовлены аудит и план волн. Пилот — панель «Сети».

## Архив

Эпики 0001–0014, задачи 0008 и 0015, эпики 0016–0017 перенесены в `_archive/` (статус `done`). Сводки и ссылки на приёмку сохранены в корневых `0000` соответствующих каталогов; для 0017 — [media/epic-verification.md](_archive/0017-epic-_-editor-interface-polish/media/epic-verification.md). Задача 0015 закрыта по уже вошедшей реализации (`0727162`): `const` и короткая запись комбинаторов.
