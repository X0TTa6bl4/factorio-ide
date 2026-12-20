# 0100 — TESTS: ключи сетей и идентичность (PUB-06, PUB-09)

**Этап:** TESTS (остановка до IMPLEMENTATION и ревью Grok).  
**Предшественник:** [0003 closure](../../0003-task-_-workspace-boundaries/media/0003-closure.md).

## Покрытие ID

См. [tests-id-map.md](./tests-id-map.md).

## Публичный контракт (зафиксирован тестами)

- `src/modules/publications/application/identity.mjs` — заглушка до IMPLEMENTATION:
  - `normalizePublicationIdentity` — A1 на `publicPlan`, `publicNetworks`, `outputLinks`
  - `buildSourceTargetIndex`, `publicationStableTargets`, `applyTargetCorrespondence`, `resolvePublicationTarget` — A2

Эталон A1 независим: `test/fixtures/publications/a1-oracle.mjs`.

Сценарии: `test/fixtures/publications/scenarios.mjs` (две локальные `green_1`, global-owner baseline как в section-compile #1025, блоки d1/d2 + event).

## Реестр 0002

`dev/runner-test-registry.mjs` — области `network-panel` для:

- `test/contract/publication-keys.test.mjs`
- `test/module/publications.test.mjs`

## CLI

```sh
./dev/f-logic test:select --file test/contract/publication-keys.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs --list
```

Список: 4 файла, без дублей.

## RED (ожидаемая причина)

```sh
./dev/f-logic test:select --file test/contract/publication-keys.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **41 pass / 4 fail** (реестр зелёный) |
| PUB-06.01, PUB-06.02, PUB-09.01, PUB-09.02 | `publications identity не реализован (этап IMPLEMENTATION 0004/0100)` |
| Журнал | [publication-identity-red.log](./publication-identity-red.log) |
| Docker перед запуском | посторонних `f-logic-dev` тестовых контейнеров нет; `app` на :80 допустим |

## Манифест (preview)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0004-task-_-network-publications/0100-identity.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/contract/publication-keys.test.mjs \
  --include test/module/publications.test.mjs \
  --include test/fixtures/publications \
  --include src/modules/publications/application/identity.mjs \
  --include dev/runner-test-registry.mjs
```

`sha256` preview: `93d4af50d65a51fddca6b6ab8736cf460d345aff6459e0b5344e5789ef0d62c6` (7 файлов). Сохранённый манифест: [0100-tests-manifest.json](./0100-tests-manifest.json).

Продуктовая реализация на IMPLEMENTATION: `identity.mjs`, связывание с `publicNetworks` / `publicPlan` / run output links и индексом источников.