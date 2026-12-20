# BASE: ID → скрипт → артефакт (этап TESTS)

| ID | Скрипт / команда | RED / GREEN контроль | Артефакт (переиспользование) |
|---|---|---|---|
| BASE-01.01 | `node media/collect-snapshot-manifest.mjs`; `node media/verify-snapshot-manifest-control.mjs` | RED: пропуск dirty или hash mismatch; GREEN: `hashAligned` | [verify-snapshot-manifest-control.json](./verify-snapshot-manifest-control.json), [snapshot-manifest.json](./snapshot-manifest.json) |
| BASE-01.02 | `collect-discovery.mjs`, `verify-discovery-repro-isolated.mjs`, `verify-discovery-name-control.mjs` | GREEN: `reproHashAligned` + `reproMatch`, `fullAligned`, `detectsOmitted`, `detectsDuplicateGap`; RED: hash/repro drift | [verify-discovery-name-control.json](./verify-discovery-name-control.json), [discovery-repro-isolated.json](./discovery-repro-isolated.json) |
| BASE-01.03 | Исторически: `run-isolated-control.mjs`, `run-isolated-test-full.mjs`. TESTS 0100: `collect-isolation-write-baseline.mjs`, `verify-isolation-write-paths.mjs`, `verify-host-app-availability.mjs`, `verify-isolation-host-control.mjs` | GREEN: фазы unit/browser/c8 + HTTP host; RED: in-memory tamper в `verify-isolation-write-paths` | [isolation-write-path-baseline.json](./isolation-write-path-baseline.json), [verify-isolation-write-paths.json](./verify-isolation-write-paths.json), [verify-host-app-availability.json](./verify-host-app-availability.json), [isolated-control-report.json](./isolated-control-report.json) |
| BASE-02.01 | `docker … node media/worker-mode-probe.mjs`; `verify-worker-mode-probe-control.mjs` | GREEN: `workerCreated` + revision match; preload `workerCreated:false`; RED: `detectsDisabledWorker` | [worker-mode-probe.json](./worker-mode-probe.json), [verify-worker-mode-probe-control.json](./verify-worker-mode-probe-control.json) |
| BASE-02.02 | control journal + `verify-ui-controls-control.mjs` | GREEN: composition 10/10, раскрытия 390+1440; RED: `detectsHiddenSignalExpand` | [baseline-performance-protocol-control.json](./baseline-performance-protocol-control.json), [verify-ui-controls-control.json](./verify-ui-controls-control.json) |
| BASE-02.03 | тот же + `verify-ui-controls-control.mjs` | GREEN: DOM 1000 ключей; `green_1000`/`signal-A` null→9999; `observerThroughApply`; RED: `detectsUnchangedTickScale`, `detectsTwoNetworksChanged` | journal `scale-1000-network-keys` |
| BASE-02.04 | control journal + `verify-port-space-control.mjs` | GREEN: port+space ×390/1440 ×0/1000 мс; RED: `detectsUnchangedPort`, legacy isolated RED via `baseline-protocol-verify` | `visibleChangeJournal`, [verify-port-space-control.json](./verify-port-space-control.json) |
| BASE-02.05 | `baseline-protocol-verify.mjs` + `verify-ui-controls-control.mjs` | 6 live пробы; credit без invalid; RED: `detectsAcceptedInvalidRepeat`, `detectsMissingTimeout` | [baseline-protocol-validation.mjs](./baseline-protocol-validation.mjs), [verify-ui-controls-control.json](./verify-ui-controls-control.json) |
| BASE-02.06 | TESTS: `verify-ui-credit-sampling.mjs` + [protocol.md](./protocol.md); IMPLEMENTATION: `verify-ui-credit-implementation.mjs` | TESTS: control + short sequence; RED в sampling; IMPLEMENTATION: `credit-01` n≥30 все сочетания | [verify-ui-credit-sampling.json](./verify-ui-credit-sampling.json), [verify-ui-credit-implementation.json](./verify-ui-credit-implementation.json), [baseline-performance-protocol-credit-01.json](./baseline-performance-protocol-credit-01.json) |
| BASE-02.07 | TESTS: `verify-wall-suite-timing.mjs` + `validate-wall-targeted-series.mjs`. IMPLEMENTATION: `wall-time-series-isolated.mjs --retargeted-run=1` + `verify-wall-suite-implementation.mjs` | TESTS: run1 повреждён; IMPLEMENTATION: только run1 переснят | [0600-implementation-report.md](./0600-implementation-report.md), [verify-wall-suite-implementation.json](./verify-wall-suite-implementation.json), [wall-time-isolated-series.json](./wall-time-isolated-series.json) |
| BASE-03.01 | `node media/generate-inventory-crosswalk.mjs` (legacy cases + `retirementRoute`); `verify-inventory-crosswalk-control.mjs` | GREEN: `fullComplete`; RED: `detectsPrunedRow` | [contract-crosswalk-inventory.json](./contract-crosswalk-inventory.json), [contract-crosswalk.md](./contract-crosswalk.md) |
| BASE-03.02 | `collect-baseline-special-consumers.mjs`, `verify-crosswalk-gap-control.mjs`, `verify-baseline-consumers-control.mjs` | RED: gap стенда; неучтённый timing-stand с `inspectSectionsWorkCount`; legacy без имён | [baseline-special-consumers.json](./baseline-special-consumers.json), [verify-baseline-consumers-control.json](./verify-baseline-consumers-control.json) |

### Control-прогон UI (TESTS)

```sh
docker ps --no-trunc
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace \
  -e BASELINE_CONTROL_MODE=1 \
  -e BASELINE_PROTOCOL_OUT=baseline-performance-protocol-control.json \
  f-logic-dev:1.56.1 node .cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/baseline-performance-protocol.mjs
node .cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/baseline-protocol-verify.mjs
```

Зачётные серии (30 UI reps, 30 port debounce, 3× wall) — только IMPLEMENTATION после TESTS PASS.