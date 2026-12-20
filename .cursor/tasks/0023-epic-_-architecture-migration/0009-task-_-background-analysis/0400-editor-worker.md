---
type: subtask
status: planned
priority: high
created: 2026-12-20
updated: 2026-12-20
parent: ./0000-background-analysis.md
predecessor: ./0300-analysis-graph.md
---

# 0400. Подключение контроллера и готовность редактора

## Задание для Composer 2.5

Соедини входы страницы и Analysis через контроллер 0100–0300. Панель получает подтверждённые данные через временный адаптер старого DOM.

Переключи ввод, history, format, структурные команды, смену раздела, привязки и открытие. Сразу перенеси ожидания из BG, PAINT-04 и общих функций. Убери активные обращения к прежнему planner, адаптируй готовность стенда. Подтверди реальный Worker на обоих входах.

[Родительская задача 0009](./0000-background-analysis.md) · [Критерии](#критерии-приёмки) · [Тесты](#проверка) · [Обязательный перечень](#обязательные-проверки)

## Skills этого шага

- Работа — [layered-modules-architecture-ru](../../../skills/layered-modules-architecture-ru/SKILL.md).
- Проверка — [testing-ru](../../../skills/testing-ru/SKILL.md). Очередь ведёт управляющий по [work-orchestrator-ru](../../../skills/work-orchestrator-ru/SKILL.md) и [правилам ревью](../../../skills/sequential-task-launch/review.md).

## Контекст

Предшественник — [0300 · Применение графа без повторного полного расчёта](./0300-analysis-graph.md). Начинай после его приёмки. См. [общие условия и сценарии](./0000-background-analysis.md#тест-кейсы-и-приёмка).

- CUT-02 — Chromium штатный 1000 мс и реальный Worker, готовая схема.
- BG-READY — Старый DOM, обе рабочие точки входа, задержанный ответ предыдущей ревизии.

## Результат

Есть корреляция сообщения с принятой ревизией у всех потребителей. Старое ожидание не завершает свежий запрос, прежняя панель работоспособна.

## Границы

### Входит

- Проверки `test/integration/analysis-worker.test.mjs`, `test/integration/analysis-ready.test.mjs` и поведение по указанным ниже ID.

### Не входит

- Не менять DOM панели. Для управляемых задержек отделяй проверку гонки от рабочего Chromium.

## План

- [x] TESTS. Подготовить тесты ниже. RED **5/66** (CUT/BG) → `grok-0400-tests-01.md`. Остановиться перед IMPLEMENTATION.
- [ ] После TESTS PASS выполнить работу шага и подтвердить весь перечень GREEN. Изменённые проверки вернуть на TESTS.
- [ ] Передать результаты по ID на ревью IMPLEMENTATION. Следующий шаг допускается после PASS.

## Критерии приёмки

- [ ] **CUT-02** (CUT-02.01, CUT-02.02, CUT-02.03). Штатный Worker отвечает, новый граф публикуется после срока, диагностика/подсказки/старая панель получают ту же принятую ревизию, незавершённый порт не подтверждает удаление.
- [ ] **BG-READY** (BG-READY.01, BG-READY.02). Старый ответ не завершает ожидание. Готовность наступает для актуальной ревизии, обращения к прежнему планировщику отсутствуют.

## Проверка

Для каждого автоматического ID подготовь отдельный тест с именем «ID — вход и действие» по строке таблицы. Сопоставь переносимые утверждения с [реестром](../pilot-test-inventory.md) по старому и новому имени. Включи новые файлы в область `network-panel` раннера 0002 и предъяви регистрацию в TESTS.

| Критерий | ID, уровень и источник | Что сделать | Вход и действие | Точное ожидание |
|---|---|---|---|---|
| CUT-02 | `CUT-02.01` · Integration · `test/integration/analysis-worker.test.mjs` | Написать или перенести | В Chromium без fast изменить реальный порт. Наблюдать создание Worker, отправку и ответ с ID и временем | Запрос тяжёлого расчёта не раньше последнего ввода +1000 мс. Один принятый граф. Диагностика, подсказки, индекс и панель показывают одну актуальную ревизию |
| CUT-02 | `CUT-02.02` · Integration · `test/integration/analysis-worker.test.mjs` | Написать или перенести | После готового графа оставить порт незавершённым, затем исправить | Текст виден сразу, подтверждённая связь не удалена. Устаревшие значения не объявлены текущими. Валидная ревизия сменяет граф |
| CUT-02 | `CUT-02.03` · Integration · `test/integration/analysis-worker.test.mjs` | Написать или перенести | Дважды быстро править текст с настоящим Worker, проверить PAINT-04 | Свежие текст, caret, разметка и диагностика не откатываются ответом первой правки |
| BG-READY | `BG-READY.01` · Integration · `test/integration/analysis-ready.test.mjs` | Написать или перенести | Открыть / и /pages/configure/ через перенесённые функции готовности. После правки доставить старый ответ до свежего | Ожидание продолжается до нужной сессии и ревизии. Сеть в shared-run-cleanup непуста. Отсутствуют обращения к прежнему planner |
| BG-READY | `BG-READY.02` · Integration · `test/integration/analysis-ready.test.mjs` | Написать или перенести | Проверить реальные открытия без fast и адаптированный topology-debounce-timing на режимах 1000 и 0 | Оба режима явно различены, журнал привязан к ревизии, старые pendingRevision и recalcCount не служат условием готовности |

## Обязательные проверки

**Обязательные проверки для GREEN**

- `test/integration/analysis-worker.test.mjs` — CUT-02.01, CUT-02.02, CUT-02.03.
- `test/integration/analysis-ready.test.mjs` — BG-READY.01, BG-READY.02.

Полный прогон в этом шаге не назначен. Перед каждым запуском проверь завершение предыдущего и `docker ps --no-trunc`. Допустим один тестовый контейнер и сервер приложения. Замеры выполняй без конкурирующей нагрузки.

Обязательны все тесты в перечисленных файлах, включая ранее принятые случаи. Сначала добавь к команде `--list` и сверь точный состав без дублей. Случаи следующих шагов пока не добавляй.

```sh
./dev/f-logic test:select --file test/integration/analysis-worker.test.mjs \
  --file test/integration/analysis-ready.test.mjs \
  --file test/module/analysis-controller.test.mjs \
  --file test/integration/analysis-recovery.test.mjs \
  --file test/contract/analysis-graph.test.mjs \
  --file test/unit/editor/config-analysis-host.test.mjs \
  --file test/unit/editor/config-analysis-transfer.test.mjs \
  --file test/browser/background-project-analysis.test.mjs \
  --file test/browser/incremental-editor-paint.test.mjs \
  --file test/browser/combinator-run-index.test.mjs \
  --file test/browser/configure-page.test.mjs \
  --file test/browser/shared-run-cleanup.test.mjs
```

Для BG-READY сохраняются все шесть потребителей из раздела «Особые потребители» [реестра](../pilot-test-inventory.md), включая стенд ниже. Проверь отсутствие устаревших обращений в действующих исходниках и тестах. Сценарии с управляемым транспортом не заменяют рабочую проверку CUT-02.

**Совместимость стенда.** Один контрольный запуск из корня изолированной копии. Проверить новый источник готовности с прежним DOM. Не записывать в исторические media рабочего дерева. Это проверка работоспособности, сравнительные серии здесь не нужны.

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -v "$PWD:/workspace" -w /workspace -e EDITOR_TIMING_REPS=1 -e EDITOR_TIMING_WARMUP=0 f-logic-dev:1.56.1 node test/browser/performance/editor-timing/topology-debounce-timing.mjs
```

## Результаты по ID

Укажи версию, команду или ручное действие, профиль, фактический результат и ссылку на журнал в `media/` задачи. Пропуск или пустая выборка оставляют критерий открытым. Grok сверяет полноту и отсутствие противоречий с принятыми тестами. Управляющий указывает обе сводки Grok по [правилам родителя](./0000-background-analysis.md#обязательные-проверки) — `media/grok-0400-tests-NN.md` и `media/grok-0400-implementation-NN.md`, где `NN` — от `01` до `10` отдельно для каждого этапа.
