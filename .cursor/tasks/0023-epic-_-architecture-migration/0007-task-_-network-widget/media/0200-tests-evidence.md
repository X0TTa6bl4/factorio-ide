# 0200 — TESTS: patch/session (UI-02, UI-03, UI-07)

**Этап:** TESTS (остановка до ревью Grok `grok-0200-tests-01.md`).  
**Предшественник:** [0100](./0100-mount-layout.md) закрыт (`grok-0100-tests-02` + `grok-0100-implementation-02` PASS).

## Покрытие ID

См. [tests-id-map-0200.md](./tests-id-map-0200.md).

## Добавлено / изменено

| Файл | Назначение |
|---|---|
| `test/ui-component/network-widget.test.mjs` | UI-02.01–02.02, UI-03.01–03.02, UI-07.01–07.02; регрессия UI-01 |
| `test/fixtures/network-widget/patch-oracle.mjs` | Сценарии patch/setData и эталонные пакеты (в т.ч. CT-05) |
| `test/fixtures/network-widget/harness.mjs` | `applyPatch`, MutationObserver, якоря узлов, журналы |
| `test/fixtures/network-widget/isolated.html` | `patch`, `setData` с `confirmedSession`/`initialLayout`, мутации и journals |

Продукт без изменений контракта patch: `panel.mjs` — `patch` → `needs-snapshot`; `setData` без матрицы версий/сессий (ожидаемый RED).

## CLI

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/projection-schema.test.mjs --list
```

Список: **3 файла**, без дублей (**28** тестов: 11 + 8 + 9).

## RED (обязательная выборка)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/projection-schema.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **22 pass / 6 fail** (28 тестов, 3 файла) |
| UI-02.01 … UI-07.02 | **fail** — `patch`/`setData` не по матрице 0006 (преимущественно `needs-snapshot` вместо `applied`/`ignored`/`invalid`) |
| UI-01.01 … UI-01.03 | **pass** |
| Регрессия | `projection-schema` 8/8 + `projection-versions` 9/9 |
| Журнал | [network-widget-red-r01.log](./network-widget-red-r01.log) |

### Ожидаемая причина RED (UI-02+)

| ID | Факт на stub | Ожидание теста |
|---|---|---|
| UI-02.01, UI-02.02 | `patch` → `needs-snapshot` | `applied`, инкрементальный DOM |
| UI-03.01 | повтор `setData` → `applied` | `ignored` / `needs-snapshot`, 0 мутаций |
| UI-03.02 | `patch` → `needs-snapshot` | `invalid`, затем `applied` + navigate |
| UI-07.01 | patch-цепочка обрывается на `needs-snapshot` | v12 + CT-05 `invalid` |
| UI-07.02 | смена сессии без учёта `initialLayout` / фильтра | сброс строк и групп по контракту |

## Манифест — preview review 1

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0007-task-_-network-widget/0200-patch-session.md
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
| `sha256` preview | `ce7f1ff4a2d6bdb59e7f625f5dffa2893648f075c8ae3e1409d32ce07d2ad2dc` |
| Файлов | 10 |

**save** после `grok-0200-tests-01.md` PASS — та же `--include` с `--review 1`.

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