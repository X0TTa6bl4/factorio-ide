# 0100 — IMPLEMENTATION: живой стенд CAT-01

**Этап:** IMPLEMENTATION (остановка до ревью Grok `grok-0100-implementation-01.md`).  
**TESTS:** manifest review 1, SHA256 `4e2d1e4b7575732835b83490689502a3fc7fb68024512f9b4594a231a366319c` — без изменения состава манифеста (`check` → `ok`).

## Продукт

| Файл | Назначение |
|---|---|
| `ui/components/network-connections.html` | Toolbar кнопок `[data-network-catalog-fixture]`, host `[data-network-catalog-panel-host]`, статус `[data-network-catalog-stand-status]`; статический demo убран |
| `ui/scripts/network-catalog-stand.mjs` | `mountNetworkCatalogStand`: `createNetworkPanel`, фикстуры `networkPanelFixture`, `window.__flNetworkCatalogTest` по контракту [0100-tests-evidence.md](./0100-tests-evidence.md) |
| `ui/scripts/catalog.js` | Вызов `mountNetworkCatalogStand` после `data-ui`; legacy `data-signal-disclosure` не трогает `.fl-network-panel` |
| `ui/widgets/network-panel/panel.mjs` | Класс `fl-network-panel` на корне виджета (селекторы CAT/integration) |

Версии снимков при переключении фикстур: `bumpSnapshot` поднимает `version`; для `runState !== "current"` `tick` остаётся `null` (схема CT). Recovery после gap/invalid — один `setData` с актуальной фикстурой и видимый текст в статусе.

## CLI (GREEN)

```sh
./dev/f-logic test:select --file test/integration/network-catalog.test.mjs \
  --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs --list
```

3 файла, без дублей.

```sh
./dev/f-logic test:select --file test/integration/network-catalog.test.mjs \
  --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **24 pass / 0 fail** |
| CAT-01.01, CAT-01.02 | GREEN, профиль `browser` |
| Регрессия | `network-widget` 21/21, `projection-schema` 8/8 |
| Журнал | [network-catalog-green-0100-implementation-r02.log](./network-catalog-green-0100-implementation-r02.log) |

## Сверка манифеста

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  .cursor/tasks/0023-epic-_-architecture-migration/0008-task-_-interactive-ui-catalog/0100-catalog-mount.md
```

`status: ok`, `changed: []`.

## ID → результат

| ID | Статус | Примечание |
|---|---|---|
| CAT-01.01 | pass | Последовательность фикстур, один `instanceId` и документ, oracle DOM, forbidden guards пусты |
| CAT-01.02 | pass | Раскрытия сети и сигнала; gap → `needs-snapshot`, invalid → `invalid`; +1 `setDataInvocations`, раскрытия сохранены |

## Корневая причина (CAT-01.01 RED r01)

`bumpSnapshot` выставлял `tick = version` для всех снимков; фикстура `empty` (`runState: "none"`, `tick: null`) отклонялась как `invalid`, `fixtureName` не менялся. Исправлено в `network-catalog-stand.mjs`.

Коммит не выполнялся.