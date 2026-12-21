# 0400 — исполнитель TESTS, цикл 02

**Этап:** TESTS · **Основание:** [grok-0400-tests-13.md](./grok-0400-tests-13.md) · **Задание:** [0400-editor-worker.md](../0400-editor-worker.md)  
**Статус:** `0400-editor-worker.md` и `0000-background-analysis.md` — `in-progress`.  
**`preview` / `save` / `check` не выполнялись.** Сводки `grok-0400-tests-*.md` не создавались.  
**IMPLEMENTATION продукта не выполнялась.** Test-only хуки `__flConsumerObserve` в `pages/configure/page.js` и `pages/caret-complete.js`.

## 1. Что изменено по grok-13

### T08

- `sampleDraft` / `openConfigureRealWorker`: `revision: 1`, `scenario` на корне и в узле, без `children` у section (иначе `parseDraftNode` отвергает дерево).
- То же для `multiDraft` в BG и черновика стенда `topology-debounce-timing.mjs`.
- После открытия `#document` сверяется со схемой фикстуры; `CONFIGURATION_EXAMPLE` / `Decider(` при отсутствии в фикстуре — ошибка.
- Первый прогон worker после одной только `revision`/`scenario` всё ещё открывал пример: узлы содержали `children: []`, ключ не из `allowedKeys`. После удаления `children` CUT-02.01 открыл `constantBlock`.

### T03

- Journal диагностики и подсказок берёт публикацию последнего apply анализа (`rememberAppliedConsumerPublication` в listener и `applyHeavyResult`), не live `topologyPlanner.current` / `publishedProjectGraphKey` на каждый `renderStatus`.
- Idle CUT-02.01: badge не требуется; пустой idle badge согласован с `combinator-run-index` («метки видны только во время прогона»). Проверяется idle-карта `combinatorIndex` и строка Constant.
- Chromium-негативы доходят до restore: worker **9/9 PASS**, включая четыре отказа `/панель:|диагностика:|индекс:|подсказки:/`.

### T05b

- Сохранён: `waitTopologyIdle` только `pendingTopology === false` и `bridge.isReady() === true`.

### T07

- В прогон включены шесть потребителей: configure-page, incremental-editor-paint, combinator-run-index, shared-run-cleanup, background-project-analysis, стенд (черновик стенда исправлен; контрольный docker-run стенда в этом цикле не запускался).

## 2. Команды

Перед каждым запуском: `docker ps --no-trunc`. Один тестовый контейнер.

```sh
./dev/f-logic test:select --list \
  --file test/unit/analysis-worker-surfaces.test.mjs \
  --file test/integration/analysis-worker.test.mjs \
  --file test/integration/analysis-ready.test.mjs \
  --file test/browser/background-project-analysis.test.mjs \
  --file test/browser/configure-page.test.mjs \
  --file test/browser/combinator-run-index.test.mjs \
  --file test/browser/incremental-editor-paint.test.mjs \
  --file test/browser/shared-run-cleanup.test.mjs
```

`--list`: 8 файлов, без дублей.

Далее каждый `--file` отдельно, логи в `media/*-0400-exec-cycle-02.log`.

Файлы обязательного select 0400 (`analysis-controller`, `analysis-recovery`, `analysis-graph`, `config-analysis-host`, `config-analysis-transfer`) в поручении цикла 02 не перечислялись и не запускались.

## 3. Результаты

| Область | Исход | Лог |
|---|---|---|
| Unit T03 + T05b | **18/18 PASS** | [unit-0400-exec-cycle-02.log](./unit-0400-exec-cycle-02.log) |
| analysis-worker | **9/9 PASS** (CUT-02.01, 4 Chromium-негатива, CUT-02.02, CUT-02.03) | [analysis-worker-0400-exec-cycle-02.log](./analysis-worker-0400-exec-cycle-02.log) |
| analysis-ready | **5/6**: BG-READY.01 RED, timeout 150 с `waitFreshAcceptedPublication` | [analysis-ready-0400-exec-cycle-02.log](./analysis-ready-0400-exec-cycle-02.log) |
| BG-01–05 | **0/5**: timeout 120 с, `lastOpenProbe` `bridgeInstalled:false`, `pending:false`, `blocks:1` | [background-project-analysis-0400-exec-cycle-02.log](./background-project-analysis-0400-exec-cycle-02.log) |
| configure-page | **0/29** (3 fail, 26 cancelled): timeout `waitEditorTopologyPublished` | [configure-page-0400-exec-cycle-02.log](./configure-page-0400-exec-cycle-02.log) |
| combinator-run-index | **0/1**: timeout `waitEditorTopologyPublished` | [combinator-run-index-0400-exec-cycle-02.log](./combinator-run-index-0400-exec-cycle-02.log) |
| incremental-editor-paint | **0/19** (10 fail, 9 cancelled) | [incremental-editor-paint-0400-exec-cycle-02.log](./incremental-editor-paint-0400-exec-cycle-02.log) |
| shared-run-cleanup | **2/3**: односекционные PASS; многосекционный timeout `waitEditorTopologyPublished` | [shared-run-cleanup-0400-exec-cycle-02.log](./shared-run-cleanup-0400-exec-cycle-02.log) |

### Разбор RED

- **CUT-02 / T08:** после валидного черновика worker GREEN. Схема фикстуры загружается, не пример страницы.
- **BG-READY.01:** прежний продуктовый timeout свежей публикации после stale.
- **BG / configure-page / combinator-run-index / paint / многосекционный cleanup:** ожидание требует `bridge.isReady()`. На этих входах мост не становится ready за отведённое время (BG-зонд: мост даже не установлен). Отсутствие моста не трактуется как готовность. Это RED продукта/подключения, не ослабление T05b.
- Односекционный shared-run-cleanup GREEN: сеть после готовности непуста.

## 4. Самопроверка grok-13

| Требование | Факт |
|---|---|
| T08: валидный `draft.load()`, схема ≠ `CONFIGURATION_EXAMPLE` | Worker открывает `constantBlock`; CUT-02.01 GREEN |
| T03: публикация per `renderStatus` / suggestions | Journal от apply-публикации, не live planner |
| Idle index vs combinator-run-index | Idle без badge; unit idle PASS; Chromium CUT-02.01 PASS |
| Chromium-негативы до restore | 4/4 PASS |
| T05b сохранён | waitTopologyIdle без fallback на блоки |
| T07: шесть потребителей в прогоне | Все шесть файлов запущены |

## 5. Пути для манифеста (управляющему)

- `test/unit/analysis-worker-surfaces.test.mjs`
- `test/integration/analysis-worker.test.mjs`
- `test/integration/analysis-ready.test.mjs`
- `test/browser/background-project-analysis.test.mjs`
- `test/browser/configure-page.test.mjs`
- `test/browser/combinator-run-index.test.mjs`
- `test/browser/incremental-editor-paint.test.mjs`
- `test/browser/shared-run-cleanup.test.mjs`
- `test/browser/analysis-topology-readiness.mjs`
- `test/fixtures/analysis-worker/`
- `test/fixtures/analysis-ready/`
- `test/browser/performance/editor-timing/topology-debounce-timing.mjs`
- `dev/runner-test-registry.mjs`
- `pages/configure/page.js` (`__flConsumerObserve`)
- `pages/caret-complete.js` (`__flConsumerObserve`)

Не включать: логи cycle-02, этот отчёт, статусы.

## 6. Статусы

- `0400-editor-worker.md`: `in-progress`
- `0000-background-analysis.md`: `in-progress`
- План TESTS в 0400 не закрыт: ожидание ревью управляющего.
