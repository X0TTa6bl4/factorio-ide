# 0200 — IMPLEMENTATION i02 (после I01)

## Восстановление манифеста TESTS

| Файл | SHA256 |
|---|---|
| `test/fixtures/publications/scenarios.mjs` | `cfa15e461be0751aceeae063c801692252d90e7c71a3c7f2f0d15ca79a676e67` |
| `test/fixtures/publications/connections-oracle.mjs` | `b3ee733a85a6d495a938fcb09acee295c3438f4010e2a05272966827859eb205` |

## Продуктовый diff (разрешённый)

- `src/modules/publications/application/connections.mjs` — реализация PUB-03 (без заглушки), выровнена с утверждённым oracle.
- `src/section-compile.js` — `outputLinks`: привязки сценария `in` и `out`.

## Прогон

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs
```

**46/48** — fail: PUB-03.01, PUB-03.03.

См. обоснование: [grok-0200-implementation-02.md](./grok-0200-implementation-02.md).