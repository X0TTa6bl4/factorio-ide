# 0200 — TESTS rev.02 (0200-I01)

**Этап:** TESTS r02 (остановка до ревью Grok `grok-0200-tests-02.md`).  
**Причина:** [grok-0200-implementation-01.md](./grok-0200-implementation-01.md) CHANGES_REQUIRED — **0200-I01**: правка frozen `isolated.html` на IMP вне манифеста rev.1.  
**Предшественник rev.01:** sha `ce7f1ff4a2d6bdb59e7f625f5dffa2893648f075c8ae3e1409d32ce07d2ad2dc` ([grok-0200-tests-01.md](./grok-0200-tests-01.md)).  
**Продукт:** patch/session в `panel.mjs` / `sync-dom.mjs` / `render-dom.mjs` уже **28/28 GREEN** — не откатывался.

## Содержательные изменения (утверждаются в r02)

| Файл | Изменение |
|---|---|
| `test/fixtures/network-widget/isolated.html` | В `readUiProbe().groupsOpen` — явный порядок **local → global** (`nw-band-local`, `nw-band-global`), вместо `querySelectorAll(".fl-network-panel__group")` (DOM: global → local). См. обоснование ниже. |

Без изменений относительно rev.01 манифеста (sha совпадают):

- `test/ui-component/network-widget.test.mjs`
- `test/fixtures/network-widget/patch-oracle.mjs`
- `test/fixtures/network-widget/harness.mjs`
- `test/fixtures/network-widget/dom-oracle.mjs`
- `test/fixtures/network-widget/expected.mjs`
- `dev/runner-test-registry.mjs`

## Обоснование `isolated.html` (I01)

Виджет создаёт группы в DOM в порядке **global, local** (`panel.mjs` → `GROUP_META`). Утверждения в тестах используют семантический порядок **local, global**:

- UI-02.02: `probe.groupsOpen` → `[true, false]` при свёрнутой **глобальной** группе (`#nw-group-global`).
- UI-07.02: после `initialLayout: { global: false, local: true }` → `[true, false]`.

Rev.1 probe (hash `bdce4187…`) брал `open` в DOM-порядке → при тех же раскрытиях получался `[false, true]`, ложный fail. Исправление — в стенде, не в продукте: порядок ключей как в тестах. Откат к rev.1 probe без смены тестов снова ломает UI-02.02 / UI-07.02.

Фрагмент (r02):

```javascript
groupsOpen: ["local", "global"].map((key) => (
  document.getElementById(`nw-band-${key}`)?.open ?? false
)),
```

`patch`, `setData` + `pickSetDataOptions` (`confirmedSession`, `initialLayout`), journals и MutationObserver — как в rev.01 (hash drift только у `groupsOpen`).

## Покрытие ID

Без новых ID; состав по [tests-id-map-0200.md](./tests-id-map-0200.md).

## CLI

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/projection-schema.test.mjs --list
```

**3 файла**, **28** тестов (11 + 8 + 9), без дублей.

## Контроль и прогон (r02)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/projection-schema.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **28/28 GREEN** (реализация подключена через `index.mjs` → `mountNetworkPanel`) |
| Журнал | [network-widget-green-r02.log](./network-widget-green-r02.log) |
| UI-02.01 … UI-07.02 | **pass** |
| UI-01.01 … UI-01.03 | **pass** |
| Регрессия | `projection-schema` 8/8 + `projection-versions` 9/9 |
| RED-контроль | `контроль заглушки — createNetworkPanel…` **pass**; `контроль TESTS — заглушка schema/versions` **pass** |
| Реестр 0002 | **pass** |

Исходный RED r01 (**22/6** на stub) — [0200-tests-evidence.md](./0200-tests-evidence.md); при r02 stub-контроль сохранён, сценарии UI-02+ проверены на производственном виджете.

## Манифест rev.02 — preview

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0007-task-_-network-widget/0200-patch-session.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 2 \
  --include test/ui-component/network-widget.test.mjs \
  --include test/fixtures/network-widget \
  --include ui/widgets/network-panel/index.mjs \
  --include ui/widgets/network-panel/panel.mjs \
  --include ui/widgets/network-panel/render-dom.mjs \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `5ed600b222e68cb7a18507ae1de8e0eafd1f9e7a8635b21a75dd2398416218c6` |
| Файлов | 10 |
| Drift vs rev.1 | только `isolated.html` (`01531f14…` vs `bdce4187…`); `panel.mjs` / `render-dom.mjs` — снимок IMP, обновятся на IMP r02 после TESTS PASS |

**save** после `grok-0200-tests-02.md` PASS — те же `--include` и `--review 2`.

## Пути для манифеста управляющего

- `test/ui-component/network-widget.test.mjs`
- `test/fixtures/network-widget/expected.mjs`
- `test/fixtures/network-widget/dom-oracle.mjs`
- `test/fixtures/network-widget/patch-oracle.mjs`
- `test/fixtures/network-widget/harness.mjs`
- `test/fixtures/network-widget/isolated.html`
- `ui/widgets/network-panel/index.mjs`
- `ui/widgets/network-panel/panel.mjs`
- `ui/widgets/network-panel/render-dom.mjs`
- `dev/runner-test-registry.mjs`

Коммит не выполнялся.