# Протокол измерений baseline (0023/0001)

Снимок: `contentSnapshotId` в [snapshot-manifest.json](./snapshot-manifest.json). Изолированное дерево: [isolated-snapshot/copy-manifest.json](./isolated-snapshot/copy-manifest.json).

Карта ID: [tests-id-map.md](./tests-id-map.md).

## Общие условия

| Параметр | Значение |
|---|---|
| Образ | `f-logic-dev:1.56.1` |
| Chromium (факт) | HeadlessChrome **141** ([runtime-environment.json](./runtime-environment.json)) |
| CPU Docker | **4** vCPU (cgroup) |
| Viewport preload | **768×1024** (дефолт; BASE-02 UI — **390** и **1440** в сценариях) |
| `test:full` | `--ipc=host`, `--test-concurrency=1`, preload Playwright |
| Рабочий UI-профиль | debounce **1000** мс, без `fast-analysis-hooks` |
| Публичная fixture (Worker/порт) | `data/examples/rail-stations-dispatcher.f-logic-draft.json` |
| Фикстуры UI масштаба | [baseline-protocol-fixtures.mjs](./baseline-protocol-fixtures.mjs) |
| Конкуренция контейнеров | **один** тестовый контейнер; перед прогоном `docker ps --no-trunc` |
| Артефакты прогона | mount изолированной копии: `isolated-snapshot/tree/dev/artifacts/` |

## Изоляция (BASE-01)

1. `node media/prepare-isolated-snapshot.mjs`
2. `node media/run-isolated-control.mjs` → unit в копии
3. Wall/targeted/c8: Docker на копии; журналы `dev/artifacts/pilot-baseline-0023-runs/`

## Wall time (BASE-02.07)

| Контур | Команда | Серии на baseline | Артефакт |
|---|---|---:|---|
| Unit | `node dev/commands.mjs test` | 3 (host, исторически) | [wall-time-unit.json](./wall-time-unit.json) |
| Полный | `node dev/commands.mjs test:full` | **3×** в копии (`wall-time-series-isolated.mjs --full`) | [wall-time-isolated-series.json](./wall-time-isolated-series.json) |
| Targeted | `node dev/run-targeted-browser.mjs targeted-browser-list.txt` | **3×** в копии | `targeted-run*.log` в artifacts копии |

Проверка TESTS: [verify-wall-suite-timing.mjs](./verify-wall-suite-timing.mjs) (+ [validate-wall-targeted-series.mjs](./validate-wall-targeted-series.mjs)). Пересъёмка одного targeted: `wall-time-series-isolated.mjs --retargeted-run=N` (на TESTS без `--retargeted-run`).

На этапе **TESTS** — сверка сохранённых 3× серий; повтор только при смене снимка или доказанной конкуренции (`concurrencyNote` в JSON).

## UI, тик, порт (BASE-02.02–06)

| Сценарий | Фикстура | Повторы (зачёт) | TESTS control |
|---|---|---:|---|
| Одна сеть **10 подключений + 10 сигналов** | `schemeOneNetworkTenByTen()` → `green_1` | **30** (+3 прогрев) на 390 и 1440 | 1 rep, 0 warmup |
| **1000 различных ключей** сетей + один шаг | `schemeDistinctNetworkKeysWithEvent(1000)` (`green_1…green_1000`, событие на `green_1000`) | **30** (+3 прогрев) на **390** и **1440** (шаг) | 1 rep |
| Смена порта + debounce 1000/0, пробел | `schemePortChangeBase()` + rail для Worker | **30** на 390 и 1440 | 1 rep |

Скрипт: [baseline-performance-protocol.mjs](./baseline-performance-protocol.mjs). Проверка: [baseline-protocol-verify.mjs](./baseline-protocol-verify.mjs).

Журнал: `visibleChangeJournal` — обязательны числовые `tickBefore`/`tickAfterStep`, `networkKeyCount` для scale, `beforePort`/`afterEditPort` для порта, MutationObserver активен до применения шага (scale).

Стадийные счётчики Simulation→DOM **недоступны** в продукте — внешний замер (mutation, ключи в DOM).

## Режим Worker (BASE-02.01)

[worker-mode-probe.mjs](./worker-mode-probe.mjs) → [worker-mode-probe.json](./worker-mode-probe.json) (`production-ui.workerCreated` + `revisionMatch`; preload без Worker).

## Сопоставимость с **0012**

Те же fixture/debounce/viewports/REPS≥30 и три targeted wall-серии — см. `alignment0012` в выходе протокола.

## Discovery (BASE-03)

Файловый: [discovery-registry.json](./discovery-registry.json). Исполняемый: [discovery-executable.json](./discovery-executable.json).