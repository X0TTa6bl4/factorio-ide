# 0600 — TESTS: доказательства BASE-02.07

**Этап:** TESTS only. **Снимок:** `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`. **Копия:** `media/isolated-snapshot/tree`.

## Таблица целостности (до повторов)

| Серия | Статус | Доказательство |
|---|---|---|
| full run 1–3 | **подтверждён** | `test-full-run*.log`: 1296 строк, `ℹ pass 1160`, `fail 0`, JSON `exitCode: 0`, `chromiumDockerInvocations: 1` |
| targeted run 2–3 | **подтверждён** | `targeted-run2/3.log`: 178 строк, `ℹ pass 161` |
| targeted run 1 | **повреждён** | `targeted-run1.log`: 1 строка (BG-01), нет итога pass 161; JSON `integrity: damaged` |
| Параллельные test-контейнеры при съёмке 3× full | **условия не доказаны** | `concurrencyNote` в JSON; интервалы `intervalStartedAt` в сохранённых строках null |
| Число `browserContext` на прогон | **ограничение** | Не в журнале; внешнее: 1× `docker run` → runner → `chromium.launch` в [playwright-test-setup.mjs](./isolated-snapshot/tree/test/browser/playwright-test-setup.mjs) |

Пересъёмка targeted run 1 отложена до **IMPLEMENTATION** (`--retargeted-run=1` после `docker ps --no-trunc` без второго `f-logic-dev`).

## Состав наборов

| Набор | Ожидание | Источник |
|---|---|---|
| Targeted | 35 файлов → 161 pass | [targeted-browser-list.txt](./targeted-browser-list.txt), [discovery-executable.json](./discovery-executable.json) `targetedBrowser.summary` |
| Full | 1160 pass | discovery `testFull.summary`, логи `test-full-run*.log` |

## Прогоны TESTS

```sh
docker ps --no-trunc   # 2026-12-20: app + rabbitmq (Paused); нет f-logic-dev
node media/validate-wall-targeted-series.mjs    # exit 0, run1Ok: false
node media/verify-wall-suite-timing.mjs         # methodologyGreen, redOk
node media/wall-time-series-isolated.mjs --metadata-only
```

`docker-ps` зафиксирован: [docker-ps-0600-tests.txt](./docker-ps-0600-tests.txt).

## RED (verify-wall-suite-timing)

| Контроль | Назначение |
|---|---|
| `detectsTruncatedLog` | однострочный синтетический журнал |
| `detectsMissingPassSummary` | много строк без `pass 161` |
| `detectsSyntheticIntactLog` | синтетический целый журнал (третья «целая» серия) |
| `detectsIntactRun2/3` | живые логи run 2/3 |
| `detectsDamagedRun1` | живой обрезанный run 1 |
| `detectsZeroChromiumRow` | tamper `chromiumDockerInvocations: 0` |

## Хеши (после прогона TESTS)

| Файл | sha256 |
|---|---|
| `verify-wall-suite-timing.mjs` | см. `verify-wall-suite-timing.json` → `hashes` |
| `validate-wall-targeted-series.mjs` | см. `verify-wall-suite-timing.json` → `hashes` |
| `wall-time-series-isolated.mjs` | см. `verify-wall-suite-timing.json` → `hashes` |

**Стоп** — ревью Grok: `media/grok-0600-tests-01.md` (01/10).