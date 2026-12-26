# 0031/0004/0200 · Симуляция в Worker

Версия `37a6a3a40fa7739514c9babeb96bd64b0f55cbdbdf45eaa532fe8d3fe8c6d423`. Исполнитель Cursor `de490029-b31f-485c-b52d-4739e6adccba`. За основу взята начальная реализация из `97d52b13`. Для задачи и заключительного шага сохранена одна серия проверок на общей версии. Статусы и результаты сверяются отдельно для каждого ID.

Контроль WS-00 и проверки [WS-00–11](run1-cases.log) прошли, как и [повтор с preload](run1-preload-cases.log). Оба раза 12 из 12 имён, по 66 разных сочетаний. В таблице указаны сочетания на один запуск. В журналах приведены адреса, ответы и число созданных и завершённых исполнителей для каждого опыта.

| Имя | atomic | cooperative | Сценарии в каждом режиме |
|---|---:|---:|---|
| WS-00 | 8 | 8 | base /factorio-ide/ E02, base /factorio-ide/ SUB, base /factorio-ide/ loop, base /factorio-ide/ reverse, space-age /factorio-ide/ E02, space-age /factorio-ide/ SUB, space-age /factorio-ide/ loop, space-age /factorio-ide/ reverse |
| WS-01 | 4 | 4 | base / E02, base /factorio-ide/ E02, space-age / E02, space-age /factorio-ide/ E02 |
| WS-02 | 3 | 3 | base /factorio-ide/ E02, base /factorio-ide/ E02 подмена, space-age /factorio-ide/ E02 |
| WS-03 | 4 | 4 | base /factorio-ide/ SUB, base /factorio-ide/ reverse, space-age /factorio-ide/ SUB, space-age /factorio-ide/ reverse |
| WS-04 | 1 | 1 | base /factorio-ide/ loop |
| WS-05 | 2 | 2 | base /factorio-ide/ guard output, base /factorio-ide/ guard version |
| WS-06 | 4 | 4 | base /factorio-ide/ E02 analysis, base /factorio-ide/ E02 client, base /factorio-ide/ E02 schemeId, base /factorio-ide/ E02 scope |
| WS-07 | 1 | 1 | base /factorio-ide/ E02 |
| WS-08 | 1 | 1 | base /factorio-ide/ E02 |
| WS-09 | 1 | 1 | base /factorio-ide/ E02 |
| WS-10 | 1 | 1 | base /factorio-ide/ E02 |
| WS-11 | 3 | 3 | base /factorio-ide/ E02 empty, base /factorio-ide/ E02 equivalent, base /factorio-ide/ E02 step |

В WS-11 проверены потеря во время шага, сбой до первого принятого анализа и смена анализа без следующего шага. Прежние отказы видны в [контрольном прогоне](../../0100/implementation/r2-cases.log). После явного подтверждения и сброса старая привязка не управляет новой ролью. В WS-02 контроль с искажением результата обнаружен на рабочем пути.

[Регрессия](run1-regression.log) прошла 150/150, [архитектура](run1-architecture.log) 12/12. [RUN-F4](run1-registry.log) завершён с вложенным набором 14/14. [Отдельный WS-00](run1-test-controls.log) подтвердил контрольные данные.
