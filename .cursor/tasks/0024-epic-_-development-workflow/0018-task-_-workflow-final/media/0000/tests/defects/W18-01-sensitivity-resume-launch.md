# Дефект продукта: resume не сверяет `launch`

Владелец: 0015 (`resume`). На TESTS продукт не менялся.

## Контракт

[10.3](../../../../../../docs/v2/stage-10-contract.md): `resume` принимает `launch`. Парный контроль W18-01 / W12-02 вызывает фактический CLI `resume` и искажённый конверт на том же пути.

## Воспроизведение

Изолированный `W16Stand`, STANDARD `0022`:

1. draft → validate → approve → `next` `OK`.
2. `resume` с `launch=L9`, `action=recover` → `OK` / `recovered`, `data.replay=true`, `seq=2`.
3. Продукт не возвращает `launch_mismatch` и не отвергает чужой запуск.

Контроль: тот же стенд, `resume` с `launch=L1` тоже даёт `OK`. Отказ чужого launch на целевом контракте достижим; падение вызвано эффектом продукта.

Наблюдалось в `W18-01-sensitivity-resume` и `W12-02-sensitivity`.
