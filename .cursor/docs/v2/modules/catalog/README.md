# Catalog

[Обзор архитектуры](../../architecture/overview.md) · [Project](../project/README.md) · [Analyzer](../analyzer/README.md) · [Engine](../engine/README.md)

Catalog открывает подготовленный набор Factorio одного профиля и предоставляет неизменяемые записи, поиск и факты для Engine. Он не загружает картинки и не меняет профиль уже созданного проекта.

[Точные DTO и результаты](../project/contract.md) · [Общие типы](../../architecture/terminology.md)

<a id="cat-001"></a>
### CAT-001 Профили и открытие

`Profile = "base" | "space-age"`. `open(profile)` загружает только соответствующий подготовленный набор и возвращает `{profile, version}` с локальным экземпляром каталога. Отказы: `catalog-load-failed` при невозможности загрузки, `invalid-catalog` при нарушении целостности. Проверяются уникальность ID, ключей внутри типа, принадлежность записей профилю и индексы. В проекте профиль фиксируется при создании; новый выбор или переключение не вводятся.

<a id="cat-002"></a>
### CAT-002 Записи и идентичность

Типы: `item | fluid | recipe | entity | virtual | space-location | asteroid-chunk | quality`. Качества: `normal | uncommon | rare | epic | legendary`. `Entry` имеет `id`, `type`, `name`, JS-ключ `key`, `role` (`ordinary | meta | technical`), `labels`, необязательные `group`/`subgroup`, `order` и свойства `stackSize`/`weight`. ID равен `type/name`; одинаковое имя разных типов допустимо. Метасигналы не являются `Channel`; технические записи не предлагаются как обычные значения.

`Channel = {type, name, quality}`; качество обязательно в DTO. В тексте отсутствие качества нормализуется как `normal`. Отсутствующий вес/размер не подменяется нулём; вес, если задан, положительный.

<a id="cat-003"></a>
### CAT-003 Запросы справочника

```text
get(type, name)            // Entry | null
getByKey(type, key)        // Entry | null
getById(id)                // Entry | null
has(type, name)            // boolean
supportsQuality(quality)   // boolean
getQualities()             // Grade[] по level
getLabel(id, locale = "ru") // {text, source: "ru"|"en"|"id"}
groups(parentId = null)    // {id, label, order}[]
search({query, type?, group?, offset, limit}) // {total, items: Entry[]}
getEngineData()            // Facts
```

Поиск без учёта регистра проверяет ключ, игровое имя и обе подписи. Пустой запрос возвращает весь отфильтрованный набор. Внутри игровой иерархии порядок совпадений: точное, начало, подстрока, затем `order` и ID. `offset`/`limit` применяются после фильтрации; типы Analyzer отбирает до страницы. Метка резервируется как запрошенная локаль, английская, затем ID. `getEngineData()` включает все обычные сигналы, доступные событиям.

<a id="cat-004"></a>
### CAT-004 Проверка каналов

`validateSignal(channel)` возвращает нормализованный `Channel` либо `unknown-entry`, `unsupported-signal` или `unsupported-quality`. Для V2 любое обычное значение допускает любое качество профиля: `base` поддерживает только `normal`, `space-age` — все пять. Это согласованное правило модели до отдельной игровой сверки. `Item.ironPlate` разрешается в `item/iron-plate`; подпись в ключ не входит. Подготовленные исключения: `SpaceLocation.nauvis`, `AsteroidChunk.metallic`.

<a id="cat-005"></a>
### CAT-005 Проверки и границы

Проверять обе локали, одинаковые имена разных типов, поисковый ранг и пагинацию после фильтра, пустой запрос, резерв подписи, роли meta/technical, качество по профилю, факты без свойства и целостность каждого индекса. Engine получает `Facts = {profile, version, qualities, signals}`; отсутствующие факты сохраняются отсутствующими и дают явный отказ при использовании обязательного свойства.

Подготовка данных выполняется отдельно от браузера. Снимок исходных данных 2.1.24 является основой, но перед обновлением и выпуском сверяется последняя стабильная Factorio. Моды и старые версии пока вне объёма. См. [Analyzer](../analyzer/README.md) и [Engine](../engine/README.md).
