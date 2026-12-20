# 0200 — IMPLEMENTATION: события и контракт (NAV-03, NAV-05)

**Этап:** IMPLEMENTATION (остановка до `grok-0200-implementation-01.md`).  
**TESTS SHA:** `7e6cbdf8f8c1cc11927a5ea6099945e729e43cfbf4e6a3ba7ae903bdeae6e05c`

## Реализация

- `src/modules/navigation/application/index.mjs`:
  - `validateNavigationCommand` — отклоняет абсолютный `range` и неполный payload.
  - `runNavigationIntent` — ветка событий по `plan.outputs` и `bindingId`; отказ при несовместимом цвете порта; `bindingId` в `openPort`.
  - Коды `ambiguous-target` при retired-ключе после неоднозначного `device-rebind`.
- `src/modules/publications/application/identity.mjs` — флаг `navigationAmbiguous` при отказе `applyTargetCorrespondence` (ambiguous); `resolvePublicationTarget` возвращает `reason: "ambiguous"`.

Тесты и оракулы не менялись.

## GREEN (обязательная выборка)

```sh
./dev/f-logic test:select --file test/module/navigation.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/editor/config-blocks.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **33 pass / 0 fail** |
| NAV-03.01, NAV-03.02, NAV-05.01, NAV-05.02 | зелёные |
| Регрессия 0100 | NAV-01/02 pass |
| Журнал | [navigation-targets-green.log](./navigation-targets-green.log) |

## Манифест (check)

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  ".cursor/tasks/0023-epic-_-architecture-migration/0005-task-_-network-navigation/0200-event-targets.md"
```

Фактический `check` (review=1, status=mismatch):

```json
{"changed": ["src/modules/navigation/application/index.mjs"], "sha256": "7e6cbdf8f8c1cc11927a5ea6099945e729e43cfbf4e6a3ba7ae903bdeae6e05c"}
```

Дополнительно для NAV-05.02: `src/modules/publications/application/identity.mjs` (вне списка `changed` манифеста 0200). Frozen inputs без изменений.