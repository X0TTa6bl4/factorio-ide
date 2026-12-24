# Обмен документами, запросы каталога и анализ

[Project](README.md) · [Catalog](../catalog/README.md) · [Editor](../editor/README.md) · [Analyzer](../analyzer/README.md) · [Типы и Result](../../architecture/terminology.md)

Формы данных на связанных границах. Владелец определён заголовком раздела. Это справочник по согласованному обмену, а не единый программный модуль.

## Project → Editor, Analyzer, Storage

```text
Profile = "base" | "space-age"
Section = {id:id,type:"section",name:str,scope:"local"|"global",configuration:str,events:str}
Folder = {id:id,type:"folder",name:id,children:Node[]}
Node = Folder | Section
Content = {id:uuid,name:id,profile:Profile,factorioVersion:id,tree:Node+}
Snapshot = R & {content:Content,documents:D[]}
Edit = Span & {insert:str}
Patch = D & {edits:Edit+}
```

Content.id совпадает с projectId. Ровно одна D на каждую пару раздел/вид, без лишних, упорядочены по дереву, сначала configuration. Ревизии в новой сессии начинаются с 0. Во внешнем файле только Content и заголовок Storage. Индексы nodesById, sectionsByName, parentById и TextBuffer принадлежат ProjectWorker. Внутренние узлы выдаются как данные.

| Операция | Вход → результат |
|---|---|
| create | {name:id} → Content с новым UUID, base, версией активного каталога и пустым локальным Main с ID s1 |
| open | Content → Snapshot кандидата после проверки всего дерева. Структурный отказ не затрагивает действующий проект |
| snapshot | R → Snapshot точно данной ревизии для фонового потребителя. Устаревший запрос без сохранённого снимка даёт stale |
| read | R & Doc & Span → D & Span & {text:str}. Запрос вне границ отклоняется |
| children | R & {parentId:id или null,offset:nat,limit:pos} → {total:nat,items:NodeInfo[]} в порядке дерева |
| apply | Scope & {operationId:uuid,change:Change} → R & {operationId:uuid,previous:nat,changed:bool,applied:Change,nodeId?:id,documents:D[]} |
| findSection | R & {name:str} → NodeInfo или null, точное совпадение |

NodeInfo содержит id, type, name, parentId и для раздела scope, для папки childCount:nat. null обозначает корень. В ответе apply documents содержит новые версии затронутых текстов, nodeId возвращается при создании. applied содержит принятую команду с фактическим именем и местом. Отдельная полная копия дерева при вводе запрещена. Виды Change:

- text = {type:"text",patch:Patch}. documentRevision — ожидаемая база. Все диапазоны относятся к ней, отсортированы по from, не пересекаются, одинаковые начала запрещены. Применять с конца. Пустая строка документа допустима. Правка одного документа не зависит от несвязанной правки другого.
- Остальные команды включают baseRevision:nat проекта и type. createFolder(name,parentId,index?), createSection(name,parentId,index?,scope?), copySection(id,name,parentId,index?), move(id,parentId,index?), rename(id,name), remove(id), setScope(id,scope), renameProject(name). Аргументы — поля записи. index:nat в конечном массиве после извлечения источника, пропуск означает конец, выход за длину ошибочен. scope по умолчанию local. Копия сохраняет scope.
- ID sN и fN, N положительное, уникальны в проекте. Счётчики растут в сессии. При открытии брать следующий после максимального, старые сессии недействительны. Имя раздела соответствует [A-Z][A-Za-z0-9]{0,119} целиком, без дублей даже в другом регистре. Имена папок и проекта непустые после trim. Не допускать циклов, несуществующего родителя, удаления непустой папки или последнего раздела. Коды invalid-name, duplicate-name, invalid-parent, nonempty-folder, last-section.
- Копировать оба текста без автоматической правки ссылок, ID новый, D начинаются с 0. При смене имени, перемещении и scope ID сохраняется. Разрешены удаление используемого раздела и возврат global → local. Ошибки ссылок показывает Analyzer. Нет скрытого переименования или подстановки пустого текста.
- changed=false при тождественном результате, версии и таймеры не меняются. Иначе previous+1, только изменённые существующие D увеличиваются на 1. При несовпадении базы base-mismatch. Получатель изменений сверяет previous, при разрыве запрашивает snapshot. Подтверждение правки не равно подтверждению сохранения.

Пример. На D=7 текст «AB». [1,2) → «C» даёт «AC», D=8. Повтор operationId не меняет D. Новый запрос с базой 7 отклоняется. В пакете с последней заменой [3,4) первая замена тоже не применяется.

## Editor ↔ Application

- attach(D, text:str, view:View) открывает принятый буфер. View = {anchor:nat,head:nat,scrollTop:nat,scrollLeft:nat}, по умолчанию нули, диапазоны проверять. Полный текст живёт в фоне, страница получает только необходимые фрагменты. detach сохраняет локальный View и закрывает подписки.
- input(edits:Edit+,view:View,origin) немедленно показывает локальную правку. origin = typing | paste | ime | completion | format | undo | redo. Возвращает localSeq:pos, возрастающий в документе. Пока Project отвечает, хранить один отправленный пакет и последующие правки относительно видимого текста. Пакетирование сохраняет порядок, результат и группы Undo. После ack переносить базу только подтверждённого префикса. При ошибке повторно получить базу. При невозможности однозначного наложения оставить локальный ввод и показать конфликт, не применять позиции к чужому тексту.
- Ввод IME до завершения композиции не заменять подсказкой или форматированием. Завершение даёт одну группу. Последовательный смежный набор в одной позиции группируется до смены цели, выделения или отдельного действия. undo(D), redo(D) → Edit+ и View либо history-exhausted. Новая правка отбрасывает Redo. По умолчанию 100 групп на документ, после reload история пуста. Переключение документа сохраняет её.
- Подсказка и форматирование меняют документ тем же input. Подтверждённая замена должна совпадать с ожидаемыми D, localSeq, позицией и requestId. Enter, Tab, Shift+Tab, Esc, Ctrl+Space, мышь и касание следуют [4.7](../../stage-4-analysis.md). Вставка input/output создаёт [] с кареткой внутри. Ручная вставка не запускает форматирование. Форматирование обоих языков при синтаксической ошибке возвращает invalid-syntax без правки.

## Catalog → Analyzer, Engine, Application

```text
Type = item | fluid | recipe | entity | virtual | space-location | asteroid-chunk | quality
Quality = normal | uncommon | rare | epic | legendary
Channel = {type:Type,name:id,quality:Quality}
Entry = {id:id,type:Type,name:id,key:id,role:ordinary|meta|technical,
         labels:{ru?:id,en?:id},group?:id,subgroup?:id,order:str,
         properties:{stackSize?:pos,weight?:number}}
Grade = {name:Quality,level:nat,labels:{ru?:id,en?:id}}
Facts = {profile:Profile,version:id,qualities:Grade[],signals:{type:Type,name:id,stackSize?:pos,weight?:number}[]}
```

Литералы перечислений передаются строками. Для веса number должен быть положительным. Entry.id = type/name. Отдельные типы с одинаковым именем сохраняются. Технические записи не предлагать как обычные. Метасигналы не являются Channel. Стандартное качество добавляется при нормализации пользовательского текста. В DTO оно обязательно.

- open(profile:Profile) → {profile,version} и экземпляр через локальный API, ошибка catalog-load-failed или invalid-catalog. Проверить уникальность ID, ключей внутри типа, соответствие профилю и целостность индексов. В приложении нет нового выбора профиля. Подготовленные данные только выбранного профиля.
- get(type,name), getByKey(type,key), getById(id) → Entry или null. has(type,name), supportsQuality(quality) → bool. getQualities() → Grade[] по уровню. validateSignal(Channel) → Channel либо unknown-entry, unsupported-signal, unsupported-quality. В модели V2 качество профиля разрешено для любого обычного канала. base допускает normal, space-age все пять. Это правило продукта до игровой сверки.
- getLabel(id,locale="ru") → {text:id,source:ru|en|id}. Резерв en, затем ID. groups(parentId=null) → {id:id,label:id,order:str}[] для групп и подгрупп. search({query:str,type?:Type,group?:id,offset:nat,limit:pos}) → {total:nat,items:Entry[]}. Пустой запрос показывает весь допустимый набор. Без учёта регистра по ключу, имени и обеим подписям. Иерархия с игровым порядком, внутри ветви точное совпадение, начало, подстрока, затем order и ID. Ограничивать после фильтрации. Analyzer отбирает допустимые типы до выдачи страницы, Editor учитывает недавние варианты.
- getEngineData() → Facts, включая весь доступный обычный набор для событий. Отсутствующий факт не заполнять нулём. Железная плита разрешается как Item.ironPlate → item/iron-plate. Подпись не входит в ключ. SpaceLocation.nauvis и AsteroidChunk.metallic используют подготовленные исключения. Без нового набора иконок.

## Analyzer → Editor, Engine и Application

```text
Diagnostic = {level:error|warning|info,code:id,message:id,source?:Source,nodeId?:id}
Cursor = Scope & D & {localSeq:nat,position:nat,requestId:uuid}
Suggestion = {key:id,label:str,category:id[],replace:Edit,caret:nat}
Target = {deviceId:id,networkId:id,direction:in|out,color:red|green}
Analysis = R & {analysisId:uuid,diagnostics:Diagnostic[]} &
  ({status:"invalid"} | {status:"valid",schemeId:uuid,definition:Definition,
   symbols:Symbol[],sources:{target:Target,source:Source}[]})
Symbol = {id:id,kind:network|device|event|field|const,name:id,sectionId:id|null,source:Source}
```

- EditorWorker использует локальное зеркало D с согласованным префиксом localSeq. highlight(Cursor,Span) → {range:Span,token:id}[] видимого диапазона с запасом. complete(Cursor,analysisId:uuid|null) → Suggestion[] с позицией caret после вставки. validate(Cursor) → Diagnostic[]. format(Cursor,settings) → Edit[] относительно той же базы. settings = {formats:{[type]:{mode:line|fields}|{mode:custom,breaks:id[]}}}, по умолчанию пустая таблица и штатные отступы редактора. В custom только известные поля типа без повторов. Перенос отображаемых строк и размер шрифта не меняют исходник. См. [V1](../../../../../src/preferences.js). При отсутствии общей публикации исключить неподтверждённые связи. Пустой ответ допустим. После смены позиции или текста не применять запоздалый ответ.
- AnalysisWorker принимает snapshot либо последовательность подтверждённых изменений. analyze(R,profile,version) → Analysis. compile входит в успешный analyze, отдельно результат не публикуется. При любой блокирующей ошибке status=invalid, без частичного Circuit. Предупреждения не блокируют. Источники и диагностика детерминированы в порядке дерева, документа, позиции и кода. resolve(analysisId,Target) → Source либо stale или unknown-id. Для повторных обращений выбрать первое подходящее по тексту, для наследования вернуть исходник объявления.
- Разбор по [правилам 4.6](../../stage-4-analysis.md). Сначала обычные регистрации всех разделов, затем объединение по цвету и имени с учётом scope, затем обращения событий. При смене глобальности пересчитать все затронутые разделы. Символ общей сети имеет sectionId=null и первое упоминание для навигации, без владельца. Локальные сети упорядочены по первому упоминанию. Уникальное имя и тип устройства внутри раздела дают устойчивое соответствие. Новый ID при смене идентичности, разделении, слиянии или повторном создании после принятого удаления. Безымянные сопоставлять по устойчивому узлу либо однозначному совпадению структуры. При перестановке неразличимых экземпляров с недоказанной преемственностью создать новые ID и отменить прежние переходы. Одна лишь перенумерация при вставке соседа их не меняет.
- analysisId меняется при новой публикации. schemeId сохраняется только при доказанной эквивалентности исполняемого описания и значимого порядка. Сравнивать нормализованные значения, привязки портов и событий, факты профиля и разобранную программу JS. Позиции, подписи, комментарии и заведомо незначащие пробелы исключены. Значащий перенос после return учитывается. Для форматирования неоднозначных одинаковых узлов использовать соответствие по порядку разбора. Недоказанная эквивалентность корректной схемы требует нового schemeId. Неполный текст не удаляет ID и не сбрасывает историю.
- Пример. В двух разделах r.n1 даёт 2 и 5. Глобальный Constant с пустым набором объединяет их, после старта сумма 7. Удаление последней глобальной регистрации снова даёт две сети. Ссылка только из события не продлевает существование сети. g.2, второй порт того же цвета и число с source дают error. Пустой source у сигнала — warning.
