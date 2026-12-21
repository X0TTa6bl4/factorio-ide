---
type: subtask
status: done
priority: high
created: 2026-12-20
updated: 2026-12-20
parent: ./0000-background-analysis.md
predecessor: ./0100-analysis-deadline.md
---

# 0200. Протокол Worker и восстановление после ошибки

## Задание для Composer 2.5

Используй host, transfer и настоящий обработчик сообщений с управляемым транспортом. Учитывай локальный check-section и полный inspect-project.

Введи версионный конверт A3 и восстановление актуального снимка. Перенеси host/transfer и замени старые ожидания тяжёлого main fallback по принятому решению. Явный sync проверь отдельно. Сохрани structuredClone.

[Родительская задача 0009](./0000-background-analysis.md) · [Критерии](#критерии-приёмки) · [Тесты](#проверка) · [Обязательный перечень](#обязательные-проверки)

## Skills этого шага

- Работа — [layered-modules-architecture-ru](../../../skills/layered-modules-architecture-ru/SKILL.md).
- Проверка — [testing-ru](../../../skills/testing-ru/SKILL.md). Очередь ведёт управляющий по [work-orchestrator-ru](../../../skills/work-orchestrator-ru/SKILL.md) и [правилам ревью](../../../skills/sequential-task-launch/review.md).

## Контекст

Предшественник — [0100 · Контроллер ревизий и срок расчёта](./0100-analysis-deadline.md). Начинай после его приёмки. См. [общие условия и сценарии](./0000-background-analysis.md#тест-кейсы-и-приёмка).

- CUT-03 — Контролируемые ошибки транспорта и поздний ответ A, затем сессия B.

## Результат

Ошибки запуска и доставки, двойной сбой, поздние сообщения и отмена имеют проверенные исходы. Редактирование не блокируется.

## Границы

### Входит

- Проверки `test/integration/analysis-recovery.test.mjs` и поведение по указанным ниже ID.

### Не входит

- Не менять формат сохранения и не внедрять поток текстовых дельт. Рабочую страницу подключает 0400.

## План

- [x] TESTS. Подготовить тесты ниже. Предъявить RED по ожидаемой причине или контроль, выявляющий дефект. Остановиться и передать управляющему на ревью Grok.
- [x] После TESTS PASS выполнить работу шага и подтвердить весь перечень GREEN. Изменённые проверки вернуть на TESTS.
- [x] Передать результаты по ID на ревью IMPLEMENTATION (r02 → `grok-0200-implementation-02.md`). Следующий шаг допускается после PASS.

## Критерии приёмки

- [x] **CUT-03** (CUT-03.01, CUT-03.02, CUT-03.03). Одно пересоздание на эпизод, валидный ответ восстанавливает, повторный сбой даёт unavailable с доступным вводом, main fallback 0; A не применяется к B. Реальный Worker подтверждён CUT-02, точная гонка управляемая.

## Проверка

Для каждого автоматического ID подготовь отдельный тест с именем «ID — вход и действие» по строке таблицы. Сопоставь переносимые утверждения с [реестром](../pilot-test-inventory.md) по старому и новому имени. Включи новые файлы в область `network-panel` раннера 0002 и предъяви регистрацию в TESTS. При смене ожиданий A3 обнови config-analysis-host и config-analysis-transfer в том же TESTS. Сохрани structuredClone и восстановление. Автоматический тяжёлый fallback запрещён.

| Критерий | ID, уровень и источник | Что сделать | Вход и действие | Точное ожидание |
|---|---|---|---|---|
| CUT-03 | `CUT-03.01` · Integration · `test/integration/analysis-recovery.test.mjs` | Написать или перенести | По отдельности вызвать DataCloneError при отправке и ошибку Worker. Доставить корректный ответ новому поколению | Сняты старые слушатели, запросы отменены, одно пересоздание и один актуальный снимок, ready. Следующий независимый сбой открывает новый эпизод |
| CUT-03 | `CUT-03.02` · Integration · `test/integration/analysis-recovery.test.mjs` | Написать или перенести | Сорвать восстановление до подтверждения. Отдельно запустить без Worker в рабочем режиме | unavailable, ввод доступен, выполнение старого плана отклонено, повторов в цикле и main fallback 0. Явный повтор или новая сессия могут восстановиться |
| CUT-03 | `CUT-03.03` · Integration · `test/integration/analysis-recovery.test.mjs` | Написать или перенести | Сменить A на B до ответа. Для B по одному испортить generation, requestId, sessionId, scope, sourceRevision, treeRevision, dependencyRevision и graphKey. Повторить принятый ответ | Чужие, повторные и устаревшие сообщения не меняют состояние B. Поздний ответ A не порождает восстановление B |

## Обязательные проверки

**Обязательные проверки для GREEN**

- `test/integration/analysis-recovery.test.mjs` — CUT-03.01, CUT-03.02, CUT-03.03.

Полный прогон в этом шаге не назначен. Перед каждым запуском проверь завершение предыдущего и `docker ps --no-trunc`. Допустим один тестовый контейнер и сервер приложения. Замеры выполняй без конкурирующей нагрузки.

Обязательны все тесты в перечисленных файлах, включая ранее принятые случаи. Сначала добавь к команде `--list` и сверь точный состав без дублей.

```sh
./dev/f-logic test:select --file test/integration/analysis-recovery.test.mjs \
  --file test/module/analysis-controller.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/unit/editor/config-analysis-host.test.mjs \
  --file test/unit/editor/config-analysis-transfer.test.mjs
```

## Результаты по ID

Принято по прежнему порядку. [TESTS PASS](./media/grok-0200-tests-02.md) и [IMPLEMENTATION PASS](./media/grok-0200-implementation-02.md), 43/43 по журналу Grok. Текущая регрессия входит в [общий план](./0500-tests.md).
