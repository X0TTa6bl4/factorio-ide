# Проверка 0028/0002/0200

Проверенная версия `ed53a0e945d3965d6fd96c4c77af8bfc7535da57048a84ea44e281aeca75d328`.

После временных импортов служебных скриптов в channels.js Codex остановил вызов и убрал импорт node:fs и запуск hash-log.mjs из модуля. В сравнении с 858725b в src и тестах остались только две строки fail(code, retryable = false) и возврат error с retryable. Предыдущий GREEN для 0200 на версии 755851a8 не принимался. Все четыре штатные команды выполнены заново последовательно на чистых исходниках, сверены версии обоих ID до и после каждого прогона. Состав входов 0200 и корня задачи совпадает. Логи одних прогонов приложены к каждому ID.

Выполнены CC-00–08, CP-00–10, все десять проверок архитектуры с CA-01–04 и RUN-F4 с дочерним прогоном. Пропусков и отмен нет. Отдельный [контроль retryable](../../0200/implementation/verified-r3-retryable.log) через публичный Catalog.open подтвердил на двух профилях invalid-input с retryable=false для лишних полей extra и expect. Обычный Channel принят.

- [cases](./verified-r3-cases.log) — пройдено 9 из 9.
- [regression](./verified-r3-regression.log) — пройдено 11 из 11.
- [architecture](./verified-r3-architecture.log) — пройдено 10 из 10.
- [registry](./verified-r3-registry.log) — пройдено 1 из 1.
