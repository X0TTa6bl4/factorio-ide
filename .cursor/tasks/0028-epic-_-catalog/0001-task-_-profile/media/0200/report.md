# 0028/0001/0200 — IMPLEMENTATION (попытка 3, I-QUAL)

## Context

| ID | revision | greenSha256 |
|---|---|---|
| 0028/0001/0200 | `505d480862a2d530002ba7923d3abf6481d140afa12d9fdf2b5d5ed8b1b4cc82` | `403869d0d5f8b4e721725f273c8eab09539b57a08f172dbc07c39db72fc2018d` |

Ревью №02: FAIL, **I-QUAL** (I-OPEN закрыт).

## Изменения продукта

`src/catalog/profile.js` — в `validateQualities` для **space-age** набор уровней `{0,1,2,3,5}` и уникальность `usedLevels` применяются ко **всем** записям кроме `quality-unknown`, **без** условия `role === ordinary`. Для **base** по-прежнему только `quality/normal` (допустим при technical).

## GREEN cases

| exit | tests | pass | fail | skip |
|---:|---:|---:|---:|---:|
| 0 | 11 | 11 | 0 | 0 |

```sh
docker ps --no-trunc
./dev/f-logic --timeout 180 test:select --file test/module/catalog/profile.test.mjs
```

Журналы: [cases-full.log](cases-full.log), [implementation/cases.log](implementation/cases.log) (sha256 `2e0b7d0ee4e1f3af315fcf15197381684dc9b567908f0f844aefb18ac31032f0`), [implementation/green.json](implementation/green.json).

## Порчи (копии)

[i-open-verify.mjs](i-open-verify.mjs) → [i-open-repro.log](i-open-repro.log): исходные base/space-age **ok**; 8× I-OPEN + 2× I-QUAL → `invalid-catalog` без `value`.