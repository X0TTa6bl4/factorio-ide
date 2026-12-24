# Прямое назначение 0014 (решение владельца)

Задание: `0000-configuration-audit.md`, launch 1.

| Поле | Штатная очередь (`reserve`) | Фактический исполнитель (direct) |
|------|-----------------------------|----------------------------------|
| TESTS attempt 1 | `composer-2.5`, review 1 | **grok** |
| IMPLEMENTATION attempt 1 | (после TESTS PASS) | **grok** |
| Ревьюер | Grok, независимый чат | отдельный Agent ID |

Основание: [корень 0014](../../../../../0000-configuration-audit.md#порядок-назначения), эпик 0024.

Журнал `task_queue` не подменять: `register`/`record`/`close` — по `active.executor` из `reserve`. Фактические ID исполнителя и SHA-256 входов TESTS фиксировать в этом каталоге (`assignment.json` после `register`).

Скрипты очереди и история 0001/0013 не меняются.