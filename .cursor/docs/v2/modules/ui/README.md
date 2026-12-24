# UI

UI отвечает за оболочку и локальное состояние интерфейса. Application координирует сессию. Project владеет принятыми текстами и деревом, Engine — прогоном.

- [Редактор и маршруты](editor.md)
- [Панель сетей](networks.md)

См. [обзор](../../architecture/overview.md), [Application](../application/README.md), [Workers](../workers/README.md), [Editor](../editor/README.md), [Project](../project/README.md).

<a id="ui-001"></a>
### UI-001 Общая оболочка
Оба рабочих адреса `/` и `/pages/configure/` используют один путь сценариев Application. Жизненный цикл: `mount(model,handlers)` создаёт локальные подписки; `update(publication)` возвращает `applied|ignored|resync`; `dispose()` снимает подписки и фокус. Обработчики остаются на странице.

<a id="ui-002"></a>
### UI-002 Локальные владельцы
Tree запрашивает children и адресные команды Project через Application. Editor использует [API ввода](../editor/README.md), пульт получает Workspace, диалоги передают выбор пользователя в Application. Настройки и расположение отдельных виджетов принадлежат устройству. Виртуализация редактора отложена; обход всего текста на каждую правку исключён.
