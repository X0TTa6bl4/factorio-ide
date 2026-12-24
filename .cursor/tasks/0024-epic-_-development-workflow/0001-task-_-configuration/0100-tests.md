---
type: subtask
status: done
priority: high
created: 2026-12-24
updated: 2026-12-24
module: development-workflow
workflow: STRICT
parent: ./0000-configuration.md
---

# TESTS — Конфигурация и единый вход CLI

[Контракт](../../../docs/v2/stage-10-contract.md) · [Рубежи и команды](../../../docs/v2/stage-10-acceptance.md) · [WF-01](../../../docs/v2/stage-7-0024.md)

Подготовить .cursor/scripts/tests/test_w01.py до изменения реализации. Вход — контракт и принятые зависимости корня. Использовать фабрику контекста запуска в памяти и временный файл снимка. Полная команда next появится позже.

- AC-01 → [W01-01](tests/W01-01.md) — Роли и модели валидируются раздельно.
- AC-02 → [W01-02](tests/W01-02.md) — Неверные пределы и недоступная модель блокируют запуск.
- AC-03 → [W01-03](tests/W01-03.md) — Launch сохраняет снимок настроек.

Выполнить P(01) для исходного RED или пары чувствительных контролей по каждому ID. Предел P(01) — 180 с. Для P(06) и P(07) — 600 с, для прочих одиночных P и каждой BASE — 180 с. Остальные лимиты по методике. Не подтверждать RED отсутствующим импортом. В preview включить этот план, tests/, исполняемый набор, используемые фикстуры, помощники, настройки и эталоны. Получить единый TESTS PASS, сохранить и сверить манифест. До этого 0200 закрыт. Итоговый GREEN реализации — P(01).

## Результат TESTS (исполнитель)

- P(01) попытка 4 (ревью 4): [p01-run-attempt4.log](media/0000/tests/p01-run-attempt4.log), [p01-summary.json](media/0000/tests/p01-summary.json) — FAILED, 0.42 с, код 1, лимит 180 с. Чувствительные контроли PASS, включая отказ со снимком `reviews=9`; поведение RED — `workflow_entry_missing`.
- Закрыты B5 и B7 ([grok-0000-tests-03.md](media/0000/tests/reviews/grok-0000-tests-03.md)): в `assert_w01_02_c_outcome` снят `except AssertionError: pass`; при снимке в отказе требуется `reviews=8`.
