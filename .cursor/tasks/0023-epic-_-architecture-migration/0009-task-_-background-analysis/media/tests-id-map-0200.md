# 0200 — карта ID (CUT-03)

| ID | Файл | Имя теста | Что ловит |
|---|---|---|---|
| CUT-03.01 | `test/integration/analysis-recovery.test.mjs` | `CUT-03.01 — DataCloneError и ошибка Worker…` | Одно пересоздание на эпизод, `completeRecovery` → ready, `mainFallbackCount` 0, второй независимый сбой → новый `episodeCount` |
| CUT-03.02 | тот же | `CUT-03.02 — двойной сбой до подтверждения…` | Два `failRecovery` → unavailable, ввод/снимок доступны, `recoveryLoopCount` 0 |
| CUT-03.03 | тот же | `CUT-03.03 — смена сессии B…` | Поздний A не меняет B; испорченные поля конверта не применяются |
| CUT-03.01 | `test/unit/editor/config-analysis-transfer.test.mjs` | `CUT-03.01 — DataCloneError при inspect-project…` | Перенос с pilot L161: recovery harness вместо main fallback |
| CUT-03.02 | `test/unit/editor/config-analysis-transfer.test.mjs` | `CUT-03.02 — ошибка Worker при schedule…` | Перенос с pilot L197: unavailable, не `scheduleProjectInspect` на main |
| CUT-03.02 | `test/unit/editor/config-analysis-host.test.mjs` | `рабочий режим без Worker: checkSection недоступен…` | `productionMode: true`, reject `/analysis-unavailable/` |
| CUT-03.02 | `test/unit/editor/config-analysis-host.test.mjs` | `явный sync: host без Worker…` | Отдельный путь: `worker: false`, локальный check (не рабочий режим) |
| (реестр) | `test/integration/analysis-recovery.test.mjs` | реестр 0002 | `network-panel` |
| (заглушка) | тот же | контроль заглушки | `ANALYSIS_RECOVERY_STUB_MARKER` |

Перенос из [pilot-test-inventory](../pilot-test-inventory.md): `config-analysis-transfer` L161/L197, `config-analysis-host` L155 (двойной сбой Worker → CUT-03.02 split).

**r02 (0200-I01):** транспорт — `harness.mjs` (`worker: null`), `worker-mock.mjs` (`kind: result`, sync error, `recreate`); сценарии integration/unit без правок.