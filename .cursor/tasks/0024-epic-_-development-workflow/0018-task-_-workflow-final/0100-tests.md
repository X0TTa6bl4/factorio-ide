---
type: subtask
status: in-progress
priority: high
created: 2026-12-25
updated: 2026-12-26
module: development-workflow
workflow: STRICT
parent: ./0000-workflow-final.md
---

# 0100. TESTS для 0018

[Корень](./0000-workflow-final.md) · [Условия стенда](../0000-development-workflow.md#исправления-после-аудита) · [Контракт](../../../docs/v2/stage-10-contract.md) · [Эффекты](../../../docs/v2/stage-10-effects.md) · [Команды](../../../docs/v2/stage-10-acceptance.md)

- AC-01 — [W18-01 · Три режима от draft до Git](tests/W18-01.md)
- AC-02 — [W18-02 · Обрыв, fix-up и новый запуск](tests/W18-02.md)
- AC-03 — [W18-03 · Полный FINAL и независимый вердикт](tests/W18-03.md)

Создать `.cursor/scripts/tests/test_w18.py`, при необходимости `w18_support.py` и изолированные фикстуры. Методы `test_W18_01…03`, варианты a, b и далее с ID каждой мутации; для W18-02-b — отдельные subTest `W18-02-b-free`, `W18-02-b-busy`, `W18-02-b-foreign-approved` и блок review §7.6 (`W18-02-a-review-*`, `W18-02-d-review-close`). В W18-03 автоматизировать контроль комплекта; реальный FINAL и независимый вердикт — на 0300. Заменить в `test_w12.py` и `w12_support.py` устаревшие сквозные ожидания, **сохранить** исходные ID и контроли. Применить правила переутверждения из карты эпика.

На TESTS **без правок продукта** показать ожидаемый RED продукта либо чувствительность наблюдателя для **каждого** нового или изменённого ID; пройти положительную цепочку до первого RED. Обход architecture/reconcile (`I18-B1`) и `review_not_complete` при пустом PASS (`I18-B2`) проверять только через публичный CLI и внешние наблюдения. Отдельно проверить ложный успех FINAL, 18 операций, мета-контроль состава ALL/BASE, `W18-reassert-bundles`, `W18-x-fake-*`. Полный P(18) обязателен; FINAL/ALL/verify на TESTS не запускать, кроме мета-проверки состава. Передать таблицу покрытия и точный состав preview. До TESTS PASS остановиться.

Контекст возврата IMPLEMENTATION: [TESTS PASS №6](media/0000/tests/reviews/grok-0000-tests-06.md) (манифест `a3ddd4f45f29327f3e4fed6093f6f0220241a5f1fbefb36f9d894981d0051014`), [CHANGES_REQUIRED №1](media/0000/implementation/reviews/grok-0000-implementation-01.md); открытые `I18-T1`, `I18-B1`–`I18-B4`.

Перед TESTS сверить исторические версии 0015–0017 по их коммитам и перечень переутверждённых входов. На текущем дереве проверить состав ALL, включая обновлённые BASE, P(04), P(06), P(07), P(15) и P(16). До Docker подтвердить безопасную очистку из W16-02. Любую утрату эффекта передать владельцу по карте, без подмены старым PASS.

## Выборки

- Локальная P(18,01+02) — `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w18.py' -v -k test_W18_01 -k test_W18_02`.
- На TESTS и для всех новых вариантов — `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w18.py' -v`. Внешний лимит каждой новой выборки 3600 с.
- Итоговый GREEN на 0300 — FINAL по W18-03, включая ALL и verify. W18-03-b выполняется снаружи один раз по методике FINAL.

Исходные результаты — NOT_RUN.
