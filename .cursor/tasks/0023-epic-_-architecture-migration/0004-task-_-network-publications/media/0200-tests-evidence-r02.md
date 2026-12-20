# 0200 — TESTS r02 (после grok-0200-implementation-02 I02)

**Этап:** TESTS повтор · **Предшественник:** обоснование fixture-diff в [grok-0200-implementation-02.md](./grok-0200-implementation-02.md).  
**Продукт (не в манифесте, сохранён):** `connections.mjs` (реализация), `section-compile.js` (in/out привязок событий в `outputLinks`).

## Изменения фикстур (review 2)

| Файл | Суть |
|---|---|
| `scenarios.mjs` | `section()` пробрасывает `book`; `pub03ConfigProducers` — `sectionId: null` для `portLinksFromPrepared` |
| `connections-oracle.mjs` | Группировка подключений по блоку (`deviceId` + `sectionId` + `view`, in+out в одной строке); `portLinksFromPrepared`: `""` ≡ `null` для области провода |

Откат review 1 → review 2: `3ce87349…` → `43283fe3…` (см. манифест).

## Покрытие ID

Без изменений утверждённых тестовых файлов — [tests-id-map-0200.md](./tests-id-map-0200.md).

## Контроль реализации (не предъявление RED)

С полной реализацией `connections.mjs` обязательная выборка **48/48 GREEN** — [publication-connections-fixture-verify.log](./publication-connections-fixture-verify.log).  
На этапе TESTS фиксируем контракт и RED при заглушке.

## RED (заглушка `connections.mjs`)

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **45 pass / 3 fail** |
| PUB-03.01, PUB-03.02, PUB-03.03 | `publications connections не реализованы (этап IMPLEMENTATION 0004/0200)` |
| Регрессия PUB-06, PUB-09 + section-compile + wire-scope | зелёная |
| Журнал | [publication-connections-red.log](./publication-connections-red.log) |

## Манифест (preview, review 2)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0004-task-_-network-publications/0200-connections.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 2 \
  --include test/contract/publication-keys.test.mjs \
  --include test/module/publications.test.mjs \
  --include test/fixtures/publications \
  --include src/modules/publications/application/connections.mjs \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `review` | 2 |
| `sha256` preview | `43283fe38a637186dc928122533ef862510703717df600b808b5d41b1ac53307` |
| Файлов | 8, `status: ok` |
| Сохранённый | [0200-tests-manifest.json](./0200-tests-manifest.json) |

`save` после review 2 возможен только при `grok-0200-tests-02.md` с `TESTS PASS SHA256=…` (скрипт `test_manifest.py`).

**Стоп** — `grok-0200-tests-02.md` агентом не создаётся.