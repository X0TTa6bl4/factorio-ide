# Grok: TESTS 02 — 0023/0001/0400

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0400-ui-controls.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 02
- **Вердикт:** CHANGES_REQUIRED
- **Объём:** полное — драйвер, validation и `verify-ui-controls-control.mjs` изменены существенно (драйвер `27ab7f81…` → `71ae4223…`).
- **Предыдущая сводка:** [grok-0400-tests-01.md](./grok-0400-tests-01.md)
- **Версия:** снимок `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`. Control [baseline-performance-protocol-control.json](./baseline-performance-protocol-control.json) `capturedAt` 2026-12-20T00:59:39.372Z sha256 `2c2c18aec68fca728a819db61cb3441deb3263dc07b873c5fb1da5936cb4a0b5`, `runContext: isolated-snapshot/tree`. Драйвер sha256 `71ae42230890019ae5a4a79a7770b297fc30c26cf8f7e4d9a87add48e3e11eea`. Validation sha256 `bd6c7ff1f9fc788df4f706292f3f91c2f627d0a59397ba4a96299c653be8a0eb`. Verify sha256 `99a32cca69dc25ae6e289a0627a240c89f4af0c699b301fc49cae19ae368b340`. [verify-ui-controls-control.mjs](./verify-ui-controls-control.mjs) sha256 `7bd8c4373b5dd9a4655cce271ebae3de7a395758e3313320eb3916f14abf1a68`. JSON контроля 0400 `capturedAt` 2026-12-20T00:59:39.811Z; [baseline-protocol-verify.json](./baseline-protocol-verify.json) 2026-12-20T00:59:40.168Z sha256 `a70d5058506452241279aee17b88e2d193ccbbccd331e0bcd5df9252227237c1`.
- **Охват:** BASE-02.02, BASE-02.03, BASE-02.05.

## Блокеры

### 0400-T01 — BASE-02.03: журнал MutationObserver обрезан и не содержит всех изменений DOM

- **Место:** `media/baseline-performance-protocol.mjs` `measureScaleStep` (`domMutations.length >= 200`, в журнал `slice(0, 50)`); `validateScaleJournal` проверяет только `domMutationCount >= 1`; control `scale-1000-network-keys`: `domMutationCount: 200`, `domMutations.length: 50`.
- **Критерий:** BASE-02.03 — MutationObserver активен до клика и до применения включительно; записаны все фактические изменения DOM.
- **Факт:** observer теперь пишет записи и держится до `9999`, пустой журнал краснит валидатор. Потолок 200 сработал ровно на контроле, в JSON попали первые 50 записей. Независимый `validateScaleJournal` принимает `domMutationCount: 200` и `domMutations` из одной записи. Полный список изменений окна клик→применение в журнале отсутствует.
- **Первый шаг:** писать все мутации окна наблюдения без потолка, который отбрасывает записи; `domMutationCount` должен совпадать с длиной полного журнала; валидатор и credit отвергают обрезанный или пустой журнал.
- **Проверка:** в isolated control `domMutationCount === domMutations.length` и нет признака усечения; подмена усечения или пустого журнала краснит `validateScaleJournal` / `verify-ui-controls-control.mjs`. Пересъёмка control после правки драйвера.

### 0400-T03 — BASE-02.02: зачёт раскрытия по-прежнему не требует состав 10/10

- **Место:** `media/baseline-protocol-validation.mjs` `validateTenByTenJournal` (`if (comp)`); `creditSampleFromMeasurement`; `measureTenByTen` credit-payload без `composition`.
- **Критерий:** BASE-02.02 — на 390 и 1440 подтвердить 10 подключений и 10 сигналов; невалидный повтор не входит в выборку.
- **Факт:** при вложенном `composition` 9/9 валидатор и credit теперь отвергают повтор. Без `composition` независимый `creditSampleFromMeasurement` возвращает `{ included: true }`, в том числе для payload драйвера с `compositionOk: false` и для верхнеуровневых `connectionCount: 9`, `signalCount: 9`. Отсутствие состава не исключает повтор.
- **Первый шаг:** сделать `composition` обязательным в валидаторе и credit (`connectionCount === 10`, `signalCount === 10`, ключи сети и сигнала); передавать `composition` в credit-вызов `measureTenByTen`.
- **Проверка:** tamper 9/10 и вызов credit без `composition` исключают sample и краснят `verify-ui-controls-control.mjs`. Положительный control на обеих ширинах остаётся 10/10.
