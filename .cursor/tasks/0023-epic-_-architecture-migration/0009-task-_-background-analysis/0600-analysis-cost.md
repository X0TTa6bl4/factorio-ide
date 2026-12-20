---
type: subtask
status: planned
priority: high
created: 2026-12-20
updated: 2026-12-20
parent: ./0000-background-analysis.md
predecessor: ./0500-autosave.md
---

# 0600. Стоимость ввода и принятия ответа

## Задание для Composer 2.5

На итоговом пути 0100–0500 подключи счётчики к рабочим экземплярам main и Worker. Сверь все восемь метрик п. 2 плана родителя.

Инструментировать на рабочих экземплярах main и Worker раздельно `configurationCheck, sectionVisits, fullTreeScans, fullGraphKeys, projectSerializations, topologyBuilds, contributionAggregations, viewModelFullBuilds`. `probeSectionBundles`, ключ графа, восстановление Worker-ответа и getter учитывать и в подготовке, и при применении. Проверять лёгкое обновление с 1 и 1000 сетями. При этом пробел обновляет текст и диапазоны изменившегося раздела, допустим один локальный запрос и нужные PAINT-узлы. Для движения каретки и повторного рендера — только чтение уже готовых результатов и локальное взаимодействие. На всех трёх путях ноль полных обходов/ключей/сериализаций/повторных топологий/агрегаций/полных проекций на main, ноль новых тяжёлых запросов. Убедиться в положительном контроле рабочим изменением порта и принятым тиком у владельцев соответствующих счётчиков. Новый тест не импортирует другой ES-модуль с уникальным query.

Перенеси BG-01 и лёгкий ввод из editor-input-ui-updates. Проверь положительные контроли, затем пробел, каретку, повторный render и получение результата для двух размеров. Запиши подписанные причины вызовов.

[Родительская задача 0009](./0000-background-analysis.md) · [Критерии](#критерии-приёмки) · [Тесты](#проверка) · [Обязательный перечень](#обязательные-проверки)

## Skills этого шага

- Работа — [layered-modules-architecture-ru](../../../skills/layered-modules-architecture-ru/SKILL.md).
- Проверка — [testing-ru](../../../skills/testing-ru/SKILL.md). Очередь ведёт управляющий по [work-orchestrator-ru](../../../skills/work-orchestrator-ru/SKILL.md) и [правилам ревью](../../../skills/sequential-task-launch/review.md).

## Контекст

Предшественник — [0500 · Черновик без повторного анализа](./0500-autosave.md). Начинай после его приёмки. См. [общие условия и сценарии](./0000-background-analysis.md#тест-кейсы-и-приёмка).

- CUT-06 — Рабочие счётчики main/Worker, объёмы 1 и 1000, граф стабилен.

## Результат

Есть сравнимые журналы по ревизии и потоку, подтверждена доступность редактора со старым DOM и описан адаптер для 0010.

## Границы

### Входит

- Проверки `test/performance/analysis-budget.test.mjs` и поведение по указанным ниже ID.

### Не входит

- Не включать полный прогон или парные замеры. Не менять API игрового тика.

## План

- [ ] TESTS. Подготовить тесты ниже. Предъявить RED по ожидаемой причине или контроль, выявляющий дефект. Остановиться и передать управляющему на ревью Grok.
- [ ] После TESTS PASS выполнить работу шага и подтвердить весь перечень GREEN. Изменённые проверки вернуть на TESTS.
- [ ] Передать результаты по ID на ревью IMPLEMENTATION. Передать управляющему сводку задачи после PASS.

## Критерии приёмки

- [ ] **CUT-06** (CUT-06.01, CUT-06.02, CUT-06.03). Проверить все восемь счётчиков по плану измерений и ревизиям, Main не повторяет анализ при обработке результата, нет stale-публикаций.

## Проверка

Для каждого автоматического ID подготовь отдельный тест с именем «ID — вход и действие» по строке таблицы. Сопоставь переносимые утверждения с [реестром](../pilot-test-inventory.md) по старому и новому имени. Включи новые файлы в область `network-panel` раннера 0002 и предъяви регистрацию в TESTS.

| Критерий | ID, уровень и источник | Что сделать | Вход и действие | Точное ожидание |
|---|---|---|---|---|
| CUT-06 | `CUT-06.01` · Performance smoke · `test/performance/analysis-budget.test.mjs` | Написать или перенести | На 1 и 1000 сетях проверить датчики штатных экземпляров рабочей сменой порта, полным входом и тиком | В журнале видны положительные операции владельцев с причиной и ревизией. Разделены main и Worker. Отсутствующий датчик не считается нулём |
| CUT-06 | `CUT-06.02` · Performance smoke · `test/performance/analysis-budget.test.mjs` | Написать или перенести | После готовности вставить пробел, дождаться ответа. Отдельно измерить движение каретки и повторный render | По всем восьми счётчикам соблюдён п. 2 плана. Пробел затрагивает один раздел, для каретки и render запросов 0. Нет новых тяжёлых запросов и повторного анализа на main |
| CUT-06 | `CUT-06.03` · Performance smoke · `test/performance/analysis-budget.test.mjs` | Написать или перенести | Проверить открытие, структурную правку и применение тяжёлого результата через catalog, followScheme и гидратацию | Не более одной штатной сериализации на полный запрос, повторных обходов при получении ответа и чтении 0. Метаданные владельца согласованы |

## Обязательные проверки

**Обязательные проверки для GREEN**

- `test/performance/analysis-budget.test.mjs` — CUT-06.01, CUT-06.02, CUT-06.03.

Полный прогон в этом шаге не назначен. Перед каждым запуском проверь завершение предыдущего и `docker ps --no-trunc`. Допустим один тестовый контейнер и сервер приложения. Замеры выполняй без конкурирующей нагрузки.

Обязательны все тесты в перечисленных файлах, включая ранее принятые случаи. Сначала добавь к команде `--list` и сверь точный состав без дублей. Случаи следующих шагов пока не добавляй.

```sh
./dev/f-logic test:select --file test/performance/analysis-budget.test.mjs \
  --file test/module/analysis-controller.test.mjs \
  --file test/integration/analysis-recovery.test.mjs \
  --file test/contract/analysis-graph.test.mjs \
  --file test/integration/analysis-worker.test.mjs \
  --file test/integration/analysis-draft.test.mjs \
  --file test/integration/analysis-ready.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/unit/editor/config-analysis-host.test.mjs \
  --file test/unit/editor/config-analysis-transfer.test.mjs \
  --file test/unit/editor/analysis-reuse.test.mjs \
  --file test/unit/editor/draft-store.test.mjs \
  --file test/unit/project/persistence.test.mjs \
  --file test/browser/background-project-analysis.test.mjs \
  --file test/browser/editor-input-ui-updates.test.mjs \
  --file test/browser/incremental-editor-paint.test.mjs \
  --file test/browser/combinator-run-index.test.mjs \
  --file test/browser/configure-page.test.mjs \
  --file test/browser/shared-run-cleanup.test.mjs \
  --file test/browser/draft-persistence.test.mjs \
  --file test/unit/editor/config-incremental.test.mjs
```

## Результаты по ID

Укажи версию, команду или ручное действие, профиль, фактический результат и ссылку на журнал в `media/` задачи. Пропуск или пустая выборка оставляют критерий открытым. Grok сверяет полноту и отсутствие противоречий с принятыми тестами. Управляющий указывает обе сводки Grok по [правилам родителя](./0000-background-analysis.md#обязательные-проверки) — `media/grok-0600-tests-NN.md` и `media/grok-0600-implementation-NN.md`, где `NN` — от `01` до `10` отдельно для каждого этапа.
