# 0200 — TESTS rev.02 (0200-I01)

**Этап:** TESTS r02 (остановка до ревью Grok `grok-0200-tests-02.md`).  
**Причина:** [grok-0200-implementation-01.md](./grok-0200-implementation-01.md) **CHANGES_REQUIRED** — **0200-I01**: правка frozen `network-catalog.test.mjs` на IMPLEMENTATION вне манифеста rev.1.  
**Предшественник rev.01:** sha `f13bdff6310ebd8141b133fc16bd566dcfa3df420a9d611a84b33d95b919ec54` ([grok-0200-tests-01.md](./grok-0200-tests-01.md)).  
**Продукт (стенд):** **39/39 GREEN** по перечню — не откатывался ([0200-implementation-evidence.md](./0200-implementation-evidence.md)).

## Содержательные изменения (утверждаются в r02)

| Файл | Изменение |
|---|---|
| `test/integration/network-catalog.test.mjs` | **CAT-02.02:** `afterRemove.groupsOpen` вместо опечатки `afterGroups` (ReferenceError). **CAT-03.01:** ожидание видимых строк журнала с префиксом подписи через oracle. |
| `test/fixtures/network-catalog/actions-oracle.mjs` | `expectedDualBindingJournalLinesWithLabel(label)` — контракт «подпись + пробел + `formatCatalogNavigateLine`» для стенда. |

Без изменений относительно rev.01 (hash совпадают с манифестом rev.1, где применимо):

- `test/fixtures/network-catalog/catalog-oracle.mjs`
- `test/fixtures/network-catalog/expected.mjs`
- `test/fixtures/network-catalog/harness.mjs`
- `dev/runner-test-registry.mjs`

## Обоснование

### CAT-02.02 (`afterRemove`)

Rev.1 содержал `assert.deepEqual(afterGroups.groupsOpen, …)` при объявленной переменной `afterRemove`. Ошибка блокировала проверку после успешного `deleteActiveContribution`; исправление не меняет ожидание UI (свёрнутая global, `[true, false]` local→global).

### CAT-03.01 (журнал и HTML-подпись)

Стенд записывает в `[data-network-catalog-journal-entry]` текст вида  
`${journalLabel} navigate sessionId=…` (подпись как **текст**, без HTML-инъекции).  
Payload `readNavigateJournal()` остаётся без подписи; отдельно проверяются `includes(CAT03_JOURNAL_HTML_PROBE)` и отсутствие `<script>` в строке/DOM.

Rev.1 сравнивал строки только с `expectedDualBindingJournalLines` без префикса — противоречило заполненной подписи. R02 фиксирует префикс в oracle.

## Покрытие ID

Без новых ID; [tests-id-map-0200.md](./tests-id-map-0200.md) — уточнение CAT-03.01 (строки журнала).

## CLI (GREEN)

```sh
./dev/f-logic test:select --file test/integration/network-catalog.test.mjs \
  --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-versions.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **39/39 GREEN** (9 + 7 + 23) |
| Журнал | [network-catalog-green-0200-tests-r02.log](./network-catalog-green-0200-tests-r02.log) |
| Регрессия | CAT-01…03, widget, `projection-versions` |

## Манифест — preview review 2

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0008-task-_-interactive-ui-catalog/0200-catalog-actions.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 2 \
  --include test/integration/network-catalog.test.mjs \
  --include test/fixtures/network-catalog \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `7f51d14de35a1f3d48760839731dc8b82980f206c5004c86935521b250a991a9` |
| Файлов | 6 |
| `save` | После `grok-0200-tests-02.md` PASS — те же `--include`, `--review 2` |

Коммит не выполнялся.