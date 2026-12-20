# Grok: TESTS 01 — 0023/0001/0400

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0400-ui-controls.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 01
- **Вердикт:** CHANGES_REQUIRED
- **Объём:** полное (первое ревью этапа)
- **Версия:** снимок `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`. Control [baseline-performance-protocol-control.json](./baseline-performance-protocol-control.json) `capturedAt` 2026-12-20T00:39:04.069Z sha256 `6e17f59a03c7af406e1f9e816bfcc3d55b4bab97771d3c3d3251793a7cc493ef`, `runContext: isolated-snapshot/tree`. Драйвер sha256 `27ab7f817d7a0834f7a4d25df796e9875eaa4370ad929ecf173eadd5f562e2cc`. Validation sha256 `8a1a2a1cd151fd2cba1c4e479ec0d07ab9755cd0c3c7b81a35504d8727220413`. Verify sha256 `99a32cca69dc25ae6e289a0627a240c89f4af0c699b301fc49cae19ae368b340`. [verify-ui-controls-control.mjs](./verify-ui-controls-control.mjs) sha256 `3228f30c55177918f6ad025dd57f249e65c15e5f6556fdb36cb18dda6c8f24cc`. JSON контроля 0400 `capturedAt` 2026-12-20T00:47:11.322Z; [baseline-protocol-verify.json](./baseline-protocol-verify.json) 2026-12-20T00:47:13.597Z sha256 `ace3ba41fe0a7088f7f0e1e2f1a60f8ca87e6360291721c265e1f13eb4a0d212`.
- **Охват:** BASE-02.02, BASE-02.03, BASE-02.05. Предыдущей сводки этого этапа нет.

## Блокеры

### 0400-T01 — BASE-02.03: MutationObserver не наблюдает применение и не пишет изменения DOM

- **Место:** `media/baseline-performance-protocol.mjs` `measureScaleStep` (observer `() => {}`, `observerWasActive: true`, `disconnect` до ожидания `9999`); журнал `scale-1000-network-keys.observerThroughApply`.
- **Критерий:** BASE-02.03 — MutationObserver активен до клика и до применения результата включительно; записаны все фактические изменения DOM.
- **Факт:** callback пустой, мутации не сохраняются. `observerWasActive` задан константой `true`. Observer снимается после смены тика и двух rAF; затем драйвер ещё ждёт значение `9999` и только после этого пишет `valuesSnapshotAfter`. В журнале нет списка фактических мутаций. Снимки значений одного канала на сеть это требование не закрывают.
- **Первый шаг:** включить observer до клика `#step`, держать его до появления целевого значения, писать фактические записи мутаций (или эквивалентный полный журнал DOM-изменений) и выставлять `observerThroughApply` только по этому наблюдению.
- **Проверка:** в isolated control у scale есть записи изменений DOM за окно клик→применение; подмена `observerThroughApply: false` или пустой журнал мутаций краснит `verify-ui-controls-control.mjs` / `validateScaleJournal`. Пересъёмка control после правки драйвера.

### 0400-T02 — BASE-02.05: проба неизменного тика без попытки шага

- **Место:** `media/baseline-performance-protocol.mjs` `runInvalidRepeatProbes` case `unchanged-tick`; журнал `invalidRepeatRuns`.
- **Критерий:** BASE-02.05 и перечень 0400 — для неизменного тика сравнить числовые значения после попытки шага; одной метки `valid: false` недостаточно.
- **Факт:** проба читает тик, ждёт 250 мс и снова читает тик. Клика `#step` нет. Причина в журнале: `шаг не выполнялся — tickBefore=tickAfter`. `validateInvalidRepeatObservation` принимает равенство `"0"`/`"0"` без признака попытки шага.
- **Первый шаг:** выполнить реальную попытку шага в условии, где тик не должен продвинуться, перечитать числовые `tickBefore`/`tickAfterStep` после этой попытки и исключить повтор из выборки.
- **Проверка:** в isolated control у `unchanged-tick` есть след попытки шага, числовые равные тики, `valid: false`, повтор не входит в credit `n`. `validateInvalidRepeatObservation` краснеет, если попытки шага не было.

### 0400-T03 — BASE-02.02: зачёт раскрытия не требует состав 10/10

- **Место:** `media/baseline-protocol-validation.mjs` `validateTenByTenJournal` и `creditSampleFromMeasurement`; credit-цикл `measureTenByTen`.
- **Критерий:** BASE-02.02 — на 390 и 1440 подтвердить 10 подключений и 10 сигналов; невалидный повтор не входит в выборку.
- **Факт:** control journal показывает 10/10, но `validateTenByTenJournal` состав не проверяет. Независимый вызов `creditSampleFromMeasurement` с `connectionCount: 9` и `signalCount: 9` вернул `{ included: true }`. `compositionOk` в драйвере на зачёт не влияет.
- **Первый шаг:** включить в валидатор и credit обязательные `connectionCount === 10`, `signalCount === 10` и ключи сети/сигнала.
- **Проверка:** tamper состава 9/10 исключает повтор из credit и краснит `verify-ui-controls-control.mjs`. Положительный control на обеих ширинах остаётся 10/10.

### 0400-T04 — BASE-02.03 / BASE-02.05: credit доверяет сохранённому `scaleValidation`

- **Место:** `media/baseline-protocol-validation.mjs` `creditSampleFromMeasurement`; `verify-ui-controls-control.mjs` `auditScale` (`row.scaleValidation ?? validateScaleJournal(row)`).
- **Критерий:** BASE-02.03 / BASE-02.05 — ошибочный повтор исключается по фактическим полям журнала, не по заранее выставленному флагу.
- **Факт:** при `tickAfterStep === tickBefore` и `scaleValidation: { valid: true }` credit возвращает `{ included: true }`. Независимый `validateScaleJournal` на тех же полях даёт `тик не изменился`. Аудит 0400 тоже берёт готовый `scaleValidation`, если он есть.
- **Первый шаг:** всегда пересчитывать `validateScaleJournal` по полям журнала; сохранённый объект использовать только как справку.
- **Проверка:** tamper тика при старом `scaleValidation.valid: true` исключает sample и краснит аудит. Текущий scale `0→1`, `green_1000` `null→9999` после пересчёта остаётся валидным.
