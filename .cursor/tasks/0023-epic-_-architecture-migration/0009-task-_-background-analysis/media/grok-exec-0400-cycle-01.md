# 0400 — исполнитель TESTS, цикл 01

**Этап:** TESTS · **Основание:** [grok-0400-tests-12.md](./grok-0400-tests-12.md) · **Задание:** [0400-editor-worker.md](../0400-editor-worker.md)  
**Статус:** `0400-editor-worker.md` и `0000-background-analysis.md` — `in-progress`.  
**`preview` / `save` / `check` не выполнялись.** Сводки `grok-0400-tests-*.md` не создавались.  
**IMPLEMENTATION продукта не выполнялась.** Допустимые test-only хуки `__flConsumerObserve` в `pages/configure/page.js` и `pages/caret-complete.js`.

## 1. Что изменено по grok-12

### T03

- Удалены `__flFlushDiagnosticsObserve` / `__flFlushPanelObserve` / `__flFlushIndexObserve`. `readRevisionUnity` больше не штампует journal с текущего DOM и `bridge.readAcceptedRevision()`.
- Journal пишется только из `renderStatus`, `renderSignals`, `activeCombinatorIndex` и `editor.suggestions` / caret-меню, с публикацией этого вызова (`analysisCallPublication`), без fallback на accepted моста.
- Эталон B остаётся независимым (`cut0201IndependentBaselineB`, wire `red_9`).
- Контрпример unit: диагностика A с тем же `ok||Код проверен`, панель и hints B — отказ `/диагностика:/`.
- Пустая запись `renderStatus` запрещает успех.
- Chromium-негативы: `requireJournal: true`; после restore читается journal той поверхности, без `readLatestConsumerJournalEntry`.
- Индекс сверяет fingerprint `activeCombinatorIndex` и метку на строке Constant; `index.wire` больше не копируется из textarea.
- `waitConsumerJournalForAccepted` не глотает timeout.

### T05b

- `waitTopologyIdle` в `background-project-analysis.test.mjs`: idle только при `pendingTopology === false` и `bridge.isReady() === true`. Без моста непустая панель не считается готовностью.
- Unit: `isBridgeTopologyIdle` — нет моста / `isReady !== true` при непустой панели → не idle.
- BG-04 после незавершённого порта ждёт обработку правки (`pendingTopology === false` и мост установлен), без требования нового готового графа.

## 2. Команды

Перед каждым запуском: `docker ps --no-trunc`. Тестовый контейнер был один; параллельных `f-logic-dev` прогонов не было. Сервер приложения не использовался.

```sh
./dev/f-logic test:select --list \
  --file test/unit/analysis-worker-surfaces.test.mjs \
  --file test/integration/analysis-worker.test.mjs \
  --file test/integration/analysis-ready.test.mjs \
  --file test/browser/background-project-analysis.test.mjs
```

Состав `--list`: четыре файла, без дублей.

```sh
./dev/f-logic test:select --file test/unit/analysis-worker-surfaces.test.mjs
./dev/f-logic test:select --file test/integration/analysis-worker.test.mjs
./dev/f-logic test:select --file test/integration/analysis-ready.test.mjs
./dev/f-logic test:select --file test/browser/background-project-analysis.test.mjs
./dev/f-logic test:select --file test/browser/background-project-analysis.test.mjs \
  --name "BG-01: лёгкий ввод без inspectSectionsWork и recalc"
```

Последняя команда — зонд `lastOpenProbe` после полного BG-прогона.

## 3. Результаты

| Область | Исход | Лог |
|---|---|---|
| Unit T03 + T05b | **16/16 PASS** | [unit-0400-exec-cycle-01.log](./unit-0400-exec-cycle-01.log) |
| analysis-worker | **4/9**: CUT-02.02 и CUT-02.03 PASS; CUT-02.01 и 4 Chromium-негатива RED | [analysis-worker-0400-exec-cycle-01.log](./analysis-worker-0400-exec-cycle-01.log) |
| analysis-ready | **5/6**: BG-READY.01 RED (`waitFreshAcceptedPublication`, timeout 150 с) | [analysis-ready-0400-exec-cycle-01.log](./analysis-ready-0400-exec-cycle-01.log) |
| BG-01–05 | **0/5**: timeout 120 с в `openDraft` → `waitEditorTopologyPublished` | [background-project-analysis-0400-exec-cycle-01.log](./background-project-analysis-0400-exec-cycle-01.log) |
| BG-01 зонд | RED, `lastOpenProbe={"stepDisabled":false,"pending":false,"bridgeInstalled":false,"bridgeReady":null,"accepted":null,"blocks":1}` | [background-project-analysis-0400-exec-cycle-01-bg01-probe.log](./background-project-analysis-0400-exec-cycle-01-bg01-probe.log) |

### Разбор RED

- **CUT-02.01:** журнал индекса есть, `usedMap: false`, `combinatorFingerprint` пустой, badges нет. На idle `activeCombinatorIndex()` не берёт карту (`runningPublication()` ложно без simulation). Это дефект продукта: индекс не применён к принятой публикации B. Наблюдение больше не подменяет карту через flush/`syncSchemePaintOptions`. Chromium-негативы останавливаются на подготовке B (`readRevisionUnity`) по той же причине; независимые отказы четырёх потребителей подтверждены unit-контролями.
- **BG-READY.01:** прежний продуктовый timeout свежей публикации после stale-ответа, как в rev12.
- **BG-01–05:** ожидание открытия больше не завершается по старым блокам. Зонд: `pending false`, шаг доступен, панель непуста, **мост не установлен**. Отсутствие источника не трактуется как готовность.

Пустая выборка и SIGKILL не было.

## 4. Самопроверка grok-12

| Требование grok-12 | Факт |
|---|---|
| Убрать ложный flush journal | Flush-хуков в `page.js` / harness нет |
| Journal только в `renderStatus` / `renderSignals` / `activeCombinatorIndex` / suggestions | Запись из этих точек; публикация вызова, не `readAcceptedRevision()` |
| CUT-02.01 падает, если диагностика A при панели/hints B даже при `ok\|\|Код проверен` | Unit-контрпример PASS; Chromium CUT-02.01 сейчас RED раньше — на пустой карте индекса |
| Без записи `renderStatus` успех запрещён | Unit PASS |
| Негативы: `requireJournal`, journal поверхности после restore | `requireJournal: true`; Chromium-негативы не дошли до restore из-за RED подготовки B |
| Индекс: fingerprint `activeCombinatorIndex` и метка на строке, не textarea | Assert и `index.wire` смотрят карту/badge |
| `waitTopologyIdle` только `bridge.isReady` + `!pendingTopology` | Да; unit и BG-зонд: нет моста + непустая панель ≠ idle |

## 5. Пути для манифеста (управляющему)

Тесты и фикстуры:

- `test/unit/analysis-worker-surfaces.test.mjs`
- `test/integration/analysis-worker.test.mjs`
- `test/integration/analysis-ready.test.mjs`
- `test/browser/background-project-analysis.test.mjs`
- `test/browser/analysis-topology-readiness.mjs`
- `test/fixtures/analysis-worker/`
- `test/fixtures/analysis-ready/`
- `test/browser/performance/editor-timing/topology-debounce-timing.mjs`
- `dev/runner-test-registry.mjs`

Test-only наблюдение (не продуктовая реализация моста):

- `pages/configure/page.js` (`__flConsumerObserve`)
- `pages/caret-complete.js` (`__flConsumerObserve`)

Не включать в манифест: логи `media/*exec-cycle-01*`, этот отчёт, статусы.

## 6. Статусы

- `0400-editor-worker.md`: `in-progress`
- `0000-background-analysis.md`: `in-progress`
- План TESTS в 0400 не закрыт: ожидание ревью управляющего.
