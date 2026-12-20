---
type: subtask
status: planned
priority: high
created: 2026-12-20
updated: 2026-12-20
parent: ./0000-retire-pilot-tests.md
predecessor: ./0200-retire-renderer.md
---

# 0300. Снятие прежних тестовых маршрутов и полная сверка

## Задание для Composer 2.5

Возьми принятые результаты 0100 и 0200, проверенные замены, старый preload и маршруты исполнения. Убедись, что снятие не оставит без входа ни один потребитель.

Удали только подтверждённые дубли, неиспользуемые helpers и пилотные legacy-профили. Проверь карту --changed, состав и фактическое исполнение после очистки. Сохрани карту исключений и результатов для 0012.

[Родительская задача 0011](./0000-retire-pilot-tests.md) · [Критерии](#критерии-приёмки) · [Тесты](#проверка) · [Обязательный перечень](#обязательные-проверки)

## Skills этого шага

- Работа — [layered-modules-architecture-ru](../../../skills/layered-modules-architecture-ru/SKILL.md).
- Проверка — [testing-ru](../../../skills/testing-ru/SKILL.md). Очередь ведёт управляющий по [work-orchestrator-ru](../../../skills/work-orchestrator-ru/SKILL.md) и [правилам ревью](../../../skills/sequential-task-launch/review.md).

## Контекст

Предшественник — [0200 · Снятие прежней панели и её адаптера](./0200-retire-renderer.md). Начинай после его приёмки. См. [общие условия и сценарии](./0000-retire-pilot-tests.md#тест-кейсы-и-критерии).

## Результат

У пилота нет неучтённых проверок и прежних скрытых профилей. Зелёный полный набор на очищенном дереве и сверка до/после доступны для приёмки.

## Границы

### Входит

- Проверки RET-03.02 и подтверждающие их материалы.

### Не входит

- Не превращать оставшиеся чужие области в задачи этой волны и не выполнять сравнительную серию.

## План

- [ ] TESTS. Сверить исходные доказательства и предъявить методику с положительным и отрицательным контролем. Остановиться и передать управляющему на ревью Grok.
- [ ] После TESTS PASS выполнить работу шага и подтвердить весь перечень GREEN. Изменённые проверки вернуть на TESTS.
- [ ] Передать результаты по ID на ревью IMPLEMENTATION. Передать управляющему сводку задачи после PASS.

## Критерии приёмки

- [ ] **RET-03** (RET-03.02). Скрытых legacy-профилей пилота 0. Для других областей сохранены состав и режим. Охрана c8 и структура проходят. Сравнительных серий нет.

## Проверка

Используй принятые проверки без дублирования. Для каждого ID укажи файл, имя и результат либо точный источник наблюдения. Пробел в покрытии верни на TESTS до приёмки.

| Критерий | ID, уровень и источник | Что сделать | Вход и действие | Точное ожидание |
|---|---|---|---|---|
| RET-03 | `RET-03.02` · Integration · Аудит | Сверить замены | После снятия маршрутов сравнить регистрации, --list и фактический полный лог с предыдущей версией | Скрытых legacy-профилей пилота 0. Для других областей сохранены состав и режим. Охрана c8 и структура проходят. Сравнительных серий нет |

## Обязательные проверки

**Обязательные проверки для GREEN**

- Аудит — RET-03.02.

Перед каждым запуском проверь завершение предыдущего и `docker ps --no-trunc`. Допустим один тестовый контейнер и сервер приложения. Замеры выполняй без конкурирующей нагрузки.

После снятия маршрутов проверь `./dev/f-logic test:select --changed pages/configure/page.js --list` по карте рабочего входа. Неизвестный путь разрешён только с `--list`.

**Проверки предшественников.** Обязательны целиком перечисленные ниже файлы в итоговом реестре. Указанные ID должны обнаруживаться и проходить. RUN входит в проверку инфраструктуры полного прогона, остальные — в выборку панели.

| Задача | Файл | ID |
|---|---|---|
| 0002 | `test/unit/runner-selection.test.mjs` | RUN-01.01, RUN-01.02, RUN-01.03, RUN-02.01, RUN-02.02 |
| 0002 | `test/integration/runner-cli.test.mjs` | RUN-02.03, RUN-03.01, RUN-03.02 |
| 0002 | `test/integration/runner-browser.test.mjs` | RUN-04.01, RUN-04.02 |
| 0003 | `test/unit/architecture.test.mjs` | ARC-01.01, ARC-01.02, ARC-01.03 |
| 0003 | `test/module/workspace.test.mjs` | WS-01.01, WS-01.02, WS-02.01, WS-02.02, WS-03.01, WS-03.02, WS-04.01, WS-04.02, WS-05.01, WS-05.02 |
| 0004 | `test/module/publications.test.mjs` | PUB-01.01, PUB-01.02, PUB-02.01, PUB-02.02, PUB-03.01, PUB-03.02, PUB-04.01, PUB-04.02, PUB-05.01, PUB-05.02, PUB-07.01, PUB-07.02, PUB-09.01, PUB-09.02 |
| 0004 | `test/contract/publication-keys.test.mjs` | PUB-03.03, PUB-06.01, PUB-06.02 |
| 0004 | `test/performance/publication-budget.test.mjs` | PUB-08.01, PUB-08.02, PUB-08.03 |
| 0005 | `test/module/navigation.test.mjs` | NAV-01.01, NAV-01.02, NAV-02.01, NAV-02.02, NAV-03.01, NAV-03.02 |
| 0005 | `test/integration/navigation-browser.test.mjs` | NAV-04.01, NAV-04.02 |
| 0005 | `test/contract/navigation-targets.test.mjs` | NAV-05.01, NAV-05.02 |
| 0006 | `test/viewmodel/network-viewmodel.test.mjs` | VM-01.01, VM-01.02, VM-02.01, VM-02.02, VM-03.01, VM-03.02 |
| 0006 | `test/contract/projection-schema.test.mjs` | CT-01.01, CT-01.02, CT-02.01, CT-02.02, CT-03.01, CT-03.02 |
| 0006 | `test/performance/projection-budget.test.mjs` | VM-04.01, VM-04.02 |
| 0006 | `test/contract/projection-versions.test.mjs` | CT-04.01, CT-04.02, CT-04.03, CT-05.01, CT-05.02, CT-06.01, CT-06.02 |
| 0007 | `test/ui-component/network-widget.test.mjs` | UI-01.01, UI-01.02, UI-01.03, UI-02.01, UI-02.02, UI-03.01, UI-03.02, UI-04.01, UI-04.02, UI-04.03, UI-05.01, UI-05.02, UI-06.01, UI-06.02, UI-07.01, UI-07.02, UI-08.01, UI-08.02, UI-08.03 |
| 0008 | `test/integration/network-catalog.test.mjs` | CAT-01.01, CAT-01.02, CAT-02.01, CAT-02.02, CAT-03.01, CAT-03.02, CAT-04.01 |
| 0009 | `test/module/analysis-controller.test.mjs` | CUT-01.01, CUT-01.02, CUT-01.03 |
| 0009 | `test/integration/analysis-worker.test.mjs` | CUT-02.01, CUT-02.02, CUT-02.03 |
| 0009 | `test/integration/analysis-recovery.test.mjs` | CUT-03.01, CUT-03.02, CUT-03.03 |
| 0009 | `test/performance/analysis-budget.test.mjs` | CUT-06.01, CUT-06.02, CUT-06.03 |
| 0009 | `test/integration/analysis-draft.test.mjs` | BG-DRAFT.01, BG-DRAFT.02, BG-DRAFT.03, BG-DRAFT.04, BG-DRAFT.05 |
| 0009 | `test/integration/analysis-ready.test.mjs` | BG-READY.01, BG-READY.02 |
| 0009 | `test/contract/analysis-graph.test.mjs` | BG-GRAPH.01, BG-GRAPH.02 |
| 0010 | `test/e2e/network-editor.test.mjs` | CUT-04.01, CUT-04.02, CUT-04.03, CUT-05.01, CUT-05.02, CUT-05.03, CUT-07.01, CUT-07.02, CUT-07.03, CUT-09.01, CUT-09.02 |
| 0010 | `test/performance/network-chain.test.mjs` | CUT-08.01, CUT-08.02, CUT-08.03 |

Перед целевым прогоном выполни `./dev/f-logic test:select --area network-panel --list`. Сверь весь результат с приведёнными файлами и включёнными в область именованными заменами [реестра](../pilot-test-inventory.md). Зафиксируй точное множество в TESTS. Все выбранные кейсы обязательны.

**Рубеж полного прогона.** Каждая из следующих команд обязательна один раз на принимаемой версии. Быстрый набор — все зарегистрированные быстрые Node-тесты по RUN-01. Полный — весь детерминированный реестр с учётом подтверждённых переносов, включая Performance smoke, структуру и охрану c8. Отдельные профили в него не входят. Для сверки возьми [исходные файлы](../0001-task-_-pilot-baseline/media/discovery-registry-isolated-snapshot.json) и [имена проверок](../0001-task-_-pilot-baseline/media/discovery-executable.json) из 0001. По каждой строке укажи фактический результат или согласованную замену с её результатом, включая параметризованные проверки. Новые файлы и кейсы также обязательны.

```sh
./dev/f-logic test:select --area network-panel
./dev/f-logic test
./dev/f-logic test:full
```

## Результаты по ID

Укажи версию, команду или ручное действие, профиль, фактический результат и ссылку на журнал в `media/` задачи. Пропуск или пустая выборка оставляют критерий открытым. Grok сверяет полноту и отсутствие противоречий с принятыми тестами. Управляющий указывает обе сводки Grok по [правилам родителя](./0000-retire-pilot-tests.md#обязательные-проверки) — `media/grok-0300-tests-NN.md` и `media/grok-0300-implementation-NN.md`, где `NN` — от `01` до `10` отдельно для каждого этапа.
