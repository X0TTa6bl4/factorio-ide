# 0300 — сопоставление ID (NAV-04)

| Критерий | Файл | Имя теста | Суть |
|---|---|---|---|
| NAV-04 | `test/integration/navigation-browser.test.mjs` | `NAV-04.01 — отложенный переход A…` | Отложенный cross-section из A; до rAF смена на проект B; после flush вид/поле/selection/scroll B как до навигации |
| NAV-04 | `test/integration/navigation-browser.test.mjs` | `NAV-04.02 — без смены сессии…` | Один `showProjectSection` и `views.show`; цель выделена; двойной `restoreEditorFocus` без повторного переключения |
| контроль | `test/integration/navigation-browser.test.mjs` | `контроль NAV-04 — внутри сессии…` | Переход в том же разделе применяет диапазон (положительный эталон) |

## Перенос из пилота

| Исходный сценарий | Новый ID | Примечание |
|---|---|---|
| [showContributor + rAF при смене раздела](../../../pages/configure/page.js#L1054) | NAV-04.02 | Интеграция через `createBrowserNavigationOpenPort` и симулятор хоста |
| [переключение проекта при pending](../../../test/browser/background-project-analysis.test.mjs#L369) (контекст) | NAV-04.01 | Отмена отложенного эффекта при новой `sessionId` |

Регрессия: NAV-01…NAV-05 в module/contract; `section-navigation` browser.