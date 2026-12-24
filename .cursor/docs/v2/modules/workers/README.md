# Workers

Транспорт и жизненный цикл фоновых исполнителей.

- [Протокол и отмена](protocol.md)
- [Роли и восстановление](roles.md)

См. [обзор](../../architecture/overview.md), [Engine](../engine/README.md), [Analyzer](../analyzer/README.md), [Project](../project/README.md), [Application](../application/README.md).

<a id="wrk-001"></a>
### WRK-001 Изоляция ролей
На активную сессию допускается один лениво запускаемый экземпляр роли. Без Web Worker — `unsupported-browser`. Перезапуск меняет epoch, сообщения предыдущей эпохи отбрасываются.

<a id="wrk-002"></a>
### WRK-002 Кандидат и освобождение
Кандидат проекта готовится отдельно в памяти ProjectWorker и заменяет активный только после подтверждения Application. После замены старые ресурсы освобождаются; смена проекта уничтожает EventWorker.

<a id="wrk-003"></a>
### WRK-003 Граница событий
EventWorker принимает только `prepare`, `evaluate`, `commit`, `discard`, `restore`, `close`; посредник отклоняет прочие операции. Код события получает только EventPort; полные заголовки проверяет доверенный адаптер.

<a id="wrk-004"></a>
### WRK-004 Отказы
См. [роли](roles.md): восстановление EditorWorker и AnalysisWorker ограничено одним повтором; отказ ProjectWorker блокирует подтверждения и синхронизацию; потеря SimulationWorker/EventWorker требует сброса.
