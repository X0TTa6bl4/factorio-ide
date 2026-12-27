# Локальные задачи

Создавать задачи по запросу, используя `task-workflow-ru` и его шаблоны.

Формат: `NNNN-{epic|task|bug}-{jira|_}-{slug}/0000-<slug>.md`.
В эпике — директории дочерних задач с собственной нумерацией `0001+`.
В задаче шаги — `0100`, `0200`; fix-up — `0101`, `0201` и т. д.
`.task-sequence` хранит последний выданный номер верхнего уровня.

Артефакты задачи — в её `media/`. Номера не переиспользовать.

## Этап 13. Эпики V2

[План и порядок интеграции](../docs/v2/stage-13.md) охватывают 16 эпиков и 114 задач. Приняты 0028 (`93b9039`), 0029 (`1ce55b7`), 0030 (`8e6bc5e3`) и 0031 (`1c64bde8`). До приёмки базовой версии закрываем [вопросы 0041](./0041-epic-_-acceptance/0000-acceptance.md#вопросы-владельцу). Общая очередь завершается после [архитектурной приёмки 0042](./0042-epic-_-visual-scheme/0000-visual-scheme.md#критерии-приёмки).

- [0028. Catalog — игровые данные и поиск](./0028-epic-_-catalog/0000-catalog.md)
- [0029. Engine — Circuit, сети и тики](./0029-epic-_-engine-circuit/0000-engine-circuit.md)
- [0030. Engine — стандартные комбинаторы](./0030-epic-_-engine-devices/0000-engine-devices.md)
- [0031. Workers — фоновые исполнители](./0031-epic-_-workers/0000-workers.md)
- [0032. Engine — события](./0032-epic-_-engine-events/0000-engine-events.md)
- [0033. Engine — история, откат и оптимизация](./0033-epic-_-engine-history/0000-engine-history.md)
- [0034. Project — дерево, тексты и ревизии](./0034-epic-_-project/0000-project.md)
- [0035. Analyzer — от текста до схемы](./0035-epic-_-analyzer/0000-analyzer.md)
- [0036. Editor — ввод и редактирование](./0036-epic-_-editor/0000-editor.md)
- [0037. Application — команды и сессия](./0037-epic-_-application/0000-application.md)
- [0038. UI — компоненты и рабочая страница](./0038-epic-_-ui/0000-ui.md)
- [0039. Storage — локальное хранение и файлы](./0039-epic-_-storage/0000-storage.md)
- [0040. Drive — облачные проекты](./0040-epic-_-drive/0000-drive.md)
- [0043. Engine — исправления Decider и Selector](./0043-epic-_-engine-corrections/0000-engine-corrections.md) — четыре задачи после 0030 и 0035/0001, до фиксации версии 0041.
- [0041. Комплексная приёмка V2](./0041-epic-_-acceptance/0000-acceptance.md)
- [0042. Визуальная схема проекта в редакторе](./0042-epic-_-visual-scheme/0000-visual-scheme.md) — planned. 12 задач по [согласованной спецификации](../docs/v2/deferred/visual-representation.md). Следует за принятой 0041 в общей очереди.

## Текущие эпики и задачи

- [0027. Упростить пульт симуляции и исправить подтверждение скорости](./0027-task-_-toolbar-simplification/0000-toolbar-simplification.md) — done. Самостоятельная задача после 0026.

- [0026. Пульт управления симуляцией](./0026-task-_-simulation-toolbar/0000-simulation-toolbar.md) — done. Пилот этапа 12 принят: виджет пульта на компактном стенде и в каталоге.

- [0025. Инструменты оркестратора](./0025-epic-_-workflow-tools/0000-workflow-tools.md) — done. План Б, семь задач приняты. [Команды и проверка](../scripts/README.md).

- [0024. Автоматизация разработки](./0024-epic-_-development-workflow/0000-development-workflow.md) — cancelled. Полный механизм очереди отменён, 0018 не принята. Снимок реализации — `b54fd85`.

История 0001–0023 сохранена в Git на 2dea0f6. Последний выданный номер — 0043.
