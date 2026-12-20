# 0200 — IMPLEMENTATION: подтверждение GREEN

**Этап:** IMPLEMENTATION (TESTS PASS — [grok-0200-tests-04.md](./grok-0200-tests-04.md), [0200-tests-evidence.md](./0200-tests-evidence.md) rev.04).  
**Снимок:** `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`, `isolatedTreeSha256` `608b2d85d86a5f12b7dcfb973d78f0eddd8824d55bf6aef57b57ed760d4843b2`.

**Границы прогона:** снимок не пересоздавался; `test:full` и продуктовые тесты не запускались. Продуктовый код не менялся — утверждённый перечень артефактов TESTS и контролей подтверждён повторным прогоном.

Перед прогоном `docker ps --no-trunc`: активных `f-logic-dev` тестовых контейнеров нет.

## Таблица по ID (IMPLEMENTATION)

| ID | Команда | Результат | Журналы / артефакты |
|---|---|---|---|
| **BASE-01.02** | Один контейнер `f-logic-dev:1.56.1`: `node …/verify-discovery-name-control.mjs` | **GREEN:** exit 0; `fullAligned: true`, `assignmentComplete` 1160/1160, `detectsOmitted: true`, `detectsDuplicateGap: true`, `reproMatch` + `reproHashAligned: true`, hash `a0acdfe6…feb5` (live **2026-12-20T00:18:29.900Z**) | [verify-discovery-name-control.json](./verify-discovery-name-control.json) (sha256 `ed1bd57b…0f9`), [discovery-registry.json](./discovery-registry.json) (`5727ab12…a05a`), [discovery-repro-isolated.json](./discovery-repro-isolated.json), [discovery-executable.json](./discovery-executable.json), журнал [test-full-isolated-final.log](./isolated-snapshot/tree/dev/artifacts/pilot-baseline-0023-runs/test-full-isolated-final.log) `ℹ pass 1160` |
| **BASE-03.01** | тот же контейнер: `verify-inventory-crosswalk-control.mjs` | **GREEN:** `rowCount: 239`, `assignedCount: 151`, `outsidePilotCount: 86`, `consumerCount: 2`, `fullComplete: true`, `detectsPrunedRow: true` (**00:18:30.056Z**) | [contract-crosswalk-inventory.json](./contract-crosswalk-inventory.json) (`03604d6e…e86e`, `capturedAt` 00:14:55Z), [contract-crosswalk.md](./contract-crosswalk.md), [verify-inventory-crosswalk-control.json](./verify-inventory-crosswalk-control.json) |
| **BASE-03.02** | тот же контейнер: `verify-crosswalk-gap-control.mjs`, `verify-baseline-consumers-control.mjs` | **GREEN:** gap topology + paired-project — `detectsGap` / `fullHasConsumer`; consumers — `pass: true`, `registryLegacyOk`, `crosswalkLegacyOk`, `legacyAligned`, `rejectsStub: "discovery в registry"` (**00:18:29.930Z**, **00:18:30.033Z**) | [verify-crosswalk-gap-control.json](./verify-crosswalk-gap-control.json), [verify-baseline-consumers-control.json](./verify-baseline-consumers-control.json), [baseline-special-consumers.json](./baseline-special-consumers.json) (пересобирается контролем; sha256 после прогона `4a18e11f…3f6`) |

## Сверка карта ↔ registry ↔ журнал (read-only)

| Проверка | Исход |
|---|---|
| Карта 239 строк | 151 assigned + 86 outside + 2 consumer; заголовок JSON `assignedCount: 153` = assigned + consumer (как в TESTS PASS) |
| Registry static | 1143 объявления; баланс к 1160 pass — `1146 − 3 − 6 + 23 = 1160` |
| Журнал full (снимок) | `test-full-isolated-final.log`: pass **1160**, fail 0, skipped 0 |
| Targeted browser | [targeted-browser-list.txt](./targeted-browser-list.txt) — **35** путей `test/browser/*.mjs` (явный список пилота) |
| Legacy на карте | Шесть записей с фактическими `cases` и `retirementRoute`; заглушки «discovery в registry» нет |
| Методика TESTS | [0200-tests-evidence.md](./0200-tests-evidence.md) rev.04 без изменений (sha256 `f7a58a02…54dc`) |

## Команда (один тестовый контейнер)

```sh
docker ps --no-trunc
REL=".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media"
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 sh -c "
    node \"$REL/verify-discovery-name-control.mjs\" &&
    node \"$REL/verify-crosswalk-gap-control.mjs\" &&
    node \"$REL/verify-baseline-consumers-control.mjs\" &&
    node \"$REL/verify-inventory-crosswalk-control.mjs\""
```

**Стоп** — ревью Grok IMPLEMENTATION → `grok-0200-implementation-01.md`.