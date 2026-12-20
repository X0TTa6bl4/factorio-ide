# 0200 — IMPLEMENTATION: подключения и цели портов (verify r03)

**Этап:** IMPLEMENTATION verify после TESTS r02 PASS.  
**TESTS:** [grok-0200-tests-02.md](./grok-0200-tests-02.md), manifest sha `43283fe38a637186dc928122533ef862510703717df600b808b5d41b1ac53307` (`review: 2`).

На этом шаге утверждённые тестовые файлы и фикстуры манифеста **не менялись** — только подтверждение реализации.

## Продукт

- `src/modules/publications/application/connections.mjs` — `buildPublicationConnections`, `resolvePublicationPortBinding`, `publicationNavigationTargets` (ключи A1 через `networkKeyId`; подключения сгруппированы по блоку `deviceId` + `sectionId` + `view`, in+out в одной строке).
- `src/section-compile.js` — в `outputLinks` для привязок сценария событий учитываются направления `in` и `out`.

Фикстуры r02 (`scenarios.mjs`, `connections-oracle.mjs`) приняты на этапе TESTS — см. [0200-tests-evidence-r02.md](./0200-tests-evidence-r02.md).

## Manifest check

```sh
python3 -B .cursor/scripts/test_manifest.py check \
  --task .cursor/tasks/0023-epic-_-architecture-migration/0004-task-_-network-publications/0200-connections.md
```

| Поле | Значение |
|---|---|
| `status` | ok |
| `review` | 2 |
| `sha256` | `43283fe38a637186dc928122533ef862510703717df600b808b5d41b1ac53307` |
| `changed` / `added` / `removed` | пусто (8 файлов) |

## Обязательная выборка (GREEN)

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **48 pass / 0 fail** |
| PUB-03.01–03, PUB-06, PUB-09 + section-compile + wire-scope | зелёные |
| Журнал | [publication-connections-green.log](./publication-connections-green.log) |

**Стоп** — `grok-0200-implementation-03.md` не создаётся агентом.