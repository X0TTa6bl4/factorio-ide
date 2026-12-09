# 0306 · проверка фокуса после клика по A1

## База и ветка

| Параметр | Значение |
|---|---|
| Ветка | `codex/editor-formatting-performance` |
| База задачи (после 0108) | `d7ef3be` |
| Код приложения для сравнения в эпике | `104ceac` |
| SHA с правкой теста | `7ffbcfb` |

## Симптом

В `combinator-run-index.test.mjs` после клика по координатам метки `A1` иногда `document.activeElement.id === ""` вместо `"document"`. Тот же симптом зафиксирован в полном прогоне на `104ceac` ([final-verification.md](./final-verification.md)).

## Воспроизведение

Команда (Docker, изолированный файл):

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/browser/combinator-run-index.test.mjs
```

**До правки** (HEAD `d7ef3be`, старый сценарий с `focus()` перед кликом): серия **30** прогонов — **12 падений** (~40%). Типичная ошибка: `expected: 'document', actual: ''` на строке assert после `page.mouse.click`.

**После правки**: серии **50 + 30** прогонов — **0 падений**.

## Диагноз

Цепочка в падении (снято в `dev/artifacts/0306-focus-diagnose.mjs`):

1. После «Шаг» / «Назад» у `#document` каретка остаётся в конце текста (`selectionStart ≈ 879`), `scrollTop = 0`.
2. Вызов `page.locator("#document").focus()` прокручивает textarea к каретке (`scrollTop ≈ 764`).
3. Слой `.fl-editor__paint` синхронизируется по `scroll`, метка `A1` у верхней части схемы уходит **выше** видимой области (`getBoundingClientRect().top < 0`).
4. `page.mouse.click(badge.left + 4, badge.top + 4)` попадает вне textarea; `elementFromPoint` — `null`, фокус уходит на `body`.

CSS: у `.fl-combinator-index` и слоя paint — `pointer-events: none`; клик должен доходить до `#document`, если координаты внутри textarea. Проблема не в перехвате слоём, а в **координатах вне видимой области** после неожиданной прокрутки при `focus()`.

Сравнение SHA приложения `104ceac` / `407ed8b` / `d7ef3be` на старом тексте теста даёт ту же нестабильность: поведение не привязано к коммитам 0107–0108, а к связке **каретка в конце + focus + клик по метке у начала файла**.

## Исправление

В `test/browser/combinator-run-index.test.mjs`:

- Убран `focus()` непосредственно перед кликом по метке.
- Добавлены `scrollCombinatorIndexIntoView` и ожидание, пока точка `badge+4` попадает в `#document` через `elementFromPoint`.
- Прокрутка и каретка выставляются у `{` нужного комбинатора (как в `revealPlace`: `(line - 3) * lineHeight`).

Утверждение «фокус на `#document`» и сценарий копирования без меток в тексте сохранены.

## Соседний сценарий

Блок с переносом, `scrollTop` / `scrollLeft`, шрифтом 20px и проверкой геометрии метки после смены настроек — без изменений; клик по метке там не повторяется. Сценарий навигации Test2/Test1 и повторный прогон — без изменений.

## Вывод

Причина восьмого падения полного прогона — **флейк теста** из-за прокрутки при `focus()` к каретке в конце длинной схемы, а не регрессия области клика в CSS. Исправление стабилизирует проверку «клик по видимой метке → фокус в редакторе → копирование исходника без меток».