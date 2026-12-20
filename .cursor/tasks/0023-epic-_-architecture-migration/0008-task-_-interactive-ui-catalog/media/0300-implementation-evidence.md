# 0300 — IMPLEMENTATION rev.01

**Этап:** IMPLEMENTATION (остановка до ревью Grok `grok-0300-implementation-01.md`).  
**TESTS (frozen):** [grok-0300-tests-01.md](./grok-0300-tests-01.md), sha `ce1a4ffbc9f33674fa05e567f180540a5baaec112cd84fadd5cef15cb757f607`, 9 файлов.

## Изменения продукта

| Файл | Изменение |
|---|---|
| `ui/scripts/network-catalog-stand.mjs` | Probe **CAT-04.01:** `readNetworkPanelModuleUrl`, `destroyStand`, `remountStand`, `readStandLifecycle`; `remountStandPanel` без дублирования слушателей |
| `ui/widgets/network-panel/render-dom.mjs` | Раскрытие сигнала: `data-signal-disclosure` и клавиатура на `summary`, без фокусируемых потомков (axe на каталоге) |
| `ui/tests/server.mjs` | Маршруты `/src/` и `/factorio-ide/src/`, MIME `.mjs` — стенд каталога в Docker `ui-check` |

Frozen не менялись: `test/**`, `ui/tests/check.mjs`.

## Probe API

| Метод | Поведение |
|---|---|
| `readNetworkPanelModuleUrl()` | `new URL("../widgets/network-panel/index.mjs", import.meta.url).pathname` → `/ui/widgets/network-panel/index.mjs` |
| `destroyStand()` | `panel.destroy()`, `mounted=false`, `ready=false`, `lastDestroyedInstanceId` |
| `remountStand()` | Новый `instanceId`, сброс журналов/версии, `bootStandPanel()`, `ready=true` |
| `readStandLifecycle()` | `{ mounted, panelAlive, lastDestroyedInstanceId }` |

## CLI — обязательный перечень

```sh
./dev/f-logic test:select --file test/integration/network-catalog.test.mjs \
  --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/contract/projection-versions.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **49/49 GREEN** (17 + 9 + 23) |
| CAT-04.01 / CAT-04.02 | GREEN |
| Журнал | [network-catalog-green-0300-implementation.log](./network-catalog-green-0300-implementation.log) |

## Аудит CAT-04.02 (Docker)

```sh
docker run --rm --ipc=host -v "$PWD:/workspace:ro" -v "$(mktemp -d):/artifacts" f-logic-ui-check:1.56.1
```

| Поле | Значение |
|---|---|
| Исход | **код 0**, «UI checks passed» (Chromium/Firefox/WebKit, блок `#network-connections-preview`) |

Коммит не выполнялся.