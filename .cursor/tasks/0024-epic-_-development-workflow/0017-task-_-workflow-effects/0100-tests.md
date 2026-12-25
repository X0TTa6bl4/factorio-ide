---
type: subtask
status: done
priority: high
created: 2026-12-25
updated: 2026-12-26
module: development-workflow
workflow: STRICT
parent: ./0000-workflow-effects.md
---

# 0100. TESTS для 0017

[Корень](./0000-workflow-effects.md) · [Условия стенда](../0000-development-workflow.md#исправления-после-аудита) · [Контракт](../../../docs/v2/stage-10-contract.md) · [Эффекты](../../../docs/v2/stage-10-effects.md) · [Команды](../../../docs/v2/stage-10-acceptance.md)

- AC-01 — [W17-01 · Один коммит и восстановление](tests/W17-01.md)
- AC-02 — [W17-02 · Версионный допуск в next](tests/W17-02.md)
- AC-03 — [W17-03 · Статистика из журнала](tests/W17-03.md)

Создать .cursor/scripts/tests/test_w17.py, при необходимости w17_support.py и изолированные фикстуры. Методы test_W17_01…03, варианты a, b и далее с ID каждой мутации.  Применить правила переутверждения из карты эпика. На TESTS без правок продукта показать исходный RED либо чувствительность наблюдателя для каждого ID. Отдельно проверить, что фиктивный OK без эффекта не пройдёт. Передать таблицу покрытия и точный состав preview. До TESTS PASS остановиться.

Для W17-01 проверить прежние ожидания W04 через CLI, отдельно от локальных отрицательных контролей. Если положительный путь требует только close_ready, заменить его на проверку принятого эффекта в TESTS. Сохранить ID, отказы без доказательств и проверку отсутствия коммита. Не переделывать корректные отрицательные контроли из-за упоминания close_ready. В обоих случаях выполнить P(04) и включить его в регрессию. Использовать переутверждённые реальные доказательства 0016 для обоих PASS. В preview включить все изменённые проверки и зависимости.

## Выборки

- Локальная P(17,01) — `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w17.py' -v -k test_W17_01`.
- На TESTS и для всех новых вариантов — `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w17.py' -v`. Внешний лимит каждой новой выборки 600 с.
- Итоговый GREEN на 0300 — P(17), P(15), P(16), P(04), P(09), P(10), P(11). P(04) — 180 с, P(15) и P(16) — по 600 с. Для остальных команд действуют пределы карты исправлений.

## Повторная приёмка T17-B3 · запуск 2, ревью 7

По [10.5](../../../docs/v2/stage-10-acceptance.md) до реализации отдельно проверяем команду и чувствительность сравнения. `W17-02-a-command-before-close` передаёт senior и корректный документ для ещё открытого модуля M. Требуется `BLOCKED/module_not_complete` без изменения журнала. `unknown_command` доказывает отсутствие операции. Полный путь по-прежнему требует два PASS, реальный close M, коммит и done. При первом next ожидаются пакет с тем же digest и запрос согласования. В конверте CLI 10.3 он выражается как `WAIT`, exit 0, action `ARCHITECTURE_REQUIRED`, reason `module_acceptance_pending`. Прежний порт W10 сохраняет свою форму ответа. Независимую B выдаём на отдельном стенде следующим next, не занимаем слот B в положительном маршруте до допуска A.

[Первичный прогон Codex](media/0000/tests/runs/0100/7-w17/run-summary.json) показал отдельные причины отказов для close, architecture и stats. P(04), P(09), P(10) прошли. Перед повторной проверкой P(11) и P(17) выровнены цепочка событий W11, expectedSeq для чтения и снимок журнала до отказа при чужом эпике. Пробный пересекающийся запуск с занятым контейнером в приёмку не входит.

## Результаты (launch 1, попытка 1)

- P(17): 32.3 с / 600 с, exit 1 — ожидаемый RED (close_ready без Git/done; stats принимает eventsPath). Лог: [unittest-w17.log](media/0000/tests/runs/0100/1-w17/unittest-w17.log).
- P(04): 5.8 с / 180 с, exit 1 — W04-01-b (продукт, test_w04 не менялся). Лог: [unittest-w04.log](media/0000/tests/runs/0100/1-w17/unittest-w04.log).
- Таблица покрытия: [contract-coverage.md](media/0000/tests/contract-coverage.md).
- Сводка JSON: [run-summary.json](media/0000/tests/runs/0100/1-w17/run-summary.json).

## Результаты (launch 1, попытка 6)

- P(17): 144.805 с / 600 с, exit 1 — RED: close_ready; обрыв `c` не достигает коммита; все `W17-02-a/b/c/x` требуют close M до пакета и architecture и падают на close_ready; stats `events_path` и внешний `stats_ready`; architecture- и stats-контроль падают на RED. `W17-01-b-missing-tests` ok. Лог: [unittest-w17.log](media/0000/tests/runs/0100/6-w17/unittest-w17.log).
- P(04): 5.562 с / 180 с, exit 0 — GREEN. [unittest-w04.log](media/0000/tests/runs/0100/6-w17/unittest-w04.log).
- P(11): 0.332 с / 180 с, exit 1 — только `W11-03-cli` (`events_path`). [unittest-w11.log](media/0000/tests/runs/0100/6-w17/unittest-w11.log).
- Таблица покрытия: [contract-coverage.md](media/0000/tests/contract-coverage.md).
- Сводка JSON: [run-summary.json](media/0000/tests/runs/0100/6-w17/run-summary.json).

## Результаты (launch 1, попытка 5)

- P(17): 148.184 с / 600 с, exit 1 — RED: close_ready; обрыв `c` не достигает коммита; architecture `unknown_command`; `W17-02-a/x` не вызывают next до close M и падают на close_ready; stats `events_path` и внешний `stats_ready`; architecture- и stats-контроль падают на RED. Лог: [unittest-w17.log](media/0000/tests/runs/0100/5-w17/unittest-w17.log).
- P(04): 5.613 с / 180 с, exit 0 — GREEN. [unittest-w04.log](media/0000/tests/runs/0100/5-w17/unittest-w04.log).
- P(11): 0.348 с / 180 с, exit 1 — только `W11-03-cli` (`events_path`). [unittest-w11.log](media/0000/tests/runs/0100/5-w17/unittest-w11.log).
- Таблица покрытия: [contract-coverage.md](media/0000/tests/contract-coverage.md).
- Сводка JSON: [run-summary.json](media/0000/tests/runs/0100/5-w17/run-summary.json).

## Результаты (launch 1, попытка 4)

- P(17): 149.8 с / 600 с, exit 1 — RED: close_ready; обрыв `c` не достигает коммита; architecture `unknown_command` / нет `ARCHITECTURE_REQUIRED`; stats `events_path` и внешний `stats_ready`; sensitivity stats падает, пока внешний файл принимается. Лог: [unittest-w17.log](media/0000/tests/runs/0100/4-w17/unittest-w17.log).
- P(04): 5.4 с / 180 с, exit 0 — GREEN. [unittest-w04.log](media/0000/tests/runs/0100/4-w17/unittest-w04.log).
- P(11): 0.3 с / 180 с, exit 1 — только `W11-03-cli` (`events_path`). [unittest-w11.log](media/0000/tests/runs/0100/4-w17/unittest-w11.log).
- Таблица покрытия: [contract-coverage.md](media/0000/tests/contract-coverage.md).
- Сводка JSON: [run-summary.json](media/0000/tests/runs/0100/4-w17/run-summary.json).

## Результаты (launch 1, попытка 3)

- P(17): ~68 с / 600 с, exit 1 — RED (close_ready; stats events_path / внешний OK; architecture; sensitivity stats падает при OK eventsPath). Лог: [unittest-w17.log](media/0000/tests/runs/0100/3-w17/unittest-w17.log).
- P(04): exit 0 — GREEN. [unittest-w04.log](media/0000/tests/runs/0100/3-w17/unittest-w04.log).
- P(11): exit 1 — `W11-03-cli` RED (`events_path` до чтения журнала); остальные OK. [unittest-w11.log](media/0000/tests/runs/0100/3-w17/unittest-w11.log).
- Сводка: [run-summary.json](media/0000/tests/runs/0100/3-w17/run-summary.json).

## Результаты (launch 2, попытка 2, 8-stats · return-tests W17-03)

После return с IMPLEMENTATION №1: исправлены `require_overlap` (`W17-03-a-json` True, `W17-03-a-dedupe` False), усилена сверка длительностей, добавлен `W17-03-a-paired-duration`. Продукт не менялся.

- P(17): 160.598 с / 600 с, exit 0 — GREEN: 7 methods, 0 FAIL; `W17-03-a-dedupe-requestId`, `W17-03-a-json-markdown-seq`, `W17-03-a-paired-duration` и остальные подтесты — ok. Лог: [unittest-w17.log](media/0000/tests/runs/0100/8-stats/unittest-w17.log).
- P(04)/P(09)/P(10)/P(11): не перезапускались; последние доказательства — [7-confirm](media/0000/tests/runs/0100/7-confirm/) и серия IMPLEMENTATION `0300/1-effects` (P(11) GREEN).
- Сводка: [run-summary.json](media/0000/tests/runs/0100/8-stats/run-summary.json).
- Таблица покрытия: [contract-coverage.md](media/0000/tests/contract-coverage.md).

## Результаты (launch 2, попытка 1, подтверждение 7-confirm)

- P(17): 150.258 с / 600 с, exit 1 — RED: 32 FAIL; `W17-01-b-missing-tests-review-pass` и контроли close/stats sensitivity/fake-OK — ok; `W17-02-a-command-before-close` — `unknown_command` (целевой `BLOCKED/module_not_complete`); остальные `W17-02-*` и sensitivity-runtime — `close_ready` на подготовке close M; stats — `events_path` / внешний `stats_ready`. Лог: [unittest-w17.log](media/0000/tests/runs/0100/7-confirm/unittest-w17.log).
- P(11): 0.626 с / 180 с, exit 1 — только `W11-03-cli` (`events_path`). Лог: [unittest-w11.log](media/0000/tests/runs/0100/7-confirm/unittest-w11.log).
- P(04), P(09), P(10): без перезапуска — совпадение входов с [7-w17](media/0000/tests/runs/0100/7-w17/run-summary.json) (mtime `test_w04`/`test_w09`/`test_w10` до прогона Codex; `test_w17`/`w17_support` — 01:25, прогон 01:26). Логи: [7-w17/](media/0000/tests/runs/0100/7-w17/).
- Сводка: [run-summary.json](media/0000/tests/runs/0100/7-confirm/run-summary.json), preview: [preview-computed.json](media/0000/tests/runs/0100/7-confirm/preview-computed.json) (39 путей, `preview` CLI не вызывался).
- Таблица покрытия: [contract-coverage.md](media/0000/tests/contract-coverage.md).

## Результаты (launch 1, попытка 2)

- P(17): 50.9 с / 600 с, exit 1 — RED: 14 FAIL (9×W17-01 заглушка close_ready; 3×W17-02-b unknown_command; W17-03-a events_path; W17-03-b stats_ready на внешнем файле). Sensitivity и fake-OK контроли — ok. Лог: [unittest-w17.log](media/0000/tests/runs/0100/2-w17/unittest-w17.log).
- P(04): 4.7 с / 180 с, exit 0 — GREEN после переутверждения `W04-01-b` (`requireManifestBeforeImpl` в стенде). Лог: [unittest-w04.log](media/0000/tests/runs/0100/2-w17/unittest-w04.log).
- P(09): 1.7 с, P(10): 0.06 с, P(11): 0.24 с — exit 0. Логи: [2-w17/](media/0000/tests/runs/0100/2-w17/).
- Таблица покрытия: [contract-coverage.md](media/0000/tests/contract-coverage.md) (обновлена).
- Сводка JSON: [run-summary.json](media/0000/tests/runs/0100/2-w17/run-summary.json).
