---
type: subtask
status: done
priority: high
created: 2026-12-24
updated: 2026-12-24
module: development-workflow
workflow: STRICT
parent: ./0000-configuration-fix.md
predecessor: ./0200-core.md
---

# 0300. Снимки и итоговая сверка

[Решение WF-01](../../../docs/v2/stage-10-contract.md#уточнение-wf-01-после-0001-обязательно-с-0013) · [Команды и доказательства](../../../docs/v2/stage-10-acceptance.md) · [Исходная задача](../0001-task-_-configuration/0000-configuration.md)

AC-03 — [W13-03. Неизменность снимков и доказательства](tests/W13-03.md)

После локального GREEN 0200 и check завершить фабрику снимков, исключить зависимость от постоянного счётчика, проверить полный цикл A/B. Итоговый GREEN — P(01) и P(13). Сверить доказательства 0200 и 0300 отдельно, приложить по A1–A6 ссылки на исходы и версию. Передать всю задачу на IMPLEMENTATION и повторный check. Изменение принятых проверок требует возврата на TESTS.

Каждая команда отдельно под внешним watchdog 180 с. Обозначения P по методике, NN=01 или 13. До прогона NOT_RUN.

## Результат IMPLEMENTATION (попытка 1)

- P(01): [p01-summary-attempt1.json](media/0000/implementation/p01-summary-attempt1.json), [logs/p01-0300-attempt1.log](media/0000/implementation/logs/p01-0300-attempt1.log), [p01-green.json](media/0000/implementation/p01-green.json) — GREEN, 6/6, ~1.18 с, код 0, лимит 180 с.
- P(13): [p13-summary-attempt1.json](media/0000/implementation/p13-summary-attempt1.json), [logs/p13-0300-attempt1.log](media/0000/implementation/logs/p13-0300-attempt1.log), [p13-green.json](media/0000/implementation/p13-green.json) — GREEN, 6/6, ~9.97 с, код 0.
- Сводка шага: [0300-green.json](media/0000/implementation/0300-green.json), [logs/0300-combined-attempt1.log](media/0000/implementation/logs/0300-combined-attempt1.log). A1–A6: конверт 7 полей без launch/snapshotPath; DENIED без чтения конфига; `workflow_v2/context.py` фабрика; отдельные GREEN/логи P(01) и P(13).
