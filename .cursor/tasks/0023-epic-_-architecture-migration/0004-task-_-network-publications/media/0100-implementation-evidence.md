# 0100 — IMPLEMENTATION: identity A1/A2

**Этап:** IMPLEMENTATION (остановка до `grok-0100-implementation-01.md`).  
**TESTS SHA:** `93d4af50d65a51fddca6b6ab8736cf460d345aff6459e0b5344e5789ef0d62c6`

## Реализация

- `src/modules/publications/application/identity.mjs` — A1 (`normalizePublicationIdentity`, `networkKeyId`) и A2 (сессионный `buildSourceTargetIndex`, `publicationStableTargets`, `applyTargetCorrespondence`, `resolvePublicationTarget`).
- A2: проверка привязки по `deviceId` (перераздача id), перенос ключей при подтверждённом `rename`, retire при смене фрагмента схемы (`sourceFingerprint` по диапазону комбинатора), отказ при неоднозначном `device-rebind`.
- `src/section-compile.js` — стабильные `n*` по семантике сети (`wireIdsBySemantic`, PUB-06.01) и расширение `compareWirePlans` (removed/added + rename global на владельце, PUB-06.02).

## GREEN (обязательная выборка)

```sh
./dev/f-logic test:select --file test/contract/publication-keys.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **45 pass / 0 fail** |
| PUB-06.01, PUB-06.02, PUB-09.01, PUB-09.02 | зелёные |
| Регрессия | section-compile + wire-scope зелёные |
| Журнал | [publication-identity-green.log](./publication-identity-green.log) |