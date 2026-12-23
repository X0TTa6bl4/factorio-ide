# sequential-task-launch

Очередь субагентов — через Python в `.cursor/scripts/`:

```sh
python3 .cursor/scripts/task_queue.py list
python3 .cursor/scripts/task_queue.py next
python3 .cursor/scripts/task_queue.py state --path "$task"
```

В обычном цикле 3+3 попытки 1–3 идут в один чат Composer, попытки 4–6 — в отдельный чат Grok-исполнителя. Возвраты отправляются через `resume` выбранного чата; ревьюер Grok сохраняется внутри цикла и не исполняет задание. После `new-launch` первое ревью открывает новый чат. [Привязка чатов и восстановление](launch.md#привязка-чатов) обязательны для управляющего; [CLI](../../scripts/README.md#управляемая-приёмка) ведёт счётчики и приёмку.

«Продолжай» восстанавливает текущую попытку и чат. Только отдельное поручение начать заново после отказа открывает новый бюджет через [new-launch](../../scripts/README.md#новый-запуск-после-отказа); сводки не перенумеровываются.

План: [plans/user-queue.json](plans/user-queue.json). Подробности: [.cursor/scripts/README.md](../../scripts/README.md).
