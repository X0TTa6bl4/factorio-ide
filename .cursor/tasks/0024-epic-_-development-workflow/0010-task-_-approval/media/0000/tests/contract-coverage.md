# WF-08 → AC → ID (0010)

| Пункт | AC | ID / вариант | Положительный исход | Отказ | Команда |
|---|---|---|---|---|---|
| Пакет привязан к версии | AC-01 | W10-01-a | ARCHITECTURE_REQUIRED, пакет M-v1+R1 | — | P(10) |
| Пробел доказательства | AC-01 | W10-01-b | BLOCKED, именованный gap | зависимый путь закрыт | P(10) |
| Карта требований | AC-01 | W10-01-x | requirement_gap, run_id_substitution | — | P(10) |
| BLOCKED | AC-02 | W10-02-a | dependent BLOCKED | — | P(10) |
| Повтор APPROVED | AC-02 | W10-02-b | одно открытие, replay | — | P(10) |
| Устаревший APPROVED | AC-02 | W10-02-c | decision_rejected | dependent BLOCKED | P(10) |
| CHANGES_REQUIRED | AC-02 | W10-02-d | dependent BLOCKED | — | P(10) |
| Неверный допуск | AC-02 | W10-02-x | actor/module/digest отклонены | senior R1 открывает зависимость | P(10) |
| Контракт M-v2 | AC-03 | W10-03-a | допуск отозван | ARCHITECTURE_REQUIRED | P(10) |
| Реализация R2 | AC-03 | W10-03-b | допуск отозван | ARCHITECTURE_REQUIRED | P(10) |
| Метаданные | AC-03 | W10-03-c | допуск сохранён | зависимость доступна | P(10) |
| Отзыв и учёт | AC-03 | W10-03-x | accounting сохраняет допуск | правки отзывают | P(10) |