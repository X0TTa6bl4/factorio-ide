# 0006 — сводка закрытия задачи «ViewModel панели Сети»

**Задача:** [0000-network-viewmodel.md](../0000-network-viewmodel.md)  
**Родитель:** [0023 architecture migration](../../0000-architecture-migration.md)  
**Предшественник:** [0005 network navigation](../../0005-task-_-network-navigation/media/0005-task-closure-summary.md)  
**Дата сводки:** 2026-12-20  
**Статус задачи в YAML:** не менялся (закрытие фиксирует управляющий).

Все шаги **0100–0400** прошли этапы **TESTS PASS** и **IMPLEMENTATION PASS** (последняя сводка Grok по инкрементальной проекции: [grok-0400-implementation-01.md](./grok-0400-implementation-01.md)).

---

## Шаги и критерии

| Шаг | Задание | Критерии (ID) | Grok IMPLEMENTATION (PASS) | Evidence / GREEN |
|---|---|---|---|---|
| **0100** | [0100-snapshot.md](../0100-snapshot.md) | VM-01.01/02, VM-02.01/02 | [grok-0100-implementation-02.md](./grok-0100-implementation-02.md) | [0100-implementation-evidence-r02.md](./0100-implementation-evidence-r02.md) · **24/0** · [network-viewmodel-green-r02.log](./network-viewmodel-green-r02.log) |
| **0200** | [0200-schema-fixtures.md](../0200-schema-fixtures.md) | CT-01…03 | [grok-0200-implementation-01.md](./grok-0200-implementation-01.md) | [0200-implementation-evidence.md](./0200-implementation-evidence.md) · [projection-schema-green.log](./projection-schema-green.log) |
| **0300** | [0300-atomic-versions.md](../0300-atomic-versions.md) | CT-04…05 | [grok-0300-implementation-02.md](./grok-0300-implementation-02.md) | [0300-implementation-evidence-r02.md](./0300-implementation-evidence-r02.md) · **21/0** · [projection-versions-green-r02.log](./projection-versions-green-r02.log) |
| **0400** | [0400-incremental-projection.md](../0400-incremental-projection.md) | VM-03/04, CT-06 | [grok-0400-implementation-01.md](./grok-0400-implementation-01.md) | [0400-implementation-evidence.md](./0400-implementation-evidence.md) · **58/0** · [projection-incremental-green-r01.log](./projection-incremental-green-r01.log) |

---

## Модули `network-presentation` (итог)

Каталог приложения: `src/modules/network-presentation/application/`

| Файл | Шаг | Назначение |
|---|---|---|
| [snapshot.mjs](../../../../../src/modules/network-presentation/application/snapshot.mjs) | 0100, 0400 | Полный снимок панели; `projectNetworkRowFromInput` для локальной дельты |
| [schema.mjs](../../../../../src/modules/network-presentation/application/schema.mjs) | 0200 | Валидация снимка, patch и целей навигации |
| [versions.mjs](../../../../../src/modules/network-presentation/application/versions.mjs) / [versions.impl.mjs](../../../../../src/modules/network-presentation/application/versions.impl.mjs) | 0300 | Потребитель версий: snapshot/patch, фильтр поставщика |
| [incremental.mjs](../../../../../src/modules/network-presentation/application/incremental.mjs) | 0400 | Инкрементальная проекция, метрики, фильтр по подготовленным термам |
| [index.mjs](../../../../../src/modules/network-presentation/application/index.mjs) | 0100+ | Публичный фасад `buildNetworkPanelSnapshot` и реэкспорты |

Фикстуры: [fixtures/index.mjs](../../../../../src/modules/network-presentation/fixtures/index.mjs).  
Тестовые oracle: `test/fixtures/viewmodel/`, `test/fixtures/projection/`.  
Реестр 0002 (область `network-panel`): [dev/runner-test-registry.mjs](../../../../../dev/runner-test-registry.mjs).

---

## Обязательный перечень GREEN шага 0400 (приёмка задачи)

**58** тестов — см. [0400-incremental-projection.md § Обязательные проверки](../0400-incremental-projection.md#обязательные-проверки) и [0400-implementation-evidence.md](./0400-implementation-evidence.md).