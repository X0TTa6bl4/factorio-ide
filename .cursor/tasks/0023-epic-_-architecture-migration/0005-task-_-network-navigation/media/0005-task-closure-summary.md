# 0005 — сводка закрытия задачи «Навигация к исходникам»

**Задача:** [0000-network-navigation.md](../0000-network-navigation.md)  
**Родитель:** [0023 architecture migration](../../0000-architecture-migration.md)  
**Предшественник:** [0004 network publications](../../0004-task-_-network-publications/media/0004-task-closure-summary.md)  
**Дата сводки:** 2026-12-20  
**Статус задачи в YAML:** не менялся (закрытие фиксирует управляющий).

Все шаги **0100–0300** прошли этапы **TESTS PASS** и **IMPLEMENTATION PASS** (последняя сводка Grok по шагу 0300 — после `grok-0300-implementation-01.md`).

---

## Шаги и критерии

| Шаг | Задание | Критерии (ID) | Evidence / GREEN |
|---|---|---|---|
| **0100** | [0100-resolve-target.md](../0100-resolve-target.md) | NAV-01.01/02, NAV-02.01/02 | [0100-implementation-evidence.md](./0100-implementation-evidence.md) · **28/0** · [navigation-green.log](./navigation-green.log) · Grok: [grok-0100-implementation-01.md](./grok-0100-implementation-01.md) |
| **0200** | [0200-event-targets.md](../0200-event-targets.md) | NAV-03.01/02, NAV-05.01/02 | [0200-implementation-evidence.md](./0200-implementation-evidence.md) · **33/0** · [navigation-targets-green.log](./navigation-targets-green.log) · Grok: [grok-0200-implementation-01.md](./grok-0200-implementation-01.md) |
| **0300** | [0300-browser-effect.md](../0300-browser-effect.md) | NAV-04.01/02 | [0300-implementation-evidence.md](./0300-implementation-evidence.md) · **31/0** · [navigation-browser-green.log](./navigation-browser-green.log) · Grok: ожидается `grok-0300-implementation-01.md` |

---

## Модули `navigation` (итог)

| Файл | Шаг | Назначение |
|---|---|---|
| [application/index.mjs](../../../../../src/modules/navigation/application/index.mjs) | 0100–0200 | `runNavigationIntent`, `validateNavigationCommand` |
| [infrastructure/browser-open-port.mjs](../../../../../src/modules/navigation/infrastructure/browser-open-port.mjs) | 0300 | Отложенный браузерный эффект, `restoreEditorFocus`, адаптер configure |

**Связка UI:** [pages/configure/page.js](../../../../../pages/configure/page.js) — `document.flNavigationBrowser` (полная замена пилотного `showContributor` — в 0010).

**Тесты:** `test/module/navigation.test.mjs`, `test/contract/navigation-targets.test.mjs`, `test/integration/navigation-browser.test.mjs`, `test/fixtures/navigation/`.

**Реестр 0002:** область `network-panel` — [dev/runner-test-registry.mjs](../../../../../dev/runner-test-registry.mjs).

---

## Обязательные перечни GREEN по шагам

### 0100 — **28** тестов

```sh
./dev/f-logic test:select --file test/module/navigation.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/editor/config-blocks.test.mjs
```

### 0200 — **33** теста

```sh
./dev/f-logic test:select --file test/module/navigation.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/editor/config-blocks.test.mjs
```

### 0300 — **31** тест

```sh
./dev/f-logic test:select --file test/integration/navigation-browser.test.mjs \
  --file test/module/navigation.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/browser/section-navigation.test.mjs
```

---

## Артефакты TESTS (манифесты SHA)

| Шаг | Grok TESTS | SHA256 (preview/frozen) |
|---|---|---|
| 0100 | [grok-0100-tests-01.md](./grok-0100-tests-01.md) | `88b0022d…` (см. [0100-tests-manifest.json](./0100-tests-manifest.json)) |
| 0200 | [grok-0200-tests-01.md](./grok-0200-tests-01.md) | `7e6cbdf8f8c1cc11927a5ea6099945e729e43cfbf4e6a3ba7ae903bdeae6e05c` |
| 0300 | [grok-0300-tests-01.md](./grok-0300-tests-01.md) | `5429497f4a19f01b4ead5b613584327ee504ae8db4cfb6e6aec1da2bd1fc3c60` |

---

## Вне объёма 0005 (следующие задачи)

- Сквозной PAINT и переключение панели на новый порт — [0010 network panel cutover](../../0010-task-_-network-panel-cutover/0000-network-panel-cutover.md).
- Старый путь `showContributor` / панель пока остаётся рабочим (0300 границы).