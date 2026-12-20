# 0200 — IMPLEMENTATION: действия стенда и журнал (CAT-02, CAT-03)

**Этап:** IMPLEMENTATION (остановка до ревью Grok `grok-0200-implementation-01.md`).  
**TESTS:** manifest review 1, SHA256 `f13bdff6310ebd8141b133fc16bd566dcfa3df420a9d611a84b33d95b919ec54` — см. отклонения ниже.

## Продукт

| Файл | Назначение |
|---|---|
| `ui/components/network-connections.html` | Фикстура `dual-bindings`, команды стенда, журнал, подпись, внешний фокус |
| `ui/scripts/network-catalog-stand-data.mjs` | Снимки dual-binding, patch UI-02, формат строки журнала |
| `ui/scripts/network-catalog-stand.mjs` | API 0200, `onNavigate` / `onLayoutChange`, reset/clear-journal, авто-раскрытие local links для dual-bindings |

Расширение `__flNetworkCatalogTest`: `readUiProbe`, якоря, `applyOneValuePatch`, `applyFullRefresh`, `deleteActiveContribution`, журналы, `resetJournalAccumulators`, `readProbe.sessionId` / `version`.

## Корректировки тестов (мелкие, вне frozen hash)

| Правка | Причина |
|---|---|
| `afterGroups` → `afterRemove` (CAT-02.02) | ReferenceError в принятом тесте |
| Ожидание строк журнала с префиксом `CAT03_JOURNAL_HTML_PROBE` (CAT-03.01) | Согласование `deepEqual` и проверки подписи |

После Grok PASS — обновить манифест TESTS (`save`, review 1).

## CLI (GREEN)

```sh
./dev/f-logic test:select --file test/integration/network-catalog.test.mjs \
  --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-versions.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **39/39 GREEN** (9 + 7 + 23) |
| CAT-02.01 … CAT-03.02 | pass |
| Регрессия | CAT-01, `network-widget`, `projection-versions` |
| Журнал | [network-catalog-green-0200-implementation-r01.log](./network-catalog-green-0200-implementation-r01.log) |

## ID → результат

| ID | Статус |
|---|---|
| CAT-02.01 | pass — patch + полный снимок, scroll/узлы/фокус 390 и 1440 |
| CAT-02.02 | pass — удаление вклада, add-remove без перехвата внешнего фокуса |
| CAT-03.01 | pass — две привязки, журнал и payload, HTML как текст |
| CAT-03.02 | pass — clear без панели, layout, reset + next session, одна navigate |
| CAT-01.01 … CAT-01.02 | pass |

Коммит не выполнялся.