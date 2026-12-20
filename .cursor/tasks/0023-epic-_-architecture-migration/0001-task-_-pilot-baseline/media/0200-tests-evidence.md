# 0200 — TESTS: доказательства BASE-01.02, BASE-03.01, BASE-03.02 (rev.04 после grok-0200-tests-03)

**Этап:** TESTS (продолжение по поручению пользователя после 3/3). **Снимок:** `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`.

## Изменения rev.04

| Область | Действие |
|---|---|
| Карта | `node generate-inventory-crosswalk.mjs` — пересобраны `contract-crosswalk-inventory.json` и `contract-crosswalk.md`; блок `legacy[]`: фактические `cases`, `retirementRoute`, без «discovery в registry» |
| Контроль consumers | `verify-baseline-consumers-control.mjs`: пересборка `collect-baseline-special-consumers.mjs` перед проверкой; поля `inspectSectionsWork*`; `registryLegacyOk`, `crosswalkLegacyOk`, `legacyAligned`; отказ заглушки `discovery в registry` |
| Registry 1143 | Без изменений логики; repro hash `a0acdfe6…feb5` |

---

## BASE-01.02 (без регрессии)

- `reproHashAligned`, `balanceFormula` `1146 − 3 − 6 + 23 = 1160`, `assignmentComplete` 1160/1160.
- Docker `verify-discovery-name-control.json` — 2026-12-20T00:15:02Z, exit 0.

---

## BASE-03.01

- 239 строк inventory; `legacy` в JSON синхронизирован с registry.
- `contract-crosswalk.md` §Legacy: превью имён + «всего N кейсов» + **запуск** / **снятие** (`retirementRoute`).
- Docker `verify-inventory-crosswalk-control` — exit 0.

---

## BASE-03.02

- `baseline-special-consumers.json` + crosswalk `legacy` — одинаковые списки кейсов (display-settings 9, event-page 26, …).
- `verify-baseline-consumers-control`: `crosswalkLegacyOk`, `legacyAligned: true`, `rejectsStub: "discovery в registry"`.
- Gap стендов — без изменений (topology + paired-project).

---

## Команды

```sh
node .cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/generate-inventory-crosswalk.mjs
docker run … verify-discovery-name-control.mjs
docker run … verify-crosswalk-gap-control.mjs
docker run … verify-baseline-consumers-control.mjs
docker run … verify-inventory-crosswalk-control.mjs
```

---

## JSON (Docker ~00:15:02Z)

Все четыре контроля exit 0; `verify-baseline-consumers-control.json`: `registryLegacyOk`, `crosswalkLegacyOk`, `legacyAligned` = true.

**Стоп** — ревью вне лимита 3/3: `media/grok-0200-tests-04.md` (пишет Grok).