# Application

Application владеет Workspace и координирует пользовательские команды; отдельные владельцы подтверждают свои данные.

- [Сессия и команды](session.md)
- [Анализ и исполнение](runtime.md)

См. [обзор](../../architecture/overview.md), [Workers](../workers/README.md), [UI](../ui/README.md), [Project](../project/README.md), [Storage](../storage/README.md), [Engine](../engine/README.md).

<a id="app-001"></a>
### APP-001 Модель Workspace
```text
Workspace = Scope & {projectRevision:nat,active:Doc,analysis:empty|pending|invalid|ready,
 analysisId:uuid|null,schemeId:uuid|null,playback:idle|paused|playing|error|lost,
 runId:uuid|null,tick:nat|null,failedTick:nat|null}
```
UI-команда возвращает Result с принятой малой моделью Workspace либо Fault. Нажатие не подтверждает переход: его применяет только Workspace.

<a id="app-002"></a>
### APP-002 Единая сессия
Все разделы входят в общую схему и общий прогон. Смена активного документа не перестраивает схему и не перезапускает расчёт.
