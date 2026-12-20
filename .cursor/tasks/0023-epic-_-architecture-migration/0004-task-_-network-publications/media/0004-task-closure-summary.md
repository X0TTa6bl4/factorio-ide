# 0004 — сводка закрытия задачи «Публикации Networks и Simulation»

**Задача:** [0000-network-publications.md](../0000-network-publications.md)  
**Родитель:** [0023 architecture migration](../../0000-architecture-migration.md)  
**Предшественник:** [0003 Workspace boundaries](../../../0003-task-_-workspace-boundaries/0000-workspace-boundaries.md)  
**Дата сводки:** 2026-12-20  
**Статус задачи в YAML:** не менялся (закрытие фиксирует управляющий).

Все шаги **0100–0500** прошли этапы **TESTS PASS** и **IMPLEMENTATION PASS** (последняя сводка Grok по дельте: [grok-0500-implementation-01.md](./grok-0500-implementation-01.md)).

---

## Шаги и критерии

| Шаг | Задание | Критерии (ID) | Grok IMPLEMENTATION (PASS) | Evidence / GREEN |
|---|---|---|---|---|
| **0100** | [0100-identity.md](../0100-identity.md) | PUB-06.01/02, PUB-09.01/02 | [grok-0100-implementation-01.md](./grok-0100-implementation-01.md) | [0100-implementation-evidence.md](./0100-implementation-evidence.md) · **45/0** · [publication-identity-green.log](./publication-identity-green.log) |
| **0200** | [0200-connections.md](../0200-connections.md) | PUB-03.01–03 | [grok-0200-implementation-03.md](./grok-0200-implementation-03.md) *(verify после TESTS r02)* | [0200-implementation-evidence.md](./0200-implementation-evidence.md) · **48/0** · [publication-connections-green.log](./publication-connections-green.log) |
| **0300** | [0300-graph-slices.md](../0300-graph-slices.md) | PUB-04.01/02, PUB-07.01/02 | [grok-0300-implementation-01.md](./grok-0300-implementation-01.md) | [0300-implementation-evidence.md](./0300-implementation-evidence.md) · **63/0** · [publication-graph-slices-green.log](./publication-graph-slices-green.log) |
| **0400** | [0400-channel-values.md](../0400-channel-values.md) | PUB-01.01/02, PUB-02.01/02 | [grok-0400-implementation-01.md](./grok-0400-implementation-01.md) | [0400-implementation-evidence.md](./0400-implementation-evidence.md) · **66/0** · [publication-channel-values-green.log](./publication-channel-values-green.log) |
| **0500** | [0500-publication-delta.md](../0500-publication-delta.md) | PUB-05.01/02, PUB-08.01–03 | [grok-0500-implementation-01.md](./grok-0500-implementation-01.md) | [0500-implementation-evidence.md](./0500-implementation-evidence.md) · **133/0** · [publication-delta-green.log](./publication-delta-green.log) |

**Примечание по 0200:** первая попытка IMPLEMENTATION ([grok-0200-implementation-01.md](./grok-0200-implementation-01.md)) получила CHANGES_REQUIRED из‑за расхождения с frozen TESTS; закрытие — после TESTS review 2 и verify [grok-0200-implementation-03.md](./grok-0200-implementation-03.md).

---

## Модули `publications` (итоговые пути)

Каталог приложения: `src/modules/publications/application/`

| Файл | Шаг | Назначение |
|---|---|---|
| [identity.mjs](../../../../../src/modules/publications/application/identity.mjs) | 0100 | A1/A2: `networkKeyId`, `buildSourceTargetIndex`, `publicationStableTargets`, `resolvePublicationTarget`, … |
| [connections.mjs](../../../../../src/modules/publications/application/connections.mjs) | 0200 | `buildPublicationConnections`, `resolvePublicationPortBinding`, `publicationNavigationTargets` |
| [graph-slices.mjs](../../../../../src/modules/publications/application/graph-slices.mjs) | 0300 | Подтверждённые срезы графа vs полный preview (`publicationGraphRefresh`, `publicationWireSliceMatchesFull`, …) |
| [channel-values.mjs](../../../../../src/modules/publications/application/channel-values.mjs) | 0400 | Итог и вклады на границе тика (`publicationChannelAtBoundary`, история/overflow, …) |
| [publication-delta.mjs](../../../../../src/modules/publications/application/publication-delta.mjs) | 0500 | Подготовка публикации, кеш подписчиков, order/current, функции PUB-05/08 |
| [publication-metrics.mjs](../../../../../src/modules/publications/application/publication-metrics.mjs) | 0500 | Счётчики на `Simulation` (`readPublicationMetrics`, `note*`) |

**Смежная интеграция (не отдельные модули publications):**

- `src/section-compile.js` — `createSectionRun().publication`, `contributors`, prepare после `step`, `run.simulation`, связка с дельтой (0100 wire id · 0200 outputLinks · 0500).
- `src/runtime.js` — `historyCaptures` / `runtimeCapture` на `#recordCommit` (0500).
- `src/config-editor.js` — путь `publication()` для smoke PUB-08 (config-editor); полное выравнивание с section-run — вне объёма 0004.

**Тесты и фикстуры:** `test/module/publications.test.mjs`, `test/performance/publication-budget.test.mjs`, `test/contract/publication-keys.test.mjs`, `test/fixtures/publications/` (oracle без импорта продукта по шагам).

**Реестр раннера 0002:** область `network-panel` — см. [dev/runner-test-registry.mjs](../../../../../dev/runner-test-registry.mjs) (в т.ч. `publication-budget.test.mjs` с 0500).

---

## Обязательные перечни GREEN по шагам

Команды — через `./dev/f-logic test:select` (Docker). Фактические журналы — в `media/` соответствующего шага.

### 0100 — **45** тестов

```sh
./dev/f-logic test:select --file test/contract/publication-keys.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs
```

### 0200 — **48** тестов

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs
```

### 0300 — **63** теста

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/incremental-topology.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs
```

### 0400 — **66** тестов

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/signal-contributors.test.mjs \
  --file test/unit/runtime/history.test.mjs \
  --file test/unit/runtime/tick.test.mjs
```

### 0500 — **133** теста *(итоговый обязательный перечень задачи 0004)*

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/performance/publication-budget.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/incremental-topology.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/signal-contributors.test.mjs \
  --file test/unit/project/wire-scope.test.mjs \
  --file test/unit/runtime/history.test.mjs \
  --file test/unit/runtime/tick.test.mjs
```

Итоговый прогон на момент закрытия шага 0500: **133 pass / 0 fail** ([publication-delta-green.log](./publication-delta-green.log)).

---

## Grok TESTS (справочно)

| Шаг | Финальный TESTS PASS |
|---|---|
| 0100 | [grok-0100-tests-01.md](./grok-0100-tests-01.md) |
| 0200 | [grok-0200-tests-02.md](./grok-0200-tests-02.md) |
| 0300 | [grok-0300-tests-01.md](./grok-0300-tests-01.md) |
| 0400 | [grok-0400-tests-01.md](./grok-0400-tests-01.md) |
| 0500 | [grok-0500-tests-01.md](./grok-0500-tests-01.md) |

---

## Известные ограничения и следующие эпики

1. **DOM и панель (0010 / 0011).** В [0000](../0000-network-publications.md) зафиксировано: сквозная цепочка с DOM, переключение рабочей панели сетей и снятие legacy UI — **не входят в 0004**; проверки браузерного раскрытия и виджета остаются в 0007 / 0010. Публикации готовы для потребителей **без DOM** (module/contract/performance smoke).

2. **Workspace 0003.** Контракт `publicationOrder` / принятие публикаций проверяется в модульных сценариях (`workspace.test.mjs` в перечне 0500) и оракулах; полное связывание продуктового Workspace с `publication-delta` — зона последующих задач миграции.

3. **ViewModel 0006 / Networks 0005.** Потребители индекса и подписей описаны в родительском контракте; реализация UI-проекции и полной подписки на дельту — после 0004.

4. **Производительность в браузере.** PUB-08 — **performance smoke** в Node (`test/performance/publication-budget.test.mjs`), не тайминги UI и не Worker; масштабируемый путь и перенос в Worker — отдельная задача **0009** (см. [0000](../0000-network-publications.md), владельцы срезов графа).

5. **Два пути запуска.** Section-run (`createSectionRun`) — основной интегрированный путь; config-editor участвует в PUB-08.01 как допустимый второй источник публикации; паритет всех счётчиков и дельты в config-editor не требовался в 0004.

6. **Полный прогон `network-panel` / `test:full`.** Закрытие шагов опирается на **обязательные перечни** по каждому шагу; отдельный полный CI-прогон всей области при закрытии корня 0004 [не назначен](../0000-network-publications.md#обязательные-проверки) (управляющий может запустить по политике эпика).

---

## Передача управляющему

- Все критерии PUB-01…09, покрытые шагами 0100–0500, имеют GREEN по финальным перечням выше.
- Продуктовые заглушки TESTS заменены реализацией в шести файлах `application/` + интеграция в `section-compile.js` / `runtime.js`.
- Артефакты ревью и журналы прогонов — в [media/](./) задачи 0004.
- Коммит и смена `status` задачи в этом поручении **не выполнялись**.

**Следующий логический рубеж по миграции:** потребители (0005/0006) и приёмка UI/DOM (0010+), без дублирования работы 0004.