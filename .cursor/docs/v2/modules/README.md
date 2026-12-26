# Модули и требования V2

[Обзор](../architecture/overview.md) · [Стыки K01–K16](../architecture/dependencies.md) · [Сценарии приёмки](../testing/cases.md)

Для задачи указывать ID и ссылку на раздел. ID сохраняется при переносе, снятые номера повторно не используются. Номера сценариев проверок и метки инвентаризации V1 относятся к другим спискам.

## [Архитектура](../architecture/overview.md)

- [ARCH-001](../architecture/overview.md#arch-001) — Граница продукта
- [ARCH-002](../architecture/principles.md#arch-002) — Один владелец и валидация
- [ARCH-003](../architecture/principles.md#arch-003) — Основной поток и обмен
- [ARCH-004](../architecture/principles.md#arch-004) — Актуальность и отмена
- [ARCH-005](../architecture/principles.md#arch-005) — Эффект, повтор и наблюдение
- [ARCH-006](../architecture/terminology.md#arch-006) — Формы и числа
- [ARCH-007](../architecture/terminology.md#arch-007) — Адреса и версии
- [ARCH-008](../architecture/terminology.md#arch-008) — Возврат, ошибки и версии
- [ARCH-009](../architecture/terminology.md#arch-009) — Повтор изменяющих операций
- [ARCH-010](../architecture/dependencies.md#arch-010) — Статические зависимости
- [ARCH-011](../architecture/dependencies.md#arch-011) — Передача данных во время работы
- [ARCH-012](../architecture/dependencies.md#arch-012) — Сквозная проверка
- [ARCH-013](../architecture/principles.md#arch-013) — Изменение контрактов компонентов

## [Engine](engine/README.md)

- [ENG-001](engine/README.md#eng-001) — Независимая библиотека
- [ENG-002](engine/README.md#eng-002) — Атомарная сборка Circuit
- [ENG-003](engine/README.md#eng-003) — Пять типов устройств
- [ENG-004](engine/README.md#eng-004) — Атомарный тик
- [ENG-005](engine/README.md#eng-005) — Воспроизводимый откат
- [ENG-006](engine/README.md#eng-006) — Граница события
- [ENG-007](engine/circuit.md#eng-007) — Схема и индексы
- [ENG-008](engine/circuit.md#eng-008) — Схемы возможностей
- [ENG-009](engine/simulation.md#eng-009) — Снимки входов
- [ENG-010](engine/simulation.md#eng-010) — Публикация результата
- [ENG-011](engine/simulation.md#eng-011) — Обратимые границы
- [ENG-012](engine/simulation.md#eng-012) — Повторяемая случайность
- [ENG-013](engine/events.md#eng-013) — Ограничения событийного контекста
- [ENG-014](engine/events.md#eng-014) — Двухфазная фиксация событий
- [ENG-015](engine/events.md#eng-015) — Безопасный запуск Event
- [ENG-016](engine/circuit.md#eng-016) — Поля режимов Selector

## [Catalog](catalog/README.md)

- [CAT-001](catalog/README.md#cat-001) — Профили и открытие
- [CAT-002](catalog/README.md#cat-002) — Записи и идентичность
- [CAT-003](catalog/README.md#cat-003) — Запросы справочника
- [CAT-004](catalog/README.md#cat-004) — Проверка каналов
- [CAT-005](catalog/README.md#cat-005) — Проверки и границы

## [Project](project/README.md)

- [PRJ-001](project/README.md#prj-001) — Документ и дерево
- [PRJ-002](project/README.md#prj-002) — DTO и ревизии
- [PRJ-003](project/README.md#prj-003) — Идентичность и ограничения
- [PRJ-004](project/README.md#prj-004) — Изменения и ошибки
- [PRJ-005](project/README.md#prj-005) — Проверки

## [Analyzer](analyzer/README.md)

- [ANL-001](analyzer/README.md#anl-001) — Расписание и актуальность
- [ANL-002](analyzer/README.md#anl-002) — Язык и построение схемы
- [ANL-003](analyzer/README.md#anl-003) — DTO и результаты
- [ANL-004](analyzer/README.md#anl-004) — Идентификаторы и эквивалентность
- [ANL-005](analyzer/README.md#anl-005) — Локальный API EditorWorker
- [ANL-006](analyzer/README.md#anl-006) — Проверки
- [ANL-007](analyzer/README.md#anl-007) — Пример конфигурации и разрешение имён

## [Editor](editor/README.md)

- [EDT-001](editor/README.md#edt-001) — Подключение и DTO
- [EDT-002](editor/README.md#edt-002) — Подтверждение и конфликт
- [EDT-003](editor/README.md#edt-003) — История и IME
- [EDT-004](editor/README.md#edt-004) — Меню и клавиши
- [EDT-005](editor/README.md#edt-005) — Навигация и проверки

## [Workers](workers/README.md)

- [WRK-001](workers/README.md#wrk-001) — Изоляция ролей
- [WRK-002](workers/README.md#wrk-002) — Кандидат и освобождение
- [WRK-003](workers/README.md#wrk-003) — Граница событий
- [WRK-004](workers/README.md#wrk-004) — Отказы
- [WRK-005](workers/protocol.md#wrk-005) — API сообщений
- [WRK-006](workers/protocol.md#wrk-006) — Последовательность
- [WRK-007](workers/protocol.md#wrk-007) — Отмена заменяемых расчётов
- [WRK-008](workers/protocol.md#wrk-008) — Отмена и Fault
- [WRK-009](workers/roles.md#wrk-009) — ProjectWorker
- [WRK-010](workers/roles.md#wrk-010) — EditorWorker
- [WRK-011](workers/roles.md#wrk-011) — AnalysisWorker
- [WRK-012](workers/roles.md#wrk-012) — SimulationWorker
- [WRK-013](workers/roles.md#wrk-013) — Восстановление
- [WRK-014](workers/roles.md#wrk-014) — Контроль гонки K06
- [WRK-015](workers/roles.md#wrk-015) — Контроль отмены C01–C08

## [Storage](storage/README.md)

- [STO-001](storage/README.md#sto-001) — Документ и идентичность слота
- [STO-002](storage/README.md#sto-002) — Кодек и открытие
- [STO-003](storage/README.md#sto-003) — Транзакции и экспорт
- [STO-004](storage/README.md#sto-004) — Автосохранение и уход
- [STO-005](storage/README.md#sto-005) — Конфликт вкладок

## [Drive](drive/README.md)

- [DRV-001](drive/README.md#drv-001) — Идентичность и доступ
- [DRV-002](drive/README.md#drv-002) — Подключение, выбор и операции
- [DRV-003](drive/README.md#drv-003) — Независимые подтверждения
- [DRV-004](drive/README.md#drv-004) — Потерянный ответ и гонки
- [DRV-005](drive/README.md#drv-005) — Разрешение конфликта
- [DRV-006](drive/README.md#drv-006) — Проверка на границе адаптера

## [Application](application/README.md)

- [APP-001](application/README.md#app-001) — Модель Workspace
- [APP-002](application/README.md#app-002) — Единая сессия
- [APP-003](application/session.md#app-003) — Open/create/import
- [APP-004](application/session.md#app-004) — Выбор и навигация
- [APP-005](application/session.md#app-005) — Правка и принятие анализа
- [APP-006](application/session.md#app-006) — Сохранение и закрытие
- [APP-007](application/session.md#app-007) — Примерный маршрут отказа
- [APP-008](application/runtime.md#app-008) — Сроки ввода
- [APP-009](application/runtime.md#app-009) — Pending, invalid и смена схемы
- [APP-010](application/runtime.md#app-010) — Транзакция шага и ошибка
- [APP-011](application/runtime.md#app-011) — Play, Step, Back, Reset
- [APP-012](application/runtime.md#app-012) — Проверочный порядок
- [APP-013](application/runtime.md#app-013) — Преемственность прогона

## [UI](ui/README.md)

- [UI-001](ui/README.md#ui-001) — Общая оболочка
- [UI-002](ui/README.md#ui-002) — Локальные владельцы
- [UI-003](ui/editor.md#ui-003) — Редактор
- [UI-004](ui/editor.md#ui-004) — Состав пользовательских маршрутов
- [UI-005](ui/editor.md#ui-005) — Работа с Workspace
- [UI-006](ui/editor.md#ui-006) — Клавиатура, мобильность и настройки
- [UI-007](ui/editor.md#ui-007) — Проверочные маршруты
- [UI-008](ui/networks.md#ui-008) — API представления
- [UI-009](ui/networks.md#ui-009) — Построение строк
- [UI-010](ui/networks.md#ui-010) — Идентичность, сортировка и окно
- [UI-011](ui/networks.md#ui-011) — Направления и фильтр
- [UI-012](ui/networks.md#ui-012) — Семантика значений
- [UI-013](ui/networks.md#ui-013) — Правила публикации
- [UI-014](ui/networks.md#ui-014) — Контекст, stale и ошибки
- [UI-015](ui/networks.md#ui-015) — Валидация целостности
- [UI-016](ui/networks.md#ui-016) — Сопоставимые примеры
- [UI-017](ui/editor.md#ui-017) — Разрешение расхождения по stale

## [Проверки](../testing/strategy.md)

- [TST-001](../testing/strategy.md#tst-001) — Выбор уровня
- [TST-002](../testing/strategy.md#tst-002) — Проверяемая постановка и TDD
- [TST-003](../testing/strategy.md#tst-003) — Объём регрессии
- [TST-004](../testing/workloads.md#tst-004) — Подсчёт нагрузки и эталон
- [TST-005](../testing/performance.md#tst-005) — Что измерять
- [TST-006](../testing/performance.md#tst-006) — Временные ориентиры архитектора
- [TST-007](../testing/acceptance.md#tst-007) — Независимое подтверждение
- [TST-008](../testing/acceptance.md#tst-008) — Дедлайны и контейнеры
- [TST-009](../testing/acceptance.md#tst-009) — Решение на рубеже
