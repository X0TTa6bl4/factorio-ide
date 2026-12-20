# 0300 — TESTS: команды, раскладка, lifecycle (UI-04)

**Этап:** TESTS (остановка до ревью Grok `grok-0300-tests-01.md`).  
**Предшественник:** [0200](./0200-patch-session.md) закрыт (`grok-0200-tests-02` + `grok-0200-implementation-02` PASS).

## Покрытие ID

См. [tests-id-map-0300.md](./tests-id-map-0300.md).

## Добавлено / изменено

| Файл | Назначение |
|---|---|
| `test/ui-component/network-widget.test.mjs` | UI-04.01–04.03 |
| `test/fixtures/network-widget/events-oracle.mjs` | Снимок dual red/green NAV-05, эталоны payload |
| `test/fixtures/network-widget/isolated.html` | Два хоста (`primary` / `secondary`), API инстансов, probe id/deferred/artifacts |
| `test/fixtures/network-widget/harness.mjs` | `readJournals(instance)`, `destroyPanel`, `applyPatch` по инстансу, DOM id probe |

Продукт без целевой доработки UI-04: дубли `nw-*` id при двух панелях, клавиатура на `[data-connection-jump]` (ожидаемый RED).

## CLI

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/contract/projection-schema.test.mjs --list
```

**3 файла**, **25** тестов (14 UI + 11 contract), без дублей.

## RED (обязательная выборка)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/contract/projection-schema.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **23 pass / 2 fail** (25 тестов, 3 файла) |
| UI-04.01 | **fail** — дубли DOM id (`nw-band-global`, `nw-group-global`, …) при двух экземплярах |
| UI-04.02 | **pass** |
| UI-04.03 | **fail** — после ручного сворачивания группы `layoutChange.length` 0 вместо 1 |
| UI-01 … UI-07 (регрессия) | **pass** |
| `navigation-targets` + `projection-schema` | **11/11** |
| RED-контроль | заглушка schema + маркер `createNetworkPanel` **pass** |
| Журнал | [network-widget-red-0300-tests-r01.log](./network-widget-red-0300-tests-r01.log) |

### Ожидаемая причина RED (UI-04+)

| ID | Факт | Ожидание |
|---|---|---|
| UI-04.01 | повторяющиеся `id` на двух панелях; red Enter не проверяется до assert id | уникальные id; два NAV-05 navigate в journal primary; secondary пуст |
| UI-04.03 | нет записи layout после клика по группе | один `onLayoutChange` с актуальными `groups`; setData/patch/сессия без layout |

## Манифест — preview review 1

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0007-task-_-network-widget/0300-events-lifecycle.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/ui-component/network-widget.test.mjs \
  --include test/fixtures/network-widget \
  --include ui/widgets/network-panel/index.mjs \
  --include ui/widgets/network-panel/panel.mjs \
  --include ui/widgets/network-panel/render-dom.mjs \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `f65acd1e15aa9b8531170c2355d646ea0c4559b36ac5215786106f0a4f239dd3` |
| Файлов | 11 |

**save** после `grok-0300-tests-01.md` PASS.

## Пути для манифеста управляющего

- `test/ui-component/network-widget.test.mjs`
- `test/fixtures/network-widget/expected.mjs`
- `test/fixtures/network-widget/dom-oracle.mjs`
- `test/fixtures/network-widget/patch-oracle.mjs`
- `test/fixtures/network-widget/events-oracle.mjs`
- `test/fixtures/network-widget/harness.mjs`
- `test/fixtures/network-widget/isolated.html`
- `ui/widgets/network-panel/index.mjs`
- `ui/widgets/network-panel/panel.mjs`
- `ui/widgets/network-panel/render-dom.mjs`
- `dev/runner-test-registry.mjs`

Коммит не выполнялся.