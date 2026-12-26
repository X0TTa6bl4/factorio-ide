# Дефект продукта: resume не принимает `externalIds` и не снимает CLI `block`

Владелец: 0015 (resume/block) при стыке W12-02. На TESTS `workflow_v2` не менялся.

## Контракт

- [W12-02](../../../../../../0012-task-_-acceptance/tests/W12-02.md) и [W18-02-a](../../../../tests/W18-02.md): STANDARD `T-stop` с одним принятым шагом и одним незавершённым; register A1/C1; обрыв до submit; block; resume с `externalIds` A1/C1.
- [10.3](../../../../../../docs/v2/stage-10-contract.md): `resume` принимает launch, известные `externalIds` и подтверждение состояния вызова.

## Воспроизведение

Изолированный `W16Stand`, STANDARD `0022`, соседняя LIGHT `0024` утверждается после register T-stop:

1. `next` выдаёт `0022` / `A1`. `register` A1/C1. Соседняя `0024` утверждается. Повторный `next` не выдаёт соседа.
2. Принят только шаг `0100`. Submit нет. Зарегистрирован следующий вызов.
3. `block` `reason=external_call_unknown` → в state `blocked.reason=external_call_unknown`, `task=0022`.
4. `resume` с `launch=L1`, `action=recover`, `externalIds={A1:C1}` → `INVALID` / `payload_unknown`.
5. `blocked` остаётся. Маршрут return / fix-up / close на этом стенде недостижим без ослабления resume.

JSON: [W18-02-a-resume-block.json](W18-02-a-resume-block.json). Тот же обрыв на P(12): `W12-02-a/b/c/x-resume-block.json`.

Причина в продукте: `RESUME_PAYLOAD_KEYS` = `{launch, queuePath, action, summaryPath}`; `clear_blocked_on_resume` снимает блок только при `resumeWhen=external_done`. CLI `block` пишет `blocked` без `resumeWhen`.

Тест не ослаблялся: после resume ожидается продолжение до return, fix-up и close.
