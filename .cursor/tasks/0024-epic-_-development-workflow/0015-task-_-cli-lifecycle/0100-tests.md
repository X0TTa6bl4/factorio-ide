---
type: subtask
status: done
priority: high
created: 2026-12-25
updated: 2026-12-25
module: development-workflow
workflow: STRICT
parent: ./0000-cli-lifecycle.md
---

# 0100. TESTS для 0015

[Корень](./0000-cli-lifecycle.md) · [Условия стенда](../0000-development-workflow.md#исправления-после-аудита) · [Контракт](../../../docs/v2/stage-10-contract.md) · [Эффекты](../../../docs/v2/stage-10-effects.md) · [Команды](../../../docs/v2/stage-10-acceptance.md)

- AC-01 — [W15-01 · Назначение по утверждённой версии](tests/W15-01.md)
- AC-02 — [W15-02 · Бюджет и независимое решение](tests/W15-02.md)
- AC-03 — [W15-03 · Восстановление без повторной выдачи](tests/W15-03.md)

Создать .cursor/scripts/tests/test_w15.py, при необходимости w15_support.py и изолированные фикстуры. Методы test_W15_01…03, варианты a, b и далее с ID каждой мутации.  Применить правила переутверждения из карты эпика. На TESTS без правок продукта показать исходный RED либо чувствительность наблюдателя для каждого ID. Отдельно проверить, что фиктивный OK без эффекта не пройдёт. Передать таблицу покрытия и точный состав preview. До TESTS PASS остановиться.

## Выборки

- Локальная P(15,01) — `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w15.py' -v -k test_W15_01`.
- На TESTS и для всех новых вариантов — `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w15.py' -v`. Внешний лимит каждой новой выборки 600 с.
- Итоговый GREEN на 0300 — P(15), P(03), P(04), P(05), P(08), BASE. Для остальных команд действуют пределы карты исправлений.

## Дополнение к запуску 2

- I15-B1. В принятом test_w05.py используется S22_CORE без импорта из w05_support. Подтвердить причину, исправить импорт в TESTS, выполнить P(05) целиком с лимитом 180 с. Проверить реальный ход W05-02-b до step-start, WAIT, submit и ревью. Не ослаблять ожидания. Ошибка имени сама по себе не является предметным RED. При другом дефекте сохранить исход по ID.
- I15-B2. Добавить варианты W15-02-d и W15-03-d/e через CLI V2. До реализации показать воспроизводимый RED или чувствительный контроль. Включить изменённые постановки, помощники и проверки в новый preview. Результаты запуска 2 хранить отдельно от текста принятого плана.

## История запуска 1

Исходные результаты — NOT_RUN.

Фактический прогон TESTS попытка 6: `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w15.py' -v`, лимит 600 с, 24.121 с, exit 1. Лог: [runs/0100/6-w15-r1/unittest.log](media/0000/tests/runs/0100/6-w15-r1/unittest.log). Переутверждение P(04)/P(05): [runs/0100/5-reapprove/](media/0000/tests/runs/0100/5-reapprove/) (файлы W04/W05 не менялись). Покрытие: [contract-coverage.md](media/0000/tests/contract-coverage.md). TESTS PASS не выставлялся.

## История запуска 2

Попытка 1 (review 7): [7-w15-r2/](media/0000/tests/runs/0100/7-w15-r2/). Попытка 2 (review 8): [8-w15-r2-l2/](media/0000/tests/runs/0100/8-w15-r2-l2/). Попытка 3 (review 9, T15-B12/B15/B16): [9-w15-r2-l3/](media/0000/tests/runs/0100/9-w15-r2-l3/) — P(05) 4.84 с exit 0; P(15) 115.0 с exit 1, 11 FAIL; [summary.json](media/0000/tests/runs/0100/9-w15-r2-l3/summary.json). Попытка 4 (review 10, T15-B12): [10-w15-r2-l4/](media/0000/tests/runs/0100/10-w15-r2-l4/) — P(05) 4.56 с exit 0; P(15) 114.50 с exit 1, 10 FAIL; [summary.json](media/0000/tests/runs/0100/10-w15-r2-l4/summary.json). TESTS PASS не выставлялся.
