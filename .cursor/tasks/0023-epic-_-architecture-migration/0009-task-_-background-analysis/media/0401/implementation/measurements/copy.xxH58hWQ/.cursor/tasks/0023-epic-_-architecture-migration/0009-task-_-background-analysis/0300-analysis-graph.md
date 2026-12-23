---
type: subtask
status: done
priority: high
created: 2026-12-20
updated: 2026-12-20
parent: ./0000-background-analysis.md
predecessor: ./0200-worker-recovery.md
---

# 0300. Применение графа без повторного полного расчёта

## Задание для Composer 2.5

Возьми сценарии PUB-07, полные ответы Worker и реальные порты Analysis. Проверь источник метаданных при открытии проекта и структурных командах.

Проведи редактирование через контроллер. Сравни каждый принятый срез с независимым полным расчётом. Исключи повторные inspectSections, probeSectionBundles и анализ при гидратации на основном потоке.

[Родительская задача 0009](./0000-background-analysis.md) · [Критерии](#критерии-приёмки) · [Тесты](#проверка) · [Обязательный перечень](#обязательные-проверки)

## Skills этого шага

- Работа — [layered-modules-architecture-ru](../../../skills/layered-modules-architecture-ru/SKILL.md).
- Проверка — [testing-ru](../../../skills/testing-ru/SKILL.md). Очередь ведёт управляющий по [work-orchestrator-ru](../../../skills/work-orchestrator-ru/SKILL.md) и [правилам ревью](../../../skills/sequential-task-launch/review.md).

## Контекст

Предшественник — [0200 · Протокол Worker и восстановление после ошибки](./0200-worker-recovery.md). Начинай после его приёмки. См. [общие условия и сценарии](./0000-background-analysis.md#тест-кейсы-и-приёмка).

- BG-GRAPH — Наборы PUB-07 с одинаковыми мультимножествами сетей и разной принадлежностью.

## Результат

Подтверждена принадлежность портов и владельцев. При неизменном графе обновляются только затронутые метаданные.

## Границы

### Входит

- Проверки `test/contract/analysis-graph.test.mjs` и поведение по указанным ниже ID.

### Не входит

- Не включать стоимость эталонного расчёта в наблюдаемый рабочий путь.

## План

- [x] TESTS. Подготовить тесты ниже. RED `43/45` → `grok-0300-tests-01.md`. Остановиться перед IMPLEMENTATION.
- [x] После TESTS PASS выполнить работу шага и подтвердить весь перечень GREEN (**45/45**, IMP r01 → `grok-0300-implementation-01.md`).
- [x] Передать результаты по ID на ревью IMPLEMENTATION. Следующий шаг допускается после PASS.

## Критерии приёмки

- [x] **BG-GRAPH** (BG-GRAPH.01, BG-GRAPH.02). Граф/владелец по каждой валидной ревизии равен независимому полному oracle, rename обновляет метаданные без лишнего расчёта. Сверить id запроса и счётчики.

## Проверка

Для каждого автоматического ID подготовь отдельный тест с именем «ID — вход и действие» по строке таблицы. Сопоставь переносимые утверждения с [реестром](../pilot-test-inventory.md) по старому и новому имени. Включи новые файлы в область `network-panel` раннера 0002 и предъяви регистрацию в TESTS.

| Критерий | ID, уровень и источник | Что сделать | Вход и действие | Точное ожидание |
|---|---|---|---|---|
| BG-GRAPH | `BG-GRAPH.01` · Contract · `test/contract/analysis-graph.test.mjs` | Написать или перенести | Провести через порт Analysis перестановки PUB-07 и перенос выхода с неизменным набором имён | Для каждой принятой ревизии связи портов и событий равны независимому полному расчёту с тем же ID запроса |
| BG-GRAPH | `BG-GRAPH.02` · Contract · `test/contract/analysis-graph.test.mjs` | Написать или перенести | Переставить глобальных кандидатов с владельцем и без него, подтвердить rename блока | Владелец совпал с эталоном. Подтверждённый rename изменяет диапазон и подпись при прежнем ключе без лишнего расчёта |

## Обязательные проверки

**Обязательные проверки для GREEN**

- `test/contract/analysis-graph.test.mjs` — BG-GRAPH.01, BG-GRAPH.02.

Полный прогон в этом шаге не назначен. Перед каждым запуском проверь завершение предыдущего и `docker ps --no-trunc`. Допустим один тестовый контейнер и сервер приложения. Замеры выполняй без конкурирующей нагрузки.

Обязательны все тесты в перечисленных файлах, включая ранее принятые случаи. Сначала добавь к команде `--list` и сверь точный состав без дублей.

```sh
./dev/f-logic test:select --file test/contract/analysis-graph.test.mjs \
  --file test/module/analysis-controller.test.mjs \
  --file test/integration/analysis-recovery.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/unit/editor/analysis-reuse.test.mjs \
  --file test/unit/editor/config-incremental.test.mjs
```

## Результаты по ID

Принято по прежнему порядку. [TESTS PASS](./media/grok-0300-tests-01.md) и [IMPLEMENTATION PASS](./media/grok-0300-implementation-01.md), 45/45 по журналу Grok. Текущая регрессия входит в [общий план](./0500-tests.md).
