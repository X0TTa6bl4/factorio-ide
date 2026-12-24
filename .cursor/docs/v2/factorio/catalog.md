# Каталог игровых сигналов

Снимок Factorio 2.1.24: [data/factorio/2.1.24](../../../../data/factorio/2.1.24/README.md). Производная таблица: [data/signal-catalog/2.1.24](../../../../data/signal-catalog/2.1.24/manifest.json). Контракт модуля — [Catalog](../modules/catalog/README.md).

Профили `base` и `space-age` раздельны. Сырые прототипы: 1218 base и 2249 Space Age. Это не число кнопок игрового меню.

Сверка 18.11.2026: Space Age принят по исправленному чертежу десяти групп — 693 игровых ключа, 697 публичных путей с meta/wildcard; base сохраняет 570 путей. Команда `./dev/f-logic catalog` использует `--chooser-review data/evidence/constant-combinator-review-2026-11-18/review.json`. `MenuConfirmed` остаётся false.

Runtime-снимок 18.11.2026 подтверждает скрытие и alias четырёх asteroid-chunk. Полный графический chooser не подтверждён.

Качества не размножают строки каталога. В Space Age уровни 0, 1, 2, 3, 5. Скрытые и технические записи сохраняются и не становятся автоматически пунктами выбора.

Иконки: 770 путей PNG; самих PNG в headless-сборке нет. Каталоги на этапе 9 не пересобираются.
