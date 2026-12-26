# Дефект продукта: `snapshot_live_queue` пропускает media 0012

Владелец: 0018 (`workflow_v2/acceptance.py`). На TESTS продукт не менялся.

## Контракт

W18-02-c и карта стенда: наблюдатель цикла должен отвергать запись, которую не видит снимок приёмки. Исторический пакет `3e0a52705df8490d` не переписывать. Leftover `14276485aaa1490e` не считать нормой и не удалять.

## Воспроизведение

1. Наблюдатель TESTS `snapshot_live_0012_media` видит файлы `0012-task-_-acceptance/media/`, включая leftover `14276485aaa1490e`.
2. `reproduce_product_snapshot_skips_0012_media` создаёт во временном корне пробный файл `.../0012-task-_-acceptance/media/0012/implementation/architecture-review/w18-probe/package.json`.
3. Наблюдатель TESTS видит пробный путь. `workflow_v2.acceptance.snapshot_live_queue` его пропускает из-за `_LIVE_SKIP_PARTS = ("/0012-task-_-acceptance/media/",)`.
4. Живой leftover тоже отсутствует в продуктовом снимке: `assert_acceptance_snapshot_sees_0012_media`.

P(18) `W18-02-c` и P(12) `W12-03-c` падают на этом расхождении после успешного изолированного CLI-цикла и сверки живой очереди.

Исторический пакет и leftover не удалялись.
